import { defineConfig } from 'vitest/config';
import { readPluginVersion } from './scripts/pluginVersion.mjs';

export default defineConfig({
  define: { __PLUGIN_VERSION__: JSON.stringify(readPluginVersion()) },
  test: { include: ['test/**/*.test.ts'], testTimeout: 15_000 },
});
