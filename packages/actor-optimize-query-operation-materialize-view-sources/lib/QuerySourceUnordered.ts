import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
  IQuerySource,
  QuerySourceReference,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { QuerySourceBindingsOnly } from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';

/**
 * A query source that does not tell the order of its bindings.
 * The path actors of Comunica report the order of the links that they read as the order of their own bindings, which is
 * wrong for paths such as `?x ex:p? ?y`, and makes a merge join lose solutions.
 */
export class QuerySourceUnordered extends QuerySourceBindingsOnly {
  public readonly referenceValue: QuerySourceReference;

  /**
   * @param source The query source that may order its bindings.
   */
  public constructor(private readonly source: IQuerySource) {
    super();
    this.referenceValue = source.referenceValue;
  }

  public getFilterFactor(context: IActionContext): Promise<number> {
    return this.source.getFilterFactor(context);
  }

  public getSelectorShape(context: IActionContext): Promise<FragmentSelectorShape> {
    return this.source.getSelectorShape(context);
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const orderedStream = this.source.queryBindings(operation, context);
    const bindingsStream: BindingsStream = orderedStream.map(bindings => bindings);
    getMetadataBindings(orderedStream)().then(
      metadata => bindingsStream.setProperty('metadata', { ...metadata, termOrder: undefined, canSeek: undefined }),
      () => {
        // The stream emits this error too
      },
    );
    return bindingsStream;
  }

  public queryBindingsSynchronous(operation: Algebra.Operation, context: IActionContext): Bindings[] | undefined {
    return this.source.queryBindingsSynchronous?.(operation, context);
  }

  public toString(): string {
    return this.source.toString();
  }
}
