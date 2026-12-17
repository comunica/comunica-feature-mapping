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
 * The data of GTFS-Madrid-Bench at scale 1, as a MySQL dump, which every format is converted from.
 */
export const GTFS_MADRID_BENCH_DUMP = 'generation/mysql_data/dump-gtfs-new.sql';

/**
 * The files that generate-gtfs-madrid-bench writes to the directory of each format, besides the file of each table.
 */
export const GTFS_MADRID_BENCH_GENERATED_FILES = {
  mapping: 'mapping.rml.ttl',
  queries: 'queries',
};

/**
 * A format of the data of GTFS-Madrid-Bench that CI measures.
 */
export interface GtfsMadridBenchFormat {
  /**
   * The mapping of the files of this format in the harness.
   */
  mapping: string;
  /**
   * The suite that the names of the queries start with, as CI labels the results of psbr,
   * which Comunica's performance-comparison groups them by.
   */
  suite: string;
  /**
   * The queries that CI measures on this format, named by their file without extension.
   */
  queryNames: string[];
  /**
   * Serialize a table of the dump as a file of this format.
   * @param name The name of the table.
   * @param table The table.
   * @return The file.
   */
  serializeTable: (name: string, table: MysqlTable) => string;
}

/**
 * The queries of GTFS-Madrid-Bench that CI measures on CSV files, named by their file without extension:
 * one per feature.
 */
const GTFS_MADRID_BENCH_CSV_QUERY_NAMES = [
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
 * The queries of GTFS-Madrid-Bench that CI measures on JSON files, named by their file without extension:
 * those of the CSV files whose solutions the types of the JSON values change, and an ORDER BY over joins.
 * q1, over the largest file, is left out, as it times out on the CSV files already.
 */
const GTFS_MADRID_BENCH_JSON_QUERY_NAMES = [
  // FILTER on an IRI of a template of an integer, with doubles in the solutions
  'q3',
  // FILTER on an IRI of a template, and a constant IRI of a template of an integer, with doubles in the solutions
  'q7',
  // ORDER BY integers, over joins of three triples maps
  'q14',
  // UNION, which the solutions reach, as JSON gives "true" rather than "1" as the boolean of Sunday
  'q18',
];

/**
 * The formats of the data of GTFS-Madrid-Bench that CI measures, keyed by the extension of their files,
 * which also names their directory in the generated directory and in the query plans, and their factor in the
 * JBR experiment.
 */
export const GTFS_MADRID_BENCH_FORMATS: Record<string, GtfsMadridBenchFormat> = {
  csv: {
    mapping: 'mappings/gtfs-csv.rml.ttl',
    suite: 'GTFS-Madrid-Bench',
    queryNames: GTFS_MADRID_BENCH_CSV_QUERY_NAMES,
    serializeTable: (name, table) => toCsv(table),
  },
  json: {
    mapping: 'mappings/gtfs-json.rml.ttl',
    suite: 'GTFS-Madrid-Bench JSON',
    queryNames: GTFS_MADRID_BENCH_JSON_QUERY_NAMES,
    serializeTable(name, table) {
      const columnTypes = GTFS_MADRID_BENCH_JSON_COLUMN_TYPES[name];
      if (!columnTypes) {
        throw new Error(`The table ${name} has no JSON types of its columns`);
      }
      return toJson(table, columnTypes);
    },
  },
};

/**
 * The type of the values of a column in a JSON file.
 * JSONPath gives a number a literal of xsd:integer or xsd:double, and a boolean one of xsd:boolean,
 * unless the mapping gives another datatype.
 */
export type JsonColumnType = 'string' | 'number' | 'boolean';

/**
 * The JSON type of each column of each table, keyed by the table, as GTFS and the mapping use the column,
 * rather than guessed from its values, which would make identifiers such as the agency phone "012" numbers:
 * integers and decimals are numbers, except the flags of 0 or 1 that the mapping gives xsd:boolean,
 * and identifiers, dates and times are strings.
 */
export const GTFS_MADRID_BENCH_JSON_COLUMN_TYPES: Record<string, Record<string, JsonColumnType>> = {
  AGENCY: {
    agency_id: 'string',
    agency_name: 'string',
    agency_url: 'string',
    agency_timezone: 'string',
    agency_lang: 'string',
    agency_phone: 'string',
    agency_fare_url: 'string',
  },
  CALENDAR: {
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
  },
  CALENDAR_DATES: {
    service_id: 'string',
    date: 'string',
    // GTFS numbers its exception types from 1, but the data and the mapping of the benchmark use a flag
    exception_type: 'boolean',
  },
  FEED_INFO: {
    feed_publisher_name: 'string',
    feed_publisher_url: 'string',
    feed_lang: 'string',
    feed_start_date: 'string',
    feed_end_date: 'string',
    feed_version: 'string',
  },
  FREQUENCIES: {
    trip_id: 'string',
    start_time: 'string',
    end_time: 'string',
    headway_secs: 'number',
    exact_times: 'boolean',
  },
  ROUTES: {
    route_id: 'string',
    agency_id: 'string',
    route_short_name: 'string',
    route_long_name: 'string',
    route_desc: 'string',
    route_type: 'number',
    route_url: 'string',
    route_color: 'string',
    route_text_color: 'string',
  },
  SHAPES: {
    shape_id: 'string',
    shape_pt_lat: 'number',
    shape_pt_lon: 'number',
    shape_pt_sequence: 'number',
    shape_dist_traveled: 'number',
  },
  STOPS: {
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
  },
  STOP_TIMES: {
    trip_id: 'string',
    arrival_time: 'string',
    departure_time: 'string',
    stop_id: 'string',
    stop_sequence: 'number',
    stop_headsign: 'string',
    pickup_type: 'number',
    drop_off_type: 'number',
    shape_dist_traveled: 'number',
  },
  TRIPS: {
    route_id: 'string',
    service_id: 'string',
    trip_id: 'string',
    trip_headsign: 'string',
    trip_short_name: 'string',
    // A direction of 0 or 1, rather than a flag
    direction_id: 'number',
    block_id: 'string',
    shape_id: 'string',
    wheelchair_accessible: 'number',
  },
};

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
 * Translate a mapping of GTFS-Madrid-Bench into RML-Core, whose vocabulary has the same local names,
 * with the sources that it names in the directory of its containers in the mapping directory instead.
 * A mapping of JSON files names fields in the legacy JSONPath of its references, iterators and templates,
 * which become RFC 9535 JSONPath, as RML-Core requires.
 * @param mapping The mapping, in Turtle.
 * @return The mapping in RML-Core.
 * @throws Error if the mapping has JSONPath and other reference formulations, whose references cannot be told apart.
 */
export function toRmlCore(mapping: string): string {
  let translated = mapping.replaceAll(/"\/data\/([^"]+)"/gu, '[ rml:root rml:MappingDirectory ; rml:path "$1" ]');
  for (const namespace of LEGACY_RML_NAMESPACES) {
    translated = translated.replaceAll(`<${namespace}`, '<http://w3id.org/rml/');
  }
  const referenceFormulations = new Set([ ...translated.matchAll(/rml:referenceFormulation\s+ql:(\w+)/gu) ]
    .map(([ , referenceFormulation ]) => referenceFormulation));
  if (!referenceFormulations.has('JSONPath')) {
    return translated;
  }
  if (referenceFormulations.size > 1) {
    throw new Error(`The mapping has JSONPath and other reference formulations: ${[ ...referenceFormulations ].join(', ')}`);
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
   * The values of each row, in the order of the columns, with null as NULL.
   */
  rows: (string | null)[][];
}

/**
 * Parse the tables of a MySQL dump.
 * @param dump The dump, with its tables created before their rows are inserted.
 * @return Each table, keyed by its name.
 * @throws Error if rows are inserted into a table that the dump does not create.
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
 * Parse the values of a row of a MySQL dump.
 * @param row The values of the row, separated by commas, without parentheses.
 * @return The values, with their quoted strings unescaped, and null as NULL.
 */
function parseSqlRow(row: string): (string | null)[] {
  return [ ...row.matchAll(/'((?:[^'\\]|\\.)*)'|([^,]+)/gu) ].map(([ , quoted, unquoted ]) => {
    if (quoted !== undefined) {
      return quoted.replaceAll(/\\(.)/gu, (_, character: string) => MYSQL_ESCAPED_CHARACTERS[character] ?? character);
    }
    return unquoted === 'NULL' ? null : unquoted;
  });
}

