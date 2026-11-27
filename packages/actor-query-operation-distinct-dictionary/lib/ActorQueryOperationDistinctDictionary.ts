import type { IActorQueryOperationTypedMediatedArgs } from '@comunica/bus-query-operation';
import { ActorQueryOperationTypedMediated } from '@comunica/bus-query-operation';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { Bindings, IActionContext, IQueryOperationResult } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import { getSafeBindings, getSafeQuads } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { TermDictionary } from './TermDictionary';

/**
 * Two identifiers below this limit are packed into a single number without loss.
 */
const PACKED_IDENTIFIER_LIMIT = 2 ** 26;

/**
 * A comunica Distinct Dictionary Query Operation Actor.
 * It removes duplicates by storing every distinct term once, and each quad or bindings as the identifiers of its terms.
 */
export class ActorQueryOperationDistinctDictionary extends ActorQueryOperationTypedMediated<Algebra.Distinct> {
  public constructor(args: IActorQueryOperationTypedMediatedArgs) {
    super(args, Algebra.Types.DISTINCT);
  }

  public async testOperation(): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async runOperation(operation: Algebra.Distinct, context: IActionContext): Promise<IQueryOperationResult> {
    // Evaluate the input, and filter out the quads or bindings that occurred before
    const output = await this.mediatorQueryOperation.mediate({ operation: operation.input, context });
    if (output.type === 'quads') {
      const outputQuads = getSafeQuads(output);
      return {
        type: 'quads',
        quadStream: outputQuads.quadStream.filter(ActorQueryOperationDistinctDictionary.createQuadFilter()),
        metadata: outputQuads.metadata,
      };
    }
    const outputBindings = getSafeBindings(output);
    const variables = (await outputBindings.metadata()).variables.map(({ variable }) => variable);
    return {
      type: 'bindings',
      bindingsStream: outputBindings.bindingsStream
        .filter(ActorQueryOperationDistinctDictionary.createBindingsFilter(variables)),
      metadata: outputBindings.metadata,
    };
  }

  /**
   * Create a filter that only passes the first occurrence of every quad.
   * @return A function that returns true for a quad it has not seen before.
   */
  public static createQuadFilter(): (quad: RDF.Quad) => boolean {
    const dictionary = new TermDictionary();
    // The object identifiers per subject identifier, per pair of graph and predicate.
    // Most subjects have a single object per predicate, which is stored without a set.
    const objectsBySubjectByGraphPredicate = new Map<number | string, Map<number, number | Set<number>>>();
    return (quad) => {
      const graphPredicate = ActorQueryOperationDistinctDictionary
        .pack(dictionary.getIdentifier(quad.graph), dictionary.getIdentifier(quad.predicate));
      let objectsBySubject = objectsBySubjectByGraphPredicate.get(graphPredicate);
      if (!objectsBySubject) {
        objectsBySubject = new Map();
        objectsBySubjectByGraphPredicate.set(graphPredicate, objectsBySubject);
      }
      const subject = dictionary.getIdentifier(quad.subject);
      const object = dictionary.getIdentifier(quad.object);
      const objects = objectsBySubject.get(subject);
      if (objects === undefined) {
        objectsBySubject.set(subject, object);
        return true;
      }
      if (typeof objects === 'number') {
        if (objects === object) {
          return false;
        }
        objectsBySubject.set(subject, new Set([ objects, object ]));
        return true;
      }
      if (objects.has(object)) {
        return false;
      }
      objects.add(object);
      return true;
    };
  }

  /**
   * Create a filter that only passes the first occurrence of every bindings.
   * @param variables The variables of the bindings.
   * @return A function that returns true for bindings it has not seen before.
   */
  public static createBindingsFilter(variables: RDF.Variable[]): (bindings: Bindings) => boolean {
    const dictionary = new TermDictionary();
    const identifierLists = new Set<string>();
    return (bindings) => {
      const identifiers = variables.map(variable => dictionary.getIdentifier(bindings.get(variable))).join(' ');
      if (identifierLists.has(identifiers)) {
        return false;
      }
      identifierLists.add(identifiers);
      return true;
    };
  }

  /**
   * Combine two identifiers into a single key.
   * @param first The first identifier.
   * @param second The second identifier.
   * @return A number if both identifiers are small enough to pack without loss, and otherwise a string.
   */
  public static pack(first: number, second: number): number | string {
    return first < PACKED_IDENTIFIER_LIMIT && second < PACKED_IDENTIFIER_LIMIT ?
      first * PACKED_IDENTIFIER_LIMIT + second :
      `${first} ${second}`;
  }
}
