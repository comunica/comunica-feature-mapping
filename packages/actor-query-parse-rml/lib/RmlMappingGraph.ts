import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import {
  RdfStore,
  RdfStoreIndexSortedBlocks,
  TermDictionaryNumberRecordFullTerms,
  TermDictionaryQuotedIndexed,
} from 'rdf-stores';
import { termToString } from 'rdf-string';

/**
 * The quads of an RML mapping, in a sorted store indexed for lookups by subject and property, and by property.
 * Its lookups read the active graph only.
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
   * The graph that the lookups read, as each graph of the mapping is read as a mapping of its own.
   */
  public activeGraph: RDF.Term = this.dataFactory.defaultGraph();

  /**
   * Get the graphs of the mapping.
   * @return The distinct graphs, including the default graph if it has triples, which comes first,
   * followed by the other graphs in the order of their string form, so that the order does not depend on the store.
   */
  public getGraphs(): RDF.Term[] {
    return this.getDistinctTerms([ 'graph' ])
      .map(([ graph ]) => graph)
      .sort((left, right) => (left.termType === 'DefaultGraph' ? '' : termToString(left))
        .localeCompare(right.termType === 'DefaultGraph' ? '' : termToString(right)));
  }

  /**
   * Get the properties that the active graph uses.
   * @return The distinct IRIs of the predicates of the active graph.
   */
  public getProperties(): string[] {
    return this.getDistinctTerms([ 'predicate' ], [ undefined, undefined, undefined, this.activeGraph ])
      .map(([ predicate ]) => predicate.value);
  }

  /**
   * Get the distinct subjects that have a value for a property in the active graph.
   * @param property The IRI of the property.
   * @return The subjects, in term order.
   */
  public getSubjects(property: string): RDF.Term[] {
    return this.getDistinctTerms(
      [ 'subject' ],
      [ undefined, this.dataFactory.namedNode(property), undefined, this.activeGraph ],
    ).map(([ subject ]) => subject);
  }

  /**
   * Get all values of a property of a subject in the active graph.
   * @param subject The subject to read.
   * @param property The IRI of the property.
   * @return The values, in term order.
   */
  public getObjects(subject: RDF.Term, property: string): RDF.Term[] {
    return this.getQuads(subject, this.dataFactory.namedNode(property), undefined, this.activeGraph)
      .map(quad => quad.object);
  }

  /**
   * Find the first of the given properties that a subject has in the active graph.
   * @param subject The subject to read.
   * @param properties The IRIs of the properties, in the order to try them.
   * @return The IRI of the property, if the subject has any.
   */
  public findProperty(subject: RDF.Term, properties: readonly string[]): string | undefined {
    return properties.find(property =>
      this.countQuads(subject, this.dataFactory.namedNode(property), undefined, this.activeGraph) > 0);
  }

  /**
   * Get the value of a property that a subject has at most once in the active graph.
   * @param subject The subject to read.
   * @param property The IRI of the property.
   * @return The value, or undefined if the subject has none.
   * @throws Error if the subject has multiple values for the property.
   */
  public getOptionalObject(subject: RDF.Term, property: string): RDF.Term | undefined {
    const objects = this.getObjects(subject, property);
    if (objects.length > 1) {
      throw new Error(`Expected at most one <${property}> on ${subject.value} in the RML mapping`);
    }
    return objects[0];
  }

  /**
   * Get the value of a property that a subject has exactly once in the active graph.
   * @param subject The subject to read.
   * @param property The IRI of the property.
   * @return The value.
   * @throws Error if the subject does not have exactly one value for the property.
   */
  public getRequiredObject(subject: RDF.Term, property: string): RDF.Term {
    const object = this.getOptionalObject(subject, property);
    if (!object) {
      throw new Error(`Expected a <${property}> on ${subject.value} in the RML mapping`);
    }
    return object;
  }
}
