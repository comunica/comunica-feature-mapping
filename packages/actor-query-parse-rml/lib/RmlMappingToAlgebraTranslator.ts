import { RML_REFERENCE_FORMULATION_CSV } from '@comunica/bus-rml-reference-formulation';
import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import type { RmlLogicalSource, RmlLogicalSourceReference } from '@comunica/utils-rml';
import {
  createRmlLogicalSource,
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_RML_ENCODE_FOR_IRI,
  FUNCTION_RML_TO_IRI,
} from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';
import { resolve } from 'relative-to-absolute-iri';
import { RmlMappingGraph } from './RmlMappingGraph';
import { parseRmlTemplate } from './RmlTemplate';
import { RDF_TYPE, RML_NAMESPACE, RmlVocabulary } from './RmlVocabulary';

// TODO: this translator is a major part of a contribution. I wonder whether we can spit it in multiple files and
//  actually make it work similar to how Traqula works
//  probably building on Traqula core. Ofcourse, all these files are then grouped in a single dir within the current
//  one.

const IRI_TERM_TYPES: string[] = [ RmlVocabulary.IRI, RmlVocabulary.URI, RmlVocabulary.UnsafeIRI ];

/**
 * The term types that are allowed in each position of a quad, and for the datatype and language of a literal.
 */
type RmlTermPosition = 'subject' | 'predicate' | 'object' | 'graph' | 'datatype' | 'language';
const ALLOWED_TERM_TYPES: Record<RmlTermPosition, string[]> = {
  subject: [ ...IRI_TERM_TYPES, RmlVocabulary.BlankNode ],
  predicate: IRI_TERM_TYPES,
  object: [ ...IRI_TERM_TYPES, RmlVocabulary.BlankNode, RmlVocabulary.Literal ],
  graph: [ ...IRI_TERM_TYPES, RmlVocabulary.BlankNode ],
  datatype: IRI_TERM_TYPES,
  language: [ RmlVocabulary.Literal ],
};

const SUPPORTED_PROPERTIES: ReadonlySet<string> = new Set(Object.values(RmlVocabulary));
const WELL_FORMED_LANGUAGE_TAG = /^(?:[a-z]{2,8}|[ix])(?:-[a-z\d]{1,8})*$/iu;

/**
 * A map generating a value per record, or a constant term.
 */
type RmlExpressionMap = { constant: RDF.Term } | { reference: string } | { template: string };

/**
 * A map generating a term per record, or a constant term.
 */
type RmlTermMap = { constant: RDF.Term } | (({ reference: string } | { template: string }) & {
  termType: string;
  baseIRI: string;
  datatype?: RmlTermMap;
  language?: RmlTermMap;
});

interface IRmlLogicalSource {
  sourceUrl: string;
  referenceFormulation: string;
  iterator?: string;
}

interface IRmlSubjectMap {
  termMap: RmlTermMap;
  classes: RDF.Term[];
  graphMaps: RmlTermMap[];
}

/**
 * An object map that takes the subjects of another triples map as objects, for the records that join.
 */
interface IRmlReferencingObjectMap {
  parentLogicalSource: IRmlLogicalSource;
  parentSubjectMap: RmlTermMap;
  joinConditions: { child: RmlExpressionMap; parent: RmlExpressionMap }[];
}

type RmlObjectMap = RmlTermMap | IRmlReferencingObjectMap;

/**
 * The maps generating the predicates, objects and graphs of quads that share a subject map.
 */
interface IRmlQuadMap {
  predicateMap: RmlTermMap;
  objectMap: RmlObjectMap;
  graphMaps: RmlTermMap[];
}

/**
 * An operation, and the quad patterns to instantiate with each of its bindings.
 */
interface IRmlQuadsOperation {
  operation: Algebra.Operation;
  patterns: Algebra.Pattern[];
}

/**
 * The references to read from a logical source, each bound to a variable of its own.
 */
class RmlLogicalSourceReferences {
  public readonly references: RmlLogicalSourceReference[] = [];

