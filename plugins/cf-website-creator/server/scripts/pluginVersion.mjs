import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MANIFEST_PATH = fileURLToPath(new URL('../../.claude-plugin/plugin.json', import.meta.url));

/** The plugin's version from plugin.json: the single source of truth for the server version. */
export function readPluginVersion() {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  if (typeof manifest.version !== 'string') {
    throw new TypeError(`plugin.json has no string "version": ${MANIFEST_PATH}`);
  }
  return manifest.version;
}
