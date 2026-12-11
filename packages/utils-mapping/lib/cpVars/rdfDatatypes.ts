import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';

/** Shared DataFactory instance for creating RDF terms */
export const DF = new DataFactory();

/** XSD namespace URI */
export const xsd = 'http://www.w3.org/2001/XMLSchema#';

/** XSD boolean datatype as a NamedNode */
export const datatypeBoolean = DF.namedNode(`${xsd}boolean`);

/** XSD string datatype as a NamedNode */
export const datatypeString = DF.namedNode(`${xsd}string`);

/** XSD integer datatype as a NamedNode */
export const datatypeInteger = DF.namedNode(`${xsd}integer`);

/**
 * Creates a triple term, its caller vouching that each position holds a term that position admits.
 * @param subject - The subject
 * @param predicate - The predicate
 * @param object - The object
 * @returns the triple term
 */
export function tripleTerm(subject: RDF.Term, predicate: RDF.Term, object: RDF.Term): RDF.Quad {
  return DF.quad(<RDF.Quad_Subject> subject, <RDF.Quad_Predicate> predicate, <RDF.Quad_Object> object);
}

/** The position a triple term holds one of its three components in. */
export type TriplePosition = 'subject' | 'predicate' | 'object';

/** The three positions, in the order a triple term writes them. */
export const triplePositions: readonly TriplePosition[] = [ 'subject', 'predicate', 'object' ];

/**
 * Whether a name is one of the three positions - which is also whether an operator is the accessor that
 * reads it, the two being spelt the same.
 * @param name - The name to check
 * @returns whether it is a {@link TriplePosition}
 */
export function isTriplePosition(name: string): name is TriplePosition {
  return (<readonly string[]> triplePositions).includes(name);
}