  /**
   * @param dataFactory The factory to create variables with.
   * @param variablePrefix The prefix of the variable names, which differs between the sources of a join.
   */
  public constructor(
    private readonly dataFactory: ComunicaDataFactory,
    private readonly variablePrefix: string,
  ) {}

  /**
   * Get the variable that the values of a reference are bound to.
   * @param reference The reference to read.
   * @return The variable of the reference, which stays unbound for records without a value.
   */
  public getVariable(reference: string): RDF.Variable {
    let variable = this.references.find(entry => entry.reference === reference)?.variable;
    if (!variable) {
      variable = this.dataFactory.variable(`${this.variablePrefix}${this.references.length}`);
      this.references.push({ variable, reference });
    }
    return variable;
  }
}

export interface IRmlMappingToAlgebraTranslatorOptions {
  /**
   * The IRI to resolve generated relative IRIs against, unless a triples map defines its own.
   */
  baseIRI?: string;
  /**
   * The IRI to resolve relative source paths against, which are kept as is without it.
   */
  mappingDirectory?: string;
}

/**
 * Translates an RML mapping into an algebra operation that constructs the mapped quads.
 * It follows the translation of https://arxiv.org/abs/2503.10385, on top of the SPARQL algebra.
 */
export class RmlMappingToAlgebraTranslator {
  private readonly dataFactory: ComunicaDataFactory;
  private readonly algebraFactory: AlgebraFactory;
  private readonly options: IRmlMappingToAlgebraTranslatorOptions;
  private quadsOperationCount = 0;

  /**
   * @param dataFactory The factory to create terms with.
   * @param algebraFactory The factory to create algebra operations with.
   * @param options The IRIs to resolve relative IRIs and paths against.
   */
  public constructor(
    dataFactory: ComunicaDataFactory,
    algebraFactory: AlgebraFactory,
    options: IRmlMappingToAlgebraTranslatorOptions,
  ) {
    this.dataFactory = dataFactory;
    this.algebraFactory = algebraFactory;
    this.options = options;
  }

  /**
   * Translate an RML mapping.
   * @param mappingQuads The quads of the RML mapping.
   * @return A distinct construct operation that gives the quads the mapping generates.
   * @throws Error if the mapping is invalid, or uses a feature that is not supported.
   */
  public translate(mappingQuads: RDF.Quad[]): Algebra.Distinct {
    const unsupported = mappingQuads.find(({ predicate }) =>
      predicate.value.startsWith(RML_NAMESPACE) && !SUPPORTED_PROPERTIES.has(predicate.value));
    if (unsupported) {
      throw new Error(`The RML property <${unsupported.predicate.value}> is not supported`);
    }

    const mapping = new RmlMappingGraph(mappingQuads);
    const triplesMaps = mapping.getSubjects(RmlVocabulary.logicalSource);
    if (triplesMaps.length === 0) {
      throw new Error(`The RML mapping has no triples map with a <${RmlVocabulary.logicalSource}>`);
    }
    const quadsOperations = triplesMaps.flatMap(triplesMap => this.translateTriplesMap(mapping, triplesMap));

    // The operations bind different variables, so the bindings of one only instantiate its own patterns.
    // An RDF dataset is a set, while instantiating the patterns gives a bag.
    return this.algebraFactory.createDistinct(this.algebraFactory.createConstruct(
      quadsOperations.length > 0 ?
        this.algebraFactory.createUnion(quadsOperations.map(({ operation }) => operation)) :
        this.algebraFactory.createValues([], []),
      quadsOperations.flatMap(({ patterns }) => patterns),
    ));
  }

