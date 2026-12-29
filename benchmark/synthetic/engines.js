'use strict';
const path = require('node:path');

// Checkouts of the Comunica versions, each built with `yarn install --frozen-lockfile`
const CHECKOUTS = process.env.CHECKOUTS || path.join(__dirname, '../../../engines-under-test');
const comunica = (directory, label, version) => ({ kind: 'comunica', dir: path.join(CHECKOUTS, directory), label, version });

module.exports = {
  // Fixed ids, as the results of earlier commits stay in results/
  main: comunica('main-c508d10', 'comunica-feature-mapping, main of 29 December', 'c508d10, Comunica 5.6.2'),
  previous: comunica('current-c36481a', 'comunica-feature-mapping, 21 December', 'c36481a, Comunica 5.6.1'),
  draft: comunica('draft-6bbb55e', 'comunica-feature-rml, draft of November', '6bbb55e, Comunica 5.5.1'),
  rocketrml: { kind: 'js', label: 'rocketrml' },
  comake: { kind: 'js', label: '@comake/rmlmapper-js' },
  flexrml: { kind: 'js', label: 'flexrml-node', csvOnly: true },
  rmlmapper: { kind: 'js', label: 'RMLMapper (Java) via @rmlio/rmlmapper-java-wrapper' },
};
