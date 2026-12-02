import type { ComunicaDataFactory } from '@comunica/types';
import type { IndirDef } from '@traqula/core';
import type { RmlMappingGraph } from './RmlMappingGraph';

/**
 * The state that the rules reading a mapping into the model share.
 */
export type RmlReadContext = {
  /**
   * The factory to create terms with.
   */
  dataFactory: ComunicaDataFactory;
  /**
   * The mapping that is being read.
   */
  mapping: RmlMappingGraph;
  /**
   * The IRI to resolve generated relative IRIs against, unless a triples map defines its own.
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
