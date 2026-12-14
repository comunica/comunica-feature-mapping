import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryPhysicalQueryPlanLogger } from '@comunica/actor-query-process-explain-physical';
import { KeysInitQuery } from '@comunica/context-entries';
import type { QueryStringContext } from '@comunica/types';
import type { RmlEngine } from '../../engines/materialize-rml/lib/RmlEngine';
import type { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import {
  toSparqlQueriesWithMappingSources,
  toSparqlWithMappingSources,
} from '../../packages/traqula-algebra-rml-alpha/lib';
import { mappingDirectoryUrl } from './benchmarkRunner';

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
 * Explain the optimized constructs that materialize a mapping, without materializing it.
 * @param engine The materialization engine.
 * @param mappingFile The mapping, whose sources are relative to its directory, which the plan names them by.
 * @return The constructs as SPARQL, with SOURCE operations for the logical sources, separated by blank lines.
 */
export async function explainOptimizedConstructs(engine: RmlEngine, mappingFile: string): Promise<string> {
  const constructs = await engine.explainConstructs(readFileSync(mappingFile, 'utf8'), {
    mappingDirectory: mappingDirectoryUrl(mappingFile),
  });
  return relativizeSources(toSparqlQueriesWithMappingSources(constructs), mappingFile);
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
 * Replace a directory of plans by the files of the given plans, each ending in a single newline.
 * @param plansDirectory The directory of the plans.
 * @param plans The content of each file of a plan, keyed by its extension, keyed by the path of the plan without
 *   extension, relative to the directory.
 */
export function replacePlanFiles(plansDirectory: string, plans: Record<string, Record<string, string>>): void {
  rmSync(plansDirectory, { recursive: true, force: true });
  for (const [ plan, contentByExtension ] of Object.entries(plans)) {
    const planFile = join(plansDirectory, plan);
    mkdirSync(dirname(planFile), { recursive: true });
    for (const [ extension, content ] of Object.entries(contentByExtension)) {
      writeFileSync(`${planFile}${extension}`, `${content.trimEnd()}\n`);
    }
  }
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
  return plan.replaceAll(mappingDirectoryUrl(mappingFile), '');
}
