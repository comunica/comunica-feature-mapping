import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { ActorOptimizeQueryOperationFoldStaticExpressions } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);

/**
 * An evaluator of `sameTerm` and `strlen` alone, which raises an error for any other expression.
 * @param expression The expression.
 * @return The term it evaluates to.
 */
function evaluate(expression: Algebra.Expression): RDF.Term {
  if (expression.subType === 'operator' && expression.operator === 'sameterm') {
    const [ left, right ] = expression.args.map(evaluate);
    return DF.literal(String(left.equals(right)), DF.namedNode('http://www.w3.org/2001/XMLSchema#boolean'));
  }
  if (expression.subType === 'operator' && expression.operator === 'strlen') {
    return DF.literal(String(evaluate(expression.args[0]).value.length), DF.namedNode('http://www.w3.org/2001/XMLSchema#integer'));
  }
  if (expression.subType === 'term') {
    return expression.term;
  }
  throw new Error(`Cannot evaluate ${expression.subType}`);
}

describe('ActorOptimizeQueryOperationFoldStaticExpressions', () => {
  let actor: ActorOptimizeQueryOperationFoldStaticExpressions;
  let mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
  let context: IActionContext;

  beforeEach(() => {
    mediatorExpressionEvaluatorFactory = <any> {
      mediate: jest.fn(async({ algExpr }: { algExpr: Algebra.Expression }) =>
        ({ evaluate: async() => evaluate(algExpr) })),
    };
    actor = new ActorOptimizeQueryOperationFoldStaticExpressions({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorExpressionEvaluatorFactory,
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  async function fold(query: string): Promise<string> {
    const { operation } = await actor.run({ operation: parseQuery(`PREFIX : <ex://>\n${query}`), context });
    return generateValidQuery(<Algebra.Operation> operation);
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without expressions as it is', async() => {
    const operation = AF.createBgp([ AF.createPattern(DF.variable('s'), DF.variable('p'), DF.variable('o')) ]);
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
  });

  it('should fold a static expression in a BIND', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(STRLEN("ab") AS ?x) }')).resolves
      .toBe(`SELECT ?o ?p ?s ( "2"^^<http://www.w3.org/2001/XMLSchema#integer> AS ?x ) WHERE {
  ?s ?p ?o .
}`);
  });

  it('should fold a static comparison of terms in a FILTER', async() => {
    await expect(fold('SELECT ?s WHERE { ?s ?p ?o FILTER(sameTerm(:a, :b)) }')).resolves.toBe(`SELECT ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`);
  });

  it('should fold a conjunction with a false operand and a disjunction with a true one', async() => {
    await expect(fold('SELECT ?s WHERE { ?s ?p ?o FILTER(isIRI(?s) && sameTerm(:a, :b)) }')).resolves
      .toContain('FILTER ( FALSE )');
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(sameTerm(:a, :a) || isIRI(?s) AS ?x) }')).resolves
      .toContain('( TRUE AS ?x )');
  });

  it('should drop a true conjunct and a false disjunct beside a boolean operand', async() => {
    await expect(fold('SELECT ?s WHERE { ?s ?p ?o FILTER(isIRI(?s) && sameTerm(:a, :a)) }')).resolves
      .toContain('FILTER ( ISIRI( ?s ) )');
    await expect(fold('SELECT ?s WHERE { ?s ?p ?o FILTER(sameTerm(:a, :b) || EXISTS { ?o ?p ?s }) }')).resolves
      .toContain('FILTER ( EXISTS {');
  });

  it('should fold a conjunction of trues and a disjunction of falses without evaluating them', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(sameTerm(:a, :a) && sameTerm(:b, :b) AS ?x) }')).resolves
      .toContain('( TRUE AS ?x )');
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(sameTerm(:a, :b) || sameTerm(:b, :c) AS ?x) }')).resolves
      .toContain('( FALSE AS ?x )');
  });

  it('should keep a true conjunct or false disjunct beside an operand that is not a boolean', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(sameTerm(:a, :a) && ?o AS ?x) }')).resolves
      .toContain('( ( TRUE && ?o ) AS ?x )');
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(sameTerm(:a, :b) || ?o AS ?x) }')).resolves
      .toContain('( ( FALSE || ?o ) AS ?x )');
  });

  it('should drop a true conjunct or false disjunct where only its truth value is read', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND((sameTerm(:a, :a) && STR(?o)) || (STR(?s) && TRUE) AS ?x) }'))
      .resolves.toContain('( ( STR( ?o ) || STR( ?s ) ) AS ?x )');
    await expect(fold('SELECT ?s WHERE { ?s ?p ?o FILTER(sameTerm(:a, :b) || STR(?o)) }')).resolves
      .toContain('FILTER ( STR( ?o ) )');
    await expect(fold('SELECT * WHERE { ?s ?p ?o OPTIONAL { ?o ?q ?r FILTER(sameTerm(:a, :a) && STR(?r)) } }'))
      .resolves.toContain('FILTER ( STR( ?r ) )');
  });

  it('should drop a FILTER whose condition folds to true', async() => {
    await expect(fold('SELECT ?s WHERE { ?s ?p ?o FILTER(sameTerm(:a, :a) && sameTerm(:b, :b)) }')).resolves
      .toBe(`SELECT ?s WHERE {
  ?s ?p ?o .
}`);
  });

  it('should drop an OPTIONAL condition that folds to true, and keep one that does not', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o OPTIONAL { ?o ?q ?r FILTER(sameTerm(:a, :a)) } }')).resolves
      .toBe(`SELECT ?o ?p ?q ?r ?s WHERE {
  ?s ?p ?o .
  OPTIONAL {
    ?o ?q ?r .
  }
}`);
    await expect(fold('SELECT * WHERE { ?s ?p ?o OPTIONAL { ?o ?q ?r FILTER(isIRI(?r)) } }')).resolves
      .toContain('FILTER ( ISIRI( ?r ) )');
  });

  it('should keep a static expression that raises an error, as an error is not false everywhere', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(1 / 0 AS ?x) }')).resolves.toContain('/');
  });

  it('should not evaluate an expression that gives another value in each evaluation', async() => {
    await expect(fold('SELECT * WHERE { ?s ?p ?o BIND(STRLEN(STRUUID()) AS ?x) }')).resolves.toContain('STRUUID');
    expect(mediatorExpressionEvaluatorFactory.mediate).not.toHaveBeenCalled();
  });
});
