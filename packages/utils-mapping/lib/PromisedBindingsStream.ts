import type { Bindings, BindingsStream, MetadataBindings } from '@comunica/types';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { TransformIterator } from 'asynciterator';

/**
 * The bindings of an operation, with their metadata.
 */
export interface IBindingsStreamWithMetadata {
  bindingsStream: BindingsStream;
  metadata: MetadataBindings;
}

/**
 * The stream of bindings that are still being prepared, such as while their data is fetched,
 * as a query source must return its bindings at once, with metadata that is asked for before they are read.
 * It reads the prepared bindings itself, as the `wrap` of asynciterator stalls once its source skips records.
 */
export class PromisedBindingsStream extends TransformIterator<Bindings> {
  private readonly preparedBindingsStream: Promise<BindingsStream>;

  /**
   * @param preparedOutput The promise of the bindings and their metadata.
   * @param variables The variables of the bindings, which are their metadata if the promise rejects.
   */
  public constructor(preparedOutput: Promise<IBindingsStreamWithMetadata>, variables: RDF.Variable[]) {
    const preparedBindingsStream = preparedOutput.then(({ bindingsStream }) => bindingsStream);
    super(preparedBindingsStream, { autoStart: false });
    this.preparedBindingsStream = preparedBindingsStream;
    // Bindings that can not be prepared only fail once they are read, as nothing listens for their errors before
    preparedBindingsStream.catch(() => {});

    preparedOutput.then(({ metadata }) => this.setProperty('metadata', metadata), () => this.setProperty('metadata', {
      state: new MetadataValidationState(),
      cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
      variables: variables.map(variable => ({ variable, canBeUndef: true })),
    }));
  }

  /**
   * Close the prepared bindings too, as the base class only closes them once they are read.
   * @param destroy Whether the stream is destroyed rather than ended.
   */
  protected override _end(destroy: boolean): void {
    super._end(destroy);
    this.preparedBindingsStream.then(bindingsStream => bindingsStream.destroy(), () => {});
  }
}
