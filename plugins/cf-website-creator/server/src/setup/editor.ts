import { spawn } from 'node:child_process';
import { EditorLaunchError } from './errors.js';

/** A program and its arguments: always an array, never a shell string. */
export interface LaunchCommand {
  command: string;
  args: string[];
}

/** The plain-text editor every machine has: TextEdit on macOS, Notepad on Windows, the default app elsewhere. */
export function editorCommandFor(platform: NodeJS.Platform, filePath: string): LaunchCommand {
  switch (platform) {
    case 'darwin':
      return { command: 'open', args: ['-e', filePath] };
    case 'win32':
      return { command: 'notepad.exe', args: [filePath] };
    default:
      return { command: 'xdg-open', args: [filePath] };
  }
}

export function editorNameFor(platform: NodeJS.Platform): string {
  switch (platform) {
    case 'darwin':
      return 'TextEdit';
    case 'win32':
      return 'Notepad';
    default:
      return 'the text editor';
  }
}

/** Starts the program detached (it keeps running after the server exits) and resolves once it has started. */
export function launchDetachedProcess(launch: LaunchCommand): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(launch.command, launch.args, { detached: true, stdio: 'ignore', shell: false });
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
    child.once('error', (error) => {
      reject(new EditorLaunchError(launch.command, launch.args.at(-1) ?? '', error));
    });
  });
}