  /**
   * Translate a triples map into one operation for all its quads without a join, and one per joining object map.
   * @param mapping The RML mapping.
   * @param triplesMap The triples map to translate.
   * @return The operations that generate quads, each with their quad patterns.
   */
  protected translateTriplesMap(mapping: RmlMappingGraph, triplesMap: RDF.Term): IRmlQuadsOperation[] {
    const logicalSource = this.getLogicalSource(mapping, triplesMap);
    const baseIRI = this.getBaseIri(mapping, triplesMap);
    const subjectMap = this.getSubjectMap(mapping, triplesMap);

    const quadMaps: IRmlQuadMap[] = [
      ...subjectMap.classes.map<IRmlQuadMap>(subjectClass => ({
        predicateMap: { constant: this.dataFactory.namedNode(RDF_TYPE) },
        objectMap: { constant: subjectClass },
        graphMaps: subjectMap.graphMaps,
      })),
      ...mapping.getObjects(triplesMap, RmlVocabulary.predicateObjectMap).flatMap((predicateObjectMap) => {
        const getTermMaps = (termMapProperty: string, constantProperty: string, position: RmlTermPosition):
        RmlTermMap[] => this
          .getTermMaps(mapping, predicateObjectMap, termMapProperty, constantProperty, position, baseIRI);
        const graphMaps = [
          ...subjectMap.graphMaps,
          ...getTermMaps(RmlVocabulary.graphMap, RmlVocabulary.graph, 'graph'),
        ];
        const objectMaps = this.getObjectMaps(mapping, predicateObjectMap, logicalSource, baseIRI);
        return getTermMaps(RmlVocabulary.predicateMap, RmlVocabulary.predicate, 'predicate')
          .flatMap(predicateMap => objectMaps
            .map<IRmlQuadMap>(objectMap => ({ predicateMap, objectMap, graphMaps })));
      }),
    ];
    // A join changes the bindings, so each joining object map reads the logical source on its own
    const isJoining = ({ objectMap }: IRmlQuadMap): boolean => 'parentSubjectMap' in objectMap;
    return [
      quadMaps.filter(quadMap => !isJoining(quadMap)),
      ...quadMaps.filter(isJoining).map(quadMap => [ quadMap ]),
    ]
      .filter(operationQuadMaps => operationQuadMaps.length > 0)
      .map(operationQuadMaps => this.createQuadsOperation(logicalSource, subjectMap.termMap, operationQuadMaps));
  }

  /**
   * Create the operation that reads a logical source once, and generates the terms of all given quad maps.
   * @param logicalSource The logical source of the triples map.
   * @param subjectMap The map generating the subjects.
   * @param quadMaps The maps generating the predicates, objects and graphs; a joining one must be the only one.
   * @return The operation binding a variable per generated term, and the quad patterns over these variables.
   */
  protected createQuadsOperation(
    logicalSource: IRmlLogicalSource,
    subjectMap: RmlTermMap,
    quadMaps: IRmlQuadMap[],
  ): IRmlQuadsOperation {
    // Variables are unique per operation, so that bindings do not instantiate the patterns of other operations
    const variablePrefix = `map${this.quadsOperationCount++}_`;
    const references = new RmlLogicalSourceReferences(this.dataFactory, `${variablePrefix}reference`);
    const parentReferences = new RmlLogicalSourceReferences(this.dataFactory, `${variablePrefix}parentReference`);

    // Creating the expressions collects the references to read from the logical sources
    const termExpressions: [variable: RDF.Variable, expression: Algebra.Expression][] = [];
    const termVariables = new Map<RmlTermMap, RDF.Variable>();
    const createTermVariable = (termMap: RmlTermMap, termReferences = references): RDF.Variable => {
      let variable = termVariables.get(termMap);
      if (!variable) {
        variable = this.dataFactory.variable(`${variablePrefix}term${termVariables.size}`);
        termVariables.set(termMap, variable);
        termExpressions.push([ variable, this.createTermMapExpression(termMap, termReferences) ]);
      }
      return variable;
    };
    // Constant blank nodes are bound to a variable, as blank nodes in a pattern differ per instantiation
    const createTerm = (termMap: RmlTermMap): RDF.Term =>
      'constant' in termMap && termMap.constant.termType !== 'BlankNode' ?
        termMap.constant :
        createTermVariable(termMap);

    // The subject is always a variable, so that every pattern only generates quads for records of this operation
    const subject = createTermVariable(subjectMap);
    let joiningObjectMap: IRmlReferencingObjectMap | undefined;
    const defaultGraph = this.dataFactory.defaultGraph();
    const patterns = quadMaps.flatMap(({ predicateMap, objectMap, graphMaps }) => {
      const predicate = createTerm(predicateMap);
      let object: RDF.Term;
      if ('parentSubjectMap' in objectMap) {
        joiningObjectMap = objectMap;
        object = createTermVariable(objectMap.parentSubjectMap, parentReferences);
      } else {
        object = createTerm(objectMap);
      }
      // Without graph maps, the quads are generated in the default graph
      const graphs = graphMaps.length === 0 ?
          [ defaultGraph ] :
        graphMaps.map(graphMap =>
          ('constant' in graphMap && graphMap.constant.value === RmlVocabulary.defaultGraph ?
            defaultGraph :
            createTerm(graphMap)));
      return graphs.map(graph => this.algebraFactory.createPattern(subject, predicate, object, graph));
    });

    let operation = joiningObjectMap ?
      this.createJoinOperation(variablePrefix, logicalSource, references, joiningObjectMap, parentReferences) :
      this.createLogicalSourceOperation(logicalSource, references);
    for (const [ variable, expression ] of termExpressions) {
      operation = this.algebraFactory.createExtend(operation, variable, expression);
    }
    return { operation, patterns };
  }

