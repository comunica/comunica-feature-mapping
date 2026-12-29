import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
  IQueryBindingsOptions,
  IQuerySource,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import { QuerySourceBindingsOnly, wrapPromisedBindingsStream } from '@comunica/utils-mapping';
import { getMetadataBindings } from '@comunica/utils-metadata';

/**
 * A store with quads of a view, which are only loaded once the store is read for the first time.
 */
export class QuerySourceMaterializedView extends QuerySourceBindingsOnly {
  private loading: Promise<void> | undefined;
  private isLoaded = false;

  /**
   * @param referenceValue The name of the view.
   * @param store The store as a query source, which is empty until the quads are loaded.
   * @param loadStore Loads the quads into the store.
   */
  public constructor(
    public readonly referenceValue: string,
    private readonly store: IQuerySource,
    private readonly loadStore: () => Promise<void>,
  ) {
    super();
  }

  public getFilterFactor(context: IActionContext): Promise<number> {
    return this.store.getFilterFactor(context);
  }

  public getSelectorShape(context: IActionContext): Promise<FragmentSelectorShape> {
    return this.store.getSelectorShape(context);
  }

  public queryBindings(
    operation: Algebra.Operation,
    context: IActionContext,
    options?: IQueryBindingsOptions,
  ): BindingsStream {
    if (this.isLoaded) {
      return this.store.queryBindings(operation, context, options);
    }
    this.loading ??= this.loadStore().then(() => {
      this.isLoaded = true;
    });
    return wrapPromisedBindingsStream(this.loading.then(async() => {
      const bindingsStream = this.store.queryBindings(operation, context, options);
      return { bindingsStream, metadata: await getMetadataBindings(bindingsStream)() };
    }), algebraUtils.inScopeVariables(operation));
  }

  public queryBindingsSynchronous(operation: Algebra.Operation, context: IActionContext): Bindings[] | undefined {
    return this.isLoaded ? this.store.queryBindingsSynchronous?.(operation, context) : undefined;
  }

  public toString(): string {
    return `QuerySourceMaterializedView(${this.referenceValue})`;
  }
}
