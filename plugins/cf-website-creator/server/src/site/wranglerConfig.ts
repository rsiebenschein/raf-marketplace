import { parseJsonc } from './jsonc.js';

export const WRANGLER_CONFIG_FILE_NAMES = ['wrangler.jsonc', 'wrangler.json'] as const;

/** The top-level settings the MCP reads; everything else is left as the owner wrote it. */
export interface WranglerSettings {
  name?: unknown;
  preview_urls?: unknown;
  workers_dev?: unknown;
  compatibility_date?: unknown;
}

/** Throws SyntaxError when the file isn't valid JSON with comments. */
export function readWranglerSettings(text: string): WranglerSettings {
  const parsed = parseJsonc(text);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new SyntaxError('wrangler config is not an object');
  }
  return parsed;
}

/**
 * Sets a top-level value by editing the text, so the file's comments survive. Replaces the first
 * "key": value, or inserts the key after the opening brace. The result is re-read to prove it worked.
 */
export function setWranglerValue(text: string, key: keyof WranglerSettings, value: string | boolean): string {
  const json = JSON.stringify(value);
  const existing = new RegExp(`("${key}"\\s*:\\s*)("(?:[^"\\\\]|\\\\.)*"|true|false|null|-?\\d+(?:\\.\\d+)?)`);
  const edited = existing.test(text)
    ? text.replace(existing, (_match, prefix: string) => `${prefix}${json}`)
    : insertAfterOpeningBrace(text, `"${key}": ${json}`);
  if (readWranglerSettings(edited)[key] !== value) {
    throw new SyntaxError(`could not set ${key} in wrangler config`);
  }
  return edited;
}

function insertAfterOpeningBrace(text: string, entry: string): string {
  const brace = text.indexOf('{');
  const hasOtherKeys = Object.keys(readWranglerSettings(text)).length > 0;
  return `${text.slice(0, brace + 1)}\n  ${entry}${hasOtherKeys ? ',' : '\n'}${text.slice(brace + 1)}`;
}
