/**
 * Determine the size of a local file, which a browser can not do.
 * @return Undefined, so that the cardinality of the source is not estimated.
 */
export async function getLocalFileSize(): Promise<number | undefined> {
  return undefined;
}
