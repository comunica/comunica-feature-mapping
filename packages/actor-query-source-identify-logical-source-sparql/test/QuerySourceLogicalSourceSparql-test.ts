import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type {
  FragmentSelectorShape,
  IActionContext,
  IQueryOperationResult,
  IQuerySource,
  IQuerySourceWrapper,
  MetadataBindings,
} from '@comunica/types';
import { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { MappingSource, MappingSourceReference } from '@comunica/utils-mapping';
import { MAPPING_SOURCE_SELECTOR_SHAPE, MappingAlgebraFactory, RmlAlgebra } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { QuerySourceLogicalSourceSparql } from '../lib/QuerySourceLogicalSourceSparql';
import {
  REFERENCE_FORMULATION_SPARQL_RESULTS_CSV,
  REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
} from '../lib/SparqlResultsReferences';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);
// The selector shape of a source that only answers patterns, such as a document
const PATTERN_SHAPE: FragmentSelectorShape =
  { type: 'operation', operation: { operationType: 'type', type: Algebra.Types.PATTERN }};

/**
 * Create the expression of an operator.
 * @param operator The operator.
 * @param args The arguments, of which terms become term expressions.
 * @return The expression.
 */
function call(operator: string, ...args: (Algebra.Expression | RDF.Term)[]): Algebra.Expression {
  return AF.createOperatorExpression(operator, args.map(arg => 'termType' in arg ? AF.createTermExpression(arg) : arg));
}

