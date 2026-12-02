import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type {
  BindingsStream,
  ComunicaDataFactory,
  FragmentSelectorShape,
  IActionContext,
  MetadataBindings,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { createUnusedVariableFactory } from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import { getSafeBindings } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { TransformIterator } from 'asynciterator';
import { unfoldPattern } from './unfoldPattern';

/**
 * A view over the logical sources of an RML mapping, with the quads that the mapping generates.
 */
export class QuerySourceRml implements IQuerySourceView {
  private readonly algebraFactory: AlgebraFactory;
  private readonly selectorShape: FragmentSelectorShape;

  /**
   * @param referenceValue The URL or path of the mapping.
   * @param viewDefinitions The construct operations that generate the quads of the mapping.
   * @param dataFactory The factory to create terms with.
   * @param mediatorQueryOperation The mediator to evaluate the quad patterns that are not unfolded while optimizing.
   */
  public constructor(
    public readonly referenceValue: string,
    private readonly viewDefinitions: Algebra.Construct[],
    private readonly dataFactory: ComunicaDataFactory,
    private readonly mediatorQueryOperation: MediatorQueryOperation,
  ) {
    this.algebraFactory = new AlgebraFactory(dataFactory);
    const variables = [ 's', 'p', 'o', 'g' ].map(name => dataFactory.variable(name));
    this.selectorShape = {
      type: 'operation',
      operation: {
        operationType: 'pattern',
        pattern: this.algebraFactory.createPattern(variables[0], variables[1], variables[2], variables[3]),
      },
      variablesOptional: variables,
    };
  }

  public async getFilterFactor(): Promise<number> {
    return 1;
  }

  public async getSelectorShape(): Promise<FragmentSelectorShape> {
    return this.selectorShape;
  }

  public unfoldPattern(pattern: Algebra.Pattern, createVariable: () => RDF.Variable): Algebra.Operation {
    return unfoldPattern(pattern, this.viewDefinitions, createVariable, this.algebraFactory);
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const pattern = <Algebra.Pattern> operation;
    const output = this.mediatorQueryOperation.mediate({
      operation: this.unfoldPattern(pattern, createUnusedVariableFactory(pattern, this.dataFactory)),
      context,
    }).then(getSafeBindings);
    const bindingsStream: BindingsStream = new TransformIterator(
      async() => (await output).bindingsStream,
      { autoStart: false },
    );

    // An operation that can not be evaluated fails the bindings, which are still read after their metadata
    const setMetadata = (metadata: MetadataBindings): void => bindingsStream.setProperty('metadata', metadata);
    output.then(({ metadata }) => metadata()).then(setMetadata, () => setMetadata({
      state: new MetadataValidationState(),
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: [],
    }));
    return bindingsStream;
  }

  public queryQuads(): AsyncIterator<RDF.Quad> {
    throw new Error(`${this.toString()} does not support construct operations`);
  }

  public queryBoolean(): Promise<boolean> {
    throw new Error(`${this.toString()} does not support ask operations`);
  }

  public queryVoid(): Promise<void> {
    throw new Error(`${this.toString()} does not support update operations`);
  }

  public toString(): string {
    return `QuerySourceRml(${this.referenceValue})`;
  }
}
