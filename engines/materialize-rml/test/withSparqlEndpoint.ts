import type { IncomingMessage } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type * as RDF from '@rdfjs/types';
import { Store } from 'n3';
import { QueryEngine } from '../../query-sparql-rml/lib/QueryEngine';

/**
 * Read the query of a request to a SPARQL endpoint, in its URL or in a form or query body.
 * @param request The request.
 * @return The query, or undefined for a request without one, such as one for the description of the endpoint.
 */
async function readQuery(request: IncomingMessage): Promise<string | undefined> {
  let body = '';
  for await (const chunk of request) {
    body += String(chunk);
  }
  const query = new URL(request.url!, 'http://localhost').searchParams.get('query') ??
    (request.headers['content-type'] === 'application/sparql-query' ? body : new URLSearchParams(body).get('query'));
  return query ?? undefined;
}

/**
 * Serve a SPARQL endpoint while a test runs, which the SPARQL engine of mappings answers over the given quads.
 * @param quads The quads of the endpoint.
 * @param test The test, which gets the URL of the endpoint.
 * @return The query of each request that the endpoint got, or undefined for a request for its description.
 */
export async function withSparqlEndpoint(
  quads: RDF.Quad[],
  test: (url: string) => Promise<void>,
): Promise<(string | undefined)[]> {
  const engine = new QueryEngine();
  const store = new Store(quads);
  const queries: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    readQuery(request)
      .then(async(query) => {
        queries.push(query);
        // An endpoint describes itself for a request without query, which can be cached
        if (query === undefined) {
          response.setHeader('cache-control', 'max-age=60');
          response.setHeader('content-type', 'text/turtle');
          response.end('<> a <http://www.w3.org/ns/sparql-service-description#Service> .');
          return;
        }
        const { data } = await engine
          .resultToString(await engine.query(query, { sources: [ store ]}), 'application/sparql-results+json');
        response.setHeader('content-type', 'application/sparql-results+json');
        data.pipe(response);
      })
      .catch((error: Error) => {
        response.statusCode = 400;
        response.end(error.message);
      });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await test(`http://127.0.0.1:${(<AddressInfo> server.address()).port}/sparql`);
  } finally {
    server.close();
  }
  return queries;
}
