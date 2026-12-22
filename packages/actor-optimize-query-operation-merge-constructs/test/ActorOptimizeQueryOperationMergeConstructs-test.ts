import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  createTransformationContext,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  MappingAlgebraFactory,
  replantExtends,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { toSparqlWithMappingSources } from '@traqula/algebra-rml-alpha';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { mappingCall } from '../../utils-mapping/test/mappingCall';
import { ActorOptimizeQueryOperationMergeConstructs } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const MAF = new MappingAlgebraFactory(DF);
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
    ...MAF.createMappingSource(
      { sourceUrl, referenceFormulation: 'ex:CSV' },
      Object.entries(references).map(([ name, reference ]) => ({ variable: v(name), reference })),
      recordVariable,
    ),
    metadata: { referenceFacts: Object.fromEntries(Object.values(references)
      .map(reference => [ reference, { isSingleValued }])) },
  };
  const input = replantExtends(
    createTransformationContext(AF),
    <Algebra.Operation> <unknown> source,
    Object.entries(binds).map(([ name, expression ]) => ({ variable: v(name), expression })),
  );
  return AF.createConstruct(input, [ AF.createPattern(...quad) ]);
}

/**
 * The parts of a construct of a person with a reference as object, as a mapping gives it.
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

  it('should merge constructs of the same subject, with a group for the other references of each', async() => {
    const merged = await mergeUnion(
      createConstruct(named),
      createConstruct({
        references: { c: 'id' },
        binds: { s: toIri('c') },
        quad: [ v('s'), ex('type'), ex('Person') ],
      }),
      createConstruct({
        references: { b: 'label', c: 'id', d: 'language' },
        binds: { a: mappingCall(FUNCTION_MAPPING_TO_LANGSTR, v('d'), v('b')), t: toIri('c') },
        quad: [ v('t'), ex('label'), v('a') ],
      }),
    );
    expect(toSparqlWithMappingSources(merged)).toBe(`CONSTRUCT {
  ?s <ex:name> ?b .
  ?s <ex:type> <ex:Person> .
  ?s <ex:label> ?a0 .
}
WHERE {
  SOURCE <ex:CSV> "people.csv" {
    ?a "id" .
    GROUP {
      ?b "name" .
    }
    GROUP {
    }
    GROUP {
      ?b0 "label" .
      ?d "language" .
    }
  }
  BIND( <internal://mapping/to-iri> ( ?a ) AS ?s )
  BIND( <internal://mapping/to-langstr> ( ?d , ?b0 ) AS ?a0 )
}`);
  });

  it('should merge constructs of the same constant, and of the same record', async() => {
    const constant = { ...named, binds: {}, quad: <IConstructParts['quad']> [ ex('all'), ex('name'), v('b') ]};
    const ofRecord = (record: string): IConstructParts => ({
      references: { b: 'name' },
      binds: { s: mappingCall(FUNCTION_INTERNAL_BLANK_NODE, v(record)) },
      quad: named.quad,
      recordVariable: v(record),
    });
    await expect(mergeUnion(...[ constant, ofRecord('r'), constant, ofRecord('q') ].map(createConstruct)))
      .resolves.toMatchObject({ input: [
        { template: [{ subject: ex('all') }, { subject: ex('all') }]},
        { template: [{ object: v('b') }, { object: v('b0') }], input: { input: { recordVariable: v('r') }}},
      ]});
  });

  it('should merge around the operands that it keeps', async() => {
    const other = createConstruct({ ...named, sourceUrl: 'pets.csv' });
    await expect(mergeUnion(AF.createNop(), createConstruct(named), other, createConstruct(named))).resolves
      .toMatchObject({ input: [ AF.createNop(), { template: [{}, {}]}, other ]});
  });

  const namedConstruct = createConstruct(named);
  const namedSource = <MappingSource> <unknown> (<Algebra.Extend> namedConstruct.input).input;
  const withBinds = (binds: IConstructParts['binds']): Algebra.Construct => createConstruct({ ...named, binds });
  const withObject = (object: RDF.Quad_Object): Algebra.Construct =>
    createConstruct({ ...named, quad: [ v('s'), ex('name'), object ]});
  const withInput = (input: Algebra.Operation): Algebra.Construct =>
    AF.createConstruct(AF.createExtend(input, v('s'), toIri('a')), namedConstruct.template);
  const mayBeUnbound = AF.createOperatorExpression('coalesce', [ AF.createTermExpression(v('b')) ]);
  it.each<[string, Algebra.Operation]>([
    [ 'an operation that is no construct', AF.createNop() ],
    [ 'other references of the subject', createConstruct({ ...named, references: { a: 'key', b: 'name' }}) ],
    [ 'another expression of the subject', withBinds({ s: mappingCall(FUNCTION_MAPPING_TO_IRI, 'x', v('a')) }) ],
    [ 'a record variable', createConstruct({ ...named, recordVariable: v('r') }) ],
    [ 'references that can have several values', createConstruct({ ...named, isSingleValued: false }) ],
    [ 'an unstable subject', withBinds({ s: AF.createOperatorExpression('uuid', []) }) ],
    [ 'a subject that reads another bind', withBinds({ x: toIri('a'), s: toIri('x') }) ],
    [ 'a bind that does not need its own references', withBinds({ s: toIri('a'), x: toIri('a') }) ],
    [ 'a bind that may not need its own references', withBinds({ s: toIri('a'), x: mayBeUnbound }) ],
    [ 'a quad that does not need its own references', withObject(v('a')) ],
    [ 'a blank node in its template', withObject(DF.blankNode('b')) ],
    [ 'several quads', { ...namedConstruct, template: [ ...namedConstruct.template, ...namedConstruct.template ]}],
    [ 'an input other than a SOURCE', withInput(AF.createNop()) ],
    [ 'groups', withInput(<Algebra.Operation> <unknown> { ...namedSource, referenceGroups: [[]]}) ],
  ])('should not merge %s', async(_, operand) => {
    await expect(mergeUnion(namedConstruct, operand)).resolves.toEqual(AF.createUnion([ namedConstruct, operand ]));
  });
});