  /**
   * Create the join of the records of a logical source with those of the parent logical source of an object map.
   * @param variablePrefix The prefix of the variables that the join values are bound to.
   * @param logicalSource The logical source of the triples map.
   * @param references The references of the logical source, to which those of the join conditions are added.
   * @param objectMap The object map that refers to a parent triples map.
   * @param parentReferences The references of the parent logical source, extended like the child references.
   * @return The join operation.
   */
  protected createJoinOperation(
    variablePrefix: string,
    logicalSource: IRmlLogicalSource,
    references: RmlLogicalSourceReferences,
    objectMap: IRmlReferencingObjectMap,
    parentReferences: RmlLogicalSourceReferences,
  ): Algebra.Operation {
    // The values of a join condition are equal, so both sources bind them to the same variable
    const joinVariables = objectMap.joinConditions
      .map((joinCondition, index) => this.dataFactory.variable(`${variablePrefix}joinValue${index}`));
    const childJoinValues = objectMap.joinConditions
      .map(({ child }) => this.createValueExpression(child, references));
    const parentJoinValues = objectMap.joinConditions
      .map(({ parent }) => this.createValueExpression(parent, parentReferences));
    return this.algebraFactory.createJoin([
      this.createJoinInput(
        this.createLogicalSourceOperation(logicalSource, references),
        joinVariables,
        childJoinValues,
      ),
      this.createJoinInput(
        this.createLogicalSourceOperation(objectMap.parentLogicalSource, parentReferences),
        joinVariables,
        parentJoinValues,
      ),
    ]);
  }

  /**
   * Bind the values of the join conditions on one side of a join, and keep the records that have all of them.
   * @param input The operation of one side of the join.
   * @param joinVariables The variables to bind the values to, one per join condition.
   * @param joinValues The expressions generating the values, one per join condition.
   * @return The input of the join.
   */
  protected createJoinInput(
    input: Algebra.Operation,
    joinVariables: RDF.Variable[],
    joinValues: Algebra.Expression[],
  ): Algebra.Operation {
    if (joinVariables.length === 0) {
      return input;
    }
    for (const [ index, joinVariable ] of joinVariables.entries()) {
      input = this.algebraFactory.createExtend(input, joinVariable, joinValues[index]);
    }
    // A join would match anything on an unbound variable
    return this.algebraFactory.createFilter(input, this.createBoundExpression(joinVariables));
  }

