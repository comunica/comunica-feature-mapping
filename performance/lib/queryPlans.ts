import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryPhysicalQueryPlanLogger } from '@comunica/actor-query-process-explain-physical';
import { KeysInitQuery } from '@comunica/context-entries';
import type { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';

/**
 * The physical plan of a query, without measurements, so that it only changes with how the query is executed.
 */
export interface PhysicalPlan {
  plan: string;
  /**
   * The time after which the query was stopped, if it did not finish, so that the plan only holds the operations
   * that started.
   */
  timedOutAfterMs?: number;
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
  const plan = physicalQueryPlanLogger.toCompactString(false)
    .replaceAll(`${pathToFileURL(dirname(mappingFile)).href}/`, '');
  return timedOut ? { plan, timedOutAfterMs: timeoutMs } : { plan };
}

/**
 * Format the physical plans of queries as Markdown sections, with each query above its plan.
 * @param plans The plans, in the order of the sections.
 * @return The Markdown sections.
 */
export function formatPhysicalPlans(plans: NamedPhysicalPlan[]): string {
  return plans.map(({ name, query, plan, timedOutAfterMs }) => [
    `## ${name}`,
    ...timedOutAfterMs === undefined ?
        [] :
        [ `Timed out after ${timedOutAfterMs / 1_000} s, so the plan only holds the operations that started.` ],
    `\`\`\`sparql\n${query}\n\`\`\``,
    `\`\`\`text\n${plan}\n\`\`\``,
  ].join('\n\n')).join('\n\n');
}
