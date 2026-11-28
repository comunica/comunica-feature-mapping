import type { ComunicaDataFactory } from '@comunica/types';
import type { AlgebraFactory } from '@comunica/utils-algebra';
import { RmlAlgebraFactory } from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';
import type { IndirDef } from '@traqula/core';
import { RmlMappingGraph } from '../RmlMappingGraph';

/**
 * The state that the rules of the translation share.
 */
export interface IRmlAlgebraContext {
  /**
   * The factory to create terms with.
   */
  dataFactory: ComunicaDataFactory;
  /**
   * The factory to create algebra operations with.
   */
  algebraFactory: AlgebraFactory;
  /**
   * The factory to create the RML logical source operations with.
   */
  rmlAlgebraFactory: RmlAlgebraFactory;
  /**
   * The mapping that is being translated.
   */
  mapping: RmlMappingGraph;
  /**
   * The IRI to resolve generated relative IRIs against, unless a triples map defines its own.
   */
  baseIRI?: string;
  /**
   * The IRI to resolve relative source paths against.
   * Without it they are kept as is, so that they are relative to the current working directory.
   */
  mappingDirectory?: string;
}

/**
 * The options to create the context of a translation with.
 */
export type RmlAlgebraContextConfig =
  Pick<IRmlAlgebraContext, 'dataFactory' | 'algebraFactory' | 'baseIRI' | 'mappingDirectory'> & {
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
export function createRmlAlgebraContext(config: RmlAlgebraContextConfig): IRmlAlgebraContext {
  const { mappingQuads, ...context } = config;
  return {
    ...context,
    rmlAlgebraFactory: new RmlAlgebraFactory(),
    mapping: new RmlMappingGraph(mappingQuads),
  };
}

/**
 * A rule of the translation, which calls other rules by name, so that a builder can replace them.
 */
export type RmlAlgebraIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<IRmlAlgebraContext, Name, ReturnType, Params>;
