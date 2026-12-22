import { toAst12Builder } from '@traqula/algebra-sparql-1-2';
import type { Algebra } from '@traqula/algebra-transformations-1-1';
import { translateAlgPattern, translateAlgTerm } from '@traqula/algebra-transformations-1-1';
import { createAstContext } from '@traqula/algebra-transformations-1-2';
import type { Node } from '@traqula/core';
import { GeneratorBuilder, IndirBuilder, traqulaIndentation } from '@traqula/core';
import { sparql12GeneratorBuilder } from '@traqula/generator-sparql-1-2';
import type {
  Pattern,
  PatternBgp,
  QueryConstruct,
  Quads,
  TermIri,
  TermIriFull,
  TermLiteralStr,
  TermVariable,
} from '@traqula/rules-sparql-1-1';
import { gram } from '@traqula/rules-sparql-1-1';
import { completeGeneratorContext } from '@traqula/rules-sparql-1-2';
import { RML_NAMESPACE } from '../RmlVocabulary';
import type { MappingSource, MappingSourceReference } from './MappingAlgebra';
import { TypesMapping } from './TypesMapping';

// Generates SPARQL queries from the SPARQL algebra of mappings, to read them: Traqula generates SPARQL algebra,
// patched to also generate SOURCE operations, the graphs of construct templates, which SPARQL has not,
// and empty unions, which the optimizers prune operations into.

/**
 * The prefixes that IRIs are written with, which the queries do not declare.
 */
const PREFIXES: Record<string, string> = { rml: RML_NAMESPACE, xsd: 'http://www.w3.org/2001/XMLSchema#' };

type GraphPatternNotTriples = Exclude<Pattern, PatternBgp | { type: 'query' }>;

/**
 * The AST of a reference of a SOURCE operation.
 */
interface SourceReference {
  variable: TermVariable;
  reference: TermLiteralStr;
}

/**
 * The AST of a SOURCE operation.
 */
