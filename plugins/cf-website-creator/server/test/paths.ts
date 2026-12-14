import { fileURLToPath } from 'node:url';

export const PLUGIN_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const BUNDLED_SERVER = fileURLToPath(new URL('../../dist/server.mjs', import.meta.url));
export const FAKE_NPM_SCRIPT = fileURLToPath(new URL('./helpers/fakeNpm.mjs', import.meta.url));
export const FAKE_WRANGLER_SCRIPT = fileURLToPath(new URL('./helpers/fakeWrangler.mjs', import.meta.url));
