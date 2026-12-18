import type { Bindings, BindingsStream, MetadataBindings } from '@comunica/types';
import { ClosableTransformIterator } from '@comunica/utils-iterator';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';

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
  // Loaded once read, so that it only fails then, as nothing listens for its errors before.
  // A wrapped promise of an iterator with an asynchronous transform would stop reading it.
  const bindingsStream: BindingsStream = new ClosableTransformIterator<Bindings>(
    async() => (await output).bindingsStream,
    {
      autoStart: false,
      // Bindings that were not read yet are no source yet
      onClose() {
        output.then(({ bindingsStream: prepared }) => prepared.destroy(), () => {
          // Bindings that could not be prepared need no closing
        });
      },
    },
  );

  // The metadata is asked for before the bindings are read
  const setMetadata = (metadata: MetadataBindings): void => bindingsStream.setProperty('metadata', metadata);
  output.then(({ metadata }) => setMetadata(metadata), () => setMetadata({
    state: new MetadataValidationState(),
    cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
    variables: variables.map(variable => ({ variable, canBeUndef: true })),
  }));
  return bindingsStream;
}
