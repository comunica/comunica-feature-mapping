import { join } from 'node:path';
import type { Bindings } from '@comunica/types';
import { BufferedIterator } from 'asynciterator';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import { explainPhysicalPlan, formatPhysicalPlans } from '../lib/queryPlans';

describe('queryPlans', () => {
  describe('explainPhysicalPlan', () => {
    const engine = new QueryEngine();
    const mappingFile = join(__dirname, 'assets', 'people', 'mapping.rml.ttl');
    const query = 'SELECT * WHERE { ?s ?p ?o }';

    it('explains the plan of a query, naming the sources relative to the mapping directory', async() => {
      const { plan, timedOutAfterMs } = await explainPhysicalPlan(engine, query, mappingFile, 10_000);
      expect(timedOutAfterMs).toBeUndefined();
      expect(plan).toMatch(/^project \(o,p,s\)\n/u);
      expect(plan).toContain('mappingsource src:0');
      expect(plan).toContain('  0: QuerySourceLogicalSource(people.csv)');
    });

    it('stops a query at its timeout', async() => {
      const bindingsStream = new BufferedIterator<Bindings>();
      jest.spyOn(engine, 'queryBindings').mockResolvedValueOnce(bindingsStream);
      await expect(explainPhysicalPlan(engine, query, mappingFile, 0)).resolves.toEqual({
        plan: 'Empty',
        timedOutAfterMs: 0,
      });
      expect(bindingsStream.destroyed).toBe(true);
    });

    it('rejects if the query fails', async() => {
      await expect(explainPhysicalPlan(
        engine,
        query,
        join(__dirname, 'assets', 'missing-source', 'mapping.rml.ttl'),
        10_000,
      )).rejects.toThrow('Could not dereference');
    });
  });

  describe('formatPhysicalPlans', () => {
    it('gives each query above its plan, and says which timed out', () => {
      expect(formatPhysicalPlans([
        { name: 'q1', query: 'SELECT * {}', plan: 'project' },
        { name: 'q2', query: 'ASK {}', plan: 'ask', timedOutAfterMs: 60_000 },
      ])).toBe([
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
      ].join('\n'));
    });
  });
});
