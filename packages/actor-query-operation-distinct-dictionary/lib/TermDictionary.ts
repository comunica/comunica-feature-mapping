import type * as RDF from '@rdfjs/types';

const RECENT_TERMS_LIMIT = 1024;

/**
 * Assigns an integer identifier to every distinct RDF term.
 * Equal terms get the same identifier, and different terms get different identifiers.
 */
export class TermDictionary {
  private readonly namedNodes = new Map<string, number>();
  private readonly blankNodes = new Map<string, number>();
  private readonly variables = new Map<string, number>();
  private readonly literalsByDatatypeAndLanguage = new Map<string, Map<string, number>>();
  // Identifier 0 is reserved for the default graph and for absent terms
  private size = 1;
  private readonly recentTerms = new Map<RDF.Term, number>();

  /**
   * Get the identifier of a term, which is assigned on its first occurrence.
   * @param term An RDF term, or undefined for an absent term.
   * @return The identifier of the term.
   */
  public getIdentifier(term: RDF.Term | undefined): number {
    if (term === undefined) {
      return 0;
    }
    // Consecutive quads or bindings often share term objects, which are found without comparing strings
    let identifier = this.recentTerms.get(term);
    if (identifier === undefined) {
      identifier = this.getIdentifierByValue(term);
      if (this.recentTerms.size >= RECENT_TERMS_LIMIT) {
        this.recentTerms.clear();
      }
      this.recentTerms.set(term, identifier);
    }
    return identifier;
  }

  private getIdentifierByValue(term: RDF.Term): number {
    switch (term.termType) {
      case 'NamedNode':
        return this.getEntry(this.namedNodes, term.value);
      case 'BlankNode':
        return this.getEntry(this.blankNodes, term.value);
      case 'Variable':
        return this.getEntry(this.variables, term.value);
      case 'Literal': {
        const key = `${term.datatype.value} ${term.language} ${term.direction ?? ''}`;
        let literals = this.literalsByDatatypeAndLanguage.get(key);
        if (!literals) {
          literals = new Map();
          this.literalsByDatatypeAndLanguage.set(key, literals);
        }
        return this.getEntry(literals, term.value);
      }
      case 'Quad':
        return this.getEntry(this.namedNodes, `<<${[ term.subject, term.predicate, term.object, term.graph ]
          .map(nested => this.getIdentifier(nested)).join(' ')}>>`);
      default:
        return 0;
    }
  }

  private getEntry(entries: Map<string, number>, value: string): number {
    let identifier = entries.get(value);
    if (identifier === undefined) {
      identifier = this.size++;
      entries.set(value, identifier);
    }
    return identifier;
  }
}
