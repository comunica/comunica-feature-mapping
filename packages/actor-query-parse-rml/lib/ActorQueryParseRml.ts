import type { IActionQueryParse, IActorQueryParseArgs, IActorQueryParseOutput } from '@comunica/bus-query-parse';
import { ActorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type { MediatorRdfParseHandle } from '@comunica/bus-rdf-parse';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { Readable } from 'readable-stream';
import { identifyMappingSources } from './identifyMappingSources';
import { RmlMappingTranslator } from './RmlMappingTranslator';

/**
 * A comunica RML Query Parse Actor.
 * It parses an RML mapping in any RDF serialization (Turtle by default)
 * into an operation that constructs the quads the mapping generates.
 */
export class ActorQueryParseRml extends ActorQueryParse {
  public readonly mediatorRdfParse: MediatorRdfParseHandle;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  public readonly mappingTranslator: RmlMappingTranslator;

  public constructor(args: IActorQueryParseRmlArgs) {
    super(args);
    this.mediatorRdfParse = args.mediatorRdfParse;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
    this.mappingTranslator = new RmlMappingTranslator();
  }

  public async test(action: IActionQueryParse): Promise<TestResult<IActorTest>> {
    if (action.queryFormat?.language !== 'rml') {
      return failTest('This actor can only parse RML mappings');
    }
    return passTestVoid();
  }

  public async run(action: IActionQueryParse): Promise<IActorQueryParseOutput> {
    const constructs = this.mappingTranslator.translateConstructs(await this.parseMapping(action), action.context);
    const identifiedConstructs = await identifyMappingSources(
      constructs,
      this.mediatorQuerySourceIdentify,
      action.context,
    );
    const algebraFactory = new AlgebraFactory(action.context.getSafe(KeysInitQuery.dataFactory));
    return { operation: ActorQueryParseRml.createDistinctQuads(identifiedConstructs, algebraFactory) };
  }

  /**
   * Combine constructs into one operation that gives each of their quads once, which Comunica can evaluate, though
   * SPARQL has no union or distinct of quads.
   * @param constructs The constructs.
   * @param algebraFactory The factory of the SPARQL algebra.
   * @return The distinct union of the constructs.
   */
  public static createDistinctQuads(constructs: Algebra.Construct[], algebraFactory: AlgebraFactory): Algebra.Distinct {
    if (constructs.length === 0) {
      return algebraFactory.createDistinct(algebraFactory.createConstruct(algebraFactory.createValues([], []), []));
    }
    const quads = constructs.length === 1 ? constructs[0] : algebraFactory.createUnion(constructs);
    return algebraFactory.createDistinct(quads);
  }

  /**
   * Parse the mapping of an action into quads, with the base IRI of its context.
   * @param action The action with the mapping.
   * @return The quads of the mapping.
   */
  public async parseMapping(action: IActionQueryParse): Promise<RDF.Quad[]> {
    const { handle } = await this.mediatorRdfParse.mediate({
      context: action.context,
      handle: {
        data: Readable.from([ action.query ]),
        metadata: { baseIRI: action.context.get(KeysInitQuery.baseIRI) },
        context: action.context,
      },
      handleMediaType: action.context.get(KeysQueryParseMapping.mappingMediaType) ?? 'text/turtle',
    });
    return arrayifyStream(handle.data);
  }
}

export interface IActorQueryParseRmlArgs extends IActorQueryParseArgs {
  /**
   * The mediator to parse the RML mapping with.
   */
  mediatorRdfParse: MediatorRdfParseHandle;
  /**
   * The mediator to identify the logical sources of the mapping with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
}
