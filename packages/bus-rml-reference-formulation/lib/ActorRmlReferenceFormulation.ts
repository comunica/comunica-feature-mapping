import type { IAction, IActorArgs, IActorOutput, IActorTest, Mediate } from '@comunica/core';
import { Actor } from '@comunica/core';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';

/**
 * A comunica actor for rml-reference-formulation events.
 *
 * Actor types:
 * * Input:  IActionRmlReferenceFormulation:      The data of a logical source, and the references to evaluate on it.
 * * Test:   <none>
 * * Output: IActorRmlReferenceFormulationOutput: The referenced values of each record in the data.
 *
 * @see IActionRmlReferenceFormulation
 * @see IActorRmlReferenceFormulationOutput
 */
export abstract class ActorRmlReferenceFormulation<TS = undefined>
  extends Actor<IActionRmlReferenceFormulation, IActorTest, IActorRmlReferenceFormulationOutput, TS> {
  /* eslint-disable max-len */
  /**
   * @param args -
   *   \ @defaultNested {<default_bus> a <cc:components/Bus.jsonld#Bus>} bus
   *   \ @defaultNested {RML reference formulation failed: no configured actor supports the reference formulation ${action.referenceFormulation}} busFailMessage
   */
  /* eslint-enable max-len */
  public constructor(args: IActorRmlReferenceFormulationArgs<TS>) {
    super(args);
  }
}

/**
 * TODO: why not use streams like everywhere else in comunica? Or is this something else? If positional arguments are
 *  here, describe them
 * The values of each reference in a single record, as literals with the natural datatype of the data.
 * A reference without a value has no entry.
 */
export type RmlReferencedValues = Record<string, RDF.Literal[]>;

export interface IActionRmlReferenceFormulation extends IAction {
  /**
   * The IRI of the language the iterator and references are written in.
   */
  referenceFormulation: string;
  /**
   * The raw data of the logical source. e.g. stream of csv file
   */
  data: NodeJS.ReadableStream;
  /**
   * The size of the raw data in bytes, if it is known.
   */
  dataSize?: number;
  /**
   * The expression selecting the records of the data, if the reference formulation needs one.
   * @example TODO
   */
  iterator?: string;
  /**
   * The references to evaluate on each record.
   * @example TODO
   */
  references: string[];
}

export interface IActorRmlReferenceFormulationOutput extends IActorOutput {
  /**
   * The referenced values of each record, in the order of the data.
   */
  referencedValues: AsyncIterator<RmlReferencedValues>;
  /**
   * An estimate of the number of records, if the actor can make one without reading all data.
   */
  estimatedRecordCount?: number;
}

export type IActorRmlReferenceFormulationArgs<TS = undefined> = IActorArgs<
IActionRmlReferenceFormulation,
IActorTest,
IActorRmlReferenceFormulationOutput,
TS
>;

export type MediatorRmlReferenceFormulation = Mediate<
IActionRmlReferenceFormulation,
IActorRmlReferenceFormulationOutput
>;
