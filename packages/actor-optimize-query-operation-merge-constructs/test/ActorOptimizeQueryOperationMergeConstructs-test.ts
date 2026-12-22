import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  createTransformationContext,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  mapMappingSources,
  replantExtends,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { toSparqlWithMappingSources } from '@traqula/algebra-rml-alpha';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { mappingCall } from '../../utils-mapping/test/mappingCall';
import { mappingSourceOf } from '../../utils-mapping/test/mappingSourceOf';
import { ActorOptimizeQueryOperationMergeConstructs } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const v = (name: string): RDF.Variable => DF.variable(name);
const ex = (name: string): RDF.NamedNode => DF.namedNode(`ex:${name}`);
const toIri = (name: string): Algebra.Expression => mappingCall(FUNCTION_MAPPING_TO_IRI, v(name));

/**
 * The parts of a construct of one quad over a SOURCE.
 */
interface IConstructParts {
  /**
   * The references of the SOURCE, by variable name.
   */
  references: Record<string, string>;
  /**
   * The binds over the SOURCE, by variable name, in evaluation order.
   */
  binds: Record<string, Algebra.Expression>;
  quad: [RDF.Quad_Subject, RDF.Quad_Predicate, RDF.Quad_Object];
  recordVariable?: RDF.Variable;
  sourceUrl?: string;
  isSingleValued?: boolean;
}

function createConstruct(parts: IConstructParts): Algebra.Construct {
  const { references, binds, quad, recordVariable, sourceUrl = 'people.csv', isSingleValued = true } = parts;
  const source = {
    ...mappingSourceOf(
      'ex:CSV',
      Object.entries(references).map(([ name, reference ]) => ({ variable: v(name), reference })),
      { isSingleValued },
    ),
    sourceUrl,
    ...recordVariable && { recordVariable },
  };
  const input = replantExtends(
    createTransformationContext(AF),
    <Algebra.Operation> <unknown> source,
    Object.entries(binds).map(([ name, expression ]) => ({ variable: v(name), expression })),
  );
  return AF.createConstruct(input, [ AF.createPattern(...quad) ]);
}

/**
 * The parts of a construct of the name of a person, as a mapping gives it.
 */
const named: IConstructParts = {
  references: { a: 'id', b: 'name' },
  binds: { s: toIri('a') },
  quad: [ v('s'), ex('name'), v('b') ],
};

