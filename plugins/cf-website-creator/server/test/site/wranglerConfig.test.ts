import { describe, expect, it } from 'vitest';
import { parseJsonc } from '../../src/site/jsonc.js';
import { readWranglerSettings, setWranglerValue } from '../../src/site/wranglerConfig.js';

const STARTER = `{
  // Static-assets-only Worker
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "my-site", /* block comment */
  "assets": { "directory": "./dist", },
  "url": "https://example.com/a//b", // not a comment inside a string
  "workers_dev": true,
  "preview_urls": false
}
`;

describe('parseJsonc', () => {
  it('drops line and block comments and trailing commas, but not // inside strings', () => {
    expect(parseJsonc(STARTER)).toMatchObject({ name: 'my-site', assets: { directory: './dist' }, url: 'https://example.com/a//b', preview_urls: false });
  });

  it('keeps escaped quotes and commas inside strings', () => {
    expect(parseJsonc('{ "a": "say \\"hi\\", } ok" , }')).toEqual({ a: 'say "hi", } ok' });
  });

  it('throws SyntaxError for damaged files', () => {
    expect(() => parseJsonc('{ "name": ')).toThrow(SyntaxError);
  });
});

describe('setWranglerValue', () => {
  it('changes a value in place and keeps every comment', () => {
    const edited = setWranglerValue(setWranglerValue(STARTER, 'preview_urls', true), 'name', 'jane-doe');
    expect(readWranglerSettings(edited)).toMatchObject({ name: 'jane-doe', preview_urls: true });
    expect(edited).toContain('// Static-assets-only Worker');
    expect(edited).toContain('/* block comment */');
  });

  it('inserts a missing key after the opening brace', () => {
    const edited = setWranglerValue('{\n  "name": "x"\n}\n', 'preview_urls', true);
    expect(readWranglerSettings(edited)).toEqual({ preview_urls: true, name: 'x' });
    expect(readWranglerSettings(setWranglerValue('{}', 'preview_urls', true))).toEqual({ preview_urls: true });
  });

  it('refuses a file that is not an object', () => {
    expect(() => readWranglerSettings('[1]')).toThrow(SyntaxError);
  });
});
