# Comunica CSV Resolve Mapping Source Actor

[![npm version](https://badge.fury.io/js/%40comunica%2Factor-resolve-mapping-source-csv.svg)](https://www.npmjs.com/package/@comunica/actor-resolve-mapping-source-csv)

A [Resolve Mapping Source](https://github.com/comunica/comunica-feature-mapping/tree/main/packages/bus-resolve-mapping-source) actor
that reads CSV data, where each row is a record and a reference is a column name.
It gives the records in the order of the rows.
The first row is the header, and a reference to a column that is not in it is an error.
An empty cell is no value, and empty rows are skipped.

Its resolver declares that a column has at most one value per row, and that every value is an `xsd:string` literal.

This module is part of the [Comunica framework](https://github.com/comunica/comunica),
and should only be used by [developers that want to build their own query engine](https://comunica.dev/docs/modify/).

[Click here if you just want to query with Comunica](https://comunica.dev/docs/query/).

## Install

```bash
$ yarn add @comunica/actor-resolve-mapping-source-csv
```

## Configure

After installing, this package can be added to your engine's configuration as follows:
```text
{
  "@context": [
    ...
    "https://linkedsoftwaredependencies.org/bundles/npm/@comunica/actor-resolve-mapping-source-csv/^0.0.0/components/context.jsonld"
  ],
  "actors": [
    ...
    {
      "@id": "urn:comunica:default:resolve-mapping-source/actors#csv",
      "@type": "ActorResolveMappingSourceCsv"
    }
  ]
}
```

### Config Parameters

* `estimatedBytesPerRecord`: The assumed average size of a CSV record in bytes, to estimate the number of records from the size of the data. Defaults to `100`.
