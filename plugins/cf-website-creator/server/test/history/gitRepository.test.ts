import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FolderNotFoundError } from '../../src/config/errors.js';
import { GitCommandFailedError, GitNotInstalledError, UnsafeSiteFolderError } from '../../src/history/errors.js';
import { runGit } from '../../src/history/git.js';
import { hasGitRepository, initSiteRepository, INITIAL_BRANCH } from '../../src/history/gitRepository.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('initSiteRepository', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  async function homeAndSite(): Promise<{ homeDir: string; site: string }> {
    return { homeDir: await temp.create('cfwc-home-'), site: await temp.create('cfwc-site-') };
  }

  it('runs git init with the main branch in a new folder', async () => {
    const { homeDir, site } = await homeAndSite();
    expect(await initSiteRepository(site, { homeDir })).toEqual({ folder: site, created: true });
    expect(hasGitRepository(site)).toBe(true);
    const { stdout } = await runGit(['symbolic-ref', '--short', 'HEAD'], { cwd: site });
    expect(stdout.trim()).toBe(INITIAL_BRANCH);
  });

  it('leaves an existing repository alone', async () => {
    const { homeDir, site } = await homeAndSite();
    await initSiteRepository(site, { homeDir });
    expect(await initSiteRepository(site, { homeDir })).toEqual({ folder: site, created: false });
  });

  it('works in a folder with spaces and existing files', async () => {
    const { homeDir, site } = await homeAndSite();
    const folder = path.join(site, 'My Website');
    await writeFiles(folder, { 'index.html': '' });
    expect(await initSiteRepository(folder, { homeDir })).toMatchObject({ created: true });
  });

  it('refuses the home folder', async () => {
    const { homeDir } = await homeAndSite();
    await expect(initSiteRepository(homeDir, { homeDir })).rejects.toBeInstanceOf(UnsafeSiteFolderError);
    expect(hasGitRepository(homeDir)).toBe(false);
  });

  it('refuses a folder that does not exist', async () => {
    const { homeDir, site } = await homeAndSite();
    await expect(initSiteRepository(path.join(site, 'missing'), { homeDir })).rejects.toBeInstanceOf(FolderNotFoundError);
  });

  it('reports GitNotInstalledError when git cannot be found', async () => {
    const { homeDir, site } = await homeAndSite();
    const error = await initSiteRepository(site, { homeDir, gitExecutable: 'git-not-installed-cfwc' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GitNotInstalledError);
    expect((error as GitNotInstalledError).ownerMessage).toMatch(/Git isn't installed/);
  });
});

describe('runGit', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('reports a failing git command with its exit code and stderr in the technical detail only', async () => {
    const error = await runGit(['not-a-git-command'], { cwd: await temp.create() }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GitCommandFailedError);
    const failure = error as GitCommandFailedError;
    expect(failure.exitCode).not.toBe(0);
    expect(failure.technicalDetail).toContain('not-a-git-command');
    expect(failure.ownerMessage).not.toContain('not-a-git-command');
  });

  it('passes arguments without a shell, so shell syntax stays a literal folder name', async () => {
    const cwd = await temp.create();
    const literalName = 'site; echo $(whoami) & dir';
    await runGit(['init', literalName], { cwd });
    expect(existsSync(path.join(cwd, literalName, '.git'))).toBe(true);
  });
});
