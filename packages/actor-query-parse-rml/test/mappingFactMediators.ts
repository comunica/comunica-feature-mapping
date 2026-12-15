import { ExpressionFunctionMappingToLiteral } from '@comunica/actor-function-factory-expression-mapping-to-literal';
import { MappingSourceResolverCsv } from '@comunica/actor-resolve-mapping-source-csv';
import { MappingSourceResolverJsonPath } from '@comunica/actor-resolve-mapping-source-jsonpath';
import type { MediatorFunctionFactory } from '@comunica/bus-function-factory';
import type { IMappingSourceResolver, MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import {
  RML_REFERENCE_FORMULATION_CSV,
  RML_REFERENCE_FORMULATION_JSONPATH,
} from '@comunica/bus-resolve-mapping-source';
import { failTest, passTest } from '@comunica/core';

/**
 * The resolvers of the engines, by reference formulation.
 */
const MAPPING_SOURCE_RESOLVERS: Record<string, IMappingSourceResolver> = {
  [RML_REFERENCE_FORMULATION_CSV]: new MappingSourceResolverCsv(100),
  [RML_REFERENCE_FORMULATION_JSONPATH]: new MappingSourceResolverJsonPath(),
};

/**
 * The functions of the engines that are asked for in tests, by name: one that declares simpler expressions, and one
 * that declares none.
 */
const EXPRESSION_FUNCTIONS: Record<string, object> = {
  [ExpressionFunctionMappingToLiteral.FUNCTION_NAME]: new ExpressionFunctionMappingToLiteral(),
  'http://example.org/opaque': {},
};

/**
 * Create a mediator that gives the resolvers of the engines, and fails for another reference formulation.
 * @return The mediator, of which only mediateTestable is implemented.
 */
export function createMediatorResolveMappingSource(): MediatorResolveMappingSource {
  return <MediatorResolveMappingSource> <unknown> {
    mediateTestable: jest.fn(async({ referenceFormulation }: { referenceFormulation: string }) =>
      referenceFormulation in MAPPING_SOURCE_RESOLVERS ?
        passTest({ mappingSourceResolver: MAPPING_SOURCE_RESOLVERS[referenceFormulation] }) :
        failTest(`no resolver of ${referenceFormulation}`)),
  };
}

/**
 * Create a mediator that gives the functions of the engines that tests ask for, and fails for another function.
 * @return The mediator, of which only mediateTestable is implemented.
 */
export function createMediatorFunctionFactory(): MediatorFunctionFactory {
  return <MediatorFunctionFactory> <unknown> {
    mediateTestable: jest.fn(async({ functionName }: { functionName: string }) =>
      functionName in EXPRESSION_FUNCTIONS ?
        passTest(EXPRESSION_FUNCTIONS[functionName]) :
        failTest(`no function ${functionName}`)),
  };
}
