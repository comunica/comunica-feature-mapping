import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';

/**
 * The IRIs of the results formats of SPARQL, which are the reference formulations of SELECT queries.
 */
export const REFERENCE_FORMULATION_SPARQL_RESULTS_CSV = 'http://www.w3.org/ns/formats/SPARQL_Results_CSV';
export const REFERENCE_FORMULATION_SPARQL_RESULTS_JSON = 'http://www.w3.org/ns/formats/SPARQL_Results_JSON';

/**
 * The expressions of a reference over the term of a variable in a solution.
 */
export interface IReferenceExpressions {
  /**
   * If the term has a value for the reference.
   */
  hasValue: Algebra.Expression;
  /**
   * The value as a plain literal, as the results format gives it.
   */
  value: Algebra.Expression;
}

/**
 * Creates the expressions of a reference over the term of a variable.
 */
export type ReferenceExpressionsFactory = (term: Algebra.Expression, build: ExpressionBuilder) => IReferenceExpressions;

/**
 * Creates the expressions of operators and terms.
 */
interface ExpressionBuilder {
  call: (operator: string, ...args: Algebra.Expression[]) => Algebra.Expression;
  literal: (value: string) => Algebra.Expression;
  iri: (value: string) => Algebra.Expression;
}

/**
 * The string of an IRI or of the lexical form of a literal. Blank nodes and triple terms have none, as the label of a
 * blank node is not the same in each read, and a triple term is no string.
 */
const TERM_STRING: ReferenceExpressionsFactory = (term, { call }) => ({
  hasValue: call('||', call('isiri', term), call('isliteral', term)),
  value: call('str', term),
});

/**
 * The fields of a term in SPARQL JSON results, which a reference such as `name.value` selects.
 */
const SPARQL_JSON_FIELDS: Record<string, ReferenceExpressionsFactory> = {
  value: TERM_STRING,
  type: (term, { call, literal }) => ({
    hasValue: call('bound', term),
    value: call('if', call('isiri', term), literal('uri'), call('if', call('isblank', term), literal('bnode'), call(
      'if',
      call('isliteral', term),
      literal('literal'),
      literal('triple'),
    ))),
  }),
  datatype: (term, { call, literal, iri }) => ({
    // A string or a language-tagged string has no datatype in the results
    hasValue: call(
      '&&',
      call('=', call('lang', term), literal('')),
      call('!=', call('datatype', term), iri(XSD_STRING)),
    ),
    value: call('str', call('datatype', term)),
  }),
  'xml:lang': (term, { call, literal }) => ({
    hasValue: call('!=', call('lang', term), literal('')),
    value: call('lang', term),
  }),
};

/**
 * Select the variable of a reference, as the results format gives values: in CSV, a reference is a variable, and in
 * JSON, a variable and a field of its term, such as `name.value`.
 * @param reference The reference.
 * @param referenceFormulation The IRI of the results format.
 * @param variables The names of the variables that the query binds.
 * @return The name of the variable, and the expressions of the reference over its term.
 * @throws Error if the reference selects no value in the results format.
 */
export function selectReference(
  reference: string,
  referenceFormulation: string,
  variables: string[],
): [variable: string, createExpressions: ReferenceExpressionsFactory] {
  if (referenceFormulation === REFERENCE_FORMULATION_SPARQL_RESULTS_CSV) {
    if (!variables.includes(reference)) {
      throw new Error(`The SPARQL query has no variable '${reference}', only [${variables.join(', ')}]`);
    }
    return [ reference, TERM_STRING ];
  }
  // A variable has no dot, so the first one starts the field
  const dot = reference.indexOf('.');
  const variable = reference.slice(0, dot);
  const field = reference.slice(dot + 1);
  if (dot < 0 || !Object.hasOwn(SPARQL_JSON_FIELDS, field) || !variables.includes(variable)) {
    throw new Error(`The reference '${reference}' is not a field of a variable in SPARQL JSON results, ` +
      `such as name.value, of the variables [${variables.join(', ')}]`);
  }
  return [ variable, SPARQL_JSON_FIELDS[field] ];
}

/**
 * Create the expressions of a reference over the term of a variable.
 * @param createExpressions The factory of the expressions of the reference, by {@link selectReference}.
 * @param variable The variable.
 * @param algebraFactory The factory to create expressions with.
 * @param dataFactory The factory to create terms with.
 * @return If the term has a value for the reference, and that value.
 */
export function createReferenceExpressions(
  createExpressions: ReferenceExpressionsFactory,
  variable: RDF.Variable,
  algebraFactory: AlgebraFactory,
  dataFactory: ComunicaDataFactory,
): IReferenceExpressions {
  return createExpressions(algebraFactory.createTermExpression(variable), {
    call: (operator, ...args) => algebraFactory.createOperatorExpression(operator, args),
    literal: value => algebraFactory.createTermExpression(dataFactory.literal(value)),
    iri: value => algebraFactory.createTermExpression(dataFactory.namedNode(value)),
  });
}
