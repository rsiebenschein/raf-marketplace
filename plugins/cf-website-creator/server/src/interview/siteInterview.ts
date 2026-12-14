import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { FolderNotFoundError } from '../config/errors.js';
import { assertExistingFolder } from '../config/folderPaths.js';
import { SITE_BRIEF_RELATIVE_PATH } from '../config/siteLayout.js';
import { parseBriefFacts } from '../config/siteSummaryFacts.js';
import { hasErrorCode } from '../errors/siteError.js';
import { assertNoSecretInInput } from '../setup/secretGuard.js';
import { presetDefinitionsFor, SITE_PRESETS, type PresetDefinition, type SitePreset } from '../site/presets.js';
import { starterTextLanguage, type StarterTextLanguage } from '../site/siteLanguage.js';
import { slugFromTitle } from '../site/slugs.js';
import type { Theme } from '../site/themeLibrary.js';
import { INTERVIEW_GROUPS, INTERVIEW_QUESTIONS, type InterviewGroup, type InterviewQuestion } from './interviewQuestions.js';

const QUESTIONS_PER_TURN = 3;

export interface InterviewRequest {
  folder?: string;
  /** The owner's own words, e.g. "a sample website for my yoga studio". */
  request?: string;
  /** Answers Claude already has (from the request or earlier in the chat), by question id. */
  known?: Record<string, string>;
}

export type AnswerSource = 'brief' | 'request';

export interface InterviewPlan {
  known: Record<string, { value: string; source: AnswerSource }>;
  suggestedPreset?: SitePreset;
  remaining: { group: InterviewGroup; questions: InterviewQuestion[] }[];
  askNext: InterviewQuestion[];
  readyToCreate: boolean;
  presets: { id: SitePreset; label: string; menu: string }[];
  themes: { id: string; name: string; description: string }[];
}

/** The 09 §4 question set minus anything already known from spec/brief.md or the request. */
export async function startSiteInterview(request: InterviewRequest, themeLibrary: readonly Theme[]): Promise<InterviewPlan> {
  assertNoSecretInInput({ request: request.request, ...request.known });
  const fromBrief = request.folder === undefined ? {} : await answersFromBrief(request.folder);
  const known = mergeKnownAnswers(fromBrief, request.known ?? {});
  const unanswered = INTERVIEW_QUESTIONS.filter((question) => !(question.id in known));
  const remaining = INTERVIEW_GROUPS.map((group) => ({ group, questions: unanswered.filter((question) => question.group === group) }))
    .filter((group) => group.questions.length > 0);
  const suggestedPreset = request.request === undefined ? undefined : suggestPreset(request.request);
  return {
    known, remaining,
    askNext: unanswered.slice(0, QUESTIONS_PER_TURN),
    readyToCreate: !unanswered.some((question) => question.required),
    presets: describePresets(presetLanguageOf(known)),
    themes: themeLibrary.map(({ id, name, description }) => ({ id, name, description })),
    ...(suggestedPreset === undefined ? {} : { suggestedPreset }),
  };
}

function mergeKnownAnswers(fromBrief: Record<string, string>, fromRequest: Record<string, string>): InterviewPlan['known'] {
  const known: InterviewPlan['known'] = {};
  const validIds = new Set(INTERVIEW_QUESTIONS.map((question) => question.id));
  for (const [source, answers] of [['brief', fromBrief], ['request', fromRequest]] as const) {
    for (const [id, value] of Object.entries(answers)) {
      if (validIds.has(id) && value.trim() !== '') {
        known[id] = { value: value.trim(), source };
      }
    }
  }
  return known;
}

/** Name from the brief's "# " title; purpose, audience and tone from its sections (D36). A folder create_site will make has none. */
async function answersFromBrief(folder: string): Promise<Record<string, string>> {
  const resolved = await existingFolderOrNothing(folder);
  if (resolved === undefined) {
    return {};
  }
  const text = await readBriefIfPresent(path.join(resolved, SITE_BRIEF_RELATIVE_PATH));
  if (text === undefined) {
    return {};
  }
  const siteName = /^#\s+(.+?)\s*$/m.exec(text)?.[1];
  return { ...parseBriefFacts(text), ...(siteName === undefined ? {} : { siteName }) };
}

async function existingFolderOrNothing(folder: string): Promise<string | undefined> {
  try {
    return await assertExistingFolder(folder);
  } catch (error) {
    if (error instanceof FolderNotFoundError) {
      return undefined;
    }
    throw error;
  }
}

async function readBriefIfPresent(briefPath: string): Promise<string | undefined> {
  try {
    return await readFile(briefPath, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return undefined;
    }
    throw error;
  }
}

const PRESET_HINTS: readonly [RegExp, SitePreset][] = [
  [/\b(author|writer|novel|novelist|poet|poetry|book|memoir)\b/i, 'author'],
  [/\b(wedding|conference|festival|reunion|summit|gala|event)\b/i, 'event'],
  [/\b(portfolio|photographer|photography|artist|illustrator|designer|architect)\b/i, 'portfolio'],
  [/\b(studio|shop|store|business|bakery|caf[eé]|salon|yoga|clinic|restaurant|practice|consult\w*|services?|company)\b/i, 'small-business'],
];

export function suggestPreset(requestText: string): SitePreset | undefined {
  return PRESET_HINTS.find(([pattern]) => pattern.test(requestText))?.[1];
}

/** Preset menus in the language already known (German for de, de-CH …), else English. */
function presetLanguageOf(known: InterviewPlan['known']): StarterTextLanguage {
  return starterTextLanguage(known.language?.value ?? 'en');
}

function describePresets(language: StarterTextLanguage): InterviewPlan['presets'] {
  const definitions = presetDefinitionsFor(language);
  return SITE_PRESETS.map((id) => ({ id, label: definitions[id].label, menu: describePresetMenu(definitions[id]) }));
}

function describePresetMenu({ menu, hiddenPages }: PresetDefinition): string {
  const items = menu.map((item) => (item.children ? `${item.title} (${item.children.map((child) => child.title).join(', ')})` : item.title));
  const hidden = hiddenPages.length > 0 ? `, plus hidden ${hiddenPages.map((page) => `/${slugFromTitle(page.title)}`).join(', ')}` : '';
  return `${items.join(' · ')}${hidden}`;
}
