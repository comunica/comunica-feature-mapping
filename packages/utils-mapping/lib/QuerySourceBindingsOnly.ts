import type {
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
  IQuerySource,
  QuerySourceReference,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';

/**
 * A query source that only evaluates operations into bindings, and rejects construct, ask and update operations.
 */
export abstract class QuerySourceBindingsOnly implements IQuerySource {
  public abstract readonly referenceValue: QuerySourceReference;

  public abstract getFilterFactor(context: IActionContext): Promise<number>;

  public abstract getSelectorShape(context: IActionContext): Promise<FragmentSelectorShape>;

  public abstract queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream;

  public abstract toString(): string;

  public queryQuads(): AsyncIterator<RDF.Quad> {
    throw new Error(`${this.toString()} does not support construct operations`);
  }

  public queryBoolean(): Promise<boolean> {
    throw new Error(`${this.toString()} does not support ask operations`);
  }

  public queryVoid(): Promise<void> {
    throw new Error(`${this.toString()} does not support update operations`);
  }
}
