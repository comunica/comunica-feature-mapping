# Comunica RML

[![Performance Benchmarks](https://img.shields.io/badge/performance-benchmarks-orange)](https://comunica.github.io/comunica-feature-mapping/benchmarks/)

A [Comunica](https://comunica.dev/) feature monorepo for [RML](https://w3id.org/rml/portal) mappings,
which define RDF quads over non-RDF data, such as CSV and JSON files.
It has two engines, whose READMEs show how to use them:

* [`@comunica/materialize-rml`](./engines/materialize-rml) generates the quads of a mapping.
* [`@comunica/query-sparql-rml`](./engines/query-sparql-rml) answers SPARQL queries over those quads, and only materializes what a query reads repeatedly.

Both translate a mapping into the [RML algebra](https://arxiv.org/abs/2503.10385), and that into SPARQL algebra,
so that the actors that evaluate SPARQL queries evaluate mappings too.
[`algebra-equivalence.md`](./packages/traqula-algebra-rml-alpha/algebra-equivalence.md) argues why the SPARQL algebra gives the quads of the RML algebra.

This repository depends on the published [`@comunica/*` packages](https://github.com/comunica/comunica),
and requires no changes to them.

## Packages

Engines in the [engines directory](./engines):

* [`@comunica/materialize-rml`](./engines/materialize-rml): A standalone engine that materializes RML mappings.
* [`@comunica/config-materialize-rml`](./engines/config-materialize-rml): The configuration files of that engine.
* [`@comunica/query-sparql-rml`](./engines/query-sparql-rml): A SPARQL query engine that queries RML mappings as virtual sources.
* [`@comunica/config-query-sparql-rml`](./engines/config-query-sparql-rml): The configuration files of that engine.

Packages in the [packages directory](./packages):

* [`@traqula/algebra-rml-alpha`](./packages/traqula-algebra-rml-alpha): Translates an RML mapping into the RML algebra, and that into SPARQL algebra with a `SOURCE` operation. It does not depend on Comunica, and is meant to move to [Traqula](https://github.com/comunica/traqula).
* [`@comunica/actor-init-rml`](./packages/actor-init-rml): The init actor and the base class of the materialization engine.
* [`@comunica/actor-query-parse-rml`](./packages/actor-query-parse-rml): Parses an RML mapping into an operation that constructs its quads, with the functions of Comunica.
* [`@comunica/actor-query-operation-mapping-source`](./packages/actor-query-operation-mapping-source): Evaluates a `SOURCE` operation on the logical source that it names.
* [`@comunica/actor-query-operation-extend-chain`](./packages/actor-query-operation-extend-chain): Evaluates a chain of `EXTEND` operations, extending the solutions with independent binds in one stream.
* [`@comunica/actor-query-source-identify-logical-source`](./packages/actor-query-source-identify-logical-source): Logical sources as query sources, which read the records for a `SOURCE` operation.
* [`@comunica/actor-query-source-identify-rml`](./packages/actor-query-source-identify-rml): RML mappings as query sources: views with the quads they generate.
* [`@comunica/actor-optimize-query-operation-materialize-view-sources`](./packages/actor-optimize-query-operation-materialize-view-sources): Loads the quads of a view that a query reads repeatedly, such as for a recursive property path, into a store.
* [`@comunica/actor-optimize-query-operation-unfold-view-sources`](./packages/actor-optimize-query-operation-unfold-view-sources): Replaces the patterns over a view by the operations that define it.
* [`@comunica/actor-optimize-query-operation-apply-reference-facts`](./packages/actor-optimize-query-operation-apply-reference-facts): Simplifies the `SOURCE` operations, and the expressions over their values, by what the reference formulations declare about their references.
* [`@comunica/actor-optimize-query-operation-push-down-assertions`](./packages/actor-optimize-query-operation-push-down-assertions): Pushes every filter that fixes, equates or confines the term type of variables as deep as the plan allows, and empties the union branches and join operands that never join. A join first asserts on its operands the terms they bind its keys to.
* [`@comunica/actor-optimize-query-operation-pull-up-extends`](./packages/actor-optimize-query-operation-pull-up-extends): Floats every BIND as high as the plan allows, and deletes the ones nothing above reads.
* [`@comunica/actor-optimize-query-operation-fold-static-expressions`](./packages/actor-optimize-query-operation-fold-static-expressions): Replaces every expression without variables by the term it evaluates to.
* [`@comunica/actor-optimize-query-operation-prune-empty-operations`](./packages/actor-optimize-query-operation-prune-empty-operations): Replaces every operation without solutions by the union without operands.
* [`@comunica/actor-optimize-query-operation-push-down-projections`](./packages/actor-optimize-query-operation-push-down-projections): Drops every BIND nothing above reads, narrows every projection to the variables read above it, and drops the projections that the operation above makes redundant.
* [`@comunica/actor-optimize-query-operation-eliminate-redundant-self-joins`](./packages/actor-optimize-query-operation-eliminate-redundant-self-joins): Drops each operand of a join that another operand implies, and binds its other variables over that operand.
* [`@comunica/bus-resolve-mapping-source`](./packages/bus-resolve-mapping-source): A bus for reference formulations, the languages that select records and values in a source.
* [`@comunica/actor-resolve-mapping-source-csv`](./packages/actor-resolve-mapping-source-csv): The CSV reference formulation.
* [`@comunica/actor-resolve-mapping-source-jsonpath`](./packages/actor-resolve-mapping-source-jsonpath): The JSONPath reference formulation.
* [`@comunica/actor-function-factory-expression-mapping-to-iri`](./packages/actor-function-factory-expression-mapping-to-iri): The function that generates IRIs.
* [`@comunica/actor-function-factory-expression-mapping-to-langstr`](./packages/actor-function-factory-expression-mapping-to-langstr): The function that generates language-tagged strings.
* [`@comunica/actor-function-factory-expression-mapping-to-literal`](./packages/actor-function-factory-expression-mapping-to-literal): The function that generates typed literals.
* [`@comunica/actor-function-factory-term-internal-blank-node`](./packages/actor-function-factory-term-internal-blank-node): The function that generates blank nodes.
* [`@comunica/actor-function-factory-term-mapping-iri-safe`](./packages/actor-function-factory-term-mapping-iri-safe): The function that encodes values for IRIs.
* [`@comunica/utils-mapping`](./packages/utils-mapping): What the mapping packages share: the `SOURCE` operation as a Comunica operation, the types of its sources, context keys, function names and encoders.

## Conformance

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that [`@traqula/algebra-rml-alpha`](./packages/traqula-algebra-rml-alpha#the-rml-algebra) lists.
A mapping that uses any other property of the RML vocabulary is rejected.

## Performance

CI measures the materialization of [KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance) instances,
and the queries of [GTFS-Madrid-Bench](https://github.com/oeg-upm/gtfs-bench) over its mapping as a virtual source,
on pull requests and the main branch, as [`performance`](./performance) describes.

## Development Setup

This repository is managed as a [monorepo](https://github.com/babel/babel/blob/master/doc/design/monorepo.md)
using [Yarn workspaces](https://yarnpkg.com/lang/en/docs/workspaces/) and [Lerna](https://lernajs.io/).
It requires [Node.js](http://nodejs.org/) 22 or higher and the [Yarn](https://yarnpkg.com/en/) package manager.
`npm install` is not supported.

```bash
$ git clone https://github.com/comunica/comunica-feature-mapping.git
$ cd comunica-feature-mapping
$ yarn install
```

This installs the dependencies of all modules, compiles the TypeScript, generates the Components.js components,
and compiles the engines.
It also adds [pre-commit hooks](https://typicode.github.io/husky/) that lint, build and test.

Useful commands:

* `yarn run build`: Compile the TypeScript and generate the components. Use `yarn run build:engines` to compile the engines afterwards.
* `yarn run lint`: Run the linter.
* `yarn run test`: Type-check the tests and run them with the required 100% coverage.
* `yarn run test:spec`: Run the [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) on both engines,
  and the [SPARQL test suites](https://w3c.github.io/rdf-tests/sparql/) on `engines/query-sparql-rml`. Both are fetched.

## License
This code is released under the [MIT license](http://opensource.org/licenses/MIT).
