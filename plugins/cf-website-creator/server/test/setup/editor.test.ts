import { describe, expect, it } from 'vitest';
import { editorCommandFor, editorNameFor, launchDetachedProcess } from '../../src/setup/editor.js';
import { EditorLaunchError } from '../../src/setup/errors.js';

const WINDOWS_ENV = 'C:\\Users\\Jane Doe\\.cf-website-creator\\sites\\jane-doe.env';
const MAC_ENV = '/Users/jane/.cf-website-creator/sites/jane-doe.env';

describe('editorCommandFor', () => {
  it('opens TextEdit on macOS, with the path as one argument', () => {
    expect(editorCommandFor('darwin', MAC_ENV)).toEqual({ command: 'open', args: ['-e', MAC_ENV] });
  });

  it('opens Notepad on Windows, keeping a path with spaces and backslashes as one argument', () => {
    expect(editorCommandFor('win32', WINDOWS_ENV)).toEqual({ command: 'notepad.exe', args: [WINDOWS_ENV] });
  });

  it('falls back to the desktop default elsewhere', () => {
    expect(editorCommandFor('linux', MAC_ENV)).toEqual({ command: 'xdg-open', args: [MAC_ENV] });
  });

  it('names the editor for the owner', () => {
    expect([editorNameFor('darwin'), editorNameFor('win32')]).toEqual(['TextEdit', 'Notepad']);
  });
});

describe('launchDetachedProcess', () => {
  it('reports a program that cannot be started as a plain-language error', async () => {
    const launch = launchDetachedProcess({ command: 'no-such-editor-cfwc', args: [MAC_ENV] });
    await expect(launch).rejects.toBeInstanceOf(EditorLaunchError);
    await expect(launch).rejects.toMatchObject({ ownerMessage: expect.stringContaining(MAC_ENV) as unknown });
  });

  it('starts a real program without waiting for it to finish', async () => {
    await expect(launchDetachedProcess({ command: process.execPath, args: ['-e', ''] })).resolves.toBeUndefined();
  });
});
