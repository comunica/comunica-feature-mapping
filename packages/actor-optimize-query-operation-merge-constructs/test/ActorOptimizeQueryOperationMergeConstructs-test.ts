import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  boundExpression,
  createBooleanExpression,
  createConjunctiveFilter,
  createTransformationContext,
  FUNCTION_MAPPING_TO_IRI,
  MappingAlgebraFactory,
  replantExtends,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { ActorOptimizeQueryOperationMergeConstructs } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const MAF = new MappingAlgebraFactory(DF);

const people = { sourceUrl: 'people.csv', referenceFormulation: 'ex:csv' };
const v = (name: string): RDF.Variable => DF.variable(name);
const ex = (name: string): RDF.NamedNode => DF.namedNode(`ex:${name}`);
const term = (value: RDF.Term): Algebra.Expression => AF.createTermExpression(value);
const bound = (name: string): Algebra.Expression => boundExpression({ AF }, name);
function toIri(name: string): Algebra.Expression {
  return AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [ term(v(name)) ]);
}

/**
 * The parts of a construct over a SOURCE.
 */
interface IConstructParts {
  /**
   * The references of the SOURCE, by variable name.
   */
  references: Record<string, string>;
  /**
   * The binds over the SOURCE, by variable name, in order.
   */
  binds?: Record<string, Algebra.Expression>;
  template: [RDF.Term, RDF.Term, RDF.Term][];
  recordVariable?: string;
  logicalSource?: typeof people;
  /**
   * The conditions on the SOURCE, which are bound(?v) of each reference by default, as the lowering of a mapping gives.
   */
  conditions?: Algebra.Expression[];
}

/**
 * Create the SOURCE of a construct.
 * @param parts The parts of the construct.
 * @return The SOURCE.
 */
function createSource(parts: Omit<IConstructParts, 'template'>): MappingSource {
  const { references, recordVariable, logicalSource = people } = parts;
  return MAF.createMappingSource(
    logicalSource,
    Object.entries(references).map(([ name, reference ]) => ({ variable: v(name), reference })),
    recordVariable === undefined ? undefined : v(recordVariable),
  );
}

/**
 * Create a construct with binds over a filtered SOURCE.
 * @param parts The parts of the construct.
 * @return The construct.
 */
function createConstruct(parts: IConstructParts): Algebra.Construct {
  const conditions = parts.conditions ?? Object.keys(parts.references).map(bound);
  const input = replantExtends(
    createTransformationContext(AF),
    <Algebra.Operation> createConjunctiveFilter(AF, createSource(parts), conditions),
    Object.entries(parts.binds ?? {}).map(([ name, expression ]) => ({ variable: v(name), expression })),
  );
  return AF.createConstruct(input, parts.template.map(([ s, p, o ]) => AF.createPattern(s, p, o)));
}

/**
 * Create the construct of a property of a person, as a triples map gives.
 * @param predicate The predicate.
 * @param objectReference The reference of the object.
 * @param prefix The prefix of the variable names.
 * @return The construct.
 */
function createPropertyConstruct(predicate: string, objectReference: string, prefix = ''): Algebra.Construct {
  return createConstruct({
    references: { [`${prefix}a`]: 'id', [`${prefix}b`]: objectReference },
    binds: { [`${prefix}s`]: toIri(`${prefix}a`), [`${prefix}o`]: term(v(`${prefix}b`)) },
    template: [[ v(`${prefix}s`), ex(predicate), v(`${prefix}o`) ]],
  });
}

