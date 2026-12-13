import { existsSync } from 'node:fs';
import path from 'node:path';

/** How to start npm: a program plus leading arguments (never a shell string). */
export interface NpmCommand {
  executable: string;
  prefixArgs: string[];
}

/**
 * npm's own script next to the running Node, started with Node itself: Windows refuses to start
 * npm.cmd without a shell, and a shell is never used. Falls back to `npm` on PATH.
 */
export function defaultNpmCommand(nodeExecutable: string, platform: NodeJS.Platform, flavor: path.PlatformPath = path): NpmCommand {
  const nodeFolder = flavor.dirname(nodeExecutable);
  const candidates = platform === 'win32'
    ? [flavor.join(nodeFolder, 'node_modules', 'npm', 'bin', 'npm-cli.js')]
    : [flavor.join(nodeFolder, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'), flavor.join(nodeFolder, 'node_modules', 'npm', 'bin', 'npm-cli.js')];
  const cliScript = candidates.find((candidate) => existsSync(candidate));
  return cliScript === undefined ? { executable: 'npm', prefixArgs: [] } : { executable: nodeExecutable, prefixArgs: [cliScript] };
}
