import type { Bindings, BindingsStream, MetadataBindings } from '@comunica/types';
import { ClosableTransformIterator } from '@comunica/utils-iterator';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { empty } from 'asynciterator';

/**
 * The bindings of an operation, with their metadata.
 */
export interface IBindingsStreamWithMetadata {
  bindingsStream: BindingsStream;
  metadata: MetadataBindings;
}

/**
 * Create the stream of bindings that a query source is still preparing, with metadata that can be read before them.
 * It reads the prepared bindings directly: the `WrappingIterator` of asynciterator's `wrap` stays readable after
 * a stale readable event, and then misses the next one.
 * @param preparedOutput The promise of the bindings and their metadata.
 * @param variables The variables of the bindings, which are their metadata if the promise rejects.
 * @return A stream with the metadata as property, which closes the prepared bindings when it is closed.
 */
export function wrapPromisedBindingsStream(
  preparedOutput: Promise<IBindingsStreamWithMetadata>,
  variables: RDF.Variable[],
): BindingsStream {
  const bindingsStream: BindingsStream = new ClosableTransformIterator<Bindings>(async() => {
    try {
      return (await preparedOutput).bindingsStream;
    } catch (error: unknown) {
      // Bindings that can not be prepared only fail once they are read, as nothing listens for their errors before
      if (!bindingsStream.done) {
        bindingsStream.destroy(<Error> error);
      }
      return empty<Bindings>();
    }
  }, {
    autoStart: false,
    // The base class only closes the prepared bindings once it reads them
    onClose() {
      preparedOutput.then(({ bindingsStream: preparedBindingsStream }) => preparedBindingsStream.destroy(), () => {});
    },
  });

  const setMetadata = (metadata: MetadataBindings): void => bindingsStream.setProperty('metadata', metadata);
  preparedOutput.then(({ metadata }) => setMetadata(metadata), () => setMetadata({
    state: new MetadataValidationState(),
    cardinality: { type: 'estimate', value: Number.POSITIVE_INFINITY },
    variables: variables.map(variable => ({ variable, canBeUndef: true })),
  }));
  return bindingsStream;
}
