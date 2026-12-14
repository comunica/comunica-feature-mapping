import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Bindings } from '@comunica/types';
import { BufferedIterator } from 'asynciterator';
import { RmlEngine } from '../../engines/materialize-rml/lib/RmlEngine';
import { QueryEngine } from '../../engines/query-sparql-rml/lib/QueryEngine';
import {
  explainOptimizedConstructs,
  explainOptimizedPlan,
  explainPhysicalPlan,
  replacePlanFiles,
} from '../lib/queryPlans';

describe('queryPlans', () => {
  const engine = new QueryEngine();
  const mappingFile = join(__dirname, 'assets', 'people', 'mapping.rml.ttl');
  const query = 'SELECT * WHERE { ?s ?p ?o }';

  describe('explainOptimizedPlan', () => {
    it('explains the plan as SPARQL, naming the sources relative to the mapping directory', async() => {
      await expect(explainOptimizedPlan(engine, query, mappingFile)).resolves.toBe(`\
SELECT ?o ( <http://example.org/name> AS ?p ) ?s WHERE {
  SELECT DISTINCT ?s ?o WHERE {
    {
      SELECT ( <internal://mapping/to-iri> ( "http://example.org/"^^xsd:string , "iri"^^xsd:string , \
"http://example.org/person/"^^xsd:string , ?view2 ) AS ?s ) ( ?view1 AS ?o ) WHERE {
        SOURCE rml:CSV "people.csv" {
          ?view2 "id" .
          ?view1 "name" .
        }
      }
    }
    FILTER ( ( BOUND( ?o ) && ( ( ( ISIRI( ?s ) || ISBLANK( ?s ) ) && "true"^^xsd:boolean ) && "true"^^xsd:boolean ) ) )
  }
}`);
    });
  });

  describe('explainOptimizedConstructs', () => {
    it('explains the constructs as SPARQL, naming the sources relative to the mapping directory', async() => {
      await expect(explainOptimizedConstructs(new RmlEngine(), mappingFile)).resolves.toBe(`\
CONSTRUCT {
  ?subject ?predicate ?object .
}
WHERE {
  {
    {
      SELECT ( <internal://mapping/to-iri> ( "http://example.org/"^^xsd:string , "iri"^^xsd:string , \
"http://example.org/person/"^^xsd:string , ?a0 ) AS ?subject ) ( ?a1 AS ?object ) WHERE {
        SOURCE rml:CSV "people.csv" {
          ?a0 "id" .
          ?a1 "name" .
        }
      }
    }
    FILTER ( "true"^^xsd:boolean )
  }
  BIND( rml:defaultGraph AS ?graph )
  BIND( <http://example.org/name> AS ?predicate )
}

CONSTRUCT {
  GRAPH ?graph {
    ?subject ?predicate ?object .
  }
}
WHERE {
  VALUES( ){
  }
}`);
    });
  });

  describe('explainPhysicalPlan', () => {
    it('explains the plan, naming the sources relative to the mapping directory', async() => {
      const plan = await explainPhysicalPlan(engine, query, mappingFile, 10_000);
      expect(plan).toMatch(/^project \(o,p,s\)\n/u);
      expect(plan).toContain('mappingsource src:0');
      expect(plan).toContain('  0: QuerySourceLogicalSource(people.csv)');
    });

    it('stops a query at its timeout, and says so', async() => {
      const bindingsStream = new BufferedIterator<Bindings>();
      jest.spyOn(engine, 'queryBindings').mockResolvedValueOnce(bindingsStream);
      await expect(explainPhysicalPlan(engine, query, mappingFile, 0)).resolves
        .toBe('Timed out after 0 s, so the plan only holds the operations that started.\n\nEmpty');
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

  describe('replacePlanFiles', () => {
    it('replaces the directory by the files of each plan, ending in a single newline', () => {
      const plansDirectory = mkdtempSync(join(tmpdir(), 'plans-'));
      try {
        writeFileSync(join(plansDirectory, 'outdated.rq'), 'query');
        replacePlanFiles(plansDirectory, { 'joins/q1': { '.rq': 'query\n\n', '.sparql': 'plan' }});
        expect(existsSync(join(plansDirectory, 'outdated.rq'))).toBe(false);
        expect(readFileSync(join(plansDirectory, 'joins', 'q1.rq'), 'utf8')).toBe('query\n');
        expect(readFileSync(join(plansDirectory, 'joins', 'q1.sparql'), 'utf8')).toBe('plan\n');
      } finally {
        rmSync(plansDirectory, { recursive: true });
      }
    });
  });
});
