# Comunica RML

A [Comunica](https://comunica.dev/) feature monorepo that materializes [RML](https://w3id.org/rml/portal) mappings:
it generates the RDF quads that a mapping defines over non-RDF data, such as CSV and JSON files.
A mapping is translated into a plan following the [RML algebra](https://arxiv.org/abs/2503.10385),
which is evaluated by the same actors that evaluate SPARQL queries.

This repository depends on the published [`@comunica/*` packages](https://github.com/comunica/comunica),
and requires no changes to them.

**If you want to _use_ it, have a look at [`@comunica/materialize-rml`](./engines/materialize-rml).**

## Packages

Engines in the [engines directory](./engines):

* [`@comunica/materialize-rml`](./engines/materialize-rml): A standalone engine for materializing RML mappings.
* [`@comunica/config-materialize-rml`](./engines/config-materialize-rml): The configuration files of that engine.

Packages in the [packages directory](./packages):

* [`@comunica/actor-init-rml`](./packages/actor-init-rml): The init actor and the engine base class.
* [`@comunica/actor-query-parse-rml`](./packages/actor-query-parse-rml): Translates an RML mapping into an algebra operation.
* [`@comunica/actor-query-operation-mapping-source`](./packages/actor-query-operation-mapping-source): Evaluates the mapping source operation.
* [`@comunica/bus-resolve-mapping-source`](./packages/bus-resolve-mapping-source): A bus for the languages that select values in a source.
* [`@comunica/actor-resolve-mapping-source-csv`](./packages/actor-resolve-mapping-source-csv): The CSV reference formulation.
* [`@comunica/actor-resolve-mapping-source-jsonpath`](./packages/actor-resolve-mapping-source-jsonpath): The JSONPath reference formulation.
* [`@comunica/actor-function-factory-expression-mapping-to-iri`](./packages/actor-function-factory-expression-mapping-to-iri): The function that generates IRIs.
* [`@comunica/actor-function-factory-expression-mapping-to-langstr`](./packages/actor-function-factory-expression-mapping-to-langstr): The function that generates language-tagged strings.
* [`@comunica/actor-function-factory-expression-mapping-to-literal`](./packages/actor-function-factory-expression-mapping-to-literal): The function that generates typed literals.
* [`@comunica/actor-function-factory-term-internal-blank-node`](./packages/actor-function-factory-term-internal-blank-node): The function that generates blank nodes.
* [`@comunica/actor-function-factory-term-mapping-iri-safe`](./packages/actor-function-factory-term-mapping-iri-safe): The function that encodes values for IRIs.
* [`@comunica/utils-mapping`](./packages/utils-mapping): The RML algebra operation, context keys and function names.

## Usage

```bash
$ yarn add @comunica/materialize-rml
```

```typescript
import { RmlEngine } from '@comunica/materialize-rml';

const quads = await new RmlEngine().materialize(mappingInTurtle, {
  // Generated relative IRIs are resolved against the base IRI
  baseIRI: 'http://example.org/',
  // Source paths with rml:root rml:MappingDirectory are resolved against the mapping directory;
  // other relative paths, including the shortcut rml:source "people.csv", against the current working directory
  mappingDirectory: 'file:///path/to/mappings/',
  // Mappings are parsed as Turtle, unless another RDF media type is given
  mappingMediaType: 'text/turtle',
});
quads.on('data', quad => console.log(quad));
```

`materialize` returns a stream of [RDF/JS](https://rdf.js.org/) quads without duplicates.

## Development Setup

This repository is managed as a [monorepo](https://github.com/babel/babel/blob/master/doc/design/monorepo.md)
using [Yarn workspaces](https://yarnpkg.com/lang/en/docs/workspaces/) and [Lerna](https://lernajs.io/).
It requires [Node.js](http://nodejs.org/) 22 or higher and the [Yarn](https://yarnpkg.com/en/) package manager.
`npm install` is not supported.

```bash
$ git clone https://github.com/jitsedesmet/comunica-feature-rml.git
$ cd comunica-feature-rml
$ yarn install
```

This installs the dependencies of all modules, compiles the TypeScript, generates the Components.js components,
and compiles the engine.
It also adds [pre-commit hooks](https://typicode.github.io/husky/) that lint, build and test.

Useful commands:

* `yarn run build`: Compile the TypeScript and generate the components. Use `yarn run build:engines` to compile the engine afterwards.
* `yarn run lint`: Run the linter.
* `yarn run test`: Type-check the tests and run them with the required 100% coverage.
* `yarn run test:spec`: Run the [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases), which are fetched from GitHub.
  It runs `yarn run spec` in `engines/materialize-rml`.

## Conformance

[RML-Core](https://w3id.org/rml/core/spec) is supported, except for blank nodes without template or reference.
A mapping that uses any other property of the RML vocabulary is rejected.

## License
This code is released under the [MIT license](http://opensource.org/licenses/MIT).
