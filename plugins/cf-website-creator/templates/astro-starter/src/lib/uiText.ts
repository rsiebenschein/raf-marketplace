import site from '../data/site.json';

/** The template's own words (not page text): menus, the look picker, empty states, the 404 page. */
interface UiText {
  skipToContent: string;
  mainMenu: string;
  menu: string;
  tryALook: string;
  readMore: string;
  noDatesYet: string;
  getInTouch: string;
  contactFormLater: string;
  placeholderPicture: string;
  notFoundTitle: string;
  notFoundHeading: string;
  notFoundText: string;
  notFoundLink: string;
}

const ENGLISH: UiText = {
  skipToContent: 'Skip to content',
  mainMenu: 'Main menu',
  menu: 'Menu',
  tryALook: 'Try a look (draft only)',
  readMore: 'Read more',
  noDatesYet: 'No dates announced yet.',
  getInTouch: 'Get in touch',
  contactFormLater: 'A contact form will appear here once it is set up.',
  placeholderPicture: 'Placeholder picture',
  notFoundTitle: 'Page not found',
  notFoundHeading: "This page isn't here",
  notFoundText: 'It may have moved. The menu above lists every page.',
  notFoundLink: 'Go to the home page',
};

const GERMAN: UiText = {
  skipToContent: 'Zum Inhalt springen',
  mainMenu: 'Hauptmenü',
  menu: 'Menü',
  tryALook: 'Aussehen ausprobieren (nur im Entwurf)',
  readMore: 'Weiterlesen',
  noDatesYet: 'Noch keine Termine angekündigt.',
  getInTouch: 'Kontakt',
  contactFormLater: 'Hier erscheint ein Kontaktformular, sobald es eingerichtet ist.',
  placeholderPicture: 'Platzhalterbild',
  notFoundTitle: 'Seite nicht gefunden',
  notFoundHeading: 'Diese Seite gibt es hier nicht',
  notFoundText: 'Vielleicht wurde sie verschoben. Das Menü oben zeigt alle Seiten.',
  notFoundLink: 'Zur Startseite',
};

const BY_LANGUAGE: Record<string, UiText> = { en: ENGLISH, de: GERMAN };

/** site.json's language decides (de-CH → German); languages without a set fall back to English. */
export const uiText: UiText = BY_LANGUAGE[site.language.split('-')[0]?.toLowerCase() ?? 'en'] ?? ENGLISH;
