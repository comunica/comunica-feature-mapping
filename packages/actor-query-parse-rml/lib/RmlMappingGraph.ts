import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import {
  RdfStore,
  RdfStoreIndexSortedBlocks,
  TermDictionaryNumberRecordFullTerms,
  TermDictionaryQuotedIndexed,
} from 'rdf-stores';

/**
 * The quads of an RML mapping, in a sorted store indexed for lookups by subject and property, and by property.
 */
export class RmlMappingGraph extends RdfStore<number> {
  /**
   * @param quads The quads of the mapping.
   * @param dataFactory The factory of the terms of the mapping.
   */
  public constructor(quads: Iterable<RDF.Quad>, dataFactory: ComunicaDataFactory) {
    super({
      indexCombinations: [
        [ 'subject', 'predicate', 'object', 'graph' ],
        [ 'predicate', 'subject', 'object', 'graph' ],
      ],
      indexConstructor: options => new RdfStoreIndexSortedBlocks(options),
      dictionary: new TermDictionaryQuotedIndexed(new TermDictionaryNumberRecordFullTerms()),
      dataFactory,
    });
    this.addQuads(quads);
  }

  /**
   * Get the graphs of the mapping, each of which is read as a mapping of its own.
   * @return The distinct graphs, including the default graph if it has triples.
   */
  public getGraphs(): RDF.Term[] {
    return this.getDistinctTerms([ 'graph' ]).map(([ graph ]) => graph);
  }

  /**
   * Get the properties that the mapping uses, in any of its graphs.
   * @return The distinct IRIs of the predicates of the mapping.
   */
  public getProperties(): string[] {
    return this.getDistinctTerms([ 'predicate' ]).map(([ predicate ]) => predicate.value);
  }

  /**
   * Get the distinct subjects that have a value for a property in a graph.
   * @param property The IRI of the property.
   * @param graph The graph to read.
   * @return The subjects, in term order.
   */
  public getSubjects(property: string, graph: RDF.Term): RDF.Term[] {
    return this.getDistinctTerms([ 'subject' ], [ undefined, this.dataFactory.namedNode(property), undefined, graph ])
      .map(([ subject ]) => subject);
  }

  /**
   * Get the distinct values of a property of a subject in a graph.
   * @param subject The subject to read.
   * @param property The IRI of the property.
   * @param graph The graph to read.
   * @return The values.
   */
  public getObjects(subject: RDF.Term, property: string, graph: RDF.Term): RDF.Term[] {
    return this.getDistinctTerms([ 'object' ], [ subject, this.dataFactory.namedNode(property), undefined, graph ])
      .map(([ object ]) => object);
  }

  /**
   * Get the value of a property that a subject has at most once.
   * @param subject The subject to read.
   * @param property The IRI of the property.
   * @param graph The graph to read.
   * @return The value, or undefined if the subject has none.
   * @throws Error if the subject has multiple values for the property.
   */
  public getOptionalObject(subject: RDF.Term, property: string, graph: RDF.Term): RDF.Term | undefined {
    const objects = this.getObjects(subject, property, graph);
    if (objects.length > 1) {
      throw new Error(`Expected at most one <${property}> on ${subject.value} in the RML mapping`);
    }
    return objects[0];
  }

  /**
   * Get the value of a property that a subject has exactly once.
   * @param subject The subject to read.
   * @param property The IRI of the property.
   * @param graph The graph to read.
   * @return The value.
   * @throws Error if the subject does not have exactly one value for the property.
   */
  public getRequiredObject(subject: RDF.Term, property: string, graph: RDF.Term): RDF.Term {
    const object = this.getOptionalObject(subject, property, graph);
    if (!object) {
      throw new Error(`Expected a <${property}> on ${subject.value} in the RML mapping`);
    }
    return object;
  }
}
