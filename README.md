# Comunica RML

A [Comunica](https://comunica.dev/) feature monorepo for [RML](https://w3id.org/rml/portal) mappings,
which define RDF quads over non-RDF data, such as CSV and JSON files.
It materializes those quads, or answers SPARQL queries over them without materializing them.
A mapping is translated into a plan following the [RML algebra](https://arxiv.org/abs/2503.10385),
which is evaluated by the same actors that evaluate SPARQL queries.
[`algebra-equivalence.md`](./packages/traqula-algebra-rml-alpha/algebra-equivalence.md) argues why that plan is faithful to the RML algebra.

This repository depends on the published [`@comunica/*` packages](https://github.com/comunica/comunica),
and requires no changes to them.

**If you want to _use_ it, have a look at [`@comunica/materialize-rml`](./engines/materialize-rml)
or [`@comunica/query-sparql-rml`](./engines/query-sparql-rml).**

## Packages

Engines in the [engines directory](./engines):

* [`@comunica/materialize-rml`](./engines/materialize-rml): A standalone engine for materializing RML mappings.
* [`@comunica/config-materialize-rml`](./engines/config-materialize-rml): The configuration files of that engine.
* [`@comunica/query-sparql-rml`](./engines/query-sparql-rml): A SPARQL query engine that queries RML mappings as virtual sources.
* [`@comunica/config-query-sparql-rml`](./engines/config-query-sparql-rml): The configuration files of that engine.

Packages in the [packages directory](./packages):

* [`@comunica/actor-init-rml`](./packages/actor-init-rml): The init actor and the engine base class.
* [`@comunica/actor-query-parse-rml`](./packages/actor-query-parse-rml): Parses an RML mapping into an algebra operation, and rewrites the functions of the RML algebra into those of Comunica.
* [`@comunica/actor-query-operation-mapping-source`](./packages/actor-query-operation-mapping-source): Evaluates the mapping source operation, on the logical source that it names.
* [`@comunica/actor-query-source-identify-logical-source`](./packages/actor-query-source-identify-logical-source): The logical sources of mappings, which read the records of the mapping source operation.
* [`@comunica/actor-query-source-identify-rml`](./packages/actor-query-source-identify-rml): RML mappings as views with the quads they generate.
* [`@comunica/actor-optimize-query-operation-unfold-view-sources`](./packages/actor-optimize-query-operation-unfold-view-sources): Replaces the patterns over a view by the operations that define it.
* [`@comunica/bus-resolve-mapping-source`](./packages/bus-resolve-mapping-source): A bus for the languages that select values in a source.
* [`@comunica/actor-resolve-mapping-source-csv`](./packages/actor-resolve-mapping-source-csv): The CSV reference formulation.
* [`@comunica/actor-resolve-mapping-source-jsonpath`](./packages/actor-resolve-mapping-source-jsonpath): The JSONPath reference formulation.
* [`@comunica/actor-function-factory-expression-mapping-to-iri`](./packages/actor-function-factory-expression-mapping-to-iri): The function that generates IRIs.
* [`@comunica/actor-function-factory-expression-mapping-to-langstr`](./packages/actor-function-factory-expression-mapping-to-langstr): The function that generates language-tagged strings.
* [`@comunica/actor-function-factory-expression-mapping-to-literal`](./packages/actor-function-factory-expression-mapping-to-literal): The function that generates typed literals.
* [`@comunica/actor-function-factory-term-internal-blank-node`](./packages/actor-function-factory-term-internal-blank-node): The function that generates blank nodes.
* [`@comunica/actor-function-factory-term-mapping-iri-safe`](./packages/actor-function-factory-term-mapping-iri-safe): The function that encodes values for IRIs.
* [`@comunica/utils-mapping`](./packages/utils-mapping): What the mapping packages share: the `SOURCE` operation as a Comunica operation, the types of its sources, context keys and function names.
* [`@traqula/algebra-rml-alpha`](./packages/traqula-algebra-rml-alpha): The translation of RML mappings into the RML algebra and into SPARQL algebra with the `SOURCE` operation. It does not depend on Comunica, and is meant to move to [Traqula](https://github.com/comunica/traqula).

## Usage

```bash
$ yarn add @comunica/materialize-rml
```

```typescript
import { RmlEngine } from '@comunica/materialize-rml';

const quads = await new RmlEngine().materialize(mappingInTurtle, {
  // Generated relative IRIs follow the base IRI, which is http://example.org/ by default, as in RML-Core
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

To query the quads of a mapping without materializing them, pass the mapping as a source:

```bash
$ yarn add @comunica/query-sparql-rml
```

```typescript
import { QueryEngine } from '@comunica/query-sparql-rml';

const bindingsStream = await new QueryEngine().queryBindings(`SELECT * WHERE { ?s ?p ?o } LIMIT 100`, {
  sources: [{ type: 'rml', value: 'https://example.org/mapping.ttl' }],
});
```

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
* `yarn run test:spec`: Run the [RML-Core test cases](https://github.com/kg-construct/rml-core/tree/main/test-cases) on `engines/materialize-rml`,
  and the [SPARQL test suites](https://w3c.github.io/rdf-tests/sparql/) on `engines/query-sparql-rml`. Both are fetched.

## Conformance

[RML-Core](https://w3id.org/rml/core/spec) is supported, with the choices that [`@traqula/algebra-rml-alpha`](./packages/traqula-algebra-rml-alpha#the-rml-algebra) lists.
A mapping that uses any other property of the RML vocabulary is rejected.

## License
This code is released under the [MIT license](http://opensource.org/licenses/MIT).
