import { toAst12Builder } from '@traqula/algebra-sparql-1-2';
import type { Algebra } from '@traqula/algebra-transformations-1-1';
import { translateAlgPattern, translateAlgTerm } from '@traqula/algebra-transformations-1-1';
import { createAstContext } from '@traqula/algebra-transformations-1-2';
import type { Node } from '@traqula/core';
import { GeneratorBuilder, IndirBuilder, TransformerObject, traqulaIndentation } from '@traqula/core';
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
import { RmlAlgebra } from '../rmlAlgebra';
import { RML_NAMESPACE } from '../RmlVocabulary';
import type { MappingSource } from './MappingAlgebra';
import { TypesMapping } from './TypesMapping';

// Generates SPARQL queries from the SPARQL algebra of mappings, to read them: Traqula generates SPARQL algebra,
// patched to also generate SOURCE operations, and the graphs of construct templates, which SPARQL has not.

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
  referenceFormulation: TermIriFull;
  sourceUrl: TermLiteralStr;
  sourceType?: TermLiteralStr;
  iterator?: TermLiteralStr;
  references: { variable: TermVariable; reference: TermLiteralStr }[];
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
    fun: ($) => {
      const translateSinglePattern12 = translateSinglePattern.fun($);
      const { SUBRULE } = $;
      return (c, op) => {
        if (op.type !== TypesMapping.MAPPING_SOURCE) {
          return translateSinglePattern12(c, op);
        }
        const { referenceFormulation, sourceUrl, sourceType, iterator, references, recordVariable } =
          <MappingSource> <unknown> op;
        const { astFactory: F } = c;
        const toVariable = (variable: Algebra.Pattern['subject']): TermVariable =>
          <TermVariable> SUBRULE(translateAlgTerm, variable);
        const toString = (value: string): TermLiteralStr => F.termLiteral(F.gen(), value);
        const pattern: PatternMappingSource = {
          type: 'pattern',
          subType: 'mappingSource',
          referenceFormulation: F.termNamed(F.gen(), referenceFormulation),
          sourceUrl: toString(sourceUrl),
          // Most logical sources are documents, so only another source type is written
          sourceType: sourceType === RmlAlgebra.SourceTypes.DOCUMENT ? undefined : toString(sourceType),
          iterator: iterator === undefined ? undefined : toString(iterator),
          references: references
            .map(({ variable, reference }) => ({ variable: toVariable(variable), reference: toString(reference) })),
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
        F.printFilter(ast, () => {
          PRINT_ON_EMPTY('SOURCE ');
          SUBRULE(gram.iri, ast.referenceFormulation);
          SUBRULE(gram.rdfLiteral, ast.sourceUrl);
          if (ast.sourceType) {
            PRINT_WORD('TYPE');
            SUBRULE(gram.rdfLiteral, ast.sourceType);
          }
          if (ast.iterator) {
            PRINT_WORD('ITERATOR');
            SUBRULE(gram.rdfLiteral, ast.iterator);
          }
          c[traqulaIndentation] += indentInc;
          PRINT_WORD('{');
          NEW_LINE();
          for (const { variable, reference } of ast.references) {
            printLine(variable, reference);
          }
          if (ast.recordVariable) {
            PRINT_WORD('RECORD');
            printLine(ast.recordVariable);
          }
          c[traqulaIndentation] -= indentInc;
          PRINT_ON_OWN_LINE('}');
          NEW_LINE();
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
 * Copy an operation without the metadata of its operations, such as the query sources that an engine assigns them,
 * which are no part of the query, and which the translation would traverse.
 * @param operation The operation.
 * @return The copy, which shares the terms of the operation.
 */
function withoutMetadata(operation: Algebra.BaseOperation): Algebra.Operation {
  return <Algebra.Operation> new TransformerObject({ ignoreKeys: new Set([ 'metadata' ]) }).transformObject(
    operation,
    (copy) => {
      if (!('metadata' in copy)) {
        return copy;
      }
      const { metadata: _metadata, ...rest } = copy;
      return rest;
    },
    original => 'termType' in original ? { continue: false, copy: false } : {},
  );
}

/**
 * Generate the SPARQL query of an operation of the SPARQL algebra of mappings, with `rml:` and `xsd:` IRIs prefixed.
 * A SOURCE operation is written as `SOURCE <formulation> "<source>" ITERATOR "<iterator>" { ?v "<reference>" . }`,
 * without ITERATOR if it has none, and with `RECORD ?r .` in the block if it binds the position of each record to ?r.
 * @param operation The operation.
 * @return The query.
 */
export function toSparqlWithMappingSources(operation: Algebra.BaseOperation): string {
  const ast = toAstWithMappingSources.algToSparql(createAstContext(), withoutMetadata(operation));
  return generatorWithMappingSources.queryOrUpdate(ast, completeGeneratorContext({})).trim();
}
