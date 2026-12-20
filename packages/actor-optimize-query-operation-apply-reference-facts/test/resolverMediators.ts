import { MappingSourceResolverCsv } from '@comunica/actor-resolve-mapping-source-csv';
import { MappingSourceResolverJsonPath } from '@comunica/actor-resolve-mapping-source-jsonpath';
import type { IMappingSourceResolver, MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import {
  RML_REFERENCE_FORMULATION_CSV,
  RML_REFERENCE_FORMULATION_JSONPATH,
} from '@comunica/bus-resolve-mapping-source';
import { failTest, passTest } from '@comunica/core';

/**
 * The resolvers of the engines, by reference formulation.
 */
const RESOLVERS_BY_REFERENCE_FORMULATION: Record<string, IMappingSourceResolver> = {
  [RML_REFERENCE_FORMULATION_CSV]: new MappingSourceResolverCsv(100),
  [RML_REFERENCE_FORMULATION_JSONPATH]: new MappingSourceResolverJsonPath(),
};

/**
 * Create a mediator that gives the resolvers of the engines, and fails for another reference formulation.
 * @return The mediator, of which only mediateTestable is implemented, as a mock.
 */
export function createMediatorResolveMappingSource(): MediatorResolveMappingSource {
  return <MediatorResolveMappingSource> <unknown> {
    mediateTestable: jest.fn(async({ referenceFormulation }: { referenceFormulation: string }) =>
      referenceFormulation in RESOLVERS_BY_REFERENCE_FORMULATION ?
        passTest({ mappingSourceResolver: RESOLVERS_BY_REFERENCE_FORMULATION[referenceFormulation] }) :
        failTest(`no resolver of ${referenceFormulation}`)),
  };
}
