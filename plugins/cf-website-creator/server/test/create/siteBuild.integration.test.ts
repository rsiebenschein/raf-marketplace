import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createSite } from '../../src/create/createSite.js';
import { runSetupWizard } from '../../src/setup/setupWizard.js';
import { defaultNpmCommand } from '../../src/system/npmCommand.js';
import { runProgram } from '../../src/system/runProgram.js';
import { creationFixture, sampleCreateRequest } from '../helpers/createSiteFixtures.js';
import { TempFolders } from '../helpers/tempFolders.js';

/** Opt-in: needs the internet (npm ci downloads Astro, Tailwind and wrangler). RUN_BUILD_TESTS=1 npm test */
const RUN = process.env.RUN_BUILD_TESTS === '1';
const BUILD_TIMEOUT_MS = 10 * 60 * 1000;

describe.runIf(RUN)('a created site installs and builds (npm ci && npm run build)', () => {
  const temp = new TempFolders();
  afterAll(() => temp.removeAll());

  it('every preset menu and block renders to static HTML', async () => {
    const { dependencies: base, folder } = await creationFixture(temp);
    const dependencies = { ...base, npm: defaultNpmCommand(process.execPath, process.platform) };
    await createSite(sampleCreateRequest(folder, {
      preset: 'author', contactEmail: 'hello@example.com', showEmail: true,
      menu: [{ title: 'Books', children: [{ title: 'First Book' }, { title: 'Publisher', url: 'https://example.com' }] }, { title: 'Gallery' }, { title: 'Events' }, { title: 'Work' }, { title: 'FAQ' }, { title: 'Register' }, { title: 'Venue' }, { title: 'Contact' }],
    }), dependencies);
    const install = await runSetupWizard({ step: 'install-dependencies', folder }, dependencies);
    expect(install.report.items.find((item) => item.id === 'site.dependencies')?.status).toBe('ok');
    const build = await runProgram(dependencies.npm.executable, [...dependencies.npm.prefixArgs, 'run', 'build'], { cwd: folder, timeoutMs: BUILD_TIMEOUT_MS });
    expect(build).toMatchObject({ exitCode: 0 });
    for (const page of ['index.html', 'books/first-book/index.html', 'gallery/index.html', 'contact/index.html', 'book/index.html', '404.html', '_redirects']) {
      expect(existsSync(path.join(folder, 'dist', page)), page).toBe(true);
    }
    const home = await readFile(path.join(folder, 'dist', 'index.html'), 'utf8');
    expect(home).toContain('data-theme="classic"');
    expect(home).toContain('data-worker="sunrise-yoga"');
    expect(home).toContain('hello@example.com');
  }, BUILD_TIMEOUT_MS);
});
