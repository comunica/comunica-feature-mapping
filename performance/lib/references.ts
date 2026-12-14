/**
 * The instances that the main branch compares with each reference commit, keyed by the full commit,
 * as performance/references.json lists them, so that the instances of one reference are measured together.
 */
export type References = Record<string, string[]>;

/**
 * Determine the reference commit of each instance.
 * @param references The instances of each reference commit.
 * @return The reference commit of each instance, keyed by the instance.
 * @throws Error if an instance has more than one reference commit.
 */
export function getReferenceByInstance(references: References): Map<string, string> {
  const referenceByInstance = new Map<string, string>();
  for (const [ reference, instances ] of Object.entries(references)) {
    for (const instance of instances) {
      if (referenceByInstance.has(instance)) {
        throw new Error(`The instance ${instance} has more than one reference commit`);
      }
      referenceByInstance.set(instance, reference);
    }
  }
  return referenceByInstance;
}
