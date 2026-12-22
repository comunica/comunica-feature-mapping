import type { ComunicaDataFactory } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { getOperationView, termIsStaticTerm } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';

/**
 * The paths that are walked step by step, with a read for each step.
 */
const RECURSIVE_PATHS: string[] = [ Algebra.Types.ONE_OR_MORE_PATH, Algebra.Types.ZERO_OR_MORE_PATH ];

/**
 * The paths that also match a node with itself.
 */
const ZERO_LENGTH_PATHS: string[] = [ Algebra.Types.ZERO_OR_MORE_PATH, Algebra.Types.ZERO_OR_ONE_PATH ];

/**
 * Get the predicates of the quads that an operation reads repeatedly from a view: for the steps of a recursive path,
 * for all nodes of a graph, and for the EXISTS of each solution.
 * @param operation An operation.
 * @param dataFactory The factory to create a variable with.
 * @return The predicates per view, of which a variable stands for all of them. Views without any are left out.
 */
export function getRepeatedPredicates(
  operation: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
): Map<IQuerySourceView, RDF.Term[]> {
  const anyPredicate = dataFactory.variable('predicate');
  const predicatesPerView = new Map<IQuerySourceView, RDF.Term[]>();
  const addPredicate = (reader: Algebra.Operation, predicate: RDF.Term): void => {
    const view = getOperationView(reader);
    const predicates = view && (predicatesPerView.get(view) ?? []);
    if (predicates && !includesPredicate(predicates, predicate)) {
      predicatesPerView.set(view, predicate.termType === 'Variable' ? [ anyPredicate ] : [ ...predicates, predicate ]);
    }
  };
  const addPredicatesWithin = (repeated: Algebra.Operation, readsAllNodes: boolean): void =>
    algebraUtils.visitOperation(repeated, {
      [Algebra.Types.PATTERN]: { visitor: pattern => addPredicate(pattern, pattern.predicate) },
      [Algebra.Types.LINK]: { visitor: link => addPredicate(link, readsAllNodes ? anyPredicate : link.iri) },
      [Algebra.Types.NPS]: { visitor: nps => addPredicate(nps, anyPredicate) },
    });

  algebraUtils.visitOperationSub(operation, {
    [Algebra.Types.PATH]: { visitor: (path) => {
      const readsAllNodes = matchesAllNodes(path);
      if (readsAllNodes || algebraUtils.hasOperationType(path, RECURSIVE_PATHS)) {
        addPredicatesWithin(path, readsAllNodes);
      }
    } },
  }, {
    [Algebra.Types.EXPRESSION]: {
      [Algebra.ExpressionTypes.EXISTENCE]: { visitor: existence => addPredicatesWithin(existence.input, false) },
    },
  });
  return predicatesPerView;
}

/**
 * Check if predicates include the one of an operation.
 * @param predicates Predicates, of which a variable stands for all of them.
 * @param predicate The predicate of the operation, or undefined if it can be any.
 * @return If all quads that the operation reads have one of the predicates.
 */
export function includesPredicate(predicates: RDF.Term[], predicate: RDF.Term | undefined): boolean {
  return predicates.some(included => included.termType === 'Variable' || included.equals(predicate));
}

/**
 * Check if a path can match every node of a graph with itself, for which it reads the quads with any predicate.
 * @param path A path.
 * @return False if it has no path of zero length, or only one that starts from a known node in a known graph.
 */
function matchesAllNodes(path: Algebra.Path): boolean {
  const { subject, predicate, object, graph } = path;
  const startsFromKnownNode = termIsStaticTerm(graph) && [ subject, object ].some(termIsStaticTerm);
  const isZeroLength = ZERO_LENGTH_PATHS.includes(predicate.type);
  return algebraUtils.hasOperationType(
    startsFromKnownNode && isZeroLength ? (<Algebra.ZeroOrMorePath> predicate).path : predicate,
    ZERO_LENGTH_PATHS,
  );
}
