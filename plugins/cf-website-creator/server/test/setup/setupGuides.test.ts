import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SetupGuideMissingError, UnknownSetupGuideError } from '../../src/setup/errors.js';
import { gitGuideFor, githubAuthGuideFor, nodeGuideFor, osFamilyOf, SETUP_GUIDE_IDS } from '../../src/setup/guideIds.js';
import { readSetupGuide, setupGuidePath } from '../../src/setup/setupGuides.js';
import { PLUGIN_ROOT } from '../paths.js';

const GUIDES_FOLDER = path.join(PLUGIN_ROOT, 'skills', 'website-setup', 'guides');
const SKILL_FILE = path.join(PLUGIN_ROOT, 'skills', 'website-setup', 'SKILL.md');
const MAIN_SKILL_FILE = path.join(PLUGIN_ROOT, 'skills', 'website-creator', 'SKILL.md');
const DATE_STAMP = /2026-12/;

describe('setup guide files (13)', () => {
  it('has exactly one file per guide id', async () => {
    const files = (await readdir(GUIDES_FOLDER)).filter((name) => name.endsWith('.md')).map((name) => name.slice(0, -3)).sort();
    expect(files).toEqual([...SETUP_GUIDE_IDS].sort());
  });

  it.each(SETUP_GUIDE_IDS)('%s ends with a verify step and a re-run of check_setup, and is date-stamped', async (id) => {
    const text = await readFile(setupGuidePath(PLUGIN_ROOT, id), 'utf8');
    expect(text).toMatch(/^# /);
    expect(text).toContain('## Verify');
    const afterVerify = text.slice(text.lastIndexOf('## Verify'));
    expect(afterVerify).toMatch(/check_setup/);
    expect(text).toMatch(DATE_STAMP);
  });

  it('the router names every guide and never inlines one', async () => {
    const router = await readFile(SKILL_FILE, 'utf8');
    for (const id of SETUP_GUIDE_IDS) {
      expect(router).toContain(`\`${id}\``);
    }
    expect(router).not.toContain('## Verify');
    expect(router).toMatch(/^---\nname: website-setup\ndescription: /);
  });

  it('the main skill routes to website-setup when tools are missing or a check fails', async () => {
    const skill = await readFile(MAIN_SKILL_FILE, 'utf8');
    expect(skill).toMatch(/^---\nname: website-creator\ndescription: /);
    expect(skill).toMatch(/tools .* are unavailable, or any setup check fails, load the `website-setup` skill/);
  });
});

describe('readSetupGuide', () => {
  it('returns the guide text from the plugin folder', async () => {
    const guide = await readSetupGuide(PLUGIN_ROOT, 'git-windows');
    expect(guide.id).toBe('git-windows');
    expect(guide.text).toContain('winget install --id Git.Git -e --source winget');
  });

  it.each(['unknown', '../SKILL', '..\\..\\CLAUDE', 'git-windows.md', ''])('rejects the id %j without touching the disk', async (id) => {
    await expect(readSetupGuide(PLUGIN_ROOT, id)).rejects.toBeInstanceOf(UnknownSetupGuideError);
  });

  it('explains a guide missing from an incomplete install', async () => {
    await expect(readSetupGuide(path.join(PLUGIN_ROOT, 'no-such-folder'), 'bootstrap')).rejects.toBeInstanceOf(SetupGuideMissingError);
  });
});

describe('guide selection per OS', () => {
  it('maps platforms to the two guide families', () => {
    expect(osFamilyOf('win32')).toBe('windows');
    expect(osFamilyOf('darwin')).toBe('macos');
    expect(osFamilyOf('linux')).toBe('macos');
  });

  it('picks the OS-specific node and git guides and the auth guide per GIT_AUTH', () => {
    expect([nodeGuideFor('windows'), nodeGuideFor('macos')]).toEqual(['node-windows', 'node-macos']);
    expect([gitGuideFor('windows'), gitGuideFor('macos')]).toEqual(['git-windows', 'git-macos']);
    expect([githubAuthGuideFor('https'), githubAuthGuideFor('ssh')]).toEqual(['github-auth-https', 'github-auth-ssh']);
  });
});
