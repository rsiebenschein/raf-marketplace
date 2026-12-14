import type { StarterTextLanguage } from './siteLanguage.js';

/** What a page is for: picks its placeholder text and blocks. */
export const PAGE_KINDS = ['home', 'about', 'contact', 'services', 'gallery', 'work', 'events', 'venue', 'register', 'faq', 'book', 'books', 'generic'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export const SITE_PRESETS = ['author', 'small-business', 'portfolio', 'event', 'blank'] as const;
export type SitePreset = (typeof SITE_PRESETS)[number];

/** A menu entry as planned before slugs and paths are assigned. */
export interface PlannedMenuItem {
  title: string;
  kind?: PageKind;
  /** An external link instead of a page. */
  url?: string;
  /** Makes this a section; at most one level. */
  children?: PlannedMenuItem[];
}

export interface PresetDefinition {
  label: string;
  menu: PlannedMenuItem[];
  /** Pages that exist but are not in the menu, e.g. /book for a QR code. */
  hiddenPages: PlannedMenuItem[];
}

/** Default menus from 09 §4. */
export const PRESET_DEFINITIONS: Record<SitePreset, PresetDefinition> = {
  'author': {
    label: 'Author',
    menu: [
      { title: 'Home', kind: 'home' },
      { title: 'Books', children: [{ title: 'My First Book', kind: 'book' }] },
      { title: 'About', kind: 'about' },
      { title: 'Events', kind: 'events' },
      { title: 'Contact', kind: 'contact' },
    ],
    hiddenPages: [{ title: 'Book', kind: 'book' }],
  },
  'small-business': {
    label: 'Small business',
    menu: [{ title: 'Home', kind: 'home' }, { title: 'Services', kind: 'services' }, { title: 'About', kind: 'about' }, { title: 'Gallery', kind: 'gallery' }, { title: 'Contact', kind: 'contact' }],
    hiddenPages: [],
  },
  'portfolio': {
    label: 'Portfolio',
    menu: [{ title: 'Home', kind: 'home' }, { title: 'Work', kind: 'work' }, { title: 'About', kind: 'about' }, { title: 'Contact', kind: 'contact' }],
    hiddenPages: [],
  },
  'event': {
    label: 'Event',
    menu: [{ title: 'Home', kind: 'home' }, { title: 'Schedule', kind: 'events' }, { title: 'Venue', kind: 'venue' }, { title: 'Register', kind: 'register' }, { title: 'FAQ', kind: 'faq' }],
    hiddenPages: [],
  },
  'blank': { label: 'Blank', menu: [{ title: 'Home', kind: 'home' }], hiddenPages: [] },
};

/** The same menus with German titles (09 §4, D75). */
const GERMAN_PRESET_DEFINITIONS: Record<SitePreset, PresetDefinition> = {
  'author': {
    label: 'Author',
    menu: [
      { title: 'Startseite', kind: 'home' },
      { title: 'Bücher', children: [{ title: 'Mein erstes Buch', kind: 'book' }] },
      { title: 'Über mich', kind: 'about' },
      { title: 'Termine', kind: 'events' },
      { title: 'Kontakt', kind: 'contact' },
    ],
    hiddenPages: [{ title: 'Buch', kind: 'book' }],
  },
  'small-business': {
    label: 'Small business',
    menu: [{ title: 'Startseite', kind: 'home' }, { title: 'Angebot', kind: 'services' }, { title: 'Über uns', kind: 'about' }, { title: 'Galerie', kind: 'gallery' }, { title: 'Kontakt', kind: 'contact' }],
    hiddenPages: [],
  },
  'portfolio': {
    label: 'Portfolio',
    menu: [{ title: 'Startseite', kind: 'home' }, { title: 'Arbeiten', kind: 'work' }, { title: 'Über mich', kind: 'about' }, { title: 'Kontakt', kind: 'contact' }],
    hiddenPages: [],
  },
  'event': {
    label: 'Event',
    menu: [{ title: 'Startseite', kind: 'home' }, { title: 'Programm', kind: 'events' }, { title: 'Veranstaltungsort', kind: 'venue' }, { title: 'Anmeldung', kind: 'register' }, { title: 'FAQ', kind: 'faq' }],
    hiddenPages: [],
  },
  'blank': { label: 'Blank', menu: [{ title: 'Startseite', kind: 'home' }], hiddenPages: [] },
};

const PRESETS_BY_LANGUAGE: Record<StarterTextLanguage, Record<SitePreset, PresetDefinition>> = { en: PRESET_DEFINITIONS, de: GERMAN_PRESET_DEFINITIONS };

/** The preset menus with titles in the site's starter-text language. */
export function presetDefinitionsFor(language: StarterTextLanguage): Record<SitePreset, PresetDefinition> {
  return PRESETS_BY_LANGUAGE[language];
}

/** The title of the home page added when the owner's menu has none. */
export function homePageTitle(language: StarterTextLanguage): string {
  return PRESETS_BY_LANGUAGE[language].blank.menu[0]?.title ?? 'Home';
}

/** Whole words in any script: JavaScript's \b only knows ASCII letters, so "Über" needs this. */
function words(...alternatives: string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}

const KIND_KEYWORDS: readonly [RegExp, PageKind][] = [
  [/^(home|start|welcome|startseite|willkommen)$/i, 'home'],
  [words('about', 'bio', 'biography', 'story', 'who we are', 'über', 'ueber', 'biografie', 'geschichte'), 'about'],
  [words('contact', 'get in touch', 'reach us', 'kontakt'), 'contact'],
  [words('services', 'offer', 'offers', 'pricing', 'prices', 'classes', 'angebot', 'angebote', 'leistungen', 'preise', 'kurse'), 'services'],
  [words('gallery', 'photos', 'pictures', 'galerie', 'fotos', 'bilder'), 'gallery'],
  [words('events', 'schedule', 'dates', 'calendar', 'appearances', 'workshops', 'readings', 'termine', 'veranstaltungen', 'kalender', 'lesungen', 'programm'), 'events'],
  [words('work', 'projects', 'portfolio', 'arbeiten', 'projekte', 'referenzen'), 'work'],
  [words('venue', 'location', 'directions', 'find us', 'veranstaltungsort', 'anfahrt', 'lageplan'), 'venue'],
  [words('register', 'registration', 'tickets', 'sign up', 'anmeldung', 'registrierung'), 'register'],
  [words('faq', 'questions', 'fragen'), 'faq'],
  [/^(books|bücher|buecher)$/i, 'books'],
  [words('book', 'buch'), 'book'],
];

/** Guesses what a page is for from its title, for menus the owner described in their own words. */
export function guessPageKind(title: string): PageKind {
  return KIND_KEYWORDS.find(([pattern]) => pattern.test(title.trim()))?.[1] ?? 'generic';
}
