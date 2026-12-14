import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { isMappingSource, mapMappingSources, operationTransformer, renameVariables } from '@comunica/utils-mapping';
import { RmlVocabulary } from '@traqula/algebra-rml-alpha';

// A CSV record has at most one value per column, an xsd:string literal. The lowering does not know this, so it gives
// each map variables of its own, and converts each joined value to a string.

/**
 * Check if an object within an operation is a SOURCE operation of CSV data.
 * @param object An object within an operation.
 * @return If it is a SOURCE operation with the CSV reference formulation.
 */
function isCsvSource(object: object): object is MappingSource {
  return isMappingSource(object) && object.referenceFormulation === RmlVocabulary.CSV;
}

/**
 * Give each column of a CSV SOURCE operation one variable, as the variables of a column have the same value.
 * @param operation A lowered operation, in which each variable of a SOURCE operation is bound by that operation only.
 * @return The operation, with the variables of a column renamed to its first one.
 */
export function shareCsvColumnVariables<T extends Algebra.Operation>(operation: T): T {
  const renames = new Map<string, string>();
  operationTransformer.visitObject(operation, (object) => {
    if (isCsvSource(object)) {
      const columnVariables = new Map<string, string>();
      for (const { variable, reference } of object.references) {
        const columnVariable = columnVariables.get(reference);
        if (columnVariable === undefined) {
          columnVariables.set(reference, variable.value);
        } else {
          renames.set(variable.value, columnVariable);
        }
      }
    }
  });
  const renamed = renameVariables({ astTransformer: operationTransformer }, operation, renames);
  // A renamed variable repeats the first one of its column
  return mapMappingSources(renamed, mappingSource => isCsvSource(mappingSource) ?
      {
        ...mappingSource,
        references: mappingSource.references.filter(({ variable }, index, references) =>
          references.findIndex(other => other.variable.value === variable.value) === index),
      } :
    mappingSource);
}

/**
 * Get the variables that CSV SOURCE operations bind to the values of columns, which are xsd:string literals.
 * @param operation An operation.
 * @return The names of the variables.
 */
export function getCsvValueVariableNames(operation: Algebra.Operation): Set<string> {
  const names = new Set<string>();
  operationTransformer.visitObject(operation, (object) => {
    if (isCsvSource(object)) {
      for (const { variable } of object.references) {
        names.add(variable.value);
      }
    }
  });
  return names;
}
