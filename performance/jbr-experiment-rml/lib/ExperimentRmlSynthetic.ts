import { closeSync, openSync, writeSync } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ITaskContext } from 'jbr';
import type { IRmlInstance } from './ExperimentRml';
import { ExperimentRml } from './ExperimentRml';

const FORMATS = <const> [ 'csv', 'json' ];
type Format = typeof FORMATS[number];

// The 15 plain columns of a person beyond those with a meaning, which the 20-POM mapping adds.
const EXTRA_COLUMNS = Array.from({ length: 15 }, (_, index) => `f${String(index + 1).padStart(2, '0')}`);
const PERSON_COLUMNS = [ 'id', 'name', 'age', 'city_id', 'email', 'phone', ...EXTRA_COLUMNS ];
const CITY_COLUMNS = [ 'id', 'name', 'country' ];
const FIRST_NAMES = [ 'Ada', 'Bram', 'Chloe', 'Dries', 'Emma', 'Femke', 'Gust', 'Hanne', 'Ilias', 'Jana' ];
const LAST_NAMES = [ 'Claes', 'De Smet', 'Goossens', 'Jacobs', 'Maes', 'Mertens', 'Peeters', 'Wouters' ];
const COUNTRIES = [ 'Belgium', 'France', 'Germany', 'Luxembourg', 'Netherlands' ];

/**
 * A mapping of the synthetic workloads.
 */
interface IWorkload {
  name: string;
  // The number of distinct quads that the mapping generates per person.
  quadsPerPerson: number;
  // The number of distinct quads that the mapping generates per city.
  quadsPerCity: number;
  triplesMaps: (source: (table: string) => string) => string;
}

function predicateObjectMap(predicate: string, objectMap: string): string {
  return `  rml:predicateObjectMap [ rml:predicate ex:${predicate} ; rml:objectMap [ ${objectMap} ] ] ;`;
}

function personMap(source: (table: string) => string, predicateObjectMaps: string[]): string {
  return [
    'ex:PersonMap a rml:TriplesMap ;',
    `  rml:logicalSource ${source('people')} ;`,
    ...predicateObjectMaps,
    '  rml:subjectMap [ rml:template "http://example.org/person/{id}" ; rml:class ex:Person ] .',
  ].join('\n');
}

const AGE = predicateObjectMap('age', 'rml:reference "age" ; rml:datatype xsd:integer');
const FIVE_POMS = [
  AGE,
  predicateObjectMap('homepage', 'rml:template "http://example.org/page/{id}" ; rml:termType rml:IRI'),
  predicateObjectMap('name', 'rml:reference "name" ; rml:language "en"'),
  predicateObjectMap('email', 'rml:reference "email"'),
  predicateObjectMap('phone', 'rml:reference "phone"'),
];

/**
 * The workloads, as in the comparison of RML engines in Node.js.
 */
export const WORKLOADS: IWorkload[] = [
  {
    name: '1 POM',
    quadsPerPerson: 2,
    quadsPerCity: 0,
    triplesMaps: source => personMap(source, [ AGE ]),
  },
  {
    name: '5 POMs',
    quadsPerPerson: 6,
    quadsPerCity: 0,
    triplesMaps: source => personMap(source, FIVE_POMS),
  },
  {
    name: '20 POMs',
    quadsPerPerson: 21,
    quadsPerCity: 0,
    triplesMaps: source => personMap(source, [
      ...FIVE_POMS,
      ...EXTRA_COLUMNS.map(column => predicateObjectMap(column, `rml:reference "${column}"`)),
    ]),
  },
  {
    name: 'join',
    quadsPerPerson: 3,
    quadsPerCity: 2,
    triplesMaps: source => [
      personMap(source, [
        predicateObjectMap('name', 'rml:reference "name"'),
        predicateObjectMap(
          'livesIn',
          'rml:parentTriplesMap ex:CityMap ; rml:joinCondition [ rml:child "city_id" ; rml:parent "id" ]',
        ),
      ]),
      '',
      'ex:CityMap a rml:TriplesMap ;',
      `  rml:logicalSource ${source('cities')} ;`,
      predicateObjectMap('name', 'rml:reference "name"'),
      '  rml:subjectMap [ rml:template "http://example.org/city/{id}" ; rml:class ex:City ] .',
    ].join('\n'),
  },
];

function logicalSource(format: Format): (table: string) => string {
  return format === 'csv' ?
    table => `[ rml:source [ rml:root rml:MappingDirectory ; rml:path "${table}.csv" ] ; rml:referenceFormulation rml:CSV ]` :
    table => `[ rml:source [ rml:root rml:MappingDirectory ; rml:path "${table}.json" ] ; ` +
      `rml:referenceFormulation rml:JSONPath ; rml:iterator "$.${table}[*]" ]`;
}

/**
 * Create a seeded pseudo-random number generator (mulberry32).
 * @param seed The seed.
 * @return A function that returns the next number in [0, 1).
 */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Writes a table as CSV and as JSON, in chunks of rows.
 */
class TableWriter {
  private readonly csv: number;
  private readonly json: number;
  private rows = 0;
  private csvChunk: string;
  private jsonChunk: string;

  public constructor(directory: string, private readonly table: string, private readonly columns: string[]) {
    this.csv = openSync(join(directory, `${table}.csv`), 'w');
    this.json = openSync(join(directory, `${table}.json`), 'w');
    this.csvChunk = `${columns.join(',')}\n`;
    this.jsonChunk = `{"${table}":[\n`;
  }

