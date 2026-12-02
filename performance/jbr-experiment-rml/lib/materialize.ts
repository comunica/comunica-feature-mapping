import { closeSync, openSync, writeSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { devNull } from 'node:os';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type * as RDF from '@rdfjs/types';
import { Writer } from 'n3';

/**
 * What a materialization reports on standard output, as JSON.
 */
export interface IMaterializationReport {
  quads: number;
  mappingMs: number;
  maxRssMb: number;
}

/**
 * Materialize a mapping and serialize its quads as N-Quads, which are discarded.
 * @param enginePath The path of the materialize-rml engine package.
 * @param mappingPath The path of the mapping, in Turtle.
 */
export async function materialize(enginePath: string, mappingPath: string): Promise<IMaterializationReport> {
  const start = performance.now();
  // The engine is loaded from a path, so the benchmarks of a pull request and its base each load their own.
  // eslint-disable-next-line ts/no-require-imports,ts/no-var-requires
  const { RmlEngine } = require(enginePath);
  const quads: RDF.Stream = await new RmlEngine()
    .materialize(await readFile(mappingPath, 'utf8'), {
      baseIRI: 'http://example.org/',
      mappingDirectory: `${pathToFileURL(dirname(mappingPath)).href}/`,
    });
  const writer = new Writer({ format: 'N-Quads' });
  // Written synchronously, so the output needs no back-pressure.
  const output = openSync(devNull, 'w');
  let count = 0;
  let chunk = '';
  await new Promise<void>((resolve, reject) => {
    quads.on('data', (quad: RDF.Quad) => {
      count++;
      chunk += writer.quadToString(quad.subject, quad.predicate, quad.object, quad.graph);
      if (chunk.length >= 65_536) {
        writeSync(output, chunk);
        chunk = '';
      }
    });
    quads.on('error', reject);
    quads.on('end', resolve);
  });
  writeSync(output, chunk);
  closeSync(output);
  return {
    quads: count,
    mappingMs: performance.now() - start,
    // The peak resident set size is reported in kilobytes.
    maxRssMb: process.resourceUsage().maxRSS / 1_024,
  };
}

if (require.main === module) {
  const [ enginePath, mappingPath ] = process.argv.slice(2);
  materialize(enginePath, mappingPath).then(
    report => process.stdout.write(JSON.stringify(report)),
    (error: unknown) => {
      process.stderr.write(`${(<Error> error).stack ?? String(error)}\n`);
      process.exitCode = 1;
    },
  );
}
