import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { ComunicaDataFactory, IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import {
  createTransformationContext,
  getView,
  leaveExistencePatterns,
  rewriteInExistenceScopes,
  termIsStaticTerm,
} from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';
import { matchPatternComplete } from 'rdf-terms';

/**
 * An operation that reads quads of a source: a quad pattern, or a step of a property path.
 */
export type QuadReader = Algebra.Pattern | Algebra.Link | Algebra.Nps;

/**
 * The paths that are walked step by step, with a read for each step.
 */
const RECURSIVE_PATHS: string[] = [ Algebra.Types.ONE_OR_MORE_PATH, Algebra.Types.ZERO_OR_MORE_PATH ];

/**
 * The paths that also match a node with itself.
 */
const ZERO_LENGTH_PATHS: string[] = [ Algebra.Types.ZERO_OR_MORE_PATH, Algebra.Types.ZERO_OR_ONE_PATH ];

/**
 * Replace the operations that read quads within an operation.
 * @param operation An operation.
 * @param dataFactory The factory to create variables with.
 * @param mapReader Gives the replacement of a reader, given a pattern that matches all quads that it reads from the
 *   dataset of the dataset clause above it, if any.
 * @param dataset The dataset clause above the operation, if any.
 * @return A copy of the operation with the replaced readers.
 */
export function mapQuadReaders(
  operation: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
  mapReader: <T extends QuadReader>(reader: T, pattern: Algebra.Pattern, dataset: Algebra.From | undefined) => T,
  dataset?: Algebra.From,
): Algebra.Operation {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const createStepPattern = (predicate: RDF.Term, graph: RDF.Term): Algebra.Pattern =>
    algebraFactory.createPattern(dataFactory.variable('subject'), predicate, dataFactory.variable('object'), graph);
  return algebraUtils.mapOperation(operation, {
    [Algebra.Types.FROM]: {
      preVisitor: () => ({ continue: false }),
      transform: from => ({ ...from, input: mapQuadReaders(from.input, dataFactory, mapReader, from) }),
    },
    [Algebra.Types.PATTERN]: { transform: pattern => mapReader(pattern, pattern, dataset) },
    [Algebra.Types.PATH]: {
      preVisitor: () => ({ continue: false }),
      transform: path => ({
        ...path,
        predicate: algebraUtils.mapOperation(path.predicate, {
          [Algebra.Types.LINK]: { transform: link =>
            mapReader(link, createStepPattern(link.iri, path.graph), dataset) },
          [Algebra.Types.NPS]: {
            transform: nps =>
              mapReader(nps, createStepPattern(dataFactory.variable('predicate'), path.graph), dataset),
          },
        }),
      }),
    },
  });
}

/**
 * Get the graphs of a view that an operation reads for the graph of a pattern.
 * @param graph The graph of the pattern.
 * @param view The query source that is the view.
 * @param context The query context.
 * @param dataset The dataset clause above the operation, if any, which Comunica only applies when it evaluates it.
 * @return The graph itself, and any named graph if it is a default graph that is the union of all graphs, or else those
 *   that the dataset clause names for it.
 */
export function getReadGraphs(
  graph: RDF.Term,
  view: IQuerySourceWrapper,
  context: IActionContext,
  dataset: Algebra.From | undefined,
): RDF.Term[] {
  if (dataset) {
    return graph.termType === 'DefaultGraph' ?
      dataset.default :
      dataset.named.filter(named => graph.termType === 'Variable' || named.equals(graph));
  }
  return graph.termType === 'DefaultGraph' &&
    context.merge(view.context ?? new ActionContext()).get(KeysQueryOperation.unionDefaultGraph) ?
      [ graph, context.getSafe(KeysInitQuery.dataFactory).variable('graph') ] :
      [ graph ];
}

/**
 * Get the patterns of the quads that a query reads repeatedly from a view: for the steps of a recursive path,
 * for all nodes of a graph, and for the EXISTS of each solution.
 * @param query The operation of the query.
 * @param context The query context.
 * @return The patterns per source that is a view, of which none covers another one. Views without any are left out.
 */
export function getRepeatedPatterns(
  query: Algebra.Operation,
  context: IActionContext,
): Map<IQuerySourceWrapper, Algebra.Pattern[]> {
  const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
  const algebraFactory = new AlgebraFactory(dataFactory);
  const patternsPerView = new Map<IQuerySourceWrapper, Algebra.Pattern[]>();
  const addReaders = (
    repeated: Algebra.Operation,
    readsAllNodes: boolean,
    dataset: Algebra.From | undefined,
  ): void => {
    mapQuadReaders(repeated, dataFactory, (reader, pattern) => {
      const source = getOperationSource(reader);
      if (source && getView(source.source)) {
        for (const graph of getReadGraphs(pattern.graph, source, context, dataset)) {
          const generalized = generalizePattern({ ...pattern, graph }, readsAllNodes, dataFactory);
          const patterns = patternsPerView.get(source) ?? [];
          if (!isCovered(generalized, patterns)) {
            patternsPerView
              .set(source, [ ...patterns.filter(other => !isCovered(other, [ generalized ])), generalized ]);
          }
        }
      }
      return reader;
    });
  };

  const substitutesSolutions = substitutesInExistenceFilters(query);
  const addRepeatedReaders = (operation: Algebra.Operation, dataset?: Algebra.From): void => {
    rewriteInExistenceScopes(
      createTransformationContext(algebraFactory),
      <TraqulaAlgebra.Operation> operation,
      ({ existenceScope }, scoped) => {
        if (existenceScope) {
          addReaders(scoped, false, dataset);
        }
        // Comunica substitutes the solution that an EXISTS is evaluated for into its paths
        const isKnown = (term: RDF.Term): boolean => termIsStaticTerm(term) ||
          (substitutesSolutions && existenceScope?.cVars.has(term.value) === true);
        algebraUtils.visitOperation(scoped, {
          [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
          [Algebra.Types.PATH]: { visitor: (path) => {
            const readsAllNodes = matchesAllNodes(path, isKnown);
            if (readsAllNodes || algebraUtils.hasOperationType(path, RECURSIVE_PATHS)) {
              addReaders(path, readsAllNodes, dataset);
            }
          } },
        });
        return scoped;
      },
    );
  };
  // Each dataset clause is above all patterns of a query or update, so what it is above is handled on its own
  addRepeatedReaders(algebraUtils.mapOperation(query, { [Algebra.Types.FROM]: {
    preVisitor: () => ({ continue: false }),
    transform: (from) => {
      addRepeatedReaders(from.input, from);
      return algebraFactory.createNop();
    },
  }}));
  return patternsPerView;
}

/**
 * Check if Comunica substitutes the solution that an EXISTS is evaluated for into all operations of the EXISTS.
 * TODO: remove this once Comunica also does so below a filter with another expression than an operator or EXISTS.
 * @param query The operation of the query.
 * @return If no EXISTS of the query has such a filter.
 */
function substitutesInExistenceFilters(query: Algebra.Operation): boolean {
  let substitutes = true;
  algebraUtils.visitOperationSub(query, {}, { [Algebra.Types.EXPRESSION]: {
    [Algebra.ExpressionTypes.EXISTENCE]: { visitor: existence => algebraUtils.visitOperation(existence.input, {
      [Algebra.Types.FILTER]: { visitor: ({ expression }) => {
        substitutes &&= [ Algebra.ExpressionTypes.OPERATOR, Algebra.ExpressionTypes.EXISTENCE ]
          .includes(<Algebra.ExpressionTypes> expression.subType);
      } },
    }) },
  }});
  return substitutes;
}

/**
 * Replace the variables of a pattern by a distinct one per position, so that it matches all quads that it can read.
 * @param pattern The pattern.
 * @param readsAllNodes If the pattern has to match the quads with any predicate.
 * @param dataFactory The factory to create variables with.
 * @return The pattern, which repeats no variable.
 */
function generalizePattern(
  pattern: Algebra.Pattern,
  readsAllNodes: boolean,
  dataFactory: ComunicaDataFactory,
): Algebra.Pattern {
  const generalize = (term: RDF.Term, name: string): RDF.Term =>
    termIsStaticTerm(term) ? term : dataFactory.variable(name);
  return new AlgebraFactory(dataFactory).createPattern(
    generalize(pattern.subject, 'subject'),
    readsAllNodes ? dataFactory.variable('predicate') : generalize(pattern.predicate, 'predicate'),
    generalize(pattern.object, 'object'),
    generalize(pattern.graph, 'graph'),
  );
}

/**
 * Check if one of several patterns matches all quads of a pattern.
 * @param pattern The pattern.
 * @param coveringPatterns The patterns that may cover it, which repeat no variable.
 * @return If the pattern is an instance of one of them, where a graph variable does not match the default graph.
 */
export function isCovered(pattern: Algebra.Pattern, coveringPatterns: Algebra.Pattern[]): boolean {
  return coveringPatterns.some(covering => matchPatternComplete(pattern, covering) &&
    (pattern.graph.termType === 'DefaultGraph') === (covering.graph.termType === 'DefaultGraph'));
}

/**
 * Check if a path can match every node of a graph with itself, for which it reads the quads with any predicate.
 * @param path A path.
 * @param isKnown Tells if a term of the path is known when the path is evaluated.
 * @return False if it has no path of zero length, or only one that starts from a known node in a known graph.
 */
function matchesAllNodes(path: Algebra.Path, isKnown: (term: RDF.Term) => boolean): boolean {
  const { subject, predicate, object, graph } = path;
  const startsFromKnownNode = isKnown(graph) && [ subject, object ].some(isKnown);
  const isZeroLength = ZERO_LENGTH_PATHS.includes(predicate.type);
  return algebraUtils.hasOperationType(
    startsFromKnownNode && isZeroLength ? (<Algebra.ZeroOrMorePath> predicate).path : predicate,
    ZERO_LENGTH_PATHS,
  );
}
