import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryPhysicalQueryPlanLogger } from '@comunica/actor-query-process-explain-physical';
import { KeysInitQuery } from '@comunica/context-entries';
import type { QueryStringContext } from '@comunica/types';
import type { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { toSparqlWithMappingSources } from '../../packages/traqula-algebra-rml-alpha/lib';

/**
 * Explain the optimized plan of a query over an RML mapping as a virtual source, without executing it.
 * @param engine The query engine.
 * @param query The SPARQL query.
 * @param mappingFile The mapping, whose sources are relative to its directory, which the plan names them by.
 * @return The optimized plan as SPARQL, with SOURCE operations for the logical sources.
 */
export async function explainOptimizedPlan(engine: QueryEngine, query: string, mappingFile: string): Promise<string> {
  const { data } = await engine.explain(query, mappingContext(mappingFile), 'logical');
  return relativizeSources(toSparqlWithMappingSources(data), mappingFile);
}

/**
 * Execute a query over an RML mapping as a virtual source, and explain its physical plan without measurements,
 * so that the plan only changes with how the query is executed.
 * @param engine The query engine.
 * @param query The SPARQL query.
 * @param mappingFile The mapping, whose sources are relative to its directory, which the plan names them by.
 * @param timeoutMs The time after which the query is stopped, so that the plan only holds the operations that started.
 * @return The physical plan, preceded by a note if the query timed out, which rejects if the query fails.
 */
export async function explainPhysicalPlan(
  engine: QueryEngine,
  query: string,
  mappingFile: string,
  timeoutMs: number,
): Promise<string> {
  const physicalQueryPlanLogger = new MemoryPhysicalQueryPlanLogger();
  const bindingsStream = await engine.queryBindings(query, {
    ...mappingContext(mappingFile),
    [KeysInitQuery.physicalQueryPlanLogger.name]: physicalQueryPlanLogger,
  });
  let timedOut: boolean;
  try {
    timedOut = await new Promise<boolean>((onSettled, onError) => {
      const timeout = setTimeout(() => {
        bindingsStream.destroy();
        onSettled(true);
      }, timeoutMs);
      bindingsStream.on('data', () => {
        // Only the plan of the solutions is kept
      });
      bindingsStream.on('end', () => {
        clearTimeout(timeout);
        onSettled(false);
      });
      bindingsStream.on('error', (error: Error) => {
        clearTimeout(timeout);
        onError(error);
      });
    });
  } finally {
    // Stops the operations that still run, also of a failed query
    await physicalQueryPlanLogger.finalize();
  }
  const plan = relativizeSources(physicalQueryPlanLogger.toCompactString(false), mappingFile);
  return timedOut ?
    `Timed out after ${timeoutMs / 1_000} s, so the plan only holds the operations that started.\n\n${plan}` :
    plan;
}

/**
 * Create the context to query an RML mapping as a virtual source with.
 * @param mappingFile The mapping.
 * @return The context with the mapping as its source.
 */
function mappingContext(mappingFile: string): QueryStringContext {
  return { sources: [{ type: 'rml', value: pathToFileURL(mappingFile).href }]};
}

/**
 * Make the sources of the mapping in a plan relative to its directory, so that the plan is the same on every machine.
 * @param plan The plan.
 * @param mappingFile The mapping.
 * @return The plan with relative sources.
 */
function relativizeSources(plan: string, mappingFile: string): string {
  return plan.replaceAll(`${pathToFileURL(dirname(mappingFile)).href}/`, '');
}
