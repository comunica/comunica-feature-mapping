import { join } from 'node:path';
import type { BenchmarkEntry, BenchmarkInstance } from './benchmarkRunner';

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
 * The data of GTFS-Madrid-Bench at scale 1, as a MySQL dump, which every format is converted from.
 */
export const GTFS_MADRID_BENCH_DUMP = 'generation/mysql_data/dump-gtfs-new.sql';

/**
 * The files that generate-gtfs-madrid-bench writes to the directory of each format, besides one file per table.
 */
export const GTFS_MADRID_BENCH_GENERATED_FILES = {
  mapping: 'mapping.rml.ttl',
  queries: 'queries',
};

/**
 * A format of the GTFS-Madrid-Bench data that CI measures.
 */
export interface GtfsMadridBenchFormat {
  /**
   * The path of the mapping of this format in the harness.
   */
  harnessMappingPath: string;
  /**
   * The suite that names the results of this format, by which performance-comparison groups them.
   */
  suite: string;
  /**
   * The measured queries, named by their file without extension.
   */
  queryNames: string[];
  /**
   * If CI also answers the queries on a store of the materialization of this format.
   */
  compareWithMaterializedStore: boolean;
  /**
   * Serialize a table of the dump as a file of this format.
   * @param table The table.
   * @return The file.
   */
  serializeTable: (table: MysqlTable) => string;
}

/**
 * The measured formats of the GTFS-Madrid-Bench data, keyed by their file extension,
 * which also names their directory and their factor in the JBR experiment.
 */
export const GTFS_MADRID_BENCH_FORMATS: Record<string, GtfsMadridBenchFormat> = {
  csv: {
    harnessMappingPath: 'mappings/gtfs-csv.rml.ttl',
    suite: 'GTFS-Madrid-Bench',
    // One query per feature
    queryNames: [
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
      // NOT EXISTS, on a date without exceptions, so it excludes no solution
      'q11',
      // Aggregation over four triples maps
      'q12',
      // A join of a triples map with itself
      'q13',
      // ORDER BY, over a class next to properties of its triples map
      'q14',
      // UNION, which no solution reaches, as the mapping generates "1" rather than "true" as the boolean of Sunday
      'q18',
    ],
    compareWithMaterializedStore: true,
    serializeTable: toCsv,
  },
  json: {
    harnessMappingPath: 'mappings/gtfs-json.rml.ttl',
    suite: 'GTFS-Madrid-Bench JSON',
    // The queries whose solutions the JSON types change, a NOT EXISTS, and an ORDER BY over joins; not q1, as JSONPath
    // declares no facts that remove its self-join of the shapes
    queryNames: [
      // FILTER on an IRI of a template of an integer, with doubles in the solutions
      'q3',
      // FILTER on an IRI of a template, and a constant IRI of a template of an integer, with doubles in the solutions
      'q7',
      // NOT EXISTS, on a date without exceptions, so it excludes no solution
      'q11',
      // ORDER BY integers, over joins of three triples maps
      'q14',
      // UNION, which the solutions reach, as JSON gives "true" rather than "1" as the boolean of Sunday
      'q18',
    ],
    // As JSONPath declares no facts of its references, the self-join of the shapes keeps its materialization over the
    // timeout of run-benchmarks
    compareWithMaterializedStore: false,
    serializeTable: table => toJson(table, GTFS_MADRID_BENCH_JSON_COLUMN_TYPES),
  },
};

/**
 * The file that generate-gtfs-madrid-bench lists the instances of getGtfsMadridBenchMaterializationInstances in,
 * in its output directory.
 */
export const GTFS_MADRID_BENCH_MATERIALIZATION_INSTANCES = 'materialization-instances.json';

/**
 * Get the instances that measure the materialization of each format that CI compares with a materialized store,
 * into an ordered store, named by its suite.
 * @param generatedDirectory The directory that generate-gtfs-madrid-bench wrote the formats to.
 * @return The instances.
 */
export function getGtfsMadridBenchMaterializationInstances(generatedDirectory: string): BenchmarkInstance[] {
  return Object.entries(GTFS_MADRID_BENCH_FORMATS)
    .filter(([ , { compareWithMaterializedStore }]) => compareWithMaterializedStore)
    .map(([ format, { suite }]) => ({
      name: suite,
      mappingFile: join(generatedDirectory, format, GTFS_MADRID_BENCH_GENERATED_FILES.mapping),
      loadIntoOrderedStore: true,
    }));
}

