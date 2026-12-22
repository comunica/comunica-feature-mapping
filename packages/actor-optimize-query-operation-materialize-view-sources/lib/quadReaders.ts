import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { ComunicaDataFactory, IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import {
  createTransformationContext,
  getView,
  leaveExistencePatterns,
  outerBinding,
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
 * @param mapReader Gives the replacement of a reader, given a pattern that matches all quads that it reads.
 * @return A copy of the operation with the replaced readers.
 */
export function mapQuadReaders(
  operation: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
  mapReader: <T extends QuadReader>(reader: T, pattern: Algebra.Pattern) => T,
): Algebra.Operation {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const createStepPattern = (predicate: RDF.Term, graph: RDF.Term): Algebra.Pattern =>
    algebraFactory.createPattern(dataFactory.variable('subject'), predicate, dataFactory.variable('object'), graph);
  return algebraUtils.mapOperation(operation, {
    [Algebra.Types.PATTERN]: { transform: pattern => mapReader(pattern, pattern) },
    [Algebra.Types.PATH]: {
      preVisitor: () => ({ continue: false }),
      transform: path => ({
        ...path,
        predicate: algebraUtils.mapOperation(path.predicate, {
          [Algebra.Types.LINK]: { transform: link => mapReader(link, createStepPattern(link.iri, path.graph)) },
          [Algebra.Types.NPS]: {
            transform: nps => mapReader(nps, createStepPattern(dataFactory.variable('predicate'), path.graph)),
          },
        }),
      }),
    },
  });
}

/**
 * Gives the graphs of a view that an operation reads for the graph of a pattern.
 */
export type GraphSelector = (graph: RDF.Term, view: IQuerySourceWrapper) => RDF.Term[];

/**
 * Create the graph selector of a query, for its dataset clause, or else for a default graph that is a union.
 * @param query The operation of the query.
 * @param context The query context.
 * @return The graph selector.
 */
export function createGraphSelector(query: Algebra.Operation, context: IActionContext): GraphSelector {
  // Comunica only applies a dataset clause to the graphs of an operation when it evaluates it
  let dataset: Algebra.From | undefined;
  algebraUtils.visitOperation(query, { [Algebra.Types.FROM]: { visitor: (from) => {
    dataset = from;
  } }});
  const anyNamedGraph = context.getSafe(KeysInitQuery.dataFactory).variable('graph');
  return (graph, view) => {
    if (graph.termType === 'DefaultGraph') {
      const isUnion = context.merge(view.context ?? new ActionContext()).get(KeysQueryOperation.unionDefaultGraph);
      return dataset?.default ?? (isUnion ? [ graph, anyNamedGraph ] : [ graph ]);
    }
    return graph.termType === 'Variable' && dataset ? dataset.named : [ graph ];
  };
}

/**
 * Get the patterns of the quads that a query reads repeatedly from a view: for the steps of a recursive path,
 * for all nodes of a graph, and for the EXISTS of each solution.
 * @param query The operation of the query.
 * @param dataFactory The factory to create variables with.
 * @param selectGraphs The graph selector of the query.
 * @return The patterns per source that is a view, of which none covers another one. Views without any are left out.
 */
export function getRepeatedPatterns(
  query: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
  selectGraphs: GraphSelector,
): Map<IQuerySourceWrapper, Algebra.Pattern[]> {
  const patternsPerView = new Map<IQuerySourceWrapper, Algebra.Pattern[]>();
  const addReaders = (repeated: Algebra.Operation, readsAllNodes: boolean): void => {
    mapQuadReaders(repeated, dataFactory, (reader, pattern) => {
      const source = getOperationSource(reader);
      if (source && getView(source.source)) {
        for (const graph of selectGraphs(pattern.graph, source)) {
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

  const substitutesSolutions = substitutesInAllFilters(query);
  rewriteInExistenceScopes(
    createTransformationContext(new AlgebraFactory(dataFactory)),
    <TraqulaAlgebra.Operation> query,
    ({ existenceScope }, scoped) => {
      if (existenceScope) {
        addReaders(scoped, false);
      }
      // Comunica substitutes the solution that an EXISTS is evaluated for into its paths
      const isKnown = (term: RDF.Term): boolean => termIsStaticTerm(term) ||
        (substitutesSolutions && outerBinding(existenceScope, term.value) === 'certain');
      algebraUtils.visitOperation(scoped, {
        [Algebra.Types.EXPRESSION]: leaveExistencePatterns,
        [Algebra.Types.PATH]: { visitor: (path) => {
          const readsAllNodes = matchesAllNodes(path, isKnown);
          if (readsAllNodes || algebraUtils.hasOperationType(path, RECURSIVE_PATHS)) {
            addReaders(path, readsAllNodes);
          }
        } },
      });
      return scoped;
    },
  );
  return patternsPerView;
}

/**
 * Check if Comunica substitutes the solution that an EXISTS is evaluated for into all operations of the EXISTS.
 * @param query The operation of the query.
 * @return If each filter has an operator or EXISTS, as it skips the operations below any other one.
 */
function substitutesInAllFilters(query: Algebra.Operation): boolean {
  let substitutes = true;
  algebraUtils.visitOperation(query, { [Algebra.Types.FILTER]: { visitor: ({ expression }) => {
    substitutes &&= [ Algebra.ExpressionTypes.OPERATOR, Algebra.ExpressionTypes.EXISTENCE ]
      .includes(<Algebra.ExpressionTypes> expression.subType);
  } }});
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
