import os from 'node:os';
import { setTimeout as setTimeoutPromise } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { defaultConfigLocations, type ConfigLocations } from './config/locations.js';
import { EditingSessions } from './history/editingSessions.js';
import { loadImageLibraryFromSite, type ImageLibrary } from './media/imageLibrary.js';
import { launchDetachedProcess, type LaunchCommand } from './setup/editor.js';
import { defaultNpmCommand, type NpmCommand } from './system/npmCommand.js';

/** Base URLs of the services setup talks to; tests point githubWeb at a local folder of bare repos. */
export interface ServiceEndpoints {
  cloudflareApi: string;
  githubApi: string;
  githubWeb: string;
}

export const DEFAULT_SERVICE_ENDPOINTS: ServiceEndpoints = {
  cloudflareApi: 'https://api.cloudflare.com/client/v4',
  githubApi: 'https://api.github.com',
  githubWeb: 'https://github.com',
};

/** Everything that touches the user's machine, injectable so tests use temp folders only. */
export interface ServerDependencies {
  locations: ConfigLocations;
  homeDir: string;
  gitExecutable: string;
  sshExecutable: string;
  now: () => Date;
  /** The plugin folder holding skills/ and .env.example. */
  pluginRoot: string;
  platform: NodeJS.Platform;
  /** Version of the Node.js running this server, e.g. 24.21.0. */
  nodeVersion: string;
  fetch: typeof fetch;
  endpoints: ServiceEndpoints;
  /** Starts a program (a text editor) without waiting for it to close. */
  launchProcess: (command: LaunchCommand) => Promise<void>;
  /** How to run npm in a site folder (npm ci for the site's building tools). */
  npm: NpmCommand;
  /** Loads sharp for add_image; by default from the site's own node_modules (D53). */
  loadImageLibrary: (siteFolder: string) => Promise<ImageLibrary>;
  /** Which site folders were already brought up to date from GitHub in this server process (G3). */
  sessions: EditingSessions;
  /** The Node.js that runs this server; it also runs the site's own wrangler (never a shell). */
  nodeExecutable: string;
  /** Pauses between health-check attempts (G9); tests pass one that returns at once. */
  wait: (milliseconds: number) => Promise<void>;
}

/**
 * The plugin root, as seen from the bundled server: dist/server.mjs → one folder up.
 * Only correct when running from the bundle; tests that run the source inject their own.
 */
export function pluginRootBesideBundle(): string {
  return fileURLToPath(new URL('..', import.meta.url));
}

export function defaultServerDependencies(): ServerDependencies {
  const homeDir = os.homedir();
  return {
    locations: defaultConfigLocations(process.env, homeDir),
    homeDir,
    gitExecutable: 'git',
    sshExecutable: 'ssh',
    now: () => new Date(),
    pluginRoot: pluginRootBesideBundle(),
    platform: process.platform,
    nodeVersion: process.versions.node,
    fetch: globalThis.fetch,
    endpoints: DEFAULT_SERVICE_ENDPOINTS,
    launchProcess: launchDetachedProcess,
    npm: defaultNpmCommand(process.execPath, process.platform),
    loadImageLibrary: loadImageLibraryFromSite,
    sessions: new EditingSessions(),
    nodeExecutable: process.execPath, wait: (milliseconds) => setTimeoutPromise(milliseconds),
  };
}
