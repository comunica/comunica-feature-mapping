import type * as RDF from '@rdfjs/types';
import type { IndirDef } from '@traqula/core';
import type { RmlMappingGraph } from './RmlMappingGraph';

/**
 * The state that the rules reading a mapping into the model share.
 */
export type RmlReadContext = {
  /**
   * The factory to create terms with.
   */
  dataFactory: RDF.DataFactory;
  /**
   * The mapping that is being read.
   */
  mapping: RmlMappingGraph;
  /**
   * The IRI that generated relative IRIs follow, unless a triples map defines its own. RML prepends it instead of
   * resolving against it, so it should end in a slash. Without it, it is the default base IRI of RML-Core.
   */
  baseIRI?: string;
  /**
   * The IRI to resolve source paths with root rml:MappingDirectory against.
   * Without it they are kept as is, so that they are relative to the current working directory.
   */
  mappingDirectory?: string;
};

/**
 * A rule that reads a mapping into the model, which calls other rules by name, so that a builder can replace them.
 */
export type RmlReadIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<RmlReadContext, Name, ReturnType, Params>;
