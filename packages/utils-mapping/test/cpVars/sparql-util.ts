import { toAlgebra, toAst } from '@traqula/algebra-sparql-1-2';
import { Algebra, AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { GeneratorBuilder } from '@traqula/core';
import { sparql12GeneratorBuilder } from '@traqula/generator-sparql-1-2';
import { Parser } from '@traqula/parser-sparql-1-2';
import { completeGeneratorContext } from '@traqula/rules-sparql-1-2';
import type { Query } from '@traqula/rules-sparql-1-2';
import { createTransformationContext, operationTransformer } from '../../lib';
import { createFilterFalse } from '../../lib/cpVars/operationhelpers';
import { datatypeBoolean, datatypeString } from '../../lib/cpVars/rdfDatatypes';

const parser = new Parser();
const context = createTransformationContext(new AlgebraFactory());
const literalRule = sparql12GeneratorBuilder.getRule('rdfLiteral');
// Booleans and strings are written without their datatype, so expected queries are shorter.
const shortLiteralRule: typeof literalRule = {
  name: 'rdfLiteral',
  gImpl: $ => (ast, c) => {
    const datatype = typeof ast.langOrIri === 'object' ? ast.langOrIri.value : undefined;
    const value = ast.value.toUpperCase();
    if (datatype === datatypeBoolean.value && (value === 'TRUE' || value === 'FALSE')) {
      c.astFactory.printFilter(ast, () => $.PRINT_WORD(value));
    } else if (datatype === datatypeString.value) {
      literalRule.gImpl($)({ ...ast, langOrIri: undefined }, c);
    } else {
      literalRule.gImpl($)(ast, c);
    }
  },
};
const generator = GeneratorBuilder.create(sparql12GeneratorBuilder).patchRule(shortLiteralRule).build();

/**
 * Parse a query into SPARQL algebra.
 * @param query The query.
 * @param quads Whether a GRAPH is the graph of each pattern in it rather than an operation of its own.
 * @return Its algebra.
 */
export function parseQuery(query: string, quads = false): Algebra.Operation {
  return toAlgebra(parser.parse(query), { quads, blankToVariable: true });
}

/**
 * Generate the query of an operation.
 * @param operation The operation.
 * @return The query.
 */
export function generateQuery(operation: Algebra.Operation): string {
  // SPARQL cannot write the union without operands that Comunica writes for no solutions, so it is FILTER(FALSE) here.
  const printable = operationTransformer.transformNode<'unsafe', Algebra.Operation>(operation, {
    [Algebra.Types.UNION]: { transform: union => union.input.length === 0 ? createFilterFalse(context) : union },
  });
  return generator.queryOrUpdate(<Query> toAst(printable), completeGeneratorContext({})).trim();
}

/**
 * Generate the query of an operation, and check that it parses.
 * @param operation The operation.
 * @return The query.
 */
export function generateValidQuery(operation: Algebra.Operation): string {
  const query = generateQuery(operation);
  parser.parse(query);
  return query;
}
