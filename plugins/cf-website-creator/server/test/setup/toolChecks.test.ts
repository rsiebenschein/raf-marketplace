import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkGitInstalled, checkNodeVersion, parseGitVersion } from '../../src/setup/toolChecks.js';

const MISSING_GIT = path.join(process.cwd(), 'no-such-git-executable');

describe('checkNodeVersion', () => {
  it.each(['22.23.4', '22.24.0', '23.0.0', '24.21.0', '26.15.0', 'v24.1.0'])('accepts Node %s', (version) => {
    expect(checkNodeVersion(version, 'macos')).toMatchObject({ id: 'node', status: 'ok' });
  });

  it.each(['22.0.0', '22.23.3', '21.9.9'])('reports Node %s as too old for the starter template (Astro 7 needs 22.23.4)', (version) => {
    expect(checkNodeVersion(version, 'windows')).toMatchObject({ status: 'broken', guide: 'node-windows' });
    expect(checkNodeVersion(version, 'windows').explanation).toContain('22.23.4 or newer');
  });

  it('reports Node 20 as too old with the guide for the OS', () => {
    const mac = checkNodeVersion('20.20.2', 'macos');
    const windows = checkNodeVersion('20.20.2', 'windows');
    expect(mac).toMatchObject({ status: 'broken', guide: 'node-macos', humanMustAct: true, wizardStep: 'detect-tools' });
    expect(mac.fix).toContain('brew install node');
    expect(windows).toMatchObject({ status: 'broken', guide: 'node-windows' });
    expect(windows.fix).toContain('winget install --id OpenJS.NodeJS.LTS -e --source winget');
  });
});

describe('checkGitInstalled', () => {
  it('finds the git on this machine', async () => {
    expect(await checkGitInstalled('git', 'macos')).toMatchObject({ id: 'git', status: 'ok' });
  });

  it('reports a missing git with per-OS install guidance', async () => {
    const windows = await checkGitInstalled(MISSING_GIT, 'windows');
    expect(windows).toMatchObject({ status: 'missing', guide: 'git-windows', humanMustAct: true });
    expect(windows.fix).toContain('winget install --id Git.Git -e --source winget');
    const mac = await checkGitInstalled(MISSING_GIT, 'macos');
    expect(mac).toMatchObject({ status: 'missing', guide: 'git-macos' });
    expect(mac.fix).toContain('xcode-select --install');
  });
});

describe('parseGitVersion', () => {
  it('reads Apple, Windows and plain version strings', () => {
    expect(parseGitVersion('git version 2.54.0 (Apple Git-157)')).toMatchObject({ major: 2, minor: 54 });
    expect(parseGitVersion('git version 2.56.1.windows.1\n')).toMatchObject({ major: 2, minor: 56, text: '2.56.1.windows.1' });
    expect(parseGitVersion('not git')).toBeUndefined();
  });
});
