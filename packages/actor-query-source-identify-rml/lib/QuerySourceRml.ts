import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import { getVariables } from '@comunica/bus-query-source-identify';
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
import { wrapPromisedBindingsStream } from '@comunica/utils-mapping';
import { getSafeBindings } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import type { IViewDefinition } from './unfoldPattern';
import { createViewDefinitions, unfoldPattern } from './unfoldPattern';

/**
 * A view over the logical sources of an RML mapping, with the quads that the mapping generates.
 */
export class QuerySourceRml implements IQuerySourceView {
  /**
   * The quads that the mapping generates, each with the body that generates it.
   */
  public readonly viewDefinitions: IViewDefinition[];
  /**
   * The view definitions with a constant predicate, by that predicate, so that a pattern only meets those it can match.
   */
  private readonly viewDefinitionsPerPredicate = new Map<string, IViewDefinition[]>();
  private readonly viewDefinitionsWithVariablePredicate: IViewDefinition[] = [];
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
    this.viewDefinitions = createViewDefinitions(constructs, dataFactory);
    for (const viewDefinition of this.viewDefinitions) {
      const { predicate } = viewDefinition.head;
      if (predicate.termType === 'Variable') {
        this.viewDefinitionsWithVariablePredicate.push(viewDefinition);
      } else {
        const viewDefinitions = this.viewDefinitionsPerPredicate.get(predicate.value) ?? [];
        viewDefinitions.push(viewDefinition);
        this.viewDefinitionsPerPredicate.set(predicate.value, viewDefinitions);
      }
    }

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
    // A constant predicate is always an IRI in a valid quad
    const viewDefinitions = pattern.predicate.termType === 'Variable' ?
      this.viewDefinitions :
        [
          ...this.viewDefinitionsPerPredicate.get(pattern.predicate.value) ?? [],
          ...this.viewDefinitionsWithVariablePredicate,
        ];
    return unfoldPattern(pattern, viewDefinitions, this.dataFactory, {
      unionDefaultGraph: context.get(KeysQueryOperation.unionDefaultGraph),
      asVirtualBag: this.asVirtualBag,
    });
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const pattern = <Algebra.Pattern> operation;
    const output = this.mediatorQueryOperation.mediate({
      operation: this.unfoldPattern(pattern, context),
      context,
    }).then(async(result) => {
      const { bindingsStream, metadata } = getSafeBindings(result);
      return { bindingsStream, metadata: await metadata() };
    });
    return wrapPromisedBindingsStream(output, getVariables(pattern));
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