describe('ActorOptimizeQueryOperationMergeConstructs', () => {
  let actor: ActorOptimizeQueryOperationMergeConstructs;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationMergeConstructs({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  async function mergeUnion(...operands: Algebra.Operation[]): Promise<Algebra.Operation> {
    return <Algebra.Operation> (await actor.run({ operation: AF.createUnion(operands), context })).operation;
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should merge constructs over the same records, with variables per term and a group per construct', async() => {
    const merged = await mergeUnion(
      createConstruct(named),
      createConstruct({
        references: { c: 'id' },
        binds: { s: toIri('c') },
        quad: [ v('s'), ex('type'), ex('Person') ],
      }),
      // The subject is another term over the same reference
      createConstruct({
        references: { b: 'label', c: 'id', d: 'language' },
        binds: {
          a: mappingCall(FUNCTION_MAPPING_TO_LANGSTR, v('d'), v('b')),
          t: mappingCall(FUNCTION_MAPPING_TO_IRI, 'x', v('c')),
        },
        quad: [ v('t'), ex('label'), v('a') ],
      }),
    );
    expect(toSparqlWithMappingSources(merged)).toBe(`CONSTRUCT {
  ?s <ex:name> ?b .
  ?s <ex:type> <ex:Person> .
  ?t <ex:label> ?a0 .
}
WHERE {
  SOURCE <ex:CSV> "people.csv" {
    ?b "name" .
    ?a "id" .
    ?b0 "label" .
    ?d "language" .
    ?c "id" .
    GROUP ?b ?a .
    GROUP ?a .
    GROUP ?b0 ?d ?c .
  }
  BIND( <internal://mapping/to-iri> ( ?a ) AS ?s )
  BIND( <internal://mapping/to-langstr> ( ?d , ?b0 ) AS ?a0 )
  BIND( <internal://mapping/to-iri> ( "x"^^xsd:string , ?c ) AS ?t )
}`);
  });

  it('should merge a construct that reads the position of a record with one that does not', async() => {
    const ofRecord = (record: string): Algebra.Construct => createConstruct({
      ...named,
      binds: { s: toIri('a'), o: mappingCall(FUNCTION_INTERNAL_BLANK_NODE, v(record)) },
      references: { a: 'id' },
      quad: [ v('s'), ex('address'), v('o') ],
      recordVariable: v(record),
    });
    expect(toSparqlWithMappingSources(await mergeUnion(createConstruct(named), ofRecord('r'), ofRecord('q'))))
      .toBe(`CONSTRUCT {
  ?s <ex:name> ?b .
  ?s <ex:address> ?o .
  ?s <ex:address> ?o .
}
WHERE {
  SOURCE <ex:CSV> "people.csv" {
    ?b "name" .
    ?a "id" .
    GROUP ?b ?a .
    GROUP ?a .
    GROUP ?a .
    RECORD ?r .
  }
  BIND( <internal://mapping/to-iri> ( ?a ) AS ?s )
  BIND( <internal://blank> ( ?r ) AS ?o )
}`);
  });

  it('should read through copies, and keep the variables of terms over the same reference apart', async() => {
    const copying = createConstruct({
      references: { a: 'id' },
      binds: {
        b: AF.createTermExpression(v('a')),
        s: toIri('b'),
        o: mappingCall(FUNCTION_MAPPING_TO_IRI, 'x', v('b')),
      },
      quad: [ v('s'), v('b'), v('o') ],
    });
    await expect(mergeUnion(createConstruct(named), copying)).resolves.toMatchObject({
      template: [{}, { subject: v('s'), predicate: v('a1'), object: v('o') }],
    });
  });

  it('should merge at most 250 constructs into one, as each nests its binds', async() => {
    const merged = await mergeUnion(...Array.from({ length: 501 }, () => createConstruct(named)));
    expect((<Algebra.Union> merged).input.map(operand => (<Algebra.Construct> operand).template.length))
      .toEqual([ 250, 250, 1 ]);
  });

  it('should keep the other operands of a union in place', async() => {
    const other = createConstruct({ ...named, sourceUrl: 'pets.csv' });
    await expect(mergeUnion(AF.createNop(), createConstruct(named), other, createConstruct(named))).resolves
      .toMatchObject({ input: [ AF.createNop(), { template: [{}, {}]}, other ]});
  });

  const withBinds = (binds: IConstructParts['binds']): Algebra.Construct => createConstruct({ ...named, binds });
  const withObject = (object: RDF.Quad_Object): Algebra.Construct =>
    createConstruct({ ...named, quad: [ v('s'), ex('name'), object ]});
  it.each<[string, Algebra.Operation]>([
    [ 'an operation that is no construct', AF.createNop() ],
    [ 'a construct over another operation', AF.createConstruct(AF.createNop(), []) ],
    [ 'a construct over a SOURCE with groups', <Algebra.Operation> mapMappingSources(
      createConstruct(named),
      source => <Algebra.Operation> <unknown> { ...source, referenceGroups: [[ v('a') ]]},
    ) ],
    [ 'references that can have several values', createConstruct({ ...named, isSingleValued: false }) ],
    [ 'a blank node in a template', withObject(DF.blankNode('b')) ],
    [ 'a variable in a template that nothing binds', withObject(v('unbound')) ],
    [ 'a quad that does not read every reference', withObject(v('a')) ],
    [ 'a bind that reads another bind', withBinds({ x: toIri('a'), s: toIri('x') }) ],
    [ 'a bind that reads nothing', withBinds({ s: toIri('a'), x: mappingCall(FUNCTION_MAPPING_TO_IRI, 'x') }) ],
    [ 'a bind that may give a term without a value', withBinds({
      s: toIri('a'),
      x: AF.createOperatorExpression('coalesce', [ AF.createTermExpression(v('b')) ]),
    }) ],
    [ 'an unstable bind', withBinds({
      s: mappingCall(FUNCTION_MAPPING_TO_IRI, v('a'), AF.createOperatorExpression('struuid', [])),
    }) ],
  ])('should not merge %s', async(_, operand) => {
    const mergeable = createConstruct(named);
    await expect(mergeUnion(mergeable, operand)).resolves.toEqual(AF.createUnion([ mergeable, operand ]));
  });
});
