import { RmlMappingTranslator } from '@comunica/actor-query-parse-rml';
import type { MediatorDereferenceRdf } from '@comunica/bus-dereference-rdf';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoidWithSideData } from '@comunica/core';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import arrayifyStream from 'arrayify-stream';
import { QuerySourceRml } from './QuerySourceRml';
import type { IQuerySourceUnidentifiedRml } from './QuerySourceUnidentifiedRml';
import { isQuerySourceUnidentifiedRml } from './QuerySourceUnidentifiedRml';

/**
 * Visits only the operations whose pre-visitor asks to continue.
 */
const shallowTransformer = algebraUtils.algebraTransformer({ continue: false });

/**
 * A comunica RML Query Source Identify Actor.
 * It identifies an RML mapping as a view with the quads that the mapping generates.
 */
export class ActorQuerySourceIdentifyRml extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedRml> {
  public readonly mediatorDereferenceRdf: MediatorDereferenceRdf;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  public readonly mediatorQueryOperation: MediatorQueryOperation;
  private readonly mappingTranslator: RmlMappingTranslator;

  public constructor(args: IActorQuerySourceIdentifyRmlArgs) {
    super(args);
    this.mediatorDereferenceRdf = args.mediatorDereferenceRdf;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
    this.mappingTranslator = new RmlMappingTranslator(args.mediatorQuerySourceIdentify);
  }

  public async test(action: IActionQuerySourceIdentify): Promise<TestResult<IActorTest, IQuerySourceUnidentifiedRml>> {
    const { querySourceUnidentified } = action;
    if (!isQuerySourceUnidentifiedRml(querySourceUnidentified)) {
      return failTest(`${this.name} requires a query source of type rml with the URL of a mapping as value.`);
    }
    return passTestVoidWithSideData(querySourceUnidentified);
  }

  public async run(
    action: IActionQuerySourceIdentify,
    { value, baseIRI, blankNodeScope, asVirtualBag, context: sourceContext }: IQuerySourceUnidentifiedRml,
  ): Promise<IActorQuerySourceIdentifyOutput> {
    // The context of the source can hold what is needed to fetch the mapping, such as credentials
    let context = sourceContext ? action.context.merge(sourceContext) : action.context;
    const { data, url } = await this.mediatorDereferenceRdf.mediate({ url: value, context });
    const mappingQuads: RDF.Quad[] = await arrayifyStream(data);

    context = context
      .set(KeysInitQuery.baseIRI, baseIRI ?? url)
      .set(KeysQueryParseMapping.mappingDirectory, new URL('.', url).href)
      .set(KeysQueryParseMapping.blankNodeScope, blankNodeScope ?? url);
    // Only a mapping that is a local file itself can make this engine read local files
    if (!url.startsWith('file:')) {
      context = context.set(KeysDereference.blockFileAccess, true);
    }
    const operation = await this.mappingTranslator.translate(mappingQuads, context);

    // The quads of the view are those of the construct operations of the mapping, which the translator puts
    // in a distinct union
    const viewDefinitions: Algebra.Construct[] = [];
    const visitInput = { preVisitor: () => ({ continue: true }) };
    shallowTransformer.visitNode(operation, {
      [Algebra.Types.DISTINCT]: visitInput,
      [Algebra.Types.UNION]: visitInput,
      [Algebra.Types.CONSTRUCT]: { visitor: construct => viewDefinitions.push(construct) },
    });

    return {
      querySource: {
        source: new QuerySourceRml(
          value,
          viewDefinitions,
          asVirtualBag ?? false,
          action.context.getSafe(KeysInitQuery.dataFactory),
          this.mediatorQueryOperation,
        ),
        context: sourceContext,
      },
    };
  }
}

export interface IActorQuerySourceIdentifyRmlArgs extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedRml> {
  /**
   * The mediator to fetch and parse the mapping with.
   */
  mediatorDereferenceRdf: MediatorDereferenceRdf;
  /**
   * The mediator to identify the logical sources of the mapping with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  /**
   * The mediator to evaluate the quad patterns that are not unfolded while optimizing with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
