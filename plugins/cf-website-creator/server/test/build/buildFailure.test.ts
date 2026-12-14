import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { explainBuildFailure, explainRemoteBuildFailure } from '../../src/build/buildFailure.js';

const SITE = path.resolve('/sites/sunrise-yoga');
const inSite = (...parts: string[]): string => path.join(SITE, ...parts);

/** Shapes copied from real `astro build` failures of the starter template (Astro 7.5.1). */
const SCHEMA_FAILURE = [
  '20:02:46 [content] Syncing content',
  '\u001b[31m[InvalidContentEntryDataError]\u001b[39m pages → index data does not match collection schema.',
  '',
  '  **blocks.0**: **provider: Did not match union.',
  '> Expected `provider` to be `"youtube"` | `"vimeo"`',
  '',
  '  Hint:',
  '    See https://docs.astro.build/en/guides/content-collections/ for more information on content schemas.',
  '  Location:',
  `    ${inSite('src', 'content', 'pages', 'index.md')}:0:0`,
  '  Stack trace:',
  '    at getEntryData (file:///x/node_modules/astro/dist/content/utils.js:10:3)',
].join('\n');

const RAW_HTML_FAILURE = [
  ' generating static routes ',
  'Page "about" contains raw HTML that isn\'t allowed (<script). Use a block instead: video (YouTube/Vimeo), map, buttons, gallery, quote, events, cards or contact.',
  '  Location:',
  `    ${inSite('node_modules', 'astro', 'dist', 'core', 'render', 'route-cache.js')}:64:16`,
  '  Stack trace:',
].join('\n');

describe('explainBuildFailure', () => {
  it('explains a page whose front matter breaks the block schema, and names the file', () => {
    const problem = explainBuildFailure(SCHEMA_FAILURE, SITE);
    expect(problem.problem).toBe('The page "index" has settings at the top of its file (front matter) that don\'t fit the allowed blocks: blocks.0: provider: Did not match union. Expected `provider` to be `"youtube"` | `"vimeo"`');
    expect(problem.file).toBe('src/content/pages/index.md');
  });

  it("passes the template's own guard messages through, without a file inside node_modules", () => {
    expect(explainBuildFailure(RAW_HTML_FAILURE, SITE)).toEqual({ problem: expect.stringMatching(/^Page "about" contains raw HTML that isn't allowed/) as unknown });
    const menu = explainBuildFailure('The menu links to pages that don\'t exist: "Ghost" (/ghost). Add a file in src/content/pages or fix src/data/navigation.json.\n    at assertMenuPagesExist (x)', SITE);
    expect(menu.problem).toMatch(/^The menu links to pages that don't exist: "Ghost"/);
  });

  it('falls back to a named Astro error, then to a plain "unknown" sentence', () => {
    expect(explainBuildFailure('[GetStaticPathsRequired] getStaticPaths() function is required for dynamic routes.', SITE).problem).toBe('getStaticPaths() function is required for dynamic routes.');
    expect(explainBuildFailure('SyntaxError: Unexpected token } in JSON', SITE).problem).toBe('Unexpected token } in JSON');
    expect(explainBuildFailure('npm error code 1', SITE).problem).toMatch(/^the build stopped with an error I don't recognise/);
  });

  it('reads a Workers Builds log (git mode): checkout paths, wrangler and npm errors', () => {
    const astro = '13:02:01 [build] Building static entrypoints...\n[InvalidContentEntryDataError] pages → about data does not match collection schema.\n**blocks.0.type**: Invalid input\nLocation:\n/opt/buildhome/repo/src/content/pages/about.md:0:0';
    expect(explainRemoteBuildFailure(astro)).toEqual({ problem: expect.stringContaining('The page "about"') as unknown, file: 'src/content/pages/about.md' });
    expect(explainRemoteBuildFailure('✘ [ERROR] The name in your Wrangler configuration file (old-name) must match the name of your Worker.').problem).toMatch(/^The name in your Wrangler/);
    expect(explainRemoteBuildFailure('npm error code EUSAGE\nnpm error `npm ci` can only install packages when your package.json and package-lock.json are in sync.').problem).toMatch(/^`npm ci` can only install/);
    expect(explainRemoteBuildFailure('Location:\n/opt/buildhome/repo/node_modules/astro/dist/x.js:1:1').file).toBeUndefined();
  });

  it('ignores locations outside the site', () => {
    expect(explainBuildFailure(`[SomeError] broken\nLocation:\n${path.resolve('/elsewhere/file.ts')}:1:1`, SITE).file).toBeUndefined();
  });
});
