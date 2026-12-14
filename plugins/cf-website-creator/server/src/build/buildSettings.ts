import path from 'node:path';
import type { ConfigLocations } from '../config/locations.js';
import { readSiteEnvValues, usableEnvValue } from '../config/siteEnvValues.js';
import type { EditableSite } from '../history/siteChange.js';
import { BuildCommandUnsupportedError } from './errors.js';

/** "npm run <script>": the only build command form, so it runs as an argument array without a shell. */
const NPM_RUN_COMMAND = /^npm\s+run\s+([A-Za-z0-9:._-]+)$/;
const DEFAULT_BUILD_SCRIPT = 'build';
const DEFAULT_OUTPUT_DIR = 'dist';

export interface BuildSettings {
  /** The package.json script that builds the site. */
  script: string;
  /** Absolute folder the build writes the finished website to. */
  outputDir: string;
}

/** SITE_BUILD_COMMAND and SITE_OUTPUT_DIR from the site's .env, with their defaults when unset or unreadable. */
export async function readBuildSettings(site: EditableSite, locations: ConfigLocations): Promise<BuildSettings> {
  const values = await readSiteEnvValues(locations, site.manifest.siteId);
  const command = values === undefined ? undefined : usableEnvValue(values, 'SITE_BUILD_COMMAND');
  const outputDir = values === undefined ? undefined : usableEnvValue(values, 'SITE_OUTPUT_DIR');
  return { script: npmScriptOf(command), outputDir: path.join(site.folder, outputDir ?? DEFAULT_OUTPUT_DIR) };
}

function npmScriptOf(command: string | undefined): string {
  if (command === undefined) {
    return DEFAULT_BUILD_SCRIPT;
  }
  const match = NPM_RUN_COMMAND.exec(command.trim());
  if (match?.[1] === undefined) {
    throw new BuildCommandUnsupportedError();
  }
  return match[1];
}
