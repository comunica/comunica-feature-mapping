import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { TypesRml } from './TypesRml';

/**
 * A reference of an RML logical source, and the variable its values are bound to.
 */
export interface RmlLogicalSourceReference {
  variable: RDF.Variable;
  reference: string;
}

/**
 * A non-standard operator to represent the source operator of the RML algebra.
 * It returns one solution per combination of referenced values, for each record the iterator selects in the source.
 * https://arxiv.org/abs/2503.10385
 */
export interface RmlLogicalSourceUnopened extends Algebra.BaseOperation {
  /** TODO */
  type: TypesRml.RML_LOGICAL_SOURCE;
  /** TODO */
  sourceUrl: string;
  /** TODO */
  referenceFormulation: string;
  /** TODO */
  iterator?: string;
  /** TODO */
  references: RmlLogicalSourceReference[];
}
export type RmlLogicalSource = Algebra.Opened<RmlLogicalSourceUnopened>;
