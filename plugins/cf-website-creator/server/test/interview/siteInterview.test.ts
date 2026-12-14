import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SecretInChatError } from '../../src/setup/errors.js';
import { INTERVIEW_QUESTIONS } from '../../src/interview/interviewQuestions.js';
import { startSiteInterview, suggestPreset } from '../../src/interview/siteInterview.js';
import { readThemeLibrary } from '../../src/site/themeLibrary.js';
import { PLUGIN_ROOT } from '../paths.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

describe('startSiteInterview (09 §4)', () => {
  const temp = new TempFolders();
  afterEach(() => temp.removeAll());

  async function start(request: Parameters<typeof startSiteInterview>[0]) {
    return startSiteInterview(request, await readThemeLibrary(PLUGIN_ROOT));
  }

  it('with nothing known, returns every group in order and starts with the basics', async () => {
    const plan = await start({});
    expect(plan.remaining.map((group) => group.group)).toEqual(['Basics', 'Structure', 'Look', 'Content', 'Contact', 'Hosting']);
    expect(plan.remaining.flatMap((group) => group.questions)).toHaveLength(INTERVIEW_QUESTIONS.length);
    expect(plan.askNext.map((question) => question.id)).toEqual(['siteName', 'purpose', 'audience']);
    expect(plan.readyToCreate).toBe(false);
    expect(plan.presets.map((preset) => preset.id)).toEqual(['author', 'small-business', 'portfolio', 'event', 'blank']);
    expect(plan.presets[0]?.menu).toBe('Home · Books (My First Book) · About · Events · Contact, plus hidden /book');
    expect(plan.themes.map((theme) => theme.id)).toEqual(['classic', 'garden', 'studio', 'coast', 'elegant', 'sunny', 'heritage', 'blossom', 'minimal', 'night']);
  });

  it('drops answers from spec/brief.md and from the request; ignores unknown ids and blanks', async () => {
    const folder = await temp.create();
    await writeFiles(folder, { 'spec/brief.md': '# Sunrise Yoga\n\n## Purpose\n\nClasses in Leeds.\n\n## Tone\n\nCalm.\n' });
    const plan = await start({ folder, request: 'a sample website for my yoga studio', known: { audience: 'Beginners', preset: 'small-business', nonsense: 'x', mood: ' ' } });
    expect(plan.known).toEqual({
      siteName: { value: 'Sunrise Yoga', source: 'brief' },
      purpose: { value: 'Classes in Leeds.', source: 'brief' },
      tone: { value: 'Calm.', source: 'brief' },
      audience: { value: 'Beginners', source: 'request' },
      preset: { value: 'small-business', source: 'request' },
    });
    expect(plan.suggestedPreset).toBe('small-business');
    expect(plan.readyToCreate).toBe(true);
    expect(plan.askNext[0]?.id).toBe('language');
  });

  it('returns the preset menus in German when the language is known to be German', async () => {
    const plan = await start({ known: { language: 'de-CH' } });
    expect(plan.presets[0]?.menu).toBe('Startseite · Bücher (Mein erstes Buch) · Über mich · Termine · Kontakt, plus hidden /buch');
  });

  it('accepts a folder that create_site has yet to make (no brief there yet)', async () => {
    const missing = path.join(await temp.create(), 'roger-demo');
    const plan = await start({ folder: missing, known: { siteName: 'Roger' } });
    expect(plan.known).toEqual({ siteName: { value: 'Roger', source: 'request' } });
  });

  it('refuses a token pasted as an answer', async () => {
    await expect(start({ known: { siteName: `github_pat_${'A1b2'.repeat(10)}` } })).rejects.toBeInstanceOf(SecretInChatError);
  });

  it.each([
    ['my novel and book tour', 'author'],
    ['our wedding in June', 'event'],
    ['a portfolio for my photography', 'portfolio'],
    ['a sample website for my yoga studio', 'small-business'],
    ['something nice', undefined],
  ])('suggests a preset for %j', (text, preset) => {
    expect(suggestPreset(text)).toBe(preset);
  });
});
