import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { SetupGuideMissingError, UnknownSetupGuideError } from './errors.js';
import { isSetupGuideId, type SetupGuideId } from './guideIds.js';

const GUIDES_FOLDER = path.join('skills', 'website-setup', 'guides');

export interface SetupGuide {
  id: SetupGuideId;
  text: string;
}

/** The guide's file inside the plugin: the same file the website-setup skill loads (single source). */
export function setupGuidePath(pluginRoot: string, id: SetupGuideId): string {
  return path.join(pluginRoot, GUIDES_FOLDER, `${id}.md`);
}

/** Only ids from the fixed list are accepted, so no input can name another file. */
export async function readSetupGuide(pluginRoot: string, id: string): Promise<SetupGuide> {
  if (!isSetupGuideId(id)) {
    throw new UnknownSetupGuideError(id);
  }
  const guidePath = setupGuidePath(pluginRoot, id);
  try {
    return { id, text: await readFile(guidePath, 'utf8') };
  } catch (error) {
    throw new SetupGuideMissingError(guidePath, error);
  }
}