interface PatternMappingSource extends Node {
  type: 'pattern';
  subType: 'mappingSource';
  referenceFormulation: TermIriFull;
  sourceUrl: TermLiteralStr;
  iterator?: TermLiteralStr;
  references: SourceReference[];
  referenceGroups: SourceReference[][];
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
const translateUnion = toAst12Builder.getRule('translateUnion');
const toAstWithMappingSources = IndirBuilder.create(toAst12Builder)
  .patchRule({
    name: translateSinglePattern.name,
    fun: ($) => {
      const translateSinglePattern12 = translateSinglePattern.fun($);
      const { SUBRULE } = $;
      return (c, op) => {
        if (op.type !== TypesMapping.MAPPING_SOURCE) {
          return translateSinglePattern12(c, op);
        }
        const { referenceFormulation, sourceUrl, iterator, references, referenceGroups = [], recordVariable } =
          <MappingSource> <unknown> op;
        const { astFactory: F } = c;
        const toVariable = (variable: Algebra.Pattern['subject']): TermVariable =>
          <TermVariable> SUBRULE(translateAlgTerm, variable);
        const toString = (value: string): TermLiteralStr => F.termLiteral(F.gen(), value);
        const toReference = ({ variable, reference }: MappingSourceReference): SourceReference =>
          ({ variable: toVariable(variable), reference: toString(reference) });
        const pattern: PatternMappingSource = {
          type: 'pattern',
          subType: 'mappingSource',
          referenceFormulation: F.termNamed(F.gen(), referenceFormulation),
          sourceUrl: toString(sourceUrl),
          iterator: iterator === undefined ? undefined : toString(iterator),
          references: references.map(toReference),
          referenceGroups: referenceGroups.map(group => group.map(toReference)),
          recordVariable: recordVariable && toVariable(recordVariable),
          loc: F.gen(),
        };
        return <Pattern> <unknown> pattern;
      };
    },
  })
  .patchRule({
    name: translateConstruct.name,
    fun: ($) => {
      const translateConstruct12 = translateConstruct.fun($);
      const { SUBRULE } = $;
      return (c, op: Algebra.Construct) => {
        const group = translateConstruct12(c, op);
        const { astFactory: F } = c;
        const query = <QueryConstruct> <unknown> group.patterns[0];
        // TODO: use Traqula's convertUpdatePatterns once it no longer merges graphs of the same value, see
        //  https://github.com/comunica/traqula/pull/275#issuecomment-7584776847
        const quads = op.template.map((pattern): Quads => {
          const triples = F.patternBgp([ SUBRULE(translateAlgPattern, pattern) ], F.gen());
          return pattern.graph.termType === 'DefaultGraph' ?
            triples :
            F.graphQuads(<TermIri | TermVariable> SUBRULE(translateAlgTerm, pattern.graph), triples, F.gen());
        });
        query.template = <PatternBgpWithGraphs> { ...query.template, quads };
        return group;
      };
    },
  })
  // TODO: remove once Traqula translates a union without operands, which Comunica's optimizers create
  .patchRule({
    name: translateUnion.name,
    fun: ($) => {
      const translateUnion12 = translateUnion.fun($);
      return (c, op: Algebra.Union) =>
        op.input.length === 0 ? c.astFactory.patternValues([], [], c.astFactory.gen()) : translateUnion12(c, op);
    },
  })
  .build();

const graphPatternNotTriples = sparql12GeneratorBuilder.getRule('graphPatternNotTriples');
const triplesBlock = sparql12GeneratorBuilder.getRule('triplesBlock');
const generatorWithMappingSources = GeneratorBuilder.create(sparql12GeneratorBuilder)
  .patchRule({
    name: graphPatternNotTriples.name,
    gImpl: ($) => {
      const graphPatternNotTriples12 = graphPatternNotTriples.gImpl($);
      const { SUBRULE, PRINT_WORD, NEW_LINE, PRINT_ON_EMPTY, PRINT_ON_OWN_LINE } = $;
      return (ast: GraphPatternNotTriples | PatternMappingSource, c) => {
        if (ast.subType !== 'mappingSource') {
          return graphPatternNotTriples12(ast, c);
        }
        const { astFactory: F, indentInc } = c;
        const printLine = (variable: TermVariable, value?: TermLiteralStr): void => {
          SUBRULE(gram.var_, variable);
          if (value) {
            SUBRULE(gram.rdfLiteral, value);
          }
          PRINT_WORD('.');
          NEW_LINE();
        };
        const printReferences = (references: SourceReference[]): void => {
          for (const { variable, reference } of references) {
            printLine(variable, reference);
          }
        };
        const printBlock = (printContent: () => void): void => {
          c[traqulaIndentation] += indentInc;
          PRINT_WORD('{');
          NEW_LINE();
          printContent();
          c[traqulaIndentation] -= indentInc;
          PRINT_ON_OWN_LINE('}');
          NEW_LINE();
        };
        F.printFilter(ast, () => {
          PRINT_ON_EMPTY('SOURCE ');
          SUBRULE(gram.iri, ast.referenceFormulation);
          SUBRULE(gram.rdfLiteral, ast.sourceUrl);
          if (ast.iterator) {
            PRINT_WORD('ITERATOR');
            SUBRULE(gram.rdfLiteral, ast.iterator);
          }
          printBlock(() => {
            printReferences(ast.references);
            for (const group of ast.referenceGroups) {
              PRINT_WORD('GROUP');
              printBlock(() => printReferences(group));
            }
            if (ast.recordVariable) {
              PRINT_WORD('RECORD');
              printLine(ast.recordVariable);
            }
          });
        });
      };
    },
  })
  .patchRule({
    name: triplesBlock.name,
    gImpl: ($) => {
      const triplesBlock12 = triplesBlock.gImpl($);
      const { SUBRULE } = $;
      return (ast: PatternBgp | PatternBgpWithGraphs, c) =>
        'quads' in ast ? SUBRULE(gram.quads, c.astFactory.wrap(ast.quads, ast.loc)) : triplesBlock12(ast, c);
    },
  })
  .patchRule({
    name: gram.iriFull.name,
    gImpl: ({ PRINT }) => (ast: TermIriFull, c) => c.astFactory.printFilter(ast, () => PRINT(printIri(ast.value))),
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
 * A SOURCE operation is written as `SOURCE <formulation> "<source>" ITERATOR "<iterator>" { ?v "<reference>" . }`,
 * without ITERATOR if it has none, with `GROUP { ?v "<reference>" . }` in the block per group of references,
 * and with `RECORD ?r .` if it binds the position of each record to ?r.
 * A union without operands, which has no solutions, is written as VALUES without variables and rows.
 * @param operation The operation.
 * @return The query.
 */
export function toSparqlWithMappingSources(operation: Algebra.BaseOperation): string {
  const ast = toAstWithMappingSources.algToSparql(createAstContext(), <Algebra.Operation> operation);
  return generatorWithMappingSources.queryOrUpdate(ast, completeGeneratorContext({})).trim();
}

/**
 * Generate the SPARQL queries of operations of the SPARQL algebra of mappings, as {@link toSparqlWithMappingSources}.
 * @param operations The operations, such as the constructs of a mapping.
 * @return The queries, separated by blank lines.
 */
export function toSparqlQueriesWithMappingSources(operations: Algebra.BaseOperation[]): string {
  return operations.map(toSparqlWithMappingSources).join('\n\n');
}
