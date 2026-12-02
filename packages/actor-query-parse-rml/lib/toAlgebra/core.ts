import type { ComunicaDataFactory } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import type { IndirDef } from '@traqula/core';
import { RmlAlgebraFactory } from '../rmlAlgebra';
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
 * The state that the rules translating the model into the RML algebra share.
 */
export type RmlTranslateContext = Pick<RmlReadContext, 'dataFactory'> & {
  /**
   * The factory to create the operators and expressions of the RML algebra with.
   */
  algebraFactory: RmlAlgebraFactory;
  /**
   * The number of attributes created so far, so that each new one is fresh.
   */
  attributeCount: number;
};

/**
 * The state that all rules of the translation share, to both read a mapping and translate it.
 */
export type RmlAlgebraContext = RmlReadContext & RmlTranslateContext;

/**
 * The options to create the context of a translation with.
 */
export type RmlAlgebraContextConfig =
  Pick<RmlAlgebraContext, 'dataFactory' | 'baseIRI' | 'mappingDirectory'> &
  Partial<Pick<RmlAlgebraContext, 'algebraFactory'>> & {
    /**
     * The quads of the RML mapping to translate.
     */
    mappingQuads: RDF.Quad[];
  };

/**
 * Create the context of the translation of a mapping.
 * @param config The quads of the mapping, the factories, and the IRIs to resolve relative IRIs and paths against.
 * @return The context that the rules of the translation share.
 */
export function createRmlAlgebraContext(config: RmlAlgebraContextConfig): RmlAlgebraContext {
  const { mappingQuads, algebraFactory, ...context } = config;
  return {
    ...context,
    algebraFactory: algebraFactory ?? new RmlAlgebraFactory(),
    mapping: new RmlMappingGraph(mappingQuads, context.dataFactory),
    attributeCount: 0,
  };
}

/**
 * A rule that reads a mapping into the model, which calls other rules by name, so that a builder can replace them.
 */
export type RmlReadIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<RmlReadContext, Name, ReturnType, Params>;

/**
 * A rule that translates the model into the RML algebra, which calls other rules by name, so that a builder can
 * replace them.
 */
export type RmlTranslateIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<RmlTranslateContext, Name, ReturnType, Params>;

/**
 * A rule that both reads a mapping and translates it, which calls other rules by name.
 */
export type RmlAlgebraIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<RmlAlgebraContext, Name, ReturnType, Params>;