/**
 * The type of the values of a column in a JSON file, from which JSONPath derives the datatype of their literals.
 */
export type JsonColumnType = 'string' | 'number' | 'boolean';

/**
 * The JSON type of each column of the GTFS tables, as GTFS and the mapping use it rather than as its values suggest,
 * so that identifiers such as "012" stay strings and the flags that the mapping types xsd:boolean become booleans.
 */
const GTFS_MADRID_BENCH_JSON_COLUMN_TYPES: Record<string, JsonColumnType> = {
  // AGENCY
  agency_id: 'string',
  agency_name: 'string',
  agency_url: 'string',
  agency_timezone: 'string',
  agency_lang: 'string',
  agency_phone: 'string',
  agency_fare_url: 'string',
  // CALENDAR
  service_id: 'string',
  monday: 'boolean',
  tuesday: 'boolean',
  wednesday: 'boolean',
  thursday: 'boolean',
  friday: 'boolean',
  saturday: 'boolean',
  sunday: 'boolean',
  start_date: 'string',
  end_date: 'string',
  // CALENDAR_DATES, whose exception types GTFS numbers from 1, but the benchmark makes a flag
  date: 'string',
  exception_type: 'boolean',
  // FEED_INFO
  feed_publisher_name: 'string',
  feed_publisher_url: 'string',
  feed_lang: 'string',
  feed_start_date: 'string',
  feed_end_date: 'string',
  feed_version: 'string',
  // FREQUENCIES
  trip_id: 'string',
  start_time: 'string',
  end_time: 'string',
  headway_secs: 'number',
  exact_times: 'boolean',
  // ROUTES
  route_id: 'string',
  route_short_name: 'string',
  route_long_name: 'string',
  route_desc: 'string',
  route_type: 'number',
  route_url: 'string',
  route_color: 'string',
  route_text_color: 'string',
  // SHAPES
  shape_id: 'string',
  shape_pt_lat: 'number',
  shape_pt_lon: 'number',
  shape_pt_sequence: 'number',
  shape_dist_traveled: 'number',
  // STOPS
  stop_id: 'string',
  stop_code: 'string',
  stop_name: 'string',
  stop_desc: 'string',
  stop_lat: 'number',
  stop_lon: 'number',
  zone_id: 'string',
  stop_url: 'string',
  location_type: 'number',
  parent_station: 'string',
  stop_timezone: 'string',
  wheelchair_boarding: 'number',
  // STOP_TIMES
  arrival_time: 'string',
  departure_time: 'string',
  stop_sequence: 'number',
  stop_headsign: 'string',
  pickup_type: 'number',
  drop_off_type: 'number',
  // TRIPS, whose direction of 0 or 1 is not a flag
  trip_headsign: 'string',
  trip_short_name: 'string',
  direction_id: 'number',
  block_id: 'string',
  wheelchair_accessible: 'number',
};

/**
 * The measured queries with parameters, which the benchmark instantiates for its original data, the data at scale 1.
 */
const GTFS_MADRID_BENCH_QUERY_NAMES_WITH_PARAMETERS = new Set([ 'q7', 'q11' ]);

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
 * Translate a mapping of GTFS-Madrid-Bench into RML-Core, with its sources in the mapping directory.
 * The field names of a JSONPath mapping become RFC 9535 JSONPath, as RML-Core requires.
 * @param mapping The mapping, in Turtle.
 * @return The mapping in RML-Core.
 */
