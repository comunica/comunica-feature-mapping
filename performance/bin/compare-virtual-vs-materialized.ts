import { readFileSync } from 'node:fs';
import { renderVirtualVsMaterializedComparison } from '../lib/virtualVsMaterialized';

// Usage: compare-virtual-vs-materialized <virtual entries> <materialized entries> <materialization entries>
// Writes a Markdown table that compares each query on its virtual source with the same query on a materialized store.
const [ virtualFile, materializedFile, materializationFile ] = process.argv.slice(2);
process.stdout.write(renderVirtualVsMaterializedComparison(
  JSON.parse(readFileSync(virtualFile, 'utf8')),
  JSON.parse(readFileSync(materializedFile, 'utf8')),
  JSON.parse(readFileSync(materializationFile, 'utf8')),
));
