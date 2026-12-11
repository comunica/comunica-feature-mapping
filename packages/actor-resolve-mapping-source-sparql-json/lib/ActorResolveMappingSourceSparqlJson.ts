import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceArgs,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import {
  ActorResolveMappingSource,
  mapReferencedValues,
  RML_REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import { wrap } from 'asynciterator';
import type { IBindings } from 'sparqljson-parse';
import { SparqlJsonParser } from 'sparqljson-parse';

/**
 * A comunica SPARQL JSON Resolve Mapping Source Actor.
 * Each solution of SPARQL JSON results is a record, and a reference is a variable name.
 */
export class ActorResolveMappingSourceSparqlJson extends ActorResolveMappingSource {
  public readonly referenceFormulation = RML_REFERENCE_FORMULATION_SPARQL_RESULTS_JSON;
  public override readonly mediaType = 'application/sparql-results+json';

  public constructor(args: IActorResolveMappingSourceArgs) {
    super(args);
  }

  public async run(action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    const { data, references } = action;
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    // Missing results go undetected, as the parser checks for them when the data ends, before it parsed its buffer.
    // Results without the variables of the references, such as those of an ASK query, are rejected instead.
    const solutionStream = new SparqlJsonParser({ dataFactory }).parseJsonResultsStream(data);
    solutionStream.on('variables', (variables: RDF.Variable[]) => {
      const names = variables.map(variable => variable.value);
      const unknownReference = references.find(reference => !names.includes(reference));
      if (unknownReference !== undefined) {
        solutionStream.emit('error', new Error(`The SPARQL results have no variable '${unknownReference}', only [${
          names.join(', ')}]`));
      }
    });
    // The parser only pipes the data into itself, so the data is closed here when the solutions close or fail
    const destroyData = (): void => (<NodeJS.ReadableStream & { destroy: () => void }> data).destroy();
    solutionStream.on('close', destroyData).on('error', destroyData);

    return {
      referencedValues: mapReferencedValues(
        wrap<IBindings>(solutionStream, { autoStart: false }),
        solution => ActorResolveMappingSourceSparqlJson.getReferencedValues(solution, references, dataFactory),
      ),
    };
  }

  /**
   * Select the referenced variables of a solution.
   * @param solution The terms of a solution by variable name.
   * @param references The variable names to select.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the solution, where an unbound variable has none.
   * @throws Error for a blank node or triple term, which has no value outside the results.
   */
  public static getReferencedValues(
    solution: IBindings,
    references: string[],
    dataFactory: ComunicaDataFactory,
  ): MappingReferencedValues {
    const referencedValues: MappingReferencedValues = {};
    for (const reference of references) {
      // A solution is a plain object, of which inherited members such as `constructor` are no variables
      const term = Object.hasOwn(solution, reference) ? solution[reference] : undefined;
      if (term) {
        referencedValues[reference] = [ ActorResolveMappingSourceSparqlJson.toLiteral(term, dataFactory) ];
      }
    }
    return referencedValues;
  }

  /**
   * Convert a term of a solution to a literal.
   * @param term The term.
   * @param dataFactory The factory to create literals with.
   * @return The literal itself, or the string of an IRI.
   * @throws Error for a blank node or triple term, which has no value outside the results.
   */
  public static toLiteral(term: RDF.Term, dataFactory: ComunicaDataFactory): RDF.Literal {
    switch (term.termType) {
      case 'Literal':
        return term;
      case 'NamedNode':
        return dataFactory.literal(term.value);
      default:
        throw new Error('A reference selected a blank node or triple term, which has no value outside the results');
    }
  }
}
