'use strict';
// Triples per row: the class and one per predicate-object map. In the join, each city (a tenth of the rows) gives two.
const PER_ROW = { pom1: 2, pom5: 6, pom20: 21, join: 3.2 };
module.exports = {
  WORKLOADS: [ 'pom1-csv', 'pom5-csv', 'pom20-csv', 'join-csv', 'pom1-json', 'pom5-json', 'pom20-json', 'join-json' ],
  expected: (workload, size) => Math.round(PER_ROW[workload.split('-')[0]] * size),
};
