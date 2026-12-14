import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { IActionContext, IQuerySource, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView, MappingSource } from '@comunica/utils-mapping';
import {
  getUnidentifiedLogicalSource,
  isQuerySourceLogicalSourceView,
  isQuerySourceView,
  mapMappingSources,
} from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';

/**
 * A comunica Unfold View Sources Optimize Query Operation Actor.
 * It replaces the quad patterns that are assigned to a view by the operations that define the quads of the view,
 * and the SOURCE operations of logical sources that are views, such as SPARQL queries, by those queries, and so on in
 * what they unfold into. The following optimizations and the query planning then see through the views, down to the
 * sources they are on.
 */
export class ActorOptimizeQueryOperationUnfoldViewSources extends ActorOptimizeQueryOperation {
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;

  public constructor(args: IActorOptimizeQueryOperationUnfoldViewSourcesArgs) {
    super(args);
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    // The sources are only identified after all optimization actors are tested, so this can not test for views
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    return { operation: await this.unfoldViews(action.operation, action.context), context: action.context };
  }

  /**
   * Unfold the views within an operation, and those within what they unfold into, until none is left, so a view must
   * not unfold into itself.
   * @param operation An operation.
   * @param context The query context.
   * @return The operation without views, or the operation itself if it has none.
   */
  public async unfoldViews(operation: Algebra.Operation, context: IActionContext): Promise<Algebra.Operation> {
    return this.unfoldMappingSources(this.unfoldPatterns(operation, context), context);
  }

  /**
   * Replace the quad patterns that are assigned to a view by the operations they unfold into, of which the patterns
   * are unfolded in turn.
   * @param operation An operation.
   * @param context The query context.
   * @return The operation with the patterns over views unfolded, or the operation itself if it has none.
   */
  public unfoldPatterns(operation: Algebra.Operation, context: IActionContext): Algebra.Operation {
    let isUnfolded = false;
    const unfolded = algebraUtils.mapOperation(operation, {
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: (pattern) => {
          const view = getView(getOperationSource(pattern)?.source);
          if (!view) {
            return pattern;
          }
          isUnfolded = true;
          return this.unfoldPatterns(view.unfoldPattern(pattern, context), context);
        },
      },
    });
    return isUnfolded ? unfolded : operation;
  }

  /**
   * Replace the SOURCE operations without query source by what they unfold into if their logical source is a view, of
   * which the views are unfolded in turn, and else assign them their logical source, which evaluates them.
   * @param operation An operation.
   * @param context The query context.
   * @return The operation with its SOURCE operations unfolded or assigned, or the operation itself if it has none.
   */
  public async unfoldMappingSources(operation: Algebra.Operation, context: IActionContext): Promise<Algebra.Operation> {
    const identifyLogicalSource = createLogicalSourceIdentifier(this.mediatorQuerySourceIdentify, context);
    const replacements = new Map<MappingSource, Promise<Algebra.Operation>>();
    mapMappingSources(operation, (copy, mappingSource) => {
      if (!getOperationSource(mappingSource)) {
        replacements.set(mappingSource, this.replaceMappingSource(mappingSource, identifyLogicalSource, context));
      }
      return copy;
    });
    if (replacements.size === 0) {
      return operation;
    }
    const replaced = new Map(await Promise.all([ ...replacements ]
      .map(async([ mappingSource, replacement ]) => <const> [ mappingSource, await replacement ])));
    return mapMappingSources(operation, (copy, mappingSource) => replaced.get(mappingSource) ?? copy);
  }

  /**
   * Unfold a SOURCE operation if its logical source is a view, and the views it unfolds into, or else assign the
   * logical source to it.
   * @param mappingSource The SOURCE operation.
   * @param identifyLogicalSource Gives the query source of the logical source of a SOURCE operation.
   * @param context The query context.
   * @return What the SOURCE operation unfolds into, or the SOURCE operation with its logical source.
   */
  public async replaceMappingSource(
    mappingSource: MappingSource,
    identifyLogicalSource: (mappingSource: MappingSource) => Promise<IQuerySourceWrapper>,
    context: IActionContext,
  ): Promise<Algebra.Operation> {
    const querySource = await identifyLogicalSource(mappingSource);
    return isQuerySourceLogicalSourceView(querySource.source) ?
      this.unfoldViews(await querySource.source.unfoldMappingSource(mappingSource, context), context) :
      assignOperationSource(mappingSource, querySource);
  }
}

/**
 * Create a function that identifies each distinct logical source once, as Comunica identifies each source of a query
 * once: the SOURCE operations of the same source, reference formulation, iterator and context share it.
 * @param mediatorQuerySourceIdentify The mediator to identify query sources with.
 * @param context The query context.
 * @return Gives the query source of the logical source of a SOURCE operation.
 */
function createLogicalSourceIdentifier(
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify,
  context: IActionContext,
): (mappingSource: MappingSource) => Promise<IQuerySourceWrapper> {
  // The SOURCE operations of a mapping share the context of each kind of logical source
  const contextNumbers = new Map<IActionContext | undefined, number>();
  const querySources = new Map<string, Promise<IQuerySourceWrapper>>();
  return (mappingSource) => {
    const querySourceUnidentified = getUnidentifiedLogicalSource(mappingSource);
    const { sourceType, value, referenceFormulation, iterator, context: sourceContext } = querySourceUnidentified;
    if (!contextNumbers.has(sourceContext)) {
      contextNumbers.set(sourceContext, contextNumbers.size);
    }
    const contextNumber = contextNumbers.get(sourceContext);
    const key = JSON.stringify([ sourceType, value, referenceFormulation, iterator, contextNumber ]);
    if (!querySources.has(key)) {
      querySources.set(key, mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context })
        .then(({ querySource }) => querySource));
    }
    return querySources.get(key)!;
  };
}

export interface IActorOptimizeQueryOperationUnfoldViewSourcesArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to identify the logical sources of SOURCE operations with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}

/**
 * Get the view that a query source is.
 * @param source A query source, or undefined.
 * @return The view, or undefined if the source is none.
 */
function getView(source: IQuerySource | undefined): IQuerySourceView | undefined {
  // All sources are wrapped to skolemize their blank nodes, also those that have none to skolemize
  const innerSource = source instanceof QuerySourceSkolemized ? source.innerSource : source;
  return innerSource && isQuerySourceView(innerSource) ? innerSource : undefined;
}
