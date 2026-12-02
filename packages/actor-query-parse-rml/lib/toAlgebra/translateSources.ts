import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { RmlTranslateIndir } from './core';
import type { RmlLogicalSourceDefinition, RmlReferencingObjectMap } from './model';
import { getLogicalSourceKey } from './modelUtils';
import type { RmlLogicalSourceReferences } from './translateExpressions';
import { translateExpressionMap } from './translateExpressions';

// Translating logical sources and joins into the operations that read the records of a construct.

/**
 * Create the operation reading references from a logical source.
 * @param logicalSource The logical source to read.
 * @param references The references to read, and the variables to bind their values to.
 * @return The RML logical source operation.
 */
export const translateLogicalSource: RmlTranslateIndir<
  'translateLogicalSource',
  MappingSource,
  [RmlLogicalSourceDefinition, RmlLogicalSourceReferences]
> = {
  name: 'translateLogicalSource',
  fun: () => ({ algebraFactory, logicalSources }, logicalSource, references) => algebraFactory.createMappingSource(
    logicalSources.get(getLogicalSourceKey(logicalSource))!,
    references.references,
    logicalSource.iterator,
  ),
};

/**
 * Create the join of the records of a logical source with those of the parent logical source of an object map.
 * @param logicalSource The logical source of the triples map.
 * @param references The references of the logical source, to which those of the join conditions are added.
 * @param objectMap The object map that refers to a parent triples map.
 * @param parentReferences The references of the parent logical source, extended like the child references.
 * @return The join operation.
 * @example objectMap, with join condition rml:child "city_id" ; rml:parent "id"
 * ```text
 * JOIN(
 *   FILTER(BOUND(?joinValue0), EXTEND(people.csv, ?joinValue0 = STR(?reference0))),       # ?reference0 is "city_id"
 *   FILTER(BOUND(?joinValue0), EXTEND(cities.csv, ?joinValue0 = STR(?parentReference0)))  # ?parentReference0 is "id"
 * )
 * ```
 */
export const translateJoin: RmlTranslateIndir<
  'translateJoin',
  Algebra.Operation,
  [RmlLogicalSourceDefinition, RmlLogicalSourceReferences, RmlReferencingObjectMap, RmlLogicalSourceReferences]
> = {
  name: 'translateJoin',
  fun: ({ SUBRULE }) => ({ algebraFactory, dataFactory }, logicalSource, references, objectMap, parentReferences) => {
    // The values of a join condition are equal, so both sides bind them to the same variable
    const joinVariables = objectMap.joinConditions
      .map((_, index) => dataFactory.variable(`joinValue${index}`));

    // Compute the values to join on, which adds their references to those that each side reads
    const childJoinValues = objectMap.joinConditions
      .map(({ child }) => SUBRULE(translateExpressionMap, child, references));
    const parentJoinValues = objectMap.joinConditions
      .map(({ parent }) => SUBRULE(translateExpressionMap, parent, parentReferences));

    const childInput = SUBRULE(
      translateJoinInput,
      SUBRULE(translateLogicalSource, logicalSource, references),
      joinVariables,
      childJoinValues,
    );
    const parentInput = SUBRULE(
      translateJoinInput,
      SUBRULE(translateLogicalSource, objectMap.parentLogicalSource, parentReferences),
      joinVariables,
      parentJoinValues,
    );
    return algebraFactory.createJoin([ childInput, parentInput ]);
  },
};

/**
 * Bind the values of the join conditions on one side of a join, and keep the records that have all of them.
 * @param input The operation of one side of the join.
 * @param joinVariables The variables to bind the values to, one per join condition.
 * @param joinValues The expressions generating the values, one per join condition.
 * @return The input of the join.
 */
export const translateJoinInput: RmlTranslateIndir<
  'translateJoinInput',
  Algebra.Operation,
  [Algebra.Operation, RDF.Variable[], Algebra.Expression[]]
> = {
  name: 'translateJoinInput',
  fun: ({ SUBRULE }) => ({ algebraFactory }, input, joinVariables, joinValues) => {
    if (joinVariables.length === 0) {
      return input;
    }

    for (const [ index, joinVariable ] of joinVariables.entries()) {
      input = algebraFactory.createExtend(input, joinVariable, joinValues[index]);
    }

    // A join would match anything on an unbound variable
    return algebraFactory.createFilter(input, SUBRULE(translateBoundCheck, joinVariables));
  },
};

/**
 * Create the expression that tests if all given variables are bound.
 * @param variables The variables to test.
 * @return The conjunction of a BOUND expression per variable.
 */
export const translateBoundCheck: RmlTranslateIndir<'translateBoundCheck', Algebra.Expression, [RDF.Variable[]]> = {
  name: 'translateBoundCheck',
  fun: () => ({ algebraFactory }, variables) => variables
    .map(variable => algebraFactory
      .createOperatorExpression('bound', [ algebraFactory.createTermExpression(variable) ]))
    .reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ])),
};
