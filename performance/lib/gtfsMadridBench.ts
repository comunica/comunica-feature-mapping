import type { BenchmarkEntry } from './benchmarkRunner';

/**
 * GTFS-Madrid-Bench, a benchmark for virtual knowledge graph access, at the commit of its branch whose files are used.
 * It is fetched from a fork, so that CI does not depend on the upstream repository staying available.
 */
export const GTFS_MADRID_BENCH_HARNESS = {
  repository: 'https://github.com/jitsedesmet/gtfs-bench',
  branch: 'master',
  commit: '7fcdaa7456ef506d9eb2d7354550d35eb0209932',
};

/**
 * The suite that the names of the queries start with, as CI labels the results of psbr,
 * which Comunica's performance-comparison groups them by.
 */
export const GTFS_MADRID_BENCH_SUITE = 'GTFS-Madrid-Bench';

/**
 * The files of GTFS-Madrid-Bench that are used: the data at scale 1, as a MySQL dump, and the mapping of its CSV files.
 */
export const GTFS_MADRID_BENCH_FILES = {
  dump: 'generation/mysql_data/dump-gtfs-new.sql',
  mapping: 'mappings/gtfs-csv.rml.ttl',
};

/**
 * The files that generate-gtfs-madrid-bench writes to its output directory, besides the CSV file of each table.
 */
export const GTFS_MADRID_BENCH_GENERATED_FILES = {
  mapping: 'mapping.rml.ttl',
  queries: 'queries',
};

/**
 * The queries of GTFS-Madrid-Bench that CI measures, named by their file without extension: one per feature.
 */
export const GTFS_MADRID_BENCH_QUERY_NAMES = [
  // Two triples maps, with many solutions
  'q1',
  // OPTIONAL and FILTER
  'q3',
  // A join of two triples maps
  'q4',
  // FILTER on an IRI of a template, whose properties triples maps of other templates share
  'q7',
  // COUNT(DISTINCT), over a class next to properties of its triples map
  'q10',
  // Aggregation over four triples maps
  'q12',
  // A join of a triples map with itself
  'q13',
  // ORDER BY, over a class next to properties of its triples map
  'q14',
  // UNION, which no solution reaches, as the mapping generates "1" rather than "true" as the boolean of Sunday
  'q18',
];

/**
 * The measured queries with parameters, which the benchmark instantiates for its original data, the data at scale 1.
 */
const GTFS_MADRID_BENCH_QUERY_NAMES_WITH_PARAMETERS = new Set([ 'q7' ]);

/**
 * Get the path of a measured query in the harness of GTFS-Madrid-Bench.
 * @param name The name of the query, as its file without extension.
 * @return The path of its instance for the original data if it has parameters, or else of the query itself.
 */
export function getHarnessQueryPath(name: string): string {
  return GTFS_MADRID_BENCH_QUERY_NAMES_WITH_PARAMETERS.has(name) ? `queries/original/${name}.rq` : `queries/${name}.rq`;
}

/**
 * The namespaces of the RML and R2RML versions that the mapping uses, which RML-Core merges into one.
 */
const LEGACY_RML_NAMESPACES = [
  'http://www.w3.org/ns/r2rml#',
  'http://semweb.mmlab.be/ns/rml#',
  'http://semweb.mmlab.be/ns/ql#',
];

/**
 * Translate the mapping of GTFS-Madrid-Bench into RML-Core, whose vocabulary has the same local names,
 * with the sources that it names in the directory of its containers in the mapping directory instead.
 * @param mapping The mapping, in Turtle.
 * @return The mapping in RML-Core.
 */
export function toRmlCore(mapping: string): string {
  let translated = mapping.replaceAll(/"\/data\/([^"]+)"/gu, '[ rml:root rml:MappingDirectory ; rml:path "$1" ]');
  for (const namespace of LEGACY_RML_NAMESPACES) {
    translated = translated.replaceAll(`<${namespace}`, '<http://w3id.org/rml/');
  }
  return translated;
}

/**
 * Remove the blank lines of a query, as the SPARQL benchmark runner separates the queries of a file by them.
 * @param query The SPARQL query.
 * @return The query without blank lines.
 */
export function removeBlankLines(query: string): string {
  return query.replaceAll(/\n\s*\n/gu, '\n').trim();
}

