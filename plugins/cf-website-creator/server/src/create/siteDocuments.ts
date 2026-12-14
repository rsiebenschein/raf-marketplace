import { escapeTableCell } from '../config/siteSummaryMarkdown.js';
import type { Navigation, NavigationItem } from '../site/navigation.js';
import { PRESET_DEFINITIONS } from '../site/presets.js';
import { siteLanguageFrom } from '../site/siteLanguage.js';
import type { Theme } from '../site/themeLibrary.js';
import type { CreateSiteRequest } from './createSiteRequest.js';

/** Facts decided while creating the site, written into spec/ and CHANGELOG.md. */
export interface CreatedSiteFacts {
  request: CreateSiteRequest;
  navigation: Navigation;
  hiddenPaths: string[];
  themes: Theme[];
  activeTheme: Theme;
  deployMode: string;
  pageCount: number;
  today: string;
}

/** One paragraph: headings or line breaks in an answer can't break the brief's sections (D36). */
export function oneParagraph(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/^#+\s*/, '').trim();
}

/** spec/brief.md: ## Purpose / ## Audience / ## Tone first, as the summary reads them (D36). */
export function renderBrief(facts: CreatedSiteFacts): string {
  const { request } = facts;
  const sections: [string, string][] = [
    ['Purpose', request.purpose],
    ['Audience', request.audience],
    ['Tone', request.tone],
    ['Structure', describeStructure(facts)],
    ['Look', describeLook(facts)],
    ['Content', request.contentNotes ?? 'Placeholder text for now; photos and real text to follow.'],
    ['Contact', describeContact(request)],
    ['Hosting', `Deploy mode: ${facts.deployMode}.${request.hostingNotes ? ` ${request.hostingNotes}` : ''}`],
  ];
  const body = sections.map(([heading, text]) => `## ${heading}\n\n${oneParagraph(text)}`).join('\n\n');
  return `# ${oneParagraph(request.siteName)}\n\n_Answers from the first conversation about this website (${facts.today}). Keep it up to date: every session reads it._\n\n${body}\n`;
}

function describeStructure(facts: CreatedSiteFacts): string {
  const preset = PRESET_DEFINITIONS[facts.request.preset].label;
  const menu = facts.navigation.items.map(describeMenuItem).join(' · ');
  const hidden = facts.hiddenPaths.length > 0 ? ` Pages not in the menu: ${facts.hiddenPaths.join(', ')}.` : '';
  return `Started from the ${preset} preset. Menu: ${menu}.${hidden}`;
}

function describeMenuItem(item: NavigationItem): string {
  const children = item.children?.map((child) => child.title).join(', ');
  return children === undefined ? item.title : `${item.title} (${children})`;
}

function describeLook(facts: CreatedSiteFacts): string {
  const { mood, colors, likedSites } = facts.request;
  const notes = [mood && `Mood: ${mood}.`, colors && `Colors: ${colors}.`, likedSites && `Sites they like: ${likedSites}.`].filter(Boolean).join(' ');
  return `Themes to try: ${facts.themes.map((theme) => theme.name).join(', ')} (starting with ${facts.activeTheme.name}). ${notes}`;
}

function describeContact(request: CreateSiteRequest): string {
  if (request.contactEmail === undefined) {
    return 'Not decided yet.';
  }
  return `Messages go to ${request.contactEmail}; the address is ${request.showEmail === true ? '' : 'not '}shown on the site.`;
}

export function renderDecisions(facts: CreatedSiteFacts): string {
  const rows = [
    `Started from the ${PRESET_DEFINITIONS[facts.request.preset].label} preset with ${String(facts.pageCount)} pages`,
    `Themes to try: ${facts.themes.map((theme) => theme.name).join(', ')}; ${facts.activeTheme.name} is active`,
    `Deploy mode: ${facts.deployMode}`,
    `Website language: ${siteLanguageFrom(facts.request.language)}`,
  ];
  const lines = rows.map((row) => `| ${facts.today} | ${escapeTableCell(row)} |`);
  return ['# Decisions', '', 'Running log of choices about this website, newest last.', '', '| Date | Decision |', '|------|----------|', ...lines].join('\n') + '\n';
}

/** Newest first; each change is one "- " bullet, which the summary reads (D36). */
export function renderChangelog(facts: CreatedSiteFacts): string {
  const entry = `- ${facts.today}: Created the website with ${String(facts.pageCount)} pages (${PRESET_DEFINITIONS[facts.request.preset].label} preset, theme ${facts.activeTheme.name})`;
  return `# Changes\n\nWhat changed on this website, newest first. Written by cf-website-creator.\n\n${entry}\n`;
}
