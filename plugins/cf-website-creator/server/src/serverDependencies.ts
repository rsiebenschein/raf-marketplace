import os from 'node:os';
import { defaultConfigLocations, type ConfigLocations } from './config/locations.js';

/** Everything that touches the user's machine, injectable so tests use temp folders only. */
export interface ServerDependencies {
  locations: ConfigLocations;
  homeDir: string;
  gitExecutable: string;
  now: () => Date;
}

export function defaultServerDependencies(): ServerDependencies {
  const homeDir = os.homedir();
  return {
    locations: defaultConfigLocations(process.env, homeDir),
    homeDir,
    gitExecutable: 'git',
    now: () => new Date(),
  };
}