  /**
   * Create the expression that tests if all given variables are bound.
   * @param variables The variables to test.
   * @return The conjunction of a BOUND expression per variable.
   */
  protected createBoundExpression(variables: RDF.Variable[]): Algebra.Expression {
    return variables
      .map(variable => this.algebraFactory
        .createOperatorExpression('bound', [ this.algebraFactory.createTermExpression(variable) ]))
      .reduce((left, right) => this.algebraFactory.createOperatorExpression('&&', [ left, right ]));
  }

  /**
   * Create the expression generating the term of a term map.
   * @param termMap The term map.
   * @param references The references of the logical source, to which the references of the term map are added.
   * @return An expression that errors if a referenced value is missing, so that no term is generated.
   */
  protected createTermMapExpression(termMap: RmlTermMap, references: RmlLogicalSourceReferences): Algebra.Expression {
    if ('constant' in termMap) {
      return this.algebraFactory.createTermExpression(termMap.constant);
    }
    const createNamedExpression = (functionName: string, args: Algebra.Expression[]): Algebra.Expression =>
      this.algebraFactory.createNamedExpression(this.dataFactory.namedNode(functionName), args);
    const baseIRI = this.algebraFactory.createTermExpression(this.dataFactory.literal(termMap.baseIRI));

    // Referenced values must not change the structure of a generated IRI
    const encodeForIri = (value: Algebra.Expression): Algebra.Expression =>
      createNamedExpression(FUNCTION_RML_ENCODE_FOR_IRI, [ value ]);
    const encodeForUri = (value: Algebra.Expression): Algebra.Expression =>
      this.algebraFactory.createOperatorExpression('encode_for_uri', [ value ]);

    switch (termMap.termType) {
      case RmlVocabulary.IRI:
        return createNamedExpression(
          FUNCTION_RML_TO_IRI,
          [ this.createValueExpression(termMap, references, encodeForIri), baseIRI ],
        );
      case RmlVocabulary.URI:
        return createNamedExpression(
          FUNCTION_RML_TO_IRI,
          [ this.createValueExpression(termMap, references, encodeForUri), baseIRI ],
        );
      case RmlVocabulary.UnsafeIRI:
        return this.algebraFactory.createOperatorExpression('iri', [ this.createValueExpression(termMap, references) ]);
      case RmlVocabulary.BlankNode:
        return createNamedExpression(FUNCTION_INTERNAL_BLANK_NODE, [ this.createValueExpression(termMap, references) ]);
      default:
        if (termMap.datatype) {
          return this.algebraFactory.createOperatorExpression('strdt', [
            this.createValueExpression(termMap, references),
            this.createTermMapExpression(termMap.datatype, references),
          ]);
        }
        if (termMap.language) {
          return this.algebraFactory.createOperatorExpression('strlang', [
            this.createValueExpression(termMap, references),
            this.createTermMapExpression(termMap.language, references),
          ]);
        }
        // A referenced value keeps the natural datatype of the data
        return 'reference' in termMap ?
          this.algebraFactory.createTermExpression(references.getVariable(termMap.reference)) :
          this.createValueExpression(termMap, references);
    }
  }

  /**
   * Create the expression generating the string value of an expression map.
   * @param expressionMap The expression map.
   * @param references The references of the logical source, to which the references of the map are added.
   * @param encodeTemplateValue Encodes a referenced value before it is inserted in a template.
   * @return An expression that errors if a referenced value is missing.
   */
  protected createValueExpression(
    expressionMap: RmlExpressionMap,
    references: RmlLogicalSourceReferences,
    encodeTemplateValue = (value: Algebra.Expression): Algebra.Expression => value,
  ): Algebra.Expression {
    if ('constant' in expressionMap) {
      return this.algebraFactory.createTermExpression(expressionMap.constant);
    }
    const createReferenceExpression = (reference: string): Algebra.Expression => this.algebraFactory
      .createOperatorExpression('str', [ this.algebraFactory.createTermExpression(references.getVariable(reference)) ]);
    if ('reference' in expressionMap) {
      return createReferenceExpression(expressionMap.reference);
    }
    const parts = parseRmlTemplate(expressionMap.template).map(part => 'text' in part ?
      this.algebraFactory.createTermExpression(this.dataFactory.literal(part.text)) :
      encodeTemplateValue(createReferenceExpression(part.reference)));
    return parts.length === 1 ? parts[0] : this.algebraFactory.createOperatorExpression('concat', parts);
  }

