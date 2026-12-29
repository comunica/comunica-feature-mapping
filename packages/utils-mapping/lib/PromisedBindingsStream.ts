import type { Bindings, BindingsStream, MetadataBindings } from '@comunica/types';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { TransformIterator, wrap } from 'asynciterator';

/**
 * The bindings of an operation, with their metadata.
 */
export interface IBindingsStreamWithMetadata {
  bindingsStream: BindingsStream;
  metadata: MetadataBindings;
}

/**
 * Create the stream of bindings that are still being prepared, such as while their data is fetched.
 * A query source must return its bindings at once, with metadata that is asked for before they are read.
 * @param output The promise of the bindings and their metadata.
 * @param variables The variables of the bindings, which are their metadata if the promise rejects.
 * @return A stream with the metadata as property, which closes the prepared bindings if it is closed before them.
 */
export function wrapPromisedBindingsStream(
  output: Promise<IBindingsStreamWithMetadata>,
  variables: RDF.Variable[],
): BindingsStream {
  const bindingsStream: BindingsStream = wrap(output.then(
    prepared => prepared.bindingsStream,
    // Bindings that can not be prepared only fail once they are read, as nothing listens for their errors before
    (error: Error) => {
      const failedBindings = new TransformIterator<Bindings>(
        // Comunica already reads the bindings of an update while it plans it, and only listens for errors right after
        () => new Promise((_, reject) => setTimeout(() => reject(error), 0)),
        { autoStart: false },
      );
      // The stream passes the error on, unless it was closed in the meantime
      failedBindings.on('error', () => {});
      return failedBindings;
    },
  ), { autoStart: false });

  // The metadata is asked for before the bindings are read
  const setMetadata = (metadata: MetadataBindings): void => bindingsStream.setProperty('metadata', metadata);
  output.then(({ metadata }) => setMetadata(metadata), () => setMetadata({
    state: new MetadataValidationState(),
    cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
    variables: variables.map(variable => ({ variable, canBeUndef: true })),
  }));
  return bindingsStream;
}
