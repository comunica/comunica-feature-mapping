import type { ComunicaDataFactory, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { getOperationView, termIsStaticTerm } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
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
    [Algebra.Types.PATTERN]: {
      preVisitor: () => ({ continue: false }),
      transform: pattern => mapReader(pattern, pattern),
    },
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
 * Get the patterns of the quads that an operation reads repeatedly from a view: for the steps of a recursive path,
 * for all nodes of a graph, and for the EXISTS of each solution.
 * @param operation An operation.
 * @param dataFactory The factory to create variables with.
 * @return The patterns per source that is a view, of which none covers another one. Views without any are left out.
 */
export function getRepeatedPatterns(
  operation: Algebra.Operation,
  dataFactory: ComunicaDataFactory,
): Map<IQuerySourceWrapper, Algebra.Pattern[]> {
  const algebraFactory = new AlgebraFactory(dataFactory);
  const patternsPerView = new Map<IQuerySourceWrapper, Algebra.Pattern[]>();
  const generalize = (term: RDF.Term, name: string): RDF.Term =>
    termIsStaticTerm(term) ? term : dataFactory.variable(name);
  const addPatterns = (repeated: Algebra.Operation, readsAllNodes: boolean): void => {
    mapQuadReaders(repeated, dataFactory, (reader, { subject, predicate, object, graph }) => {
      if (getOperationView(reader)) {
        const view = getOperationSource(reader)!;
        const pattern = algebraFactory.createPattern(
          generalize(subject, 'subject'),
          readsAllNodes ? dataFactory.variable('predicate') : generalize(predicate, 'predicate'),
          generalize(object, 'object'),
          generalize(graph, 'graph'),
        );
        const patterns = patternsPerView.get(view) ?? [];
        if (!isCovered(pattern, patterns)) {
          patternsPerView.set(view, [ ...patterns.filter(other => !isCovered(other, [ pattern ])), pattern ]);
        }
      }
      return reader;
    });
  };

  algebraUtils.visitOperationSub(operation, {
    [Algebra.Types.PATH]: { visitor: (path) => {
      const readsAllNodes = matchesAllNodes(path);
      if (readsAllNodes || algebraUtils.hasOperationType(path, RECURSIVE_PATHS)) {
        addPatterns(path, readsAllNodes);
      }
    } },
  }, {
    [Algebra.Types.EXPRESSION]: {
      [Algebra.ExpressionTypes.EXISTENCE]: { visitor: existence => addPatterns(existence.input, false) },
    },
  });
  return patternsPerView;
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
