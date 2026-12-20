import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import {
  RML_REFERENCE_FORMULATION_CSV,
  RML_REFERENCE_FORMULATION_JSONPATH,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { XSD_STRING } from '@traqula/algebra-rml-alpha';
import { ActorOptimizeQueryOperationApplyReferenceFacts } from '../lib';
import { AF, DF, literalOf, str, termOf } from './expressionBuilders';
import { createMediatorResolveMappingSource } from './resolverMediators';
import '@comunica/utils-jest';

const MAF = new MappingAlgebraFactory(DF);

describe('ActorOptimizeQueryOperationApplyReferenceFacts', () => {
  let actor: ActorOptimizeQueryOperationApplyReferenceFacts;
  let mediatorResolveMappingSource: MediatorResolveMappingSource;
  let context: IActionContext;
  const [ a0, a1, a2, a3, key ] = [ 'a0', 'a1', 'a2', 'a3', 'key' ].map(name => DF.variable(name));

  /**
   * Create the join of a referencing object map that joins a logical source with itself on the reference `city`, as
   * the parse actor lowers it.
   * @param referenceFormulation The reference formulation of the logical source.
   * @param keyOf Gives the expression of a key over a variable of `city`, a to-literal of xsd:string by default.
   * @return The join, of a child that binds its key and a parent that reads `city` for its subject and for its key.
   */
  function lowerJoin(
    referenceFormulation: string,
    keyOf = (variable: RDF.Variable): Algebra.Expression => literalOf(XSD_STRING, termOf(variable)),
  ): Algebra.Operation {
    const logicalSource = { sourceUrl: 'people.csv', referenceFormulation };
    const child = MAF.createMappingSource(logicalSource, [
      { variable: a0, reference: 'id' },
      { variable: a1, reference: 'city' },
    ]);
    const parent = MAF.createMappingSource(logicalSource, [
      { variable: a2, reference: 'city' },
      { variable: a3, reference: 'city' },
    ]);
    return AF.createJoin([ AF.createExtend(child, key, keyOf(a1)), AF.createExtend(parent, key, keyOf(a3)) ]);
  }

  beforeEach(() => {
    mediatorResolveMappingSource = createMediatorResolveMappingSource();
    actor = new ActorOptimizeQueryOperationApplyReferenceFacts({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorResolveMappingSource,
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without SOURCE operations as it is', async() => {
    const operation = AF.createExtend(AF.createNop(), key, literalOf(XSD_STRING, termOf(a1)));
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
  });

  it('should simplify a join key over CSV into a copy, by what CSV declares and to-literal gives', async() => {
    const logicalSource = { sourceUrl: 'people.csv', referenceFormulation: RML_REFERENCE_FORMULATION_CSV };
    const { operation } = await actor.run({ operation: lowerJoin(RML_REFERENCE_FORMULATION_CSV), context });
    // The parent reads `city` once, and the join keys are the values themselves
    expect(operation).toEqual(AF.createJoin([
      AF.createExtend(MAF.createMappingSource(logicalSource, [
        { variable: a0, reference: 'id' },
        { variable: a1, reference: 'city' },
      ]), key, termOf(a1)),
      AF.createExtend(
        AF.createExtend(MAF.createMappingSource(logicalSource, [{ variable: a2, reference: 'city' }]), a3, termOf(a2)),
        key,
        termOf(a3),
      ),
    ]));
  });

  it('should simplify a join key over JSONPath into a string value, as JSONPath declares nothing', async() => {
    const { operation } = await actor.run({ operation: lowerJoin(RML_REFERENCE_FORMULATION_JSONPATH), context });
    // A to-literal of xsd:string is still STR, which is kept for values that are not all xsd:string literals
    expect(operation).toEqual(lowerJoin(RML_REFERENCE_FORMULATION_JSONPATH, variable => str(termOf(variable))));
  });

  it('should only simplify the term generators by a reference formulation without resolver', async() => {
    const unknown = 'http://example.org/Unknown';
    const { operation } = await actor.run({ operation: lowerJoin(unknown), context });
    expect(operation).toEqual(lowerJoin(unknown, variable => str(termOf(variable))));
  });

  it('should ask for the resolver of each reference formulation once', async() => {
    await actor.run({ operation: lowerJoin(RML_REFERENCE_FORMULATION_CSV), context });
    expect(mediatorResolveMappingSource.mediateTestable).toHaveBeenCalledTimes(1);
  });
});