export function toRmlCore(mapping: string): string {
  let translated = mapping.replaceAll(/"\/data\/([^"]+)"/gu, '[ rml:root rml:MappingDirectory ; rml:path "$1" ]');
  for (const namespace of LEGACY_RML_NAMESPACES) {
    translated = translated.replaceAll(`<${namespace}`, '<http://w3id.org/rml/');
  }
  if (!translated.includes('ql:JSONPath')) {
    return translated;
  }
  return translated
    // "$.[*]" selects the members of the root in the legacy JSONPath
    .replaceAll(/(rml:iterator\s+")\$\.\[/gu, (_, start: string) => `${start}$[`)
    .replaceAll(/((?:rml:reference|rr:child|rr:parent)\s+")([A-Z_a-z]\w*)"/gu, (_, start: string, field: string) =>
      `${start}$.${field}"`)
    .replaceAll(/(rr:template\s+")([^"]*)"/gu, (_, start: string, template: string) =>
      `${start}${template.replaceAll(/\{([A-Z_a-z]\w*)\}/gu, (__, field: string) => `{$.${field}}`)}"`);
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
 * A table of a MySQL dump.
 */
export interface MysqlTable {
  columns: string[];
  /**
   * The values of each row, in the order of the columns, with null as NULL or an empty string.
   */
  rows: (string | null)[][];
}

/**
 * Parse the tables of a MySQL dump.
 * @param dump The dump, with its tables created before their rows are inserted.
 * @return Each table, keyed by its name.
 */
export function parseMysqlDump(dump: string): Record<string, MysqlTable> {
  const tables: Record<string, MysqlTable> = {};
  for (const [ , table, columns ] of dump.matchAll(/^CREATE TABLE `(\w+)` \(\n(.*?)\n\)/gmsu)) {
    tables[table] = { columns: [ ...columns.matchAll(/^ {2}`(\w+)`/gmu) ].map(([ , column ]) => column), rows: []};
  }
  for (const [ , table, rows ] of dump.matchAll(/^INSERT INTO `(\w+)` VALUES (.*);$/gmu)) {
    if (!tables[table]) {
      throw new Error(`The dump inserts rows into the table ${table}, which it does not create`);
    }
    for (const [ , row ] of rows.matchAll(/\(((?:'(?:[^'\\]|\\.)*'|[^'()])*)\)/gu)) {
      tables[table].rows.push(parseSqlRow(row));
    }
  }
  return tables;
}

/**
 * The characters of the escape sequences of MySQL that are not the escaped character itself.
 */
const MYSQL_ESCAPED_CHARACTERS: Record<string, string> = { 0: '\0', n: '\n', r: '\r', t: '\t', Z: '\u001A' };

/**
 * Parse the values of a row of a MySQL dump, with null as NULL or an empty string, which GTFS does not tell apart.
 * @param row The values of the row, separated by commas, without parentheses.
 * @return The values, with their quoted strings unescaped.
 */
function parseSqlRow(row: string): (string | null)[] {
  return [ ...row.matchAll(/'((?:[^'\\]|\\.)*)'|([^,]+)/gu) ].map(([ , quoted, unquoted ]) => {
    if (quoted === undefined) {
      return unquoted === 'NULL' ? null : unquoted;
    }
    return quoted === '' ?
      null :
      quoted.replaceAll(/\\(.)/gu, (_, character: string) => MYSQL_ESCAPED_CHARACTERS[character] ?? character);
  });
}

/**
 * Serialize a table as a CSV file with a header, as GTFS-Madrid-Bench generates them.
 * @param table The table.
 * @return The CSV file.
 */
export function toCsv(table: MysqlTable): string {
  return [ table.columns, ...table.rows ].map(values => `${values.map(value => toCsvValue(value ?? '')).join(',')}\n`).join('');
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
 * Serialize a table as a JSON array of an object per row, each on a line of its own.
 * @param table The table.
 * @param columnTypes The JSON type of each column, keyed by the column.
 * @return The JSON file.
 */
export function toJson(table: MysqlTable, columnTypes: Record<string, JsonColumnType>): string {
  const types = table.columns.map((column) => {
    if (!columnTypes[column]) {
      throw new Error(`The column ${column} has no JSON type`);
    }
    return columnTypes[column];
  });
  const objects = table.rows.map(row => JSON.stringify(Object.fromEntries(row.map((value, index) =>
    [ table.columns[index], toJsonValue(value, types[index], table.columns[index]) ]))));
  return `[\n${objects.join(',\n')}\n]\n`;
}

/**
 * Convert a value of a table to a JSON value of the type of its column.
 * @param value The value, or null if it has none.
 * @param type The type of its column.
 * @param column The column, which errors name.
 * @return The JSON value.
 */
function toJsonValue(value: string | null, type: JsonColumnType, column: string): string | number | boolean | null {
  if (value === null || type === 'string') {
    return value;
  }
  if (type === 'number') {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
      throw new TypeError(`The value "${value}" of the column ${column} is not a number`);
    }
    return numericValue;
  }
  if (value !== '0' && value !== '1') {
    throw new TypeError(`The value "${value}" of the column ${column} is not a flag of 0 or 1`);
  }
  return value === '1';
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
