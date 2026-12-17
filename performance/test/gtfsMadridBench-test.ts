import {
  addTimedOutQueries,
  getHarnessQueryPath,
  GTFS_MADRID_BENCH_FORMATS,
  parseMysqlDump,
  removeBlankLines,
  toCsv,
  toJson,
  toRmlCore,
} from '../lib/gtfsMadridBench';

describe('gtfsMadridBench', () => {
  describe('GTFS_MADRID_BENCH_FORMATS', () => {
    const table = { columns: [ 'service_id', 'sunday' ], rows: [[ '4_I12', '1' ]]};

    it('serializes a table as a CSV file', () => {
      expect(GTFS_MADRID_BENCH_FORMATS.csv.serializeTable('CALENDAR', table)).toBe('service_id,sunday\n4_I12,1\n');
    });

    it('serializes a table as a JSON file, with the types of its columns', () => {
      expect(JSON.parse(GTFS_MADRID_BENCH_FORMATS.json.serializeTable('CALENDAR', table)))
        .toEqual([{ service_id: '4_I12', sunday: true }]);
    });

    it('throws for a table without JSON types of its columns', () => {
      expect(() => GTFS_MADRID_BENCH_FORMATS.json.serializeTable('PATHWAYS', table))
        .toThrow('The table PATHWAYS has no JSON types of its columns');
    });

    it('measures some of the queries of the CSV files on the JSON files', () => {
      expect(GTFS_MADRID_BENCH_FORMATS.csv.queryNames)
        .toEqual(expect.arrayContaining(GTFS_MADRID_BENCH_FORMATS.json.queryNames));
    });
  });

  describe('toRmlCore', () => {
    it('merges the RML and R2RML namespaces into that of RML-Core', () => {
      expect(toRmlCore([
        '@prefix rr: <http://www.w3.org/ns/r2rml#>.',
        '@prefix rml: <http://semweb.mmlab.be/ns/rml#>.',
        '@prefix ql: <http://semweb.mmlab.be/ns/ql#>.',
        '@prefix gtfs: <http://vocab.gtfs.org/terms#>.',
      ].join('\n'))).toBe([
        '@prefix rr: <http://w3id.org/rml/>.',
        '@prefix rml: <http://w3id.org/rml/>.',
        '@prefix ql: <http://w3id.org/rml/>.',
        '@prefix gtfs: <http://vocab.gtfs.org/terms#>.',
      ].join('\n'));
    });

    it('translates full IRIs of the legacy vocabularies', () => {
      expect(toRmlCore('<#Map> <http://semweb.mmlab.be/ns/rml#reference> "a"; <http://www.w3.org/ns/r2rml#class> <#C>.'))
        .toBe('<#Map> <http://w3id.org/rml/reference> "a"; <http://w3id.org/rml/class> <#C>.');
    });

    it('moves the sources in the directory of the containers to the mapping directory', () => {
      expect(toRmlCore('rml:source "/data/STOPS.csv"; rml:source "/other/STOPS.csv"'))
        .toBe('rml:source [ rml:root rml:MappingDirectory ; rml:path "STOPS.csv" ]; rml:source "/other/STOPS.csv"');
    });

    it('leaves the references of a mapping without JSONPath as they are', () => {
      const references = [
        'rr:subjectMap [ rr:template "http://ex.org/stops/{stop_id}" ];',
        'rr:objectMap [ rml:reference "stop_name" ].',
      ].join('\n');
      expect(toRmlCore(`rml:referenceFormulation ql:CSV;\n${references}`))
        .toBe(`rml:referenceFormulation ql:CSV;\n${references}`);
    });

    it('turns the fields that a mapping with JSONPath references into RFC 9535 JSONPath', () => {
      expect(toRmlCore([
        'rml:referenceFormulation ql:JSONPath; rml:iterator "$.[*]";',
        'rr:subjectMap [ rr:template "http://ex.org/stops/{stop_id}-{$.stop_code}" ];',
        'rr:objectMap [ rml:reference "stop_name" ];',
        'rr:objectMap [ rml:reference "$.stop_desc" ];',
        'rr:joinCondition [ rr:child "parent_station"; rr:parent "stop_id" ].',
      ].join('\n'))).toBe([
        'rml:referenceFormulation ql:JSONPath; rml:iterator "$[*]";',
        'rr:subjectMap [ rr:template "http://ex.org/stops/{$.stop_id}-{$.stop_code}" ];',
        'rr:objectMap [ rml:reference "$.stop_name" ];',
        'rr:objectMap [ rml:reference "$.stop_desc" ];',
        'rr:joinCondition [ rr:child "$.parent_station"; rr:parent "$.stop_id" ].',
      ].join('\n'));
    });

    it('leaves an iterator that does not select the members of the root as it is', () => {
      expect(toRmlCore('rml:referenceFormulation ql:JSONPath; rml:iterator "$.stops[*]"'))
        .toBe('rml:referenceFormulation ql:JSONPath; rml:iterator "$.stops[*]"');
    });

    it('throws for a mapping with JSONPath and other reference formulations', () => {
      expect(() => toRmlCore('rml:referenceFormulation ql:JSONPath; rml:referenceFormulation ql:CSV'))
        .toThrow('The mapping has JSONPath and other reference formulations: JSONPath, CSV');
    });
  });

  describe('getHarnessQueryPath', () => {
    it('gives the query itself, or its instance for the original data if it has parameters', () => {
      expect(getHarnessQueryPath('q1')).toBe('queries/q1.rq');
      expect(getHarnessQueryPath('q7')).toBe('queries/original/q7.rq');
    });
  });

  describe('removeBlankLines', () => {
    it('removes blank lines, also at the start and end', () => {
      expect(removeBlankLines('\n# Q1\n\nPREFIX ex: <ex:>\n  \t\nSELECT * WHERE { ?s ?p ?o }\n\n'))
        .toBe('# Q1\nPREFIX ex: <ex:>\nSELECT * WHERE { ?s ?p ?o }');
    });
  });

  describe('parseMysqlDump', () => {
    it('parses the columns and rows of each table, with null as NULL', () => {
      expect(parseMysqlDump([
        'CREATE TABLE `STOPS` (',
        '  `stop_id` varchar(200) NOT NULL,',
        '  `stop_lat` decimal(18,15) DEFAULT NULL,',
        '  PRIMARY KEY (`stop_id`)',
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
        'CREATE TABLE `AGENCY` (',
        '  `agency_id` varchar(200) NOT NULL',
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
        'INSERT INTO `STOPS` VALUES (\'par_1\',40.5),(\'par_2\',NULL);',
        'INSERT INTO `STOPS` VALUES (\'par_3\',-3.7);',
      ].join('\n'))).toEqual({
        STOPS: {
          columns: [ 'stop_id', 'stop_lat' ],
          rows: [[ 'par_1', '40.5' ], [ 'par_2', null ], [ 'par_3', '-3.7' ]],
        },
        AGENCY: { columns: [ 'agency_id' ], rows: []},
      });
    });

    it('throws on rows of a table that the dump does not create', () => {
      expect(() => parseMysqlDump('INSERT INTO `STOPS` VALUES (\'par_1\');'))
        .toThrow('The dump inserts rows into the table STOPS, which it does not create');
    });

    it('unescapes strings', () => {
      expect(parseMysqlDump([
        'CREATE TABLE `STOPS` (',
        '  `stop_name` varchar(200)',
        ') ENGINE=InnoDB;',
        'INSERT INTO `STOPS` VALUES (\'Sol (Madrid), \\\'Centro\\\'\'),(\'"Atocha"\'),(\'\'),(\'Line\\n\\\\n\');',
      ].join('\n'))).toEqual({
        STOPS: {
          columns: [ 'stop_name' ],
          rows: [[ 'Sol (Madrid), \'Centro\'' ], [ '"Atocha"' ], [ '' ], [ 'Line\n\\n' ]],
        },
      });
    });
  });

  describe('toCsv', () => {
    it('serializes the rows with a header, with NULL as an empty value', () => {
      expect(toCsv({ columns: [ 'stop_id', 'stop_lat' ], rows: [[ 'par_1', '40.5' ], [ 'par_2', null ]]}))
        .toBe('stop_id,stop_lat\npar_1,40.5\npar_2,\n');
    });

    it('serializes a table without rows as its header', () => {
      expect(toCsv({ columns: [ 'agency_id' ], rows: []})).toBe('agency_id\n');
    });

    it('quotes values with separators, quotes or line breaks', () => {
      expect(toCsv({
        columns: [ 'stop_name' ],
        rows: [[ 'Sol (Madrid), \'Centro\'' ], [ '"Atocha"' ], [ '' ], [ 'Line\n\\n' ]],
      }))
        .toBe('stop_name\n"Sol (Madrid), \'Centro\'"\n"""Atocha"""\n\n"Line\n\\n"\n');
    });
  });

  describe('toJson', () => {
    const columns = [ 'stop_id', 'stop_lat', 'sunday' ];
    const columnTypes = <const> { stop_id: 'string', stop_lat: 'number', sunday: 'boolean' };

    it('serializes an object per row, on a line of its own, with the types of its columns', () => {
      expect(toJson({ columns, rows: [
        [ '012', '40.501203322768300', '1' ],
        [ 'Sol "Centro"', '-3', '0' ],
      ]}, columnTypes)).toBe([
        '[',
        '{"stop_id":"012","stop_lat":40.501203322768300,"sunday":true},',
        '{"stop_id":"Sol \\"Centro\\"","stop_lat":-3,"sunday":false}',
        ']',
        '',
      ].join('\n'));
    });

    it('serializes NULL and empty values as null', () => {
      expect(JSON.parse(toJson({ columns, rows: [[ null, null, null ], [ '', '', '' ]]}, columnTypes))).toEqual([
        { stop_id: null, stop_lat: null, sunday: null },
        { stop_id: null, stop_lat: null, sunday: null },
      ]);
    });

    it('serializes a table without rows as an empty array', () => {
      expect(JSON.parse(toJson({ columns, rows: []}, columnTypes))).toEqual([]);
    });

    it('throws for a column without type', () => {
      expect(() => toJson({ columns: [ 'stop_id', 'stop_name' ], rows: []}, columnTypes))
        .toThrow('The column stop_name has no JSON type');
    });

    it('throws for a value of a number column that is not a JSON number', () => {
      expect(() => toJson({ columns: [ 'stop_lat' ], rows: [[ '.5' ]]}, columnTypes))
        .toThrow('The value ".5" of the column stop_lat is not a number');
    });

    it('throws for a value of a boolean column that is not a flag', () => {
      expect(() => toJson({ columns: [ 'sunday' ], rows: [[ '2' ]]}, columnTypes))
        .toThrow('The value "2" of the column sunday is not a flag of 0 or 1');
    });
  });

  describe('addTimedOutQueries', () => {
    const timeout = 'Query timed out after 60 seconds client-side';
    const psbrEntries = [
      { name: 'GTFS - q2', unit: 'ms', value: 1_000, extra: 'Results: [1]; Error: [false]' },
      { name: 'GTFS - failed queries', unit: 'failed instantiations', value: 1, extra: 'q1: 1/1 failed' },
    ];

    it('adds the queries whose executions all timed out, with the timeout of the runner', () => {
      expect(addTimedOutQueries(psbrEntries, [
        { name: 'q1', error: timeout },
        { name: 'q1', error: timeout },
        { name: 'q2' },
        { name: 'q2' },
      ], 'GTFS')).toEqual([
        ...psbrEntries,
        { name: 'GTFS - q1', unit: 'ms', value: null, timedOutAfterMs: 60_000 },
      ]);
    });

    it('leaves out the queries that succeeded or failed otherwise in any execution', () => {
      expect(addTimedOutQueries([], [
        { name: 'q1', error: timeout },
        { name: 'q1' },
        { name: 'q3', error: timeout },
        { name: 'q3', error: 'Unexpected "!" at position 0 in state STOP' },
      ], 'GTFS')).toEqual([]);
    });
  });
});
