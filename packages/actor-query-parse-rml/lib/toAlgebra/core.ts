import type { ComunicaDataFactory } from '@comunica/types';
import type { AlgebraFactory } from '@comunica/utils-algebra';
import { RmlAlgebraFactory } from '@comunica/utils-rml';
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
   * The mapping that is being translated, which the root rule sets.
   */
  mapping: RmlMappingGraph;
  /**
   * The IRI to resolve generated relative IRIs against, unless a triples map defines its own.
   */
  baseIRI?: string;
  /**
   * The IRI to resolve relative source paths against, which are kept as is without it.
   */
  mappingDirectory?: string;
}

/**
 * The options to create the context of a translation with.
 */
export type RmlAlgebraContextConfig =
  Pick<IRmlAlgebraContext, 'dataFactory' | 'algebraFactory' | 'baseIRI' | 'mappingDirectory'>;

/**
 * Create the context of a translation.
 * @param config The factories, and the IRIs to resolve relative IRIs and paths against.
 * @return A context without a mapping, which the root rule sets.
 */
export function createRmlAlgebraContext(config: RmlAlgebraContextConfig): IRmlAlgebraContext {
  return {
    ...config,
    rmlAlgebraFactory: new RmlAlgebraFactory(),
    mapping: new RmlMappingGraph([]),
  };
}

/**
 * A rule of the translation, which calls other rules by name, so that a builder can replace them.
 */
export type RmlAlgebraIndir<Name extends string, ReturnType, Params extends any[]> =
  IndirDef<IRmlAlgebraContext, Name, ReturnType, Params>;
