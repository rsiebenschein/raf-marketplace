import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { readPluginVersion } from './pluginVersion.mjs';

const ENTRY_POINT = fileURLToPath(new URL('../src/main.ts', import.meta.url));
const OUTPUT_FILE = fileURLToPath(new URL('../../dist/server.mjs', import.meta.url));

// Bundled CommonJS dependencies may call require(); ESM output has none, so provide one.
// Aliased so it can't clash with the source's own createRequire import (media/imageLibrary.ts).
const REQUIRE_SHIM = "import { createRequire as createBundleRequire } from 'node:module'; const require = createBundleRequire(import.meta.url);";

await build({
  entryPoints: [ENTRY_POINT],
  outfile: OUTPUT_FILE,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  banner: { js: REQUIRE_SHIM },
  define: { __PLUGIN_VERSION__: JSON.stringify(readPluginVersion()) },
  legalComments: 'linked',
  logLevel: 'info',
});
