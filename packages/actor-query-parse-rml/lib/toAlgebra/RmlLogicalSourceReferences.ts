import type { ComunicaDataFactory } from '@comunica/types';
import type { RmlLogicalSourceReference } from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';

/**
 * The references to read from a logical source, each bound to a variable of its own.
 */
export class RmlLogicalSourceReferences {
  public readonly references: RmlLogicalSourceReference[] = [];

  /**
   * @param dataFactory The factory to create variables with.
   * @param variablePrefix The prefix of the variable names, which differs between the sources of a join.
   */
  public constructor(
    private readonly dataFactory: ComunicaDataFactory,
    private readonly variablePrefix: string,
  ) {}

  /**
   * Get the variable that the values of a reference are bound to.
   * @param reference The reference to read.
   * @return The variable of the reference, which stays unbound for records without a value.
   * @example
   * ```text
   * getVariable("name") → ?reference0
   * getVariable("age")  → ?reference1
   * getVariable("name") → ?reference0, as the reference is already read
   * ```
   */
  public getVariable(reference: string): RDF.Variable {
    let variable = this.references.find(entry => entry.reference === reference)?.variable;
    if (!variable) {
      variable = this.dataFactory.variable(`${this.variablePrefix}${this.references.length}`);
      this.references.push({ variable, reference });
    }
    return variable;
  }
}