  /**
   * Create the operation reading references from a logical source.
   * @param logicalSource The logical source to read.
   * @param references The references to read, and the variables to bind their values to.
   * @return The RML logical source operation.
   */
  protected createLogicalSourceOperation(
    logicalSource: IRmlLogicalSource,
    references: RmlLogicalSourceReferences,
  ): RmlLogicalSource {
    return createRmlLogicalSource(
      logicalSource.sourceUrl,
      logicalSource.referenceFormulation,
      references.references,
      logicalSource.iterator,
    );
  }

  /**
   * Read the logical source of a triples map.
   * @param mapping The RML mapping.
   * @param triplesMap The triples map.
   * @return The logical source, with CSV as default reference formulation.
   */
  protected getLogicalSource(mapping: RmlMappingGraph, triplesMap: RDF.Term): IRmlLogicalSource {
    const logicalSource = mapping.getRequiredObject(triplesMap, RmlVocabulary.logicalSource);
    const source = mapping.getRequiredObject(logicalSource, RmlVocabulary.source);
    const sourcePath = source.termType === 'Literal' ?
      source.value :
      mapping.getRequiredObject(source, RmlVocabulary.path).value;
    const { mappingDirectory } = this.options;
    const isRelativeToMapping = mappingDirectory !== undefined &&
      mapping.getOptionalObject(source, RmlVocabulary.root)?.value !== RmlVocabulary.CurrentWorkingDirectory;
    return {
      sourceUrl: isRelativeToMapping ? resolve(sourcePath, mappingDirectory) : sourcePath,
      referenceFormulation: mapping.getOptionalObject(logicalSource, RmlVocabulary.referenceFormulation)?.value ??
        RML_REFERENCE_FORMULATION_CSV,
      iterator: mapping.getOptionalObject(logicalSource, RmlVocabulary.iterator)?.value,
    };
  }

  /**
   * Read the IRI that the relative IRIs generated by a triples map are resolved against.
   * @param mapping The RML mapping.
   * @param triplesMap The triples map.
   * @return The base IRI of the triples map, or else of the translation, or else the empty string.
   */
  protected getBaseIri(mapping: RmlMappingGraph, triplesMap: RDF.Term): string {
    return mapping.getOptionalObject(triplesMap, RmlVocabulary.baseIRI)?.value ?? this.options.baseIRI ?? '';
  }

  /**
   * Read the subject map of a triples map, with its classes and graph maps.
   * @param mapping The RML mapping.
   * @param triplesMap The triples map.
   * @return The subject map.
   * @throws Error if the triples map does not have exactly one subject map.
   */
  protected getSubjectMap(mapping: RmlMappingGraph, triplesMap: RDF.Term): IRmlSubjectMap {
    const baseIRI = this.getBaseIri(mapping, triplesMap);
    const subjectMaps = mapping.getObjects(triplesMap, RmlVocabulary.subjectMap);
    const termMaps = this
      .getTermMaps(mapping, triplesMap, RmlVocabulary.subjectMap, RmlVocabulary.subject, 'subject', baseIRI);
    if (termMaps.length !== 1) {
      throw new Error(`Expected exactly one subject map on the RML triples map ${triplesMap.value}`);
    }
    return {
      termMap: termMaps[0],
      classes: subjectMaps.flatMap(subjectMap => mapping.getObjects(subjectMap, RmlVocabulary.class)),
      graphMaps: subjectMaps.flatMap(subjectMap => this
        .getTermMaps(mapping, subjectMap, RmlVocabulary.graphMap, RmlVocabulary.graph, 'graph', baseIRI)),
    };
  }

