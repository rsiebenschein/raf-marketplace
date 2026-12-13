import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseEnvText, readEnvFile } from '../../src/config/envFile.js';
import { EnvFileNotFoundError, EnvSyntaxError } from '../../src/config/errors.js';
import { expectNoSecretIn, FAKE_CLOUDFLARE_TOKEN } from '../helpers/fakeEnv.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('parseEnvText', () => {
  it('reads plain, double-quoted and single-quoted values, skipping comments and blanks', () => {
    const { values, badLineNumbers } = parseEnvText('# comment\n\nA=plain\nB="two words"\nC=\'single\'\nexport D=exported\n');
    expect(Object.fromEntries(values)).toEqual({ A: 'plain', B: 'two words', C: 'single', D: 'exported' });
    expect(badLineNumbers).toEqual([]);
  });

  it('keeps Windows backslashes and drive letters literally, quoted or not', () => {
    const { values } = parseEnvText('SITE_SOURCE_DIR=C:\\Users\\jane\\AuthorWebsite\nBACKUP_DIR="G:\\My Drive\\Website Backups"\n');
    expect(values.get('SITE_SOURCE_DIR')).toBe('C:\\Users\\jane\\AuthorWebsite');
    expect(values.get('BACKUP_DIR')).toBe('G:\\My Drive\\Website Backups');
  });

  it('accepts a Notepad file: byte order mark and CRLF line endings', () => {
    const { values, badLineNumbers } = parseEnvText('\uFEFFSITE_DISPLAY_NAME="Jane Doe"\r\nDEPLOY_MODE=direct\r\n');
    expect(Object.fromEntries(values)).toEqual({ SITE_DISPLAY_NAME: 'Jane Doe', DEPLOY_MODE: 'direct' });
    expect(badLineNumbers).toEqual([]);
  });

  it('strips inline comments from unquoted values and after quoted ones', () => {
    const { values } = parseEnvText('A=value # note\nB="quoted # kept" # note\nC=a#b\n');
    expect(Object.fromEntries(values)).toEqual({ A: 'value', B: 'quoted # kept', C: 'a#b' });
  });

  it('treats an empty value as an empty string and lets later duplicates win', () => {
    const { values } = parseEnvText('A=\nB=first\nB=second\n');
    expect(Object.fromEntries(values)).toEqual({ A: '', B: 'second' });
  });

  it('reports bad lines by number only', () => {
    const { badLineNumbers } = parseEnvText(`GOOD=1\njust some text\nBAD="unterminated ${FAKE_CLOUDFLARE_TOKEN}\n1KEY=x\n`);
    expect(badLineNumbers).toEqual([2, 3, 4]);
  });
});

describe('readEnvFile', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  it('reads a file into a map', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'site.env': 'A=1\n' });
    expect(Object.fromEntries(await readEnvFile(path.join(folder, 'site.env')))).toEqual({ A: '1' });
  });

  it('throws EnvFileNotFoundError for a missing file', async () => {
    const folder = await temp.create();
    await expect(readEnvFile(path.join(folder, 'missing.env'))).rejects.toBeInstanceOf(EnvFileNotFoundError);
  });

  it('throws EnvSyntaxError naming line numbers but never the line content', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'site.env': `A=1\nCLOUDFLARE_API_TOKEN "${FAKE_CLOUDFLARE_TOKEN}"\n` });
    const error = await readEnvFile(path.join(folder, 'site.env')).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EnvSyntaxError);
    const syntaxError = error as EnvSyntaxError;
    expect(syntaxError.lineNumbers).toEqual([2]);
    expectNoSecretIn(`${syntaxError.ownerMessage} ${syntaxError.technicalDetail}`);
  });
});