/**
 * Convert the tables of a MySQL dump into CSV files with a header, as GTFS-Madrid-Bench generates them,
 * with NULL as an empty value.
 * @param dump The dump, with its tables created before their rows are inserted.
 * @return The CSV file of each table, keyed by the table name.
 * @throws Error if rows are inserted into a table that the dump does not create.
 */
export function mysqlDumpToCsv(dump: string): Record<string, string> {
  const csvLinesByTable: Record<string, string[]> = {};
  for (const [ , table, columns ] of dump.matchAll(/^CREATE TABLE `(\w+)` \(\n(.*?)\n\)/gmsu)) {
    csvLinesByTable[table] = [ [ ...columns.matchAll(/^ {2}`(\w+)`/gmu) ].map(([ , column ]) => column).join(',') ];
  }
  for (const [ , table, rows ] of dump.matchAll(/^INSERT INTO `(\w+)` VALUES (.*);$/gmu)) {
    if (!csvLinesByTable[table]) {
      throw new Error(`The dump inserts rows into the table ${table}, which it does not create`);
    }
    for (const [ , row ] of rows.matchAll(/\(((?:'(?:[^'\\]|\\.)*'|[^'()])*)\)/gu)) {
      csvLinesByTable[table].push(parseSqlRow(row).map(toCsvValue).join(','));
    }
  }
  return Object.fromEntries(Object.entries(csvLinesByTable).map(([ table, lines ]) => [ table, `${lines.join('\n')}\n` ]));
}

/**
 * The characters of the escape sequences of MySQL that are not the escaped character itself.
 */
const MYSQL_ESCAPED_CHARACTERS: Record<string, string> = { 0: '\0', n: '\n', r: '\r', t: '\t', Z: '\u001A' };

/**
 * Parse the values of a row of a MySQL dump, with NULL as an empty value.
 * @param row The values of the row, separated by commas, without parentheses.
 * @return The values, with their quoted strings unescaped.
 */
function parseSqlRow(row: string): string[] {
  return [ ...row.matchAll(/'((?:[^'\\]|\\.)*)'|([^,]+)/gu) ].map(([ , quoted, unquoted ]) => {
    if (quoted !== undefined) {
      return quoted.replaceAll(/\\(.)/gu, (_, character: string) => MYSQL_ESCAPED_CHARACTERS[character] ?? character);
    }
    return unquoted === 'NULL' ? '' : unquoted;
  });
}

/**
 * Quote a CSV value if it contains a separator, quote or line break.
 * @param value The value.
 * @return The value as a CSV field.
 */
function toCsvValue(value: string): string {
  return /[",\n\r]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * The error that the SPARQL benchmark runner records for a query that it stopped at its timeout,
 * unlike a timeout of the endpoint, which the runner records as a response that it cannot parse, as any other error.
 */
const CLIENT_TIMEOUT_ERROR = /^Query timed out after (\d+) seconds client-side$/u;

/**
 * One execution of a query, as the SPARQL benchmark runner writes it in its raw results.
 */
export interface RawQueryResult {
  name: string;
  error?: string;
}

/**
 * Add an entry for each query whose executions all timed out to the entries of psbr,
 * which omits the queries that always failed, with the timeout of the SPARQL benchmark runner,
 * so that the history counts it as a duration of the timeout.
 * @param entries The entries of psbr for one experiment.
 * @param rawResults The raw results of the SPARQL benchmark runner for the experiment.
 * @param label The label of the experiment, which prefixes the names of its entries.
 * @return The entries, followed by one per query whose executions all timed out.
 */
export function addTimedOutQueries(
  entries: BenchmarkEntry[],
  rawResults: RawQueryResult[],
  label: string,
): BenchmarkEntry[] {
  const timeoutsByQuery = new Map<string, (number | undefined)[]>();
  for (const { name, error } of rawResults) {
    const match = error === undefined ? null : CLIENT_TIMEOUT_ERROR.exec(error);
    timeoutsByQuery.set(name, [ ...timeoutsByQuery.get(name) ?? [], match ? Number(match[1]) * 1_000 : undefined ]);
  }
  const timedOutEntries: BenchmarkEntry[] = [];
  for (const [ name, timeouts ] of timeoutsByQuery) {
    if (timeouts.every((timeout): timeout is number => timeout !== undefined)) {
      timedOutEntries.push({ name: `${label} - ${name}`, unit: 'ms', value: null, timedOutAfterMs: Math.max(...timeouts) });
    }
  }
  return [ ...entries, ...timedOutEntries ];
}
