/* eslint-disable import/no-nodejs-modules */
// The size of a local file is only known to the file system.
// Browser builds replace this module by getLocalFileSizeBrowser, through the browser field of package.json.
import { promises as fileSystem } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Determine the size of a local file.
 * @param url The file URL of the file.
 * @return The size in bytes, or undefined if the URL is not a regular file or the size is zero.
 */
export async function getLocalFileSize(url: string): Promise<number | undefined> {
  try {
    const stats = await fileSystem.stat(fileURLToPath(url));
    // Pipes, devices and virtual files, such as those of procfs, report a size of zero, although they give data
    return stats.isFile() && stats.size > 0 ? stats.size : undefined;
  } catch {
    // The file is missing, or the URL is no path on this platform, such as a file URL without a drive on Windows
    return undefined;
  }
}
