import { QuerySourceSkolemized } from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import { ActionContext } from '@comunica/core';
import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IQuerySource,
  IQuerySourceWrapper,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils, AlgebraFactory } from '@comunica/utils-algebra';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_TO_IRI,
  getQuerySourceView,
  isQuerySourceView,
  KeysQueryParseMapping,
  mapOperationVariables,
  MappingAlgebraFactory,
  QuerySourceBindingsOnly,
  TypesMapping,
} from '../lib';
import type { IQuerySourceView, MappingSource } from '../lib';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();

/**
 * Create a query source that is only described by its URL.
 * @param referenceValue The URL of the source.
 * @return The source.
 */
function createQuerySource(referenceValue: string): IQuerySource {
  const querySource: Pick<IQuerySource, 'referenceValue'> = { referenceValue };
  return <IQuerySource> querySource;
}

describe('utils-mapping', () => {
  describe('MappingAlgebraFactory', () => {
    const logicalSource: IQuerySourceWrapper = { source: createQuerySource('data.csv') };

    it('should create a mapping source that is assigned to its logical source', () => {
      const references = [{ variable: DF.variable('v'), reference: 'r' }];
      const source = RAF.createMappingSource(logicalSource, references, '$.items[*]');
      expect(source).toMatchObject({ type: TypesMapping.MAPPING_SOURCE, iterator: '$.items[*]', references });
      expect(getOperationSource(source)).toBe(logicalSource);
    });

    it('should create a mapping source without an iterator', () => {
      const source = RAF.createMappingSource(logicalSource, []);
      expect(source.iterator).toBeUndefined();
      expect(source.references).toEqual([]);
    });

    it('should be copied by the algebra transformer of Comunica without breaking its terms or metadata', () => {
      const AF = new AlgebraFactory(DF);
      const variable = DF.variable('v');
      const source = RAF.createMappingSource(logicalSource, [{ variable, reference: 'r' }]);

      const copy = <Algebra.Join> algebraUtils.mapOperation(AF.createJoin([ source, source ]), {});
      const sourceCopy = <MappingSource> copy.input[0];
      expect(sourceCopy).not.toBe(source);
      expect(sourceCopy.type).toBe(TypesMapping.MAPPING_SOURCE);
      expect(sourceCopy.references[0].reference).toBe('r');
      expect(sourceCopy.references[0].variable.equals(variable)).toBe(true);
      expect(getOperationSource(sourceCopy)).toBe(logicalSource);
    });

    it('should filter on the conjunction of conditions, and not filter without conditions', () => {
      const AF = new AlgebraFactory(DF);
      const input = AF.createNop();
      const [ first, second ] = [ 'a', 'b' ].map(name => AF.createTermExpression(DF.variable(name)));
      expect(RAF.createConjunctiveFilter(input, [])).toBe(input);
      expect(RAF.createConjunctiveFilter(input, [ first ])).toEqual(AF.createFilter(input, first));
      expect(RAF.createConjunctiveFilter(input, [ first, second ]))
        .toEqual(AF.createFilter(input, AF.createOperatorExpression('&&', [ first, second ])));
    });
  });

  describe('QuerySourceBindingsOnly', () => {
    /**
     * A source that only has the members that a subclass must implement.
     */
    class QuerySourceBindings extends QuerySourceBindingsOnly {
      public readonly referenceValue = 'data.csv';

      public async getFilterFactor(): Promise<number> {
        return 0;
      }

      public async getSelectorShape(): Promise<FragmentSelectorShape> {
        return { type: 'disjunction', children: []};
      }

      public queryBindings(): BindingsStream {
        return new ArrayIterator<Bindings>([], { autoStart: false });
      }

      public toString(): string {
        return 'QuerySourceBindings';
      }
    }

    it('should reject construct, ask and update operations', () => {
      const source = new QuerySourceBindings();
      expect(() => source.queryQuads()).toThrow('QuerySourceBindings does not support construct operations');
      expect(() => source.queryBoolean()).toThrow('QuerySourceBindings does not support ask operations');
      expect(() => source.queryVoid()).toThrow('QuerySourceBindings does not support update operations');
    });
  });

  describe('isQuerySourceView', () => {
    it('should only accept the query sources that unfold patterns', () => {
      const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern: jest.fn() };
      const notAView: Pick<IQuerySource, 'referenceValue'> & { unfoldPattern: boolean } =
        { referenceValue: 'data.csv', unfoldPattern: true };
      expect(isQuerySourceView(<IQuerySourceView> view)).toBe(true);
      expect(isQuerySourceView(createQuerySource('data.csv'))).toBe(false);
      expect(isQuerySourceView(<IQuerySource> <Pick<IQuerySource, 'referenceValue'>> notAView)).toBe(false);
    });
  });

  describe('getQuerySourceView', () => {
    it('should give the view that a query source is, also if its blank nodes are skolemized', () => {
      const view: Pick<IQuerySourceView, 'unfoldPattern'> = { unfoldPattern: jest.fn() };
      const viewSource = <IQuerySourceView> view;
      expect(getQuerySourceView(viewSource)).toBe(viewSource);
      expect(getQuerySourceView(new QuerySourceSkolemized(viewSource, '0'))).toBe(viewSource);
      expect(getQuerySourceView(createQuerySource('data.csv'))).toBeUndefined();
      expect(getQuerySourceView(new QuerySourceSkolemized(createQuerySource('data.csv'), '0'))).toBeUndefined();
      expect(getQuerySourceView(undefined)).toBeUndefined();
    });
  });

  describe('mapOperationVariables', () => {
    it('should replace the variables of a copy, which shares the metadata and the other terms', () => {
      const logicalSource: IQuerySourceWrapper = { source: createQuerySource('data.csv') };
      const AF = new AlgebraFactory(DF);
      const iri = DF.namedNode('ex:iri');
      const operation = AF.createExtend(
        AF.createJoin([
          RAF.createMappingSource(logicalSource, [{ variable: DF.variable('a'), reference: 'r' }]),
          AF.createPattern(DF.variable('a'), iri, DF.quad(DF.variable('c'), iri, iri)),
        ]),
        DF.variable('b'),
        AF.createOperatorExpression('concat', [ DF.variable('a'), iri ].map(term => AF.createTermExpression(term))),
      );

      // Metadata is not traversed, so a variable in it keeps its name
      const metadataSource: Pick<IQuerySource, 'referenceValue'> & { variable: RDF.Variable } =
        { referenceValue: 'metadata', variable: DF.variable('a') };
      const source = <IQuerySource> <Pick<IQuerySource, 'referenceValue'>> metadataSource;
      const copy = mapOperationVariables(
        assignOperationSource(operation, { source }),
        variable => DF.variable(`${variable.value}2`),
      );
      expect(getOperationSource(copy)?.source).toEqual(metadataSource);
      expect(copy).toMatchObject({
        variable: DF.variable('b2'),
        input: { input: [
          { iterator: undefined, references: [{ variable: DF.variable('a2'), reference: 'r' }]},
          { type: 'pattern', subject: DF.variable('a2'), object: { subject: DF.variable('c2') }},
        ]},
        expression: { args: [{ term: DF.variable('a2') }, { term: iri }]},
      });
      const [ sourceCopy, patternCopy ] = (<Algebra.Join> copy.input).input;
      expect((<Algebra.TermExpression> (<Algebra.OperatorExpression> copy.expression).args[1]).term).toBe(iri);
      const expectedPattern = AF.createPattern(DF.variable('a2'), iri, DF.quad(DF.variable('c2'), iri, iri));
      expect((<Algebra.Pattern> patternCopy).equals(expectedPattern)).toBe(true);
      expect(getOperationSource(sourceCopy)).toBe(logicalSource);
      expect(operation.variable).toEqual(DF.variable('b'));
    });
  });

  describe('KeysQueryParseMapping', () => {
    it('should define the mapping directory key', () => {
      const context = new ActionContext({ [KeysQueryParseMapping.mappingDirectory.name]: 'file:///mappings/' });
      expect(context.get(KeysQueryParseMapping.mappingDirectory)).toBe('file:///mappings/');
      expect(KeysQueryParseMapping.mappingDirectory.name).toBe('@comunica/actor-query-parse-rml:mappingDirectory');
    });
  });

  describe('function names', () => {
    it('should be unique internal IRIs', () => {
      const names = [ FUNCTION_INTERNAL_BLANK_NODE, FUNCTION_MAPPING_TO_IRI ];
      expect(new Set(names).size).toBe(2);
      expect(names.every(name => name.startsWith('internal://'))).toBe(true);
    });
  });
});
