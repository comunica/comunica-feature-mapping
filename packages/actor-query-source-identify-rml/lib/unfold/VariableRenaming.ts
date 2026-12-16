import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { mapOperationVariables } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { mapTermsNested, TRIPLE_TERM_NAMES } from 'rdf-terms';

/**
 * Create a supply of variables that are no variables of a quad pattern.
 * @param dataFactory The factory to create terms with.
 * @param patternVariables The variables of the pattern.
 * @return Creates another variable on every call.
 */
export function createVariableSupply(
  dataFactory: ComunicaDataFactory,
  patternVariables: RDF.Variable[],
): () => RDF.Variable {
  let variableCount = 0;
  return () => {
    let variable = dataFactory.variable(`view${variableCount++}`);
    while (patternVariables.some(patternVariable => patternVariable.equals(variable))) {
      variable = dataFactory.variable(`view${variableCount++}`);
    }
    return variable;
  };
}

/**
 * The new names of the variables of a view definition, which bring them in the scope of a quad pattern.
 * A head variable can be named after the pattern variable at its position, so that the body binds that one itself.
 * Every other variable gets a fresh name, which is none of the pattern.
 * No two variables get the same name, so the renamed body means the same: merging two variables would change what
 * OPTIONAL, UNION, MINUS, VALUES, BIND and subqueries give, so other equalities are left to `FILTER(sameTerm)`.
 * @example pattern `?s ex:name ?n` over head `?x ex:name ?y`, of a body that also binds `?z`:
 *   `?x` is `?s`, `?y` is `?n`, and `?z` is `?view0`.
 */
export class VariableRenaming {
  /**
   * View def var to new value. The new name of each variable of the view definition so far.
   */
  private readonly names = new Map<string, RDF.Variable>();
  /**
   * A set: of pattern vars that have been used in variable renaming.
   */
  private readonly namesakes = new Map<string, RDF.Variable>();

  /**
   * @param createVariable Creates a variable that is no variable of the pattern.
   */
  public constructor(private readonly createVariable: () => RDF.Variable) {}

  /**
   * The variables of the pattern that the renamed body binds, as a head variable is named after them.
   */
  public get patternVariables(): RDF.Variable[] {
    return [ ...this.namesakes.values() ];
  }

  /**
   * Name a head variable after the pattern variable at its position, if neither is named yet, also within triple terms.
   * To not depend on the order of the positions, this is done for all positions before any other variable is renamed:
   * `?s ex:p ?o` over head `?x ?y ?y` renames `?y` to `?o`, not to a fresh variable.
   * @param patternTerm A term of the pattern.
   * @param headTerm The term of the head at the same position.
   */
  public nameAfterPattern(patternTerm: RDF.Term, headTerm: RDF.Term): void {
    if (patternTerm.termType === 'Variable' && headTerm.termType === 'Variable') {
      // Two vars, pattern has not been used yet, and head has not gotten a target
      if (!this.namesakes.has(patternTerm.value) && !this.names.has(headTerm.value)) {
        this.namesakes.set(patternTerm.value, patternTerm);
        this.names.set(headTerm.value, patternTerm);
      }
    } else if (patternTerm.termType === 'Quad' && headTerm.termType === 'Quad') {
      for (const position of TRIPLE_TERM_NAMES) {
        this.nameAfterPattern(patternTerm[position], headTerm[position]);
      }
    }
  }

  /**
   * Get the new name of a variable of the view definition, which is a fresh variable unless it is named already.
   * A fresh variable may share the name of a variable that is still to be renamed itself:
   * it only has to differ from the variables of the pattern.
   * @param variable A variable of the view definition.
   * @return Its new name.
   */
  public rename(variable: RDF.Variable): RDF.Variable {
    let name = this.names.get(variable.value);
    if (!name) {
      name = this.createVariable();
      this.names.set(variable.value, name);
    }
    return name;
  }

  /**
   * Copy the head of the view definition with its variables renamed, also within triple terms.
   * @param head The head.
   * @return The quad that the renamed body generates per solution.
   */
  public renameHead(head: RDF.BaseQuad): RDF.BaseQuad {
    return mapTermsNested<RDF.BaseQuad>(head, term => term.termType === 'Variable' ? this.rename(term) : term);
  }

  /**
   * Key values by the new names of the variables that they are keyed by, for the variables that are named already,
   * such as all those of the head once it is renamed.
   * @param values Values keyed by the names of variables of the view definition.
   * @return The values of the variables that are named, keyed by their new names.
   */
  public renameKeys<T>(values: ReadonlyMap<string, T>): Map<string, T> {
    const renamed = new Map<string, T>();
    for (const [ name, value ] of values) {
      const newName = this.names.get(name);
      if (newName) {
        renamed.set(newName.value, value);
      }
    }
    return renamed;
  }

  /**
   * Copy the body of the view definition with its variables renamed.
   * @param body The body.
   * @return The operation whose solutions are in the scope of the pattern.
   */
  public renameBody(body: Algebra.Operation): Algebra.Operation {
    return mapOperationVariables(body, variable => this.rename(variable));
  }
}