  /**
   * Read the object maps of a predicate-object map, including those that refer to a parent triples map.
   * @param mapping The RML mapping.
   * @param predicateObjectMap The predicate-object map.
   * @param logicalSource The logical source of the triples map that has the predicate-object map.
   * @param baseIRI The IRI that generated relative IRIs are resolved against.
   * @return The object maps.
   */
  protected getObjectMaps(
    mapping: RmlMappingGraph,
    predicateObjectMap: RDF.Term,
    logicalSource: IRmlLogicalSource,
    baseIRI: string,
  ): RmlObjectMap[] {
    return [
      ...mapping.getObjects(predicateObjectMap, RmlVocabulary.object)
        .map(constant => this.getConstantTermMap(constant, 'object')),
      ...mapping.getObjects(predicateObjectMap, RmlVocabulary.objectMap).map((objectMap) => {
        const parentTriplesMap = mapping.getOptionalObject(objectMap, RmlVocabulary.parentTriplesMap);
        if (!parentTriplesMap) {
          return this.getTermMap(mapping, objectMap, 'object', baseIRI);
        }
        const parentSubjectMap = this.getSubjectMap(mapping, parentTriplesMap).termMap;
        const joinConditions = mapping.getObjects(objectMap, RmlVocabulary.joinCondition).map(joinCondition => ({
          child: this.getJoinExpressionMap(mapping, joinCondition, RmlVocabulary.childMap, RmlVocabulary.child),
          parent: this.getJoinExpressionMap(mapping, joinCondition, RmlVocabulary.parentMap, RmlVocabulary.parent),
        }));
        const parentLogicalSource = this.getLogicalSource(mapping, parentTriplesMap);
        const isSameLogicalSource = parentLogicalSource.sourceUrl === logicalSource.sourceUrl &&
          parentLogicalSource.referenceFormulation === logicalSource.referenceFormulation &&
          parentLogicalSource.iterator === logicalSource.iterator;
        // Without join conditions on the same logical source, the parent subject map reads the same records
        return joinConditions.length === 0 && isSameLogicalSource ?
          parentSubjectMap :
            { parentLogicalSource, parentSubjectMap, joinConditions };
      }),
    ];
  }

  /**
   * Read the child or parent side of a join condition.
   * @param mapping The RML mapping.
   * @param joinCondition The join condition.
   * @param expressionMapProperty The IRI of the property that refers to an expression map.
   * @param referenceProperty The IRI of the shortcut property that refers to a reference.
   * @return The expression map generating the values to join on.
   */
  protected getJoinExpressionMap(
    mapping: RmlMappingGraph,
    joinCondition: RDF.Term,
    expressionMapProperty: string,
    referenceProperty: string,
  ): RmlExpressionMap {
    const expressionMap = mapping.getOptionalObject(joinCondition, expressionMapProperty);
    return expressionMap ?
      this.getExpressionMap(mapping, expressionMap) :
        { reference: mapping.getRequiredObject(joinCondition, referenceProperty).value };
  }

  /**
   * Read the term maps of a resource, including those written with the constant shortcut.
   * @param mapping The RML mapping.
   * @param resource The resource that has the term maps.
   * @param termMapProperty The IRI of the property that refers to a term map.
   * @param constantProperty The IRI of the shortcut property that refers to a constant term.
   * @param position The position of the terms that the term maps generate.
   * @param baseIRI The IRI that generated relative IRIs are resolved against.
   * @return The term maps.
   */
  protected getTermMaps(
    mapping: RmlMappingGraph,
    resource: RDF.Term,
    termMapProperty: string,
    constantProperty: string,
    position: RmlTermPosition,
    baseIRI: string,
  ): RmlTermMap[] {
    return [
      ...mapping.getObjects(resource, constantProperty).map(constant => this.getConstantTermMap(constant, position)),
      ...mapping.getObjects(resource, termMapProperty)
        .map(termMap => this.getTermMap(mapping, termMap, position, baseIRI)),
    ];
  }

