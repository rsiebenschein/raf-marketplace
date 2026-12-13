import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultNpmCommand } from '../../src/system/npmCommand.js';
import { runProgram } from '../../src/system/runProgram.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('defaultNpmCommand', () => {
  it("finds npm's script next to the running Node and runs it with Node (no shell, works on Windows)", async () => {
    const npm = defaultNpmCommand(process.execPath, process.platform);
    expect(npm.executable).toBe(process.execPath);
    expect(npm.prefixArgs).toHaveLength(1);
    expect(existsSync(npm.prefixArgs[0] ?? '')).toBe(true);
    const result = await runProgram(npm.executable, [...npm.prefixArgs, '--version'], { timeoutMs: 30_000 });
    expect(result).toMatchObject({ exitCode: 0, stdout: expect.stringMatching(/^\d+\.\d+\.\d+/) as unknown });
  });

  it('uses the Windows layout (node.exe beside node_modules\\npm)', async () => {
    const temp = new TempFolders();
    const nodeFolder = await temp.create();
    await writeFiles(nodeFolder, { [path.join('node_modules', 'npm', 'bin', 'npm-cli.js')]: '' });
    const nodeExe = path.join(nodeFolder, 'node.exe');
    expect(defaultNpmCommand(nodeExe, 'win32')).toEqual({ executable: nodeExe, prefixArgs: [path.join(nodeFolder, 'node_modules', 'npm', 'bin', 'npm-cli.js')] });
    await temp.removeAll();
  });

  it('falls back to npm on PATH when the script is not found', () => {
    expect(defaultNpmCommand(path.win32.join('C:\\', 'nowhere', 'node.exe'), 'win32', path.win32)).toEqual({ executable: 'npm', prefixArgs: [] });
  });
});
