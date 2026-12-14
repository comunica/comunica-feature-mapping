import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { isMappingSource, mapMappingSources, operationTransformer, renameVariables } from '@comunica/utils-mapping';
import { RmlVocabulary } from '@traqula/algebra-rml-alpha';

/**
 * Check if an object within an operation is a SOURCE operation of CSV data.
 * @param object An object within an operation.
 * @return If it is a SOURCE operation with the CSV reference formulation.
 */
function isCsvSource(object: object): object is MappingSource {
  return isMappingSource(object) && object.referenceFormulation === RmlVocabulary.CSV;
}

/**
 * Give each column of a CSV SOURCE operation one variable, as a CSV record has at most one value per column.
 * @param operation A lowered operation, in which each variable of a SOURCE operation is bound by that operation only.
 * @return The operation, with the variables of a column renamed to its first one.
 */
export function shareCsvColumnVariables<T extends Algebra.Operation>(operation: T): T {
  const renames = new Map<string, string>();
  const withColumnVariables = mapMappingSources(operation, (mappingSource) => {
    if (!isCsvSource(mappingSource)) {
      return mappingSource;
    }
    const columnVariables = new Map<string, string>();
    const references = mappingSource.references.filter(({ variable, reference }) => {
      const columnVariable = columnVariables.get(reference);
      if (columnVariable === undefined) {
        columnVariables.set(reference, variable.value);
        return true;
      }
      renames.set(variable.value, columnVariable);
      return false;
    });
    return { ...mappingSource, references };
  });
  return renames.size === 0 ?
    operation :
    renameVariables({ astTransformer: operationTransformer }, withColumnVariables, renames);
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