  /**
   * @param values The values of a row, of which numbers are written as JSON numbers.
   */
  public write(values: (string | number)[]): void {
    this.csvChunk += `${values.join(',')}\n`;
    this.jsonChunk += `${this.rows > 0 ? ',\n' : ''}{${values
      .map((value, index) => `"${this.columns[index]}":${JSON.stringify(value)}`).join(',')}}`;
    if (++this.rows % 10_000 === 0) {
      this.flush();
    }
  }

  public close(): void {
    this.jsonChunk += '\n]}\n';
    this.flush();
    closeSync(this.csv);
    closeSync(this.json);
  }

  private flush(): void {
    writeSync(this.csv, this.csvChunk);
    writeSync(this.json, this.jsonChunk);
    this.csvChunk = '';
    this.jsonChunk = '';
  }
}

/**
 * Generate a table of people and a table of cities, each as CSV and as JSON.
 * Every person lives in an existing city. No value is empty and no row is repeated.
 * @param directory The directory to write `people.csv`, `people.json`, `cities.csv` and `cities.json` to.
 * @param people The number of people. There is a city per 10 people.
 * @param seed The seed of the generated values.
 */
export function generateTables(directory: string, people: number, seed: number): void {
  const random = createRandom(seed);
  const pick = <T>(values: T[]): T => values[Math.floor(random() * values.length)];
  const text = (length: number): string => Array.from({ length }, () => pick([ ...'abcdefghijklmnopqrstuvwxyz' ]))
    .join('');
  const cities = getCityCount(people);

  const cityWriter = new TableWriter(directory, 'cities', CITY_COLUMNS);
  for (let id = 0; id < cities; id++) {
    cityWriter.write([ id, `City ${id}`, pick(COUNTRIES) ]);
  }
  cityWriter.close();

  const personWriter = new TableWriter(directory, 'people', PERSON_COLUMNS);
  for (let id = 0; id < people; id++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    personWriter.write([
      id,
      `${first} ${last}`,
      18 + Math.floor(random() * 70),
      Math.floor(random() * cities),
      `${first}.${last.replace(' ', '')}.${id}@example.org`.toLowerCase(),
      `+32 4${String(Math.floor(random() * 100_000_000)).padStart(8, '0')}`,
      ...EXTRA_COLUMNS.map(() => text(8)),
    ]);
  }
  personWriter.close();
}

/**
 * @param people The number of people.
 * @return The number of cities that the people live in.
 */
export function getCityCount(people: number): number {
  return Math.max(1, Math.floor(people / 10));
}

/**
 * An experiment that materializes mappings with 1, 5 and 20 predicate-object maps, and with a join,
 * over generated tables of people and cities, in CSV and in JSON.
 */
export class ExperimentRmlSynthetic extends ExperimentRml {
  /**
   * @param rows The number of people, and thus rows of the main table.
   * @param seed The seed of the generated values.
   * @param enginePath The path of the materialize-rml engine package, relative to the directory of the experiment.
   * @param runs The number of measured runs per mapping.
   * @param warmupRuns The number of runs per mapping before the measured ones, to fill the file system cache.
   * @param timeoutSeconds The time after which a run is stopped. The remaining runs of its mapping are skipped.
   * @param maxMemoryMb The maximum heap size of a run.
   */
  public constructor(
    public readonly rows: number,
    public readonly seed: number,
    enginePath: string,
    runs: number,
    warmupRuns: number,
    timeoutSeconds: number,
    maxMemoryMb: number,
  ) {
    super('synthetic', enginePath, runs, warmupRuns, timeoutSeconds, maxMemoryMb);
  }

  /**
   * @param context The task context.
   * @return The directory of the generated tables and mappings, shared by experiments with the same rows and seed.
   */
  public getDirectory(context: ITaskContext): string {
    return join(context.experimentPaths.generated, `rows-${this.rows}-seed-${this.seed}`);
  }

  public async prepare(context: ITaskContext, forceOverwriteGenerated: boolean): Promise<void> {
    const directory = this.getDirectory(context);
    const marker = join(directory, '.complete');
    if (!forceOverwriteGenerated && await access(marker).then(() => true, () => false)) {
      context.logger.info(`Reusing the tables in ${directory}`);
      return;
    }
    context.logger.info(`Generating ${this.rows} rows in ${directory}`);
    await rm(directory, { recursive: true, force: true });
    await mkdir(directory, { recursive: true });
    generateTables(directory, this.rows, this.seed);
    for (const format of FORMATS) {
      for (const workload of WORKLOADS) {
        await writeFile(join(directory, this.getMappingFileName(workload, format)), [
          '@prefix rml: <http://w3id.org/rml/> .',
          '@prefix ex: <http://example.org/> .',
          '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
          '',
          workload.triplesMaps(logicalSource(format)),
          '',
        ].join('\n'));
      }
    }
    await writeFile(marker, '');
  }

  public async getInstances(context: ITaskContext): Promise<IRmlInstance[]> {
    const directory = this.getDirectory(context);
    return FORMATS.flatMap(format => WORKLOADS.map(workload => ({
      name: `${format.toUpperCase()}, ${workload.name}, ${this.rows} rows`,
      mappingPath: join(directory, this.getMappingFileName(workload, format)),
      expectedQuads: workload.quadsPerPerson * this.rows + workload.quadsPerCity * getCityCount(this.rows),
    })));
  }

  protected getMappingFileName(workload: IWorkload, format: Format): string {
    return `${workload.name.toLowerCase().replace(' ', '-')}-${format}.ttl`;
  }
}
