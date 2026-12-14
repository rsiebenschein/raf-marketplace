import { cardsBlock, homeButtons, placeholderImage, registerButtons, type StarterPageText } from './placeholderBlocks.js';

const PICTURE = 'Platzhalterbild';

/** German starter pages (de, de-CH, de-AT …): visitors are addressed with "Sie". */
export const GERMAN_STARTER_TEXT: StarterPageText = {
  note: '_Das ist ein Platzhaltertext: Sagen Sie Claude, was hier stehen soll, dann schreibt Claude die Seite neu._',
  pageDescription: (pageTitle, siteName) => `${pageTitle} – ${siteName}`,
  pages: {
    home: (_page, context) => ({
      frontmatter: { hero: { heading: context.siteName, text: context.purpose, image: placeholderImage(1), imageAlt: PICTURE, buttons: homeButtons(context) } },
      body: `## Willkommen\n\nEin herzliches Willkommen und ein paar Sätze dazu, was Besucher hier finden.\n\n**Für wen:** ${context.audience}.`,
    }),
    about: (_page, { siteName, audience }) => ({
      frontmatter: { blocks: [{ type: 'image', src: placeholderImage(2), alt: PICTURE, align: 'wide' }] },
      body: `## Die Geschichte hinter ${siteName}\n\nEin paar Absätze darüber, wer hinter ${siteName} steht, wie alles angefangen hat und warum es für ${audience} wichtig ist.`,
    }),
    contact: (_page, { siteName }) => ({
      frontmatter: { blocks: [{ type: 'contact', heading: 'Kontakt', text: `Fragen, Einladungen oder einfach ein Hallo: ${siteName} freut sich auf Ihre Nachricht.` }] },
      body: 'Wie und wann man Kontakt aufnehmen kann und wie schnell mit einer Antwort zu rechnen ist.',
    }),
    services: (_page, { audience }) => ({
      frontmatter: { blocks: [cardsBlock('Unser Angebot', ['Erstes Angebot', 'Zweites Angebot', 'Drittes Angebot'], 'Ein, zwei Sätze dazu.')] },
      body: `Ein Überblick über das Angebot und für wen es gedacht ist: ${audience}.`,
    }),
    gallery: () => ({
      frontmatter: { blocks: [{ type: 'gallery', images: [1, 2, 3].map((n) => ({ src: placeholderImage(n), alt: `${PICTURE} ${String(n)}` })) }] },
      body: 'Ein paar Worte zu diesen Fotos.',
    }),
    work: () => ({
      frontmatter: { blocks: [cardsBlock('Ausgewählte Arbeiten', ['Erstes Projekt', 'Zweites Projekt', 'Drittes Projekt'], 'Worum es ging und was daraus wurde.', PICTURE)] },
      body: 'Eine kurze Einführung in die gezeigten Arbeiten.',
    }),
    events: (page) => ({
      frontmatter: { blocks: [{ type: 'events', heading: `Die nächsten ${page.title}`, events: [] }] },
      body: 'Termine, Orte und wie man teilnehmen kann. Neue Termine erscheinen hier, sobald sie feststehen.',
    }),
    venue: () => ({ frontmatter: {}, body: '## Anfahrt\n\nAdresse, Wegbeschreibung, Parken und Barrierefreiheit. Sobald die Adresse feststeht, kann hier eine Karte erscheinen.' }),
    register: (_page, context) => ({ frontmatter: { blocks: registerButtons(context, 'Per E-Mail anmelden') }, body: 'Wie die Anmeldung funktioniert, was es kostet und bis wann man sich anmelden kann.' }),
    faq: (_page, { siteName }) => ({
      frontmatter: {},
      body: `### Was ist ${siteName}?\n\nEine kurze Antwort.\n\n### Für wen ist es gedacht?\n\nEine kurze Antwort.\n\n### Wie erreiche ich Sie?\n\nEine kurze Antwort.`,
    }),
    book: (page) => ({
      frontmatter: { blocks: [{ type: 'image', src: placeholderImage(3), alt: 'Platzhalter für das Buchcover', align: 'right' }, { type: 'quote', text: 'Hier steht ein Satz aus einer Rezension oder von einer Leserin.', author: 'Name' }] },
      body: `Worum es in *${page.title}* geht, für wen es ist und wo man es kaufen kann.`,
    }),
    books: () => ({ frontmatter: {}, body: 'Ein Überblick über alle Bücher, das neueste zuerst.' }),
    generic: (page, { siteName }) => ({ frontmatter: {}, body: `Was Besucher über „${page.title}“ bei ${siteName} wissen sollten.` }),
  },
};
