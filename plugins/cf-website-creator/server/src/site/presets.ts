/** What a page is for: picks its placeholder text and blocks. */
export type PageKind =
  | 'home' | 'about' | 'contact' | 'services' | 'gallery' | 'work' | 'events'
  | 'venue' | 'register' | 'faq' | 'book' | 'books' | 'generic';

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

const KIND_KEYWORDS: readonly [RegExp, PageKind][] = [
  [/^(home|start|welcome)$/i, 'home'],
  [/\b(about|bio|biography|story|who we are)\b/i, 'about'],
  [/\b(contact|get in touch|reach us)\b/i, 'contact'],
  [/\b(services|offer|offers|pricing|prices|classes)\b/i, 'services'],
  [/\b(gallery|photos|pictures)\b/i, 'gallery'],
  [/\b(events|schedule|dates|calendar|appearances|workshops|readings)\b/i, 'events'],
  [/\b(work|projects|portfolio)\b/i, 'work'],
  [/\b(venue|location|directions|find us)\b/i, 'venue'],
  [/\b(register|registration|tickets|sign up)\b/i, 'register'],
  [/\b(faq|questions)\b/i, 'faq'],
  [/^books$/i, 'books'],
  [/\bbook\b/i, 'book'],
];

/** Guesses what a page is for from its title, for menus the owner described in their own words. */
export function guessPageKind(title: string): PageKind {
  return KIND_KEYWORDS.find(([pattern]) => pattern.test(title.trim()))?.[1] ?? 'generic';
}