describe('QuerySourceLogicalSourceSparql', () => {
  const [ person, age, a0, a1 ] = [ 'person', 'age', 'a0', 'a1' ].map(name => DF.variable(name));
  const pattern = AF.createPattern(person, DF.namedNode('ex:age'), age);
  const query = AF.createProject(pattern, [ person, age ]);
  const context: IActionContext = new ActionContext();
  let selectorShape: FragmentSelectorShape;
  let querySource: IQuerySourceWrapper;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResult>>;
  let source: QuerySourceLogicalSourceSparql;

  /**
   * Create a SOURCE operation over the logical source.
   * @param references The references, with the variables to bind their values to.
   * @return The operation.
   */
  function createMappingSource(references: MappingSourceReference[]): MappingSource {
    return RAF.createMappingSource({
      sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
      sourceUrl: 'people.ttl',
      referenceFormulation: REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
    }, references);
  }

  /**
   * Create a logical source over the query.
   * @param referenceFormulation The results format.
   * @param iteratorQuery The query of the iterator.
   * @return The logical source.
   */
  function createSource(
    referenceFormulation = REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
    iteratorQuery: Algebra.Operation = query,
  ): QuerySourceLogicalSourceSparql {
    const mediatorQueryOperation: Pick<MediatorQueryOperation, 'mediate'> = { mediate: mediateQueryOperation };
    return new QuerySourceLogicalSourceSparql(
      'people.ttl',
      referenceFormulation,
      iteratorQuery,
      querySource,
      DF,
      <MediatorQueryOperation> mediatorQueryOperation,
    );
  }

  beforeEach(() => {
    selectorShape = PATTERN_SHAPE;
    querySource = { source: <IQuerySource> <unknown> {
      referenceValue: 'people.ttl',
      getSelectorShape: async() => selectorShape,
    }};
    mediateQueryOperation = jest.fn(async(): Promise<IQueryOperationResult> => <IQueryOperationResult> <unknown> {
      type: 'bindings',
      bindingsStream: new ArrayIterator([ BF.bindings([[ a0, DF.literal('ex:alice') ]]) ], { autoStart: false }),
      metadata: async(): Promise<MetadataBindings> => <MetadataBindings> <unknown> { variables: [ a0 ]},
    });
    source = createSource();
  });

  it('should only evaluate SOURCE operations', async() => {
    await expect(source.getSelectorShape()).resolves.toBe(MAPPING_SOURCE_SELECTOR_SHAPE);
    await expect(source.getFilterFactor()).resolves.toBe(0);
    expect(source.toString()).toBe('QuerySourceLogicalSourceSparql(people.ttl)');
  });

  describe('unfoldMappingSource', () => {
    it('should bind the values of the references in the solutions that have one for each', async() => {
      // Two maps with the same reference each take its value
      const unfolded = await source.unfoldMappingSource(createMappingSource([
        { variable: a0, reference: 'person.value' },
        { variable: a1, reference: 'person.value' },
      ]), context);
      const hasValue = call('||', call('isiri', person), call('isliteral', person));
      // A source that only answers patterns gets them, and the rest is evaluated here
      const assignedQuery = AF.createProject(assignOperationSource(pattern, querySource), [ person, age ]);
      expect(unfolded).toEqual(AF.createProject(
        AF.createExtend(
          AF.createExtend(AF.createFilter(assignedQuery, hasValue), a0, call('str', person)),
          a1,
          call('str', person),
        ),
        [ a0, a1 ],
      ));
    });

    it('should select the fields of the terms of SPARQL JSON results', async() => {
      const unfolded = <Algebra.Project> await source.unfoldMappingSource(createMappingSource([
        { variable: DF.variable('type'), reference: 'age.type' },
        { variable: DF.variable('datatype'), reference: 'age.datatype' },
        { variable: DF.variable('language'), reference: 'age.xml:lang' },
      ]), context);
      const language = <Algebra.Extend> unfolded.input;
      const datatype = <Algebra.Extend> language.input;
      const type = <Algebra.Extend> datatype.input;
      expect(type.expression).toEqual(call('if', call('isiri', age), DF.literal('uri'), call(
        'if',
        call('isblank', age),
        DF.literal('bnode'),
        call('if', call('isliteral', age), DF.literal('literal'), DF.literal('triple')),
      )));
      expect(datatype.expression).toEqual(call('str', call('datatype', age)));
      expect(language.expression).toEqual(call('lang', age));
      expect((<Algebra.Filter> type.input).expression).toEqual(call(
        '&&',
        call('&&', call('bound', age), call(
          '&&',
          call('=', call('lang', age), DF.literal('')),
          call('!=', call('datatype', age), DF.namedNode('http://www.w3.org/2001/XMLSchema#string')),
        )),
        call('!=', call('lang', age), DF.literal('')),
      ));
    });

    it('should select the variables of SPARQL CSV results', async() => {
      source = createSource(REFERENCE_FORMULATION_SPARQL_RESULTS_CSV);
      const unfolded = <Algebra.Project> await source
        .unfoldMappingSource(createMappingSource([{ variable: a0, reference: 'age' }]), context);
      expect((<Algebra.Extend> unfolded.input).expression).toEqual(call('str', age));
    });

    it('should rename the variables of the query that the SOURCE operation binds', async() => {
      // The query has ?person and ?person_, so its ?person becomes ?person__
      const renamedPerson = DF.variable('person__');
      source = createSource(REFERENCE_FORMULATION_SPARQL_RESULTS_JSON, AF.createProject(
        AF.createPattern(person, DF.namedNode('ex:knows'), DF.variable('person_')),
        [ person, DF.variable('person_') ],
      ));
      const unfolded = <Algebra.Project> await source
        .unfoldMappingSource(createMappingSource([{ variable: person, reference: 'person.value' }]), context);
      const extend = <Algebra.Extend> unfolded.input;
      expect(extend.variable).toEqual(person);
      expect(extend.expression).toEqual(call('str', renamedPerson));
      expect((<Algebra.Project> (<Algebra.Filter> extend.input).input).variables)
        .toEqual([ renamedPerson, DF.variable('person_') ]);
    });

    it.each([
      [ REFERENCE_FORMULATION_SPARQL_RESULTS_CSV, 'name', `The SPARQL query has no variable 'name', only [person, age]` ],
      ...[ 'age', 'name.value', 'age.label' ].map(reference => [
        REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
        reference,
        `The reference '${reference}' is not a field of a variable in SPARQL JSON results, such as name.value, of the ` +
        'variables [person, age]',
      ]),
    ])('should reject a reference of %s that selects no value: %s', async(referenceFormulation, reference, message) => {
      source = createSource(referenceFormulation);
      await expect(source.unfoldMappingSource(createMappingSource([{ variable: a0, reference }]), context))
        .rejects.toThrow(message);
    });

    it('should reject the position of a record, which a solution does not have', async() => {
      const mappingSource = RAF.createMappingSource({
        sourceType: RmlAlgebra.SourceTypes.DOCUMENT,
        sourceUrl: 'people.ttl',
        referenceFormulation: REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
      }, [], DF.variable('record'));
      await expect(source.unfoldMappingSource(mappingSource, context)).rejects.toThrow('A blank node map ' +
        'without expression needs the position of each record, which the solutions of the SPARQL query of people.ttl ' +
        'do not have');
    });
  });

  it('should give the whole unfolded operation to a source that accepts it, as well as its patterns', async() => {
    selectorShape = { type: 'operation', operation: { operationType: 'wildcard' }};
    const unfolded = <Algebra.Project> await source
      .unfoldMappingSource(createMappingSource([{ variable: a0, reference: 'person.value' }]), context);
    expect(getOperationSource(unfolded)).toBe(querySource);
    // An optimization that rebuilds the operation without its source keeps that of its patterns
    const unfoldedQuery = <Algebra.Project> (<Algebra.Filter> (<Algebra.Extend> unfolded.input).input).input;
    expect(getOperationSource(unfoldedQuery)).toBeUndefined();
    expect(getOperationSource(unfoldedQuery.input)).toBe(querySource);
  });

  it('should only give a query with an extension function to a source if the context pushes those down', async() => {
    selectorShape = { type: 'operation', operation: { operationType: 'wildcard' }};
    source = createSource(REFERENCE_FORMULATION_SPARQL_RESULTS_JSON, AF.createProject(
      AF.createFilter(pattern, AF.createNamedExpression(DF.namedNode('ex:function'), [])),
      [ person, age ],
    ));
    const mappingSource = createMappingSource([{ variable: a0, reference: 'person.value' }]);
    expect(getOperationSource(await source.unfoldMappingSource(mappingSource, context))).toBeUndefined();
    const pushdownContext = context.set(KeysInitQuery.extensionFunctionsAlwaysPushdown, true);
    expect(getOperationSource(await source.unfoldMappingSource(mappingSource, pushdownContext))).toBe(querySource);
  });

  describe('queryBindings', () => {
    const mappingSource = createMappingSource([{ variable: a0, reference: 'person.value' }]);

    it('should evaluate the unfolded operation', async() => {
      const bindingsStream = source.queryBindings(mappingSource, context);
      await expect(bindingsStream.toArray()).resolves.toEqual([ BF.bindings([[ a0, DF.literal('ex:alice') ]]) ]);
      expect(mediateQueryOperation).toHaveBeenCalledWith({
        operation: await source.unfoldMappingSource(mappingSource, context),
        context,
      });
    });

    it('should give the error of the unfolding in the bindings', async() => {
      const bindingsStream = source.queryBindings(createMappingSource([{ variable: a0, reference: 'name' }]), context);
      await expect(bindingsStream.toArray()).rejects.toThrow('is not a field of a variable in SPARQL JSON results');
    });
  });
});
