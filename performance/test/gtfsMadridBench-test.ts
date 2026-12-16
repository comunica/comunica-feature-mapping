import {
  addTimedOutQueries,
  getHarnessQueryPath,
  mysqlDumpToCsv,
  removeBlankLines,
  toRmlCore,
} from '../lib/gtfsMadridBench';

describe('gtfsMadridBench', () => {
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

  describe('mysqlDumpToCsv', () => {
    it('converts the rows of each table, with a header of its columns', () => {
      expect(mysqlDumpToCsv([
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
        STOPS: 'stop_id,stop_lat\npar_1,40.5\npar_2,\npar_3,-3.7\n',
        AGENCY: 'agency_id\n',
      });
    });

    it('throws on rows of a table that the dump does not create', () => {
      expect(() => mysqlDumpToCsv('INSERT INTO `STOPS` VALUES (\'par_1\');'))
        .toThrow('The dump inserts rows into the table STOPS, which it does not create');
    });

    it('unescapes strings, and quotes those with separators, quotes or line breaks', () => {
      expect(mysqlDumpToCsv([
        'CREATE TABLE `STOPS` (',
        '  `stop_name` varchar(200)',
        ') ENGINE=InnoDB;',
        'INSERT INTO `STOPS` VALUES (\'Sol (Madrid), \\\'Centro\\\'\'),(\'"Atocha"\'),(\'\'),(\'Line\\n\\\\n\');',
      ].join('\n'))).toEqual({
        STOPS: 'stop_name\n"Sol (Madrid), \'Centro\'"\n"""Atocha"""\n\n"Line\n\\n"\n',
      });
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
