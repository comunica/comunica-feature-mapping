import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
import { stringify as stringifyStream } from '@jeswr/stream-to-string';
import { QuerySourceRml } from './QuerySourceRml';

/**
 * A comunica RML Query Source Identify Actor.
 * It identifies an RML mapping as a view with the quads that the mapping generates.
 */
export class ActorQuerySourceIdentifyRml extends ActorQuerySourceIdentify {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorQueryParse: MediatorQueryParse;
  public readonly mediatorQueryOperation: MediatorQueryOperation;

  public constructor(args: IActorQuerySourceIdentifyRmlArgs) {
    super(args);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorQueryParse = args.mediatorQueryParse;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
  }

  public async test(action: IActionQuerySourceIdentify): Promise<TestResult<IActorTest>> {
    const { type, value } = action.querySourceUnidentified;
    if (type !== 'rml' || typeof value !== 'string') {
      return failTest(`${this.name} requires a query source of type rml with the URL of a mapping as value.`);
    }
    return passTestVoid();
  }

  public async run(action: IActionQuerySourceIdentify): Promise<IActorQuerySourceIdentifyOutput> {
    const { value, context: sourceContext } = action.querySourceUnidentified;
    const { data, url, mediaType } = await this.mediatorDereference
      .mediate({ url: <string> value, context: action.context });

    // The context of the source overrides the directory and media type that the mapping was fetched with
    let context = action.context.set(KeysQueryParseMapping.mappingDirectory, new URL('.', url).href);
    if (mediaType) {
      context = context.set(KeysQueryParseMapping.mappingMediaType, mediaType);
    }
    // Only a mapping that is a local file itself can make this engine read local files
    if (!url.startsWith('file:')) {
      context = context.set(KeysDereference.blockFileAccess, true);
    }
    if (sourceContext) {
      context = context.merge(sourceContext);
    }
    const { operation } = await this.mediatorQueryParse.mediate({
      query: await stringifyStream(data),
      queryFormat: { language: 'rml', version: '1.0' },
      // The base IRI of the query is not that of the mapping
      baseIRI: sourceContext?.get(KeysInitQuery.baseIRI) ?? url,
      context,
    });

    // The quads of the view are those of all construct operations of the mapping
    const viewDefinitions: Algebra.Construct[] = [];
    algebraUtils.visitOperation(operation, {
      [Algebra.Types.CONSTRUCT]: { visitor: construct => viewDefinitions.push(construct) },
    });
    return {
      querySource: {
        source: new QuerySourceRml(
          <string> value,
          viewDefinitions,
          action.context.getSafe(KeysInitQuery.dataFactory),
          this.mediatorQueryOperation,
        ),
        context: sourceContext,
      },
    };
  }
}

export interface IActorQuerySourceIdentifyRmlArgs extends IActorQuerySourceIdentifyArgs {
  /**
   * The mediator to fetch the mapping with.
   */
  mediatorDereference: MediatorDereference;
  /**
   * The mediator to translate the mapping into an operation with.
   */
  mediatorQueryParse: MediatorQueryParse;
  /**
   * The mediator to evaluate the quad patterns that are not unfolded while optimizing with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