describe('ActorOptimizeQueryOperationMergeConstructs', () => {
  let actor: ActorOptimizeQueryOperationMergeConstructs;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationMergeConstructs({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  async function optimize(operation: Algebra.Operation): Promise<Algebra.Operation> {
    return <Algebra.Operation> (await actor.run({ operation, context })).operation;
  }

  /**
   * Check that the constructs of a union are kept as they are.
   * @param operands The operands of the union.
   */
  async function expectKept(...operands: Algebra.Operation[]): Promise<void> {
    await expect(optimize(AF.createUnion(operands))).resolves.toEqual(AF.createUnion(operands));
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without constructs as it is', async() => {
    const operation = AF.createUnion([ AF.createNop() ]);
    await expect(optimize(operation)).resolves.toBe(operation);
  });

  it('should merge the constructs that read the same records, sharing references and equal binds', async() => {
    const other = createConstruct({
      references: { x: 'id' },
      logicalSource: { ...people, sourceUrl: 'pets.csv' },
      template: [[ v('x'), ex('p'), v('x') ]],
    });
    await expect(optimize(AF.createDistinct(AF.createUnion([
      createPropertyConstruct('name', 'name'),
      other,
      createPropertyConstruct('age', 'age'),
      AF.createNop(),
      createPropertyConstruct('city', 'city', 'c_'),
    ])))).resolves.toEqual(AF.createDistinct(AF.createUnion([
      createConstruct({
        references: { a: 'id', b: 'name', b0: 'age', c_b: 'city' },
        binds: { s: toIri('a'), o: term(v('b')), o0: term(v('b0')), c_o: term(v('c_b')) },
        template: [[ v('s'), ex('name'), v('o') ], [ v('s'), ex('age'), v('o0') ], [ v('s'), ex('city'), v('c_o') ]],
        conditions: [],
      }),
      other,
      AF.createNop(),
    ])));
  });

  it('should keep the values of a reference that a construct reads twice apart', async() => {
    const twice = createConstruct({
      references: { a: 'tag', b: 'tag' },
      template: [[ v('a'), ex('p'), v('b') ]],
    });
    await expect(optimize(AF.createUnion([ createPropertyConstruct('tag', 'tag'), twice ]))).resolves
      .toEqual(AF.createUnion([ createConstruct({
        references: { a: 'id', b: 'tag', b0: 'tag' },
        binds: { s: toIri('a'), o: term(v('b')) },
        template: [[ v('s'), ex('tag'), v('o') ], [ v('b'), ex('p'), v('b0') ]],
        conditions: [],
      }) ]));
  });

  it('should share the record variable, and rename the variables that nothing binds apart', async() => {
    const withRecord = (recordVariable?: string): Algebra.Construct => createConstruct({
      references: {},
      recordVariable,
      template: [[ v('r'), ex('p'), v('unbound') ]],
    });
    await expect(optimize(AF.createUnion([ withRecord(), withRecord('r'), withRecord('q') ]))).resolves
      .toEqual(AF.createUnion([ createConstruct({
        references: {},
        recordVariable: 'r0',
        template: [
          [ v('r'), ex('p'), v('unbound') ],
          [ v('r0'), ex('p'), v('unbound0') ],
          [ v('r1'), ex('p'), v('unbound1') ],
        ],
      }) ]));
  });

  it('should rename the variables that a projection hides apart from those of the template', async() => {
    const source = createSource({ references: { a: 'id', b: 'name' }});
    const hiding = AF.createConstruct(
      AF.createProject(AF.createExtend(source, v('s'), toIri('a')), [ v('s') ]),
      [ AF.createPattern(v('s'), ex('p'), v('hidden0')) ],
    );
    await expect(optimize(AF.createUnion([ hiding, createPropertyConstruct('id', 'id') ]))).resolves
      .toEqual(AF.createUnion([ createConstruct({
        references: { hidden1: 'id', hidden2: 'name', b: 'id' },
        binds: { s: toIri('hidden1'), o: term(v('b')) },
        template: [[ v('s'), ex('p'), v('hidden0') ], [ v('s'), ex('id'), v('o') ]],
        conditions: [],
      }) ]));
  });

  it('should drop the binds that no template reads, and the template quads that it already has', async() => {
    const withUnreadBind = createConstruct({
      references: { a: 'id' },
      binds: { g: term(ex('graph')), s: toIri('a') },
      template: [[ v('s'), ex('p'), ex('o') ]],
    });
    await expect(optimize(AF.createUnion([ withUnreadBind, withUnreadBind ]))).resolves
      .toEqual(AF.createUnion([ createConstruct({
        references: { a: 'id' },
        binds: { s: toIri('a') },
        template: [[ v('s'), ex('p'), ex('o') ]],
        conditions: [],
      }) ]));
  });

  it('should merge a construct whose conditions are true, or bound(?v) that each triple requires', async() => {
    const strict = createConstruct({
      references: { a: 'id' },
      binds: { s: AF.createOperatorExpression('iri', [ AF.createOperatorExpression('str', [ term(v('a')) ]) ]) },
      template: [[ v('s'), ex('p'), ex('o') ], [ ex('s'), ex('p'), v('s') ]],
      conditions: [ createBooleanExpression({ AF }, true), bound('a') ],
    });
    const optimized = <Algebra.Union> await optimize(AF.createUnion([ strict, createPropertyConstruct('id', 'id') ]));
    expect(optimized.input).toHaveLength(1);
  });

  it('should keep a construct whose conditions can drop solutions that its template gives triples for', async() => {
    const kept = (parts: Omit<IConstructParts, 'references'>): Algebra.Construct =>
      createConstruct({ references: { a: 'id', b: 'name' }, ...parts });
    await expectKept(
      // A triple without ?b
      kept({ template: [[ v('a'), ex('p'), ex('o') ], [ v('a'), ex('p'), v('b') ]]}),
      // A functional form
      kept({
        binds: { o: AF.createOperatorExpression('coalesce', [ term(v('b')), term(ex('none')) ]) },
        template: [[ v('a'), ex('p'), v('o') ]],
      }),
      // A condition other than bound(?v)
      kept({
        template: [[ v('a'), ex('p'), v('b') ]],
        conditions: [ AF.createOperatorExpression('isiri', [ term(v('a')) ]) ],
      }),
      createPropertyConstruct('id', 'id'),
    );
  });

  it('should keep a construct that is not over one SOURCE, or has blank nodes in its template', async() => {
    const source = createSource({ references: { a: 'id' }});
    const template = [ AF.createPattern(v('a'), ex('p'), ex('o')) ];
    await expectKept(
      AF.createConstruct(AF.createJoin([ source, createSource({ references: { b: 'id' }}) ]), template),
      AF.createConstruct(AF.createLeftJoin(source, AF.createBgp([])), template),
      AF.createConstruct(AF.createPattern(v('a'), ex('p'), ex('o')), template),
      AF.createConstruct(source, [ AF.createPattern(v('a'), ex('p'), DF.blankNode()) ]),
      createPropertyConstruct('id', 'id'),
    );
  });
});
