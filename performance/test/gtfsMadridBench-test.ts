import { mysqlDumpToCsv, removeBlankLines, toRmlCore } from '../lib/gtfsMadridBench';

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
});
