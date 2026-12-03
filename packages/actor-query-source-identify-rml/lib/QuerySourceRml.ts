import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import { getVariables } from '@comunica/bus-query-source-identify';
import { KeysQueryOperation } from '@comunica/context-entries';
import type {
  BindingsStream,
  ComunicaDataFactory,
  FragmentSelectorShape,
  IActionContext,
} from '@comunica/types';
import { Algebra, AlgebraFactory, isKnownOperation } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { QuerySourceBindingsOnly, wrapPromisedBindingsStream } from '@comunica/utils-mapping';
import { getSafeBindings } from '@comunica/utils-query-operation';
import { unfoldPattern } from './unfold/unfoldPattern';
import type { IViewDefinition } from './unfold/ViewDefinition';
import { createViewDefinitions } from './unfold/ViewDefinition';

/**
 * A view over the logical sources of an RML mapping, with the quads that the mapping generates.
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
   * @param asVirtualBag If a quad is matched once per record that generates it, instead of once.
   * @param dataFactory The factory to create terms with.
   * @param mediatorQueryOperation The mediator to evaluate the quad patterns that are not unfolded while optimizing.
   */
  public constructor(
    public readonly referenceValue: string,
    constructs: Algebra.Construct[],
    private readonly asVirtualBag: boolean,
    private readonly dataFactory: ComunicaDataFactory,
    private readonly mediatorQueryOperation: MediatorQueryOperation,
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
      asVirtualBag: this.asVirtualBag,
    });
  }

  public queryBindings(pattern: Algebra.Operation, context: IActionContext): BindingsStream {
    if (!isKnownOperation(pattern, Algebra.Types.PATTERN)) {
      throw new Error(`${this.toString()} only supports quad patterns, as its selector shape says`);
    }
    const output = this.mediatorQueryOperation.mediate({
      operation: this.unfoldPattern(pattern, context),
      context,
    }).then(async(result) => {
      const { bindingsStream, metadata } = getSafeBindings(result);
      return { bindingsStream, metadata: await metadata() };
    });
    return wrapPromisedBindingsStream(output, getVariables(pattern));
  }

  public toString(): string {
    return `QuerySourceRml(${this.referenceValue})`;
  }
}