/**
 * Serialize a table as a CSV file with a header, as GTFS-Madrid-Bench generates them, with NULL as an empty value.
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
 * Serialize a table as a JSON file of an array with an object per row, on a line of its own,
 * with a member per column, whose value has the type of its column, or is null if the value is NULL or empty,
 * as a CSV file has no value in an empty field.
 * @param table The table.
 * @param columnTypes The type of each column, keyed by the column.
 * @return The JSON file.
 * @throws Error if a column has no type, or a value is not of the type of its column.
 */
export function toJson(table: MysqlTable, columnTypes: Record<string, JsonColumnType>): string {
  const { columns, rows } = table;
  for (const column of columns) {
    if (!columnTypes[column]) {
      throw new Error(`The column ${column} has no JSON type`);
    }
  }
  const objects = rows.map(row => `{${row.map((value, index) => {
    const column = columns[index];
    return `${JSON.stringify(column)}:${toJsonValue(value, columnTypes[column], column)}`;
  }).join(',')}}`);
  return `[${objects.map(object => `\n${object}`).join(',')}\n]\n`;
}

/**
 * A number of JSON, which a number of MySQL is written as.
 */
const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?$/u;

/**
 * Serialize a value of a table as a JSON value of the type of its column.
 * @param value The value, or null for NULL.
 * @param type The type of its column.
 * @param column The column, to name it in an error message.
 * @return The JSON value: null if the value is NULL or empty,
 *   a number as the dump writes it, true or false for a flag of 1 or 0, or else a string.
 * @throws Error if the value is not of the type of its column.
 */
function toJsonValue(value: string | null, type: JsonColumnType, column: string): string {
  if (value === null || value === '') {
    return 'null';
  }
  if (type === 'number') {
    if (!JSON_NUMBER.test(value)) {
      throw new Error(`The value "${value}" of the column ${column} is not a number`);
    }
    return value;
  }
  if (type === 'boolean') {
    if (value !== '0' && value !== '1') {
      throw new Error(`The value "${value}" of the column ${column} is not a flag of 0 or 1`);
    }
    return String(value === '1');
  }
  return JSON.stringify(value);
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
