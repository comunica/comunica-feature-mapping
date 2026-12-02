import type { ComunicaDataFactory, IQuerySourceWrapper } from '@comunica/types';
import type { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { IndirDef } from '@traqula/core';
import { RmlMappingGraph } from '../RmlMappingGraph';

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
 * The state that the rules translating the model into algebra share.
 */
export type RmlTranslateContext = Pick<RmlReadContext, 'dataFactory'> & {
  /**
   * The factory to create algebra operations with, including the RML logical source.
   */
  algebraFactory: MappingAlgebraFactory;
  /**
   * The identified logical sources of the triples maps, by the key that {@link getLogicalSourceKey} gives.
   */
  logicalSources: Map<string, IQuerySourceWrapper>;
};

/**
 * The options to create the context of reading a mapping with.
 */
export type RmlReadContextConfig = Omit<RmlReadContext, 'mapping'> & {
  /**
   * The quads of the RML mapping to read.
   */
  mappingQuads: RDF.Quad[];
};

/**
 * Create the context of reading a mapping.
 * @param config The quads of the mapping, the factory, and the IRIs to resolve relative IRIs and paths against.
 * @return The context that the rules reading the mapping share.
 */
export function createRmlReadContext(config: RmlReadContextConfig): RmlReadContext {
  const { mappingQuads, ...context } = config;
  return {
    ...context,
    mapping: new RmlMappingGraph(mappingQuads, context.dataFactory),
  };
}

/**
 * A rule that reads a mapping into the model, which calls other rules by name, so that a builder can replace them.
 */
export type RmlReadIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<RmlReadContext, Name, ReturnType, Params>;

/**
 * A rule that translates the model into algebra, which calls other rules by name, so that a builder can replace them.
 */
export type RmlTranslateIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<RmlTranslateContext, Name, ReturnType, Params>;
