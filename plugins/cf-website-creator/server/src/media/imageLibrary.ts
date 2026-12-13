import { createRequire } from 'node:module';
import path from 'node:path';
import type sharp from 'sharp';
import { ImageToolsMissingError } from './errors.js';

/** sharp's entry function. Its native parts can't be bundled into dist/server.mjs (G10). */
export type ImageLibrary = typeof sharp;

/**
 * Loads sharp from the site's own node_modules: Astro installs it there for its image service, so
 * a site whose dependencies are installed (check site.dependencies) already has the right build
 * for this computer. Nothing extra is installed or bundled (D53).
 */
export function loadImageLibraryFromSite(siteFolder: string): Promise<ImageLibrary> {
  const requireFromSite = createRequire(path.join(siteFolder, 'package.json'));
  try {
    return Promise.resolve(requireFromSite('sharp') as ImageLibrary);
  } catch (error) {
    if (error instanceof Error) {
      return Promise.reject(new ImageToolsMissingError(siteFolder, error));
    }
    throw error;
  }
}
