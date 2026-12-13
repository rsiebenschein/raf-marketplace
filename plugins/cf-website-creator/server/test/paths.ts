import { fileURLToPath } from 'node:url';

export const PLUGIN_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const BUNDLED_SERVER = fileURLToPath(new URL('../../dist/server.mjs', import.meta.url));
