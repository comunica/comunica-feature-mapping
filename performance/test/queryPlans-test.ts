import { join } from 'node:path';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { explainPhysicalPlan, formatPhysicalPlans } from '../lib/queryPlans';

describe('queryPlans', () => {
  describe('explainPhysicalPlan', () => {
    const engine = new QueryEngine();
    const mappingFile = join(__dirname, 'assets', 'people', 'mapping.rml.ttl');

    it('explains the plan of a query, naming the sources relative to the mapping directory', async() => {
      const { plan, timedOut } = await explainPhysicalPlan(engine, 'SELECT * WHERE { ?s ?p ?o }', mappingFile, 60_000);
      expect(timedOut).toBe(false);
      expect(plan).toMatch(/^project \(o,p,s\)\n/u);
      expect(plan).toContain('mappingsource src:0');
      expect(plan).toContain('  0: QuerySourceLogicalSource(people.csv)');
    });

    it('stops a query at its timeout', async() => {
      const { plan, timedOut } = await explainPhysicalPlan(engine, 'SELECT * WHERE { ?s ?p ?o }', mappingFile, 0);
      expect(timedOut).toBe(true);
      expect(plan).toMatch(/^project \(o,p,s\)\n/u);
    });

    it('rejects if the query fails', async() => {
      await expect(explainPhysicalPlan(
        engine,
        'SELECT * WHERE { ?s ?p ?o }',
        join(__dirname, 'assets', 'missing-source', 'mapping.rml.ttl'),
        60_000,
      )).rejects.toThrow('Could not dereference');
    });
  });

  describe('formatPhysicalPlans', () => {
    it('gives each query above its plan, and says which timed out', () => {
      expect(formatPhysicalPlans('Plans', 'Of queries.', [
        { name: 'q1', query: 'SELECT * {}', plan: 'project', timedOut: false },
        { name: 'q2', query: 'ASK {}', plan: 'ask', timedOut: true },
      ], 60_000)).toBe([
        '# Plans',
        '',
        'Of queries.',
        '',
        '## q1',
        '',
        '```sparql',
        'SELECT * {}',
        '```',
        '',
        '```text',
        'project',
        '```',
        '',
        '## q2',
        '',
        'Timed out after 60 s, so the plan only holds the operations that started.',
        '',
        '```sparql',
        'ASK {}',
        '```',
        '',
        '```text',
        'ask',
        '```',
        '',
      ].join('\n'));
    });
  });
});
