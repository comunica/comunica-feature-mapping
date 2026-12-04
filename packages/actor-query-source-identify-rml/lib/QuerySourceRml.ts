import { KeysQueryOperation } from '@comunica/context-entries';
import type {
  BindingsStream,
  ComunicaDataFactory,
  FragmentSelectorShape,
  IActionContext,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { QuerySourceBindingsOnly } from '@comunica/utils-mapping';
import { unfoldPattern } from './unfold/unfoldPattern';
import type { IViewDefinition } from './unfold/ViewDefinition';
import { createViewDefinitions } from './unfold/ViewDefinition';

/**
 * A view over the logical sources of an RML mapping, with the quads that the mapping generates.
 * It evaluates nothing itself: its quad patterns are unfolded into operations over the logical sources.
 */
export class QuerySourceRml extends QuerySourceBindingsOnly implements IQuerySourceView {
  /**
   * The quads that the mapping generates, each with the body that generates it.
   */
  public readonly viewDefinitions: IViewDefinition[];
  private readonly selectorShape: FragmentSelectorShape;

  /**
   * @param referenceValue The URL or path of the mapping.
   * @param constructs The construct operations that generate the quads of the mapping.
   * @param dataFactory The factory to create terms with.
   */
  public constructor(
    public readonly referenceValue: string,
    constructs: Algebra.Construct[],
    private readonly dataFactory: ComunicaDataFactory,
  ) {
    super();
    this.viewDefinitions = createViewDefinitions(constructs, dataFactory);

    const [ subject, predicate, object, graph ] = [ 's', 'p', 'o', 'g' ].map(name => dataFactory.variable(name));
    this.selectorShape = {
      type: 'operation',
      operation: {
        operationType: 'pattern',
        pattern: new AlgebraFactory(dataFactory).createPattern(subject, predicate, object, graph),
      },
      variablesOptional: [ subject, predicate, object, graph ],
    };
  }

  public async getFilterFactor(): Promise<number> {
    return 1;
  }

  public async getSelectorShape(): Promise<FragmentSelectorShape> {
    return this.selectorShape;
  }

  /**
   * Keep the blank nodes of the mapping from being skolemized, which is all that this method is used for.
   * @return False, as the mapping scopes its blank nodes itself, and generates the same one for the same value.
   */
  public canContainBlankNodes(): boolean {
    return false;
  }

  public unfoldPattern(pattern: Algebra.Pattern, context: IActionContext): Algebra.Operation {
    return unfoldPattern(pattern, this.viewDefinitions, this.dataFactory, {
      unionDefaultGraph: context.get(KeysQueryOperation.unionDefaultGraph),
    });
  }

  /**
   * Reject every operation, as the patterns over a view are unfolded before they reach it.
   * @throws Error always, as an engine that asks for this lacks the actors that unfold the patterns of views.
   */
  public queryBindings(): BindingsStream {
    throw new Error(`${this.toString()} is a view: its quad patterns must be unfolded, by the actors ` +
      `that optimize and evaluate the patterns of views`);
  }

  public toString(): string {
    return `QuerySourceRml(${this.referenceValue})`;
  }
}
