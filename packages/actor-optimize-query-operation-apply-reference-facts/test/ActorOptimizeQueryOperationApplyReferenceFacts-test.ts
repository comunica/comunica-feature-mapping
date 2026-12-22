import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { IMappingReferenceFacts, MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus, failTest, passTest } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { datatypeString } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { mappingSourceOf } from '../../utils-mapping/test/mappingSourceOf';
import { ActorOptimizeQueryOperationApplyReferenceFacts } from '../lib';
import { AF, DF, MAF, str, stringLiteralOf, termOf } from './expressionBuilders';
import '@comunica/utils-jest';

/**
 * What the reference formulations of this test declare about any of their references.
 */
const FACTS: Record<string, IMappingReferenceFacts> = {
  'ex:Strings': { isSingleValued: true, naturalDatatypes: [ datatypeString.value ]},
  'ex:Lists': {},
};

describe('ActorOptimizeQueryOperationApplyReferenceFacts', () => {
  let actor: ActorOptimizeQueryOperationApplyReferenceFacts;
  let mediatorResolveMappingSource: MediatorResolveMappingSource;
  let context: IActionContext;
  const [ a0, a1, a2, a3, key ] = [ 'a0', 'a1', 'a2', 'a3', 'key' ].map(name => DF.variable(name));
  const childReferences = [{ variable: a0, reference: 'id' }, { variable: a1, reference: 'city' }];
  const parentReferences = [{ variable: a2, reference: 'city' }, { variable: a3, reference: 'city' }];

  /**
   * Create the join of a referencing object map that joins a logical source with itself on the reference `city`, as
   * the parse actor lowers it.
   * @param createSource Creates the SOURCE operation of some references.
   * @param keyOf Gives the expression of a key over a variable of `city`, a to-literal of xsd:string by default.
   * @return The join, of a child that binds its key and a parent that reads `city` for its subject and for its key.
   */
  function lowerJoin(
    createSource: (references: typeof childReferences) => Algebra.Operation,
    keyOf = (variable: RDF.Variable): Algebra.Expression => stringLiteralOf(variable),
  ): Algebra.Operation {
    return AF.createJoin([
      AF.createExtend(createSource(childReferences), key, keyOf(a1)),
      AF.createExtend(createSource(parentReferences), key, keyOf(a3)),
    ]);
  }

  beforeEach(() => {
    mediatorResolveMappingSource = <MediatorResolveMappingSource> <unknown> {
      mediateTestable: jest.fn(async({ referenceFormulation }: { referenceFormulation: string }) =>
        referenceFormulation in FACTS ?
          passTest({ mappingSourceResolver: { getReferenceFacts: () => FACTS[referenceFormulation] }}) :
          failTest(`no resolver of ${referenceFormulation}`)),
    };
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
    const operation = AF.createExtend(AF.createNop(), key, stringLiteralOf(a1));
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
  });

  it('should simplify a join key into a copy, by what the reference formulation declares', async() => {
    const strings = (references: typeof childReferences): MappingSource =>
      mappingSourceOf('ex:Strings', references, FACTS['ex:Strings']);
    const lowered = lowerJoin(references =>
      MAF.createMappingSource({ sourceUrl: 'people.csv', referenceFormulation: 'ex:Strings' }, references));
    const { operation } = await actor.run({ operation: lowered, context });
    // The parent reads `city` once, and the join keys are the values themselves
    const parentReadOnce: MappingSource = { ...strings(parentReferences), references: parentReferences.slice(0, 1) };
    expect(operation).toEqual(AF.createJoin([
      AF.createExtend(strings(childReferences), key, termOf(a1)),
      AF.createExtend(AF.createExtend(parentReadOnce, a3, termOf(a2)), key, termOf(a3)),
    ]));
    expect(mediatorResolveMappingSource.mediateTestable).toHaveBeenCalledTimes(1);
  });

  it.each([ 'ex:Lists', 'ex:Unknown' ])('should only simplify the term generators over %s', async(formulation) => {
    const sourceOf = (references: typeof childReferences): Algebra.Operation =>
      MAF.createMappingSource({ sourceUrl: 'people.csv', referenceFormulation: formulation }, references);
    const { operation } = await actor.run({ operation: lowerJoin(sourceOf), context });
    // A to-literal of xsd:string is still STR, which is kept for values that are not all xsd:string literals
    expect(operation).toEqual(lowerJoin(
      references => mappingSourceOf(formulation, references, {}),
      variable => str(termOf(variable)),
    ));
  });
});
