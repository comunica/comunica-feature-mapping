import { statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IActionDereference, IActorDereferenceOutput, MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { Bindings, IActionContext, IPhysicalQueryPlanNode, QueryResultCardinality } from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { ExpressionError } from '@comunica/utils-expression-evaluator';
import { getMockMediatorMergeBindingsContext } from '@comunica/utils-jest';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  conjunctionOf,
  FUNCTION_MAPPING_TO_IRI,
  MappingAlgebraFactory,
  stringValueCondition,
} from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';
import { doesShapeAcceptOperation } from '@comunica/utils-query-operation';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import type { ILogicalSourceRecords, MappingReferencedValues } from '../lib/QuerySourceLogicalSource';
import { QuerySourceLogicalSource } from '../lib/QuerySourceLogicalSource';

const DF = new DataFactory();
const RAF = new MappingAlgebraFactory();
const BF = new BindingsFactory(DF);

/**
 * A logical source of which the records are given.
 */
class QuerySourceLogicalSourceRecords extends QuerySourceLogicalSource {
  public records!: ILogicalSourceRecords;

  public async readRecords(): Promise<ILogicalSourceRecords> {
    return this.records;
  }
}

describe('QuerySourceLogicalSource', () => {
  const logicalSource = { sourceUrl: 'data.csv', referenceFormulation: 'ex:CSV' };
  let source: QuerySourceLogicalSourceRecords;
  let context: IActionContext;
  let data: Readable;
  let mediateDereference: jest.Mock<Promise<IActorDereferenceOutput>, [IActionDereference]>;
  let mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;

  beforeEach(() => {
    data = Readable.from([]);
    mediateDereference = jest.fn<Promise<IActorDereferenceOutput>, [IActionDereference]>(async() =>
      ({ data, url: 'http://example.org/data.csv', exists: true, requestTime: 0, status: 200 }));
    const mediatorDereference: Pick<MediatorDereference, 'mediate'> = { mediate: mediateDereference };
    mediatorExpressionEvaluatorFactory = <MediatorExpressionEvaluatorFactory> <unknown> { mediate: jest.fn() };
    source = new QuerySourceLogicalSourceRecords('data.csv', {
      mediatorDereference: <MediatorDereference> mediatorDereference,
      mediatorMergeBindingsContext: getMockMediatorMergeBindingsContext(),
      mediatorExpressionEvaluatorFactory,
    });
    source.records = {
      referencedValues: new ArrayIterator<MappingReferencedValues>([
        { id: [ DF.literal('1') ], tag: [ DF.literal('a'), DF.literal('b') ]},
        { id: [ DF.literal('2') ]},
        { id: [ DF.literal('3') ], tag: []},
      ], { autoStart: false }),
    };
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should describe itself', async() => {
    expect(source.referenceValue).toBe('data.csv');
    expect(source.toString()).toBe('QuerySourceLogicalSource(data.csv)');
    await expect(source.getFilterFactor()).resolves.toBe(0);
  });

  it('should bind every combination of the referenced values of each record that has them all', async() => {
    const operation = RAF.createMappingSource({ ...logicalSource, iterator: 'rows' }, [
      { variable: DF.variable('id'), reference: 'id' },
      { variable: DF.variable('sameId'), reference: 'id' },
      { variable: DF.variable('tag'), reference: 'tag' },
    ]);
    const readRecords = jest.spyOn(source, 'readRecords');
    const bindingsStream = source.queryBindings(operation, context);

    await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [
        { variable: DF.variable('id'), canBeUndef: false },
        { variable: DF.variable('sameId'), canBeUndef: false },
        { variable: DF.variable('tag'), canBeUndef: false },
      ],
    });
    expect(mediateDereference).toHaveBeenCalledWith({ url: 'data.csv', context });
    expect(readRecords)
      .toHaveBeenCalledWith({ data, dataSize: undefined, iterator: 'rows', references: [ 'id', 'tag' ], context });
    await expect(bindingsStream).toEqualBindingsStream([
      BF.bindings([
        [ DF.variable('id'), DF.literal('1') ],
        [ DF.variable('sameId'), DF.literal('1') ],
        [ DF.variable('tag'), DF.literal('a') ],
      ]),
      BF.bindings([
        [ DF.variable('id'), DF.literal('1') ],
        [ DF.variable('sameId'), DF.literal('1') ],
        [ DF.variable('tag'), DF.literal('b') ],
      ]),
    ]);
  });

  it('should show the SOURCE operation it evaluates in the physical plan, before the data is fetched', () => {
    const appendMetadata = jest.fn();
    mediateDereference.mockReturnValue(new Promise(() => {
      // The data is never fetched
    }));
    const operation = RAF.createFilter(
      RAF.createMappingSource(
        { ...logicalSource, iterator: 'rows' },
        [{ variable: DF.variable('id'), reference: 'id' }],
      ),
      stringValueCondition({ AF: RAF }, 'id', '1'),
    );
    const planNode: IPhysicalQueryPlanNode = { appendMetadata, adoptInput: jest.fn(), setOutput: jest.fn() };
    source.queryBindings(operation, context.set(KeysInitQuery.physicalQueryPlanNode, planNode));
    expect(appendMetadata).toHaveBeenCalledWith({ sourceQuery: `SELECT * WHERE {
  SOURCE <ex:CSV> "data.csv" ITERATOR "rows" {
    ?id "id" .
  }
  FILTER ( SAMETERM( STR( ?id ) , "1"^^xsd:string ) )
}` });
  });

  it('should keep the bindings that meet the conditions, of which an expression error reads as false', async() => {
    const mediate = jest.spyOn(mediatorExpressionEvaluatorFactory, 'mediate').mockResolvedValue(<any> {
      async evaluateAsEBV(bindings: Bindings): Promise<boolean> {
        if (bindings.get('tag')!.value === 'a') {
          throw new ExpressionError('no tag a');
        }
        if (bindings.get('tag')!.value === 'b') {
          return true;
        }
        throw new Error('evaluation failed');
      },
    });
    const conditions = [
      stringValueCondition({ AF: RAF }, 'tag', 'b'),
      stringValueCondition({ AF: RAF }, 'id', '1'),
      stringValueCondition({ AF: RAF }, 'tag', 'a'),
    ];
    const operation = RAF.createFilter(
      RAF.createFilter(
        RAF.createMappingSource(logicalSource, [
          { variable: DF.variable('id'), reference: 'id' },
          { variable: DF.variable('tag'), reference: 'tag' },
        ]),
        RAF.createOperatorExpression('&&', [ conditions[1], conditions[2] ]),
      ),
      conditions[0],
    );
    await expect(source.queryBindings(operation, context)).toEqualBindingsStream([
      BF.bindings([[ DF.variable('id'), DF.literal('1') ], [ DF.variable('tag'), DF.literal('b') ]]),
    ]);
    expect(mediate).toHaveBeenCalledWith({ algExpr: conjunctionOf({ AF: RAF }, conditions), context });
  });

  it('should fail the bindings on an error that is not of an expression', async() => {
    jest.spyOn(mediatorExpressionEvaluatorFactory, 'mediate').mockResolvedValue(<any> {
      evaluateAsEBV: jest.fn().mockRejectedValue(new Error('evaluation failed')),
    });
    const operation = RAF.createFilter(
      RAF.createMappingSource(logicalSource, [{ variable: DF.variable('id'), reference: 'id' }]),
      stringValueCondition({ AF: RAF }, 'id', '1'),
    );
    await expect(source.queryBindings(operation, context).toArray()).rejects.toThrow('evaluation failed');
  });

  it('should only accept filters on SOURCE operations', async() => {
    const shape = await source.getSelectorShape();
    const mappingSource = RAF.createMappingSource(logicalSource, [{ variable: DF.variable('id'), reference: 'id' }]);
    const toIri = RAF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [
      RAF.createTermExpression(DF.variable('id')),
    ]);
    const condition = stringValueCondition({ AF: RAF }, 'id', '1');
    expect(doesShapeAcceptOperation(shape, mappingSource)).toBe(true);
    const isIri = RAF.createOperatorExpression('sameterm', [ toIri, RAF.createTermExpression(DF.namedNode('ex:1')) ]);
    expect(doesShapeAcceptOperation(shape, RAF.createFilter(RAF.createFilter(mappingSource, condition), isIri)))
      .toBe(true);
    expect(doesShapeAcceptOperation(shape, RAF.createFilter(
      RAF.createExtend(mappingSource, DF.variable('iri'), toIri),
      condition,
    ))).toBe(false);
    expect(doesShapeAcceptOperation(shape, RAF.createJoin([ mappingSource, mappingSource ]))).toBe(false);
  });

  it('should push no conditions down by default', () => {
    const conditional = {
      mappingSource: <MappingSource> RAF.createMappingSource(logicalSource, []),
      conditions: [ stringValueCondition({ AF: RAF }, 'id', '1') ],
    };
    expect(source.pushDownConditions(conditional)).toBe(conditional);
  });

  it('should reject an operation other than filters on a SOURCE operation', () => {
    expect(() => QuerySourceLogicalSource.getConditionalMappingSource(RAF.createFilter(
      RAF.createNop(),
      stringValueCondition({ AF: RAF }, 'id', '1'),
    ))).toThrow('A logical source only evaluates filters on a SOURCE operation, not on nop');
  });

  it('should bind the position of each record, also counting the records without bindings', async() => {
    const operation = RAF.createMappingSource(
      logicalSource,
      [{ variable: DF.variable('tag'), reference: 'tag' }],
      DF.variable('record'),
    );
    const bindingsStream = source.queryBindings(operation, context);

    await expect(getMetadataBindings(bindingsStream)()).resolves.toMatchObject({
      variables: [
        { variable: DF.variable('tag'), canBeUndef: false },
        { variable: DF.variable('record'), canBeUndef: false },
      ],
    });
    const position = DF.literal('0', DF.namedNode('http://www.w3.org/2001/XMLSchema#integer'));
    await expect(bindingsStream).toEqualBindingsStream([
      BF.bindings([[ DF.variable('record'), position ], [ DF.variable('tag'), DF.literal('a') ]]),
      BF.bindings([[ DF.variable('record'), position ], [ DF.variable('tag'), DF.literal('b') ]]),
    ]);
  });

  it('should bind the positions of records without references', async() => {
    const operation = RAF.createMappingSource(logicalSource, [], DF.variable('record'));
    const xsdInteger = DF.namedNode('http://www.w3.org/2001/XMLSchema#integer');
    await expect(source.queryBindings(operation, context)).toEqualBindingsStream([ '0', '1', '2' ]
      .map(position => BF.bindings([[ DF.variable('record'), DF.literal(position, xsdInteger) ]])));
  });

  it('should fail the bindings after their metadata if the data can not be read', async() => {
    mediateDereference.mockRejectedValue(new Error('data.csv does not exist'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY }});
    await expect(bindingsStream.toArray()).rejects.toThrow('data.csv does not exist');
  });

  it('should close the data if its records can not be read', async() => {
    const close = jest.fn();
    data = Object.assign(Readable.from([]), { close });
    jest.spyOn(source, 'readRecords').mockRejectedValue(new Error('Invalid reference'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('Invalid reference');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('should close the data if its size can not be determined', async() => {
    const close = jest.fn();
    data = Object.assign(Readable.from([]), { close });
    const getDataSize = jest.spyOn(QuerySourceLogicalSource, 'getDataSize').mockRejectedValue(new Error('No size'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('No size');
    expect(close).toHaveBeenCalledTimes(1);
    getDataSize.mockRestore();
  });

  it('should keep the error of reading the records if closing the data fails', async() => {
    data = Object.assign(Readable.from([]), { close: jest.fn().mockRejectedValue(new Error('Can not close')) });
    jest.spyOn(source, 'readRecords').mockRejectedValue(new Error('Invalid reference'));
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(bindingsStream.toArray()).rejects.toThrow('Invalid reference');
  });

  it('should take the cardinality from the number of records', async() => {
    source.records = {
      referencedValues: new ArrayIterator<MappingReferencedValues>([], { autoStart: false }),
      recordCount: { type: 'exact', value: 12 },
    };
    const bindingsStream = source.queryBindings(RAF.createMappingSource(logicalSource, []), context);
    await expect(getMetadataBindings(bindingsStream)()).resolves
      .toMatchObject({ cardinality: { type: 'estimate', value: 12 }});
  });

  describe('getCardinality', () => {
    it.each<[QueryResultCardinality | undefined, QueryResultCardinality]>([
      [{ type: 'exact', value: 0 }, { type: 'exact', value: 0 }],
      [{ type: 'estimate', value: 0 }, { type: 'estimate', value: 1 }],
      [{ type: 'exact', value: 12 }, { type: 'estimate', value: 12 }],
      [ undefined, { type: 'estimate', value: Number.POSITIVE_INFINITY }],
    ])('should map the record count %o to the cardinality %o', (recordCount, cardinality) => {
      expect(QuerySourceLogicalSource.getCardinality(recordCount)).toEqual(cardinality);
    });
  });

  describe('getDataSize', () => {
    it('should take the content length of a response', async() => {
      const headers = new Headers({ 'content-length': '123' });
      await expect(QuerySourceLogicalSource.getDataSize('http://example.org/data.csv', headers)).resolves.toBe(123);
    });

    it('should take the size of a local file', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(__filename).href))
        .resolves.toBe(statSync(__filename).size);
    });

    it('should give no size for something that is not a regular file', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(__dirname).href)).resolves.toBeUndefined();
    });

    it('should give no size for a file of zero bytes, as virtual files report it although they give data', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(join(__dirname, 'assets/empty.csv')).href))
        .resolves.toBeUndefined();
    });

    it('should give no size for a missing file or another URL', async() => {
      await expect(QuerySourceLogicalSource.getDataSize(pathToFileURL(join(__dirname, 'missing.csv')).href))
        .resolves.toBeUndefined();
      await expect(QuerySourceLogicalSource.getDataSize('file:///missing/data.csv')).resolves.toBeUndefined();
      await expect(QuerySourceLogicalSource.getDataSize('http://example.org/data.csv', new Headers()))
        .resolves.toBeUndefined();
    });
  });
});
