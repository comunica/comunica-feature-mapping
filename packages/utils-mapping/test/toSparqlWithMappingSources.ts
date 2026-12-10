import type { MappingSource } from '@traqula/algebra-rml-alpha';
import { RML_NAMESPACE, TypesMapping } from '@traqula/algebra-rml-alpha';
import { toAst12Builder } from '@traqula/algebra-sparql-1-2';
import type { Algebra } from '@traqula/algebra-transformations-1-1';
import { translateAlgPattern, translateAlgTerm } from '@traqula/algebra-transformations-1-1';
import { createAstContext } from '@traqula/algebra-transformations-1-2';
import type { Node } from '@traqula/core';
import { GeneratorBuilder, IndirBuilder } from '@traqula/core';
import { sparql12GeneratorBuilder } from '@traqula/generator-sparql-1-2';
import type {
  Pattern,
  PatternBgp,
  QueryConstruct,
  Quads,
  TermIri,
  TermIriFull,
  TermVariable,
} from '@traqula/rules-sparql-1-1';
import { gram } from '@traqula/rules-sparql-1-1';
import { completeGeneratorContext } from '@traqula/rules-sparql-1-2';

// Generates SPARQL queries from the SPARQL algebra of mappings, for tests to compare against: Traqula generates SPARQL
// algebra, patched to also generate SOURCE operations, and the graphs of construct templates, which SPARQL has not.

/**
 * The prefixes that IRIs are written with, which the queries do not declare.
 */
const PREFIXES: Record<string, string> = { rml: RML_NAMESPACE, xsd: 'http://www.w3.org/2001/XMLSchema#' };

type GraphPatternNotTriples = Exclude<Pattern, PatternBgp | { type: 'query' }>;

/**
 * The AST of a SOURCE operation.
 */
interface PatternMappingSource extends Node {
  type: 'pattern';
  subType: 'mappingSource';
  referenceFormulation: string;
  sourceUrl: string;
  iterator?: string;
  references: { variable: TermVariable; reference: string }[];
  recordVariable?: TermVariable;
}

/**
 * The AST of a construct template, with the graphs of its quads.
 */
interface PatternBgpWithGraphs extends PatternBgp {
  quads: Quads[];
}

const translateSinglePattern = toAst12Builder.getRule('translateSinglePattern');
const translateConstruct = toAst12Builder.getRule('translateConstruct');
const toAstWithMappingSources = IndirBuilder.create(toAst12Builder)
  .patchRule({
    name: translateSinglePattern.name,
    fun: s => (c, op) => {
      if (op.type !== TypesMapping.MAPPING_SOURCE) {
        return translateSinglePattern.fun(s)(c, op);
      }
      const { referenceFormulation, sourceUrl, iterator, references, recordVariable } = <MappingSource> <unknown> op;
      const toVariable = (variable: Algebra.Pattern['subject']): TermVariable =>
        <TermVariable> s.SUBRULE(translateAlgTerm, variable);
      const pattern: PatternMappingSource = {
        type: 'pattern',
        subType: 'mappingSource',
        referenceFormulation,
        sourceUrl,
        iterator,
        references: references.map(({ variable, reference }) => ({ variable: toVariable(variable), reference })),
        recordVariable: recordVariable && toVariable(recordVariable),
        loc: c.astFactory.gen(),
      };
      return <Pattern> <unknown> pattern;
    },
  })
  .patchRule({
    name: translateConstruct.name,
    fun: s => (c, op: Algebra.Construct) => {
      const group = translateConstruct.fun(s)(c, op);
      const { astFactory: F } = c;
      const query = <QueryConstruct> <unknown> group.patterns[0];
      // Each quad in its own graph, as Traqula's convertUpdatePatterns merges graphs of the same value and reorders
      const quads = op.template.map((pattern): Quads => {
        const triples = F.patternBgp([ s.SUBRULE(translateAlgPattern, pattern) ], F.gen());
        return pattern.graph.termType === 'DefaultGraph' ?
          triples :
          F.graphQuads(<TermIri | TermVariable> s.SUBRULE(translateAlgTerm, pattern.graph), triples, F.gen());
      });
      query.template = <PatternBgpWithGraphs> { ...query.template, quads };
      return group;
    },
  })
  .build();

const graphPatternNotTriples = sparql12GeneratorBuilder.getRule('graphPatternNotTriples');
const triplesBlock = sparql12GeneratorBuilder.getRule('triplesBlock');
const generatorWithMappingSources = GeneratorBuilder.create(sparql12GeneratorBuilder)
  .patchRule({
    name: graphPatternNotTriples.name,
    gImpl: s => (ast: GraphPatternNotTriples | PatternMappingSource, c) => {
      if (ast.subType !== 'mappingSource') {
        return graphPatternNotTriples.gImpl(s)(ast, c);
      }
      const logicalSource = [ printIri(ast.referenceFormulation), ast.sourceUrl, ast.iterator ]
        .filter(part => part !== undefined).join(' - ');
      const references = ast.references.map(({ variable, reference }) => `?${variable.value} -> ${reference}`);
      const record = ast.recordVariable ? `[record ?${ast.recordVariable.value}]` : '';
      c.astFactory.printFilter(ast, () => {
        s.PRINT_ON_OWN_LINE(`SOURCE[${logicalSource}][${references.join('; ')}]${record}`);
        s.NEW_LINE();
      });
    },
  })
  .patchRule({
    name: triplesBlock.name,
    gImpl: s => (ast: PatternBgp | PatternBgpWithGraphs, c) => 'quads' in ast ?
      s.SUBRULE(gram.quads, c.astFactory.wrap(ast.quads, ast.loc)) :
      triplesBlock.gImpl(s)(ast, c),
  })
  .patchRule({
    name: gram.iriFull.name,
    gImpl: s => (ast: TermIriFull, c) => c.astFactory.printFilter(ast, () => s.PRINT(printIri(ast.value))),
  })
  .build();

/**
 * Write an IRI, prefixed if it is in the namespace of a prefix and the rest is a simple local name.
 * @param iri The IRI.
 * @return The prefixed name, or the IRI between angle brackets.
 */
function printIri(iri: string): string {
  const prefix = Object.entries(PREFIXES)
    .find(([ , namespace ]) => iri.startsWith(namespace) && /^[A-Z_a-z][\w-]*$/u.test(iri.slice(namespace.length)));
  return prefix ? `${prefix[0]}:${iri.slice(prefix[1].length)}` : `<${iri}>`;
}

/**
 * Generate the SPARQL query of an operation of the SPARQL algebra of mappings, with `rml:` and `xsd:` IRIs prefixed.
 * A SOURCE operation is written as `SOURCE[<reference formulation> - <source> - <iterator>][?v -> <reference>; …]`,
 * without iterator if it has none, and followed by `[record ?r]` if it binds the position of each record to `?r`.
 * @param operation The operation.
 * @return The query.
 */
export function toSparqlWithMappingSources(operation: Algebra.BaseOperation): string {
  const ast = toAstWithMappingSources.algToSparql(createAstContext(), <Algebra.Operation> operation);
  return generatorWithMappingSources.queryOrUpdate(ast, completeGeneratorContext({})).trim();
}