  /**
   * Read a term map.
   * @param mapping The RML mapping.
   * @param termMap The term map.
   * @param position The position of the terms that the term map generates.
   * @param baseIRI The IRI that generated relative IRIs are resolved against.
   * @return The term map.
   * @throws Error if the term map has no constant, reference or template, or a term type its position does not allow.
   */
  protected getTermMap(
    mapping: RmlMappingGraph,
    termMap: RDF.Term,
    position: RmlTermPosition,
    baseIRI: string,
  ): RmlTermMap {
    const expressionMap = this.getExpressionMap(mapping, termMap);
    const declaredTermType = mapping.getOptionalObject(termMap, RmlVocabulary.termType)?.value;
    if ('constant' in expressionMap) {
      return this.getConstantTermMap(expressionMap.constant, position, declaredTermType);
    }

    const [ datatype ] = this
      .getTermMaps(mapping, termMap, RmlVocabulary.datatypeMap, RmlVocabulary.datatype, 'datatype', baseIRI);
    const [ language ] = this
      .getTermMaps(mapping, termMap, RmlVocabulary.languageMap, RmlVocabulary.language, 'language', baseIRI);
    // Objects are literals by default, unless they are templated
    const isLiteralByDefault = position === 'language' ||
      (position === 'object' && ('reference' in expressionMap || Boolean(datatype ?? language)));
    const termType = declaredTermType ?? (isLiteralByDefault ? RmlVocabulary.Literal : RmlVocabulary.IRI);
    if (!ALLOWED_TERM_TYPES[position].includes(termType)) {
      throw new Error(`The RML term type <${termType}> is not supported for a ${position}`);
    }
    return { ...expressionMap, termType, baseIRI, datatype, language };
  }

  /**
   * Create the term map of a constant term.
   * @param constant The constant term.
   * @param position The position of the term.
   * @param declaredTermType The IRI of the term type that the term map declares, if any.
   * @return The term map.
   * @throws Error if the constant is not allowed in its position, or does not have the declared term type.
   */
  protected getConstantTermMap(constant: RDF.Term, position: RmlTermPosition, declaredTermType?: string): RmlTermMap {
    const termTypes = constant.termType === 'NamedNode' ? IRI_TERM_TYPES : [ `${RML_NAMESPACE}${constant.termType}` ];
    if (!termTypes.some(termType => ALLOWED_TERM_TYPES[position].includes(termType)) ||
      (declaredTermType !== undefined && !termTypes.includes(declaredTermType))) {
      throw new Error(`The constant ${constant.termType} '${constant.value}' is not allowed as RML ${
        declaredTermType ? `<${declaredTermType}> ` : ''}${position}`);
    }
    if (position === 'language' && !WELL_FORMED_LANGUAGE_TAG.test(constant.value)) {
      throw new Error(`The RML language tag '${constant.value}' is not well-formed`);
    }
    return { constant };
  }

  /**
   * Read the constant, reference or template of an expression map.
   * @param mapping The RML mapping.
   * @param expressionMap The expression map.
   * @return The expression map.
   * @throws Error if the expression map has no constant, reference or template.
   */
  protected getExpressionMap(mapping: RmlMappingGraph, expressionMap: RDF.Term): RmlExpressionMap {
    const constant = mapping.getOptionalObject(expressionMap, RmlVocabulary.constant);
    if (constant) {
      return { constant };
    }
    const reference = mapping.getOptionalObject(expressionMap, RmlVocabulary.reference)?.value;
    if (reference !== undefined) {
      return { reference };
    }
    const template = mapping.getOptionalObject(expressionMap, RmlVocabulary.template)?.value;
    if (template === undefined) {
      throw new Error(`Expected a constant, reference or template on the RML map ${expressionMap.value}`);
    }
    return { template };
  }
}
