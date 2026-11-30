/* eslint-disable import/no-nodejs-modules */
// The size of a local file is only known to the file system.
// Browser builds replace this module by getLocalFileSizeBrowser, through the browser field of package.json.
import { promises as fileSystem } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Determine the size of a local file.
 * @param url The file URL of the file.
 * @return The size in bytes, or undefined if the URL is not a regular file.
 */
export async function getLocalFileSize(url: string): Promise<number | undefined> {
  // Pipes and devices report a size of zero, although they give data
  const stats = await fileSystem.stat(fileURLToPath(url)).catch(() => {});
  return stats?.isFile() ? stats.size : undefined;
}
