import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceArgs,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import {
  ActorResolveMappingSource,
  RML_REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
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
    const parser = new SparqlJsonParser({
      dataFactory,
      prefixVariableQuestionMark: false,
      suppressMissingStreamResultsError: false,
    });
    const solutionStream = parser.parseJsonResultsStream(data);
    // The parser only pipes the data into itself, so closing the solutions closes the data here
    solutionStream.on('close', () => (<NodeJS.ReadableStream & { destroy: () => void }> data).destroy());

    const referencedValues: AsyncIterator<MappingReferencedValues> = wrap<IBindings>(
      solutionStream,
      { autoStart: false },
    ).transform({
      autoStart: false,
      transform(solution, done, push) {
        try {
          push(ActorResolveMappingSourceSparqlJson.getReferencedValues(solution, references, dataFactory));
        } catch (error: unknown) {
          referencedValues.destroy(<Error> error);
        }
        done();
      },
    });
    return { referencedValues };
  }

  /**
   * Select the referenced variables of a solution.
   * @param solution The terms of a solution by variable name.
   * @param references The variable names to select.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the solution, where an unbound variable has none.
   * @throws Error for a triple term, which has no value as literal.
   */
  public static getReferencedValues(
    solution: IBindings,
    references: string[],
    dataFactory: ComunicaDataFactory,
  ): MappingReferencedValues {
    const referencedValues: MappingReferencedValues = {};
    for (const reference of references) {
      const term = solution[reference];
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
   * @return The literal itself, or the string of an IRI or the label of a blank node.
   * @throws Error for a triple term, which has no value as literal.
   */
  public static toLiteral(term: RDF.Term, dataFactory: ComunicaDataFactory): RDF.Literal {
    switch (term.termType) {
      case 'Literal':
        return term;
      case 'NamedNode':
      case 'BlankNode':
        return dataFactory.literal(term.value);
      default:
        throw new Error('A reference selected a triple term instead of a value');
    }
  }
}
