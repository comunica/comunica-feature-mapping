import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryPhysicalQueryPlanLogger } from '@comunica/actor-query-process-explain-physical';
import { KeysInitQuery } from '@comunica/context-entries';
import type { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';

/**
 * The time after which a query is stopped to explain its plan, which is the timeout of the benchmark's SPARQL endpoint.
 */
export const QUERY_PLAN_TIMEOUT_MS = 60_000;

/**
 * The physical plan of a query, without measurements, so that it only changes with how the query is executed.
 */
export interface PhysicalPlan {
  plan: string;
  timedOut: boolean;
}

/**
 * The physical plan of a named query.
 */
export interface NamedPhysicalPlan extends PhysicalPlan {
  name: string;
  query: string;
}

/**
 * Execute a query over an RML mapping as a virtual source, and explain its physical plan.
 * @param engine The query engine.
 * @param query The SPARQL query.
 * @param mappingFile The mapping, whose sources are relative to its directory, which the plan names them by.
 * @param timeoutMs The time after which the query is stopped, so that the plan only holds the operations that started.
 * @return The physical plan, which rejects if the query fails.
 */
export async function explainPhysicalPlan(
  engine: QueryEngine,
  query: string,
  mappingFile: string,
  timeoutMs: number,
): Promise<PhysicalPlan> {
  const physicalQueryPlanLogger = new MemoryPhysicalQueryPlanLogger();
  const bindingsStream = await engine.queryBindings(query, {
    sources: [{ type: 'rml', value: pathToFileURL(mappingFile).href }],
    [KeysInitQuery.physicalQueryPlanLogger.name]: physicalQueryPlanLogger,
  });
  const timedOut = await new Promise<boolean>((onSettled, onError) => {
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
  await physicalQueryPlanLogger.finalize();
  const plan = physicalQueryPlanLogger.toCompactString(false)
    .replaceAll(`${pathToFileURL(dirname(mappingFile)).href}/`, '');
  return { plan, timedOut };
}

/**
 * Format the physical plans of queries as a Markdown document, with each query above its plan.
 * @param title The title of the document.
 * @param introduction The paragraph below the title.
 * @param plans The plans, in the order of the document.
 * @param timeoutMs The time after which the queries were stopped.
 * @return The Markdown document.
 */
export function formatPhysicalPlans(
  title: string,
  introduction: string,
  plans: NamedPhysicalPlan[],
  timeoutMs: number,
): string {
  const sections = plans.map(({ name, query, plan, timedOut }) => [
    `## ${name}`,
    ...timedOut ? [ `Timed out after ${timeoutMs / 1_000} s, so the plan only holds the operations that started.` ] : [],
    `\`\`\`sparql\n${query}\n\`\`\``,
    `\`\`\`text\n${plan}\n\`\`\``,
  ].join('\n\n'));
  return `${[ `# ${title}`, introduction, ...sections ].join('\n\n')}\n`;
}
