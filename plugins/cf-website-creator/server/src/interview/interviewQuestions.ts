export const INTERVIEW_GROUPS = ['Basics', 'Structure', 'Look', 'Content', 'Contact', 'Hosting'] as const;
export type InterviewGroup = (typeof INTERVIEW_GROUPS)[number];

/** One interview question (09 §4) and the create_site field its answer goes into. */
export interface InterviewQuestion {
  id: string;
  group: InterviewGroup;
  question: string;
  hint?: string;
  choices?: string[];
  /** Needed before create_site can run; the others have sensible defaults. */
  required: boolean;
  createSiteField: string;
}

export const INTERVIEW_QUESTIONS: readonly InterviewQuestion[] = [
  { id: 'siteName', group: 'Basics', question: 'What is the name of the site, the person or the business?', required: true, createSiteField: 'siteName' },
  { id: 'purpose', group: 'Basics', question: 'In one sentence, what is the website for?', required: true, createSiteField: 'purpose' },
  { id: 'audience', group: 'Basics', question: 'Who will visit it, and why?', required: true, createSiteField: 'audience' },
  { id: 'tone', group: 'Basics', question: 'What tone should it have?', choices: ['warm', 'professional', 'playful', 'calm', 'bold'], required: true, createSiteField: 'tone' },
  { id: 'language', group: 'Basics', question: 'Which language should the website be in?', hint: "Default: the language the owner is writing in; confirm it in the plan. English and German come with menus and starter text in that language; any other language works too (Claude writes the menu titles in it). Pass a language code such as en, de or de-CH.", required: false, createSiteField: 'language' },
  { id: 'preset', group: 'Structure', question: 'Which starting point fits best?', hint: 'Each comes with a ready-made menu that can be changed.', choices: ['author', 'small-business', 'portfolio', 'event', 'blank'], required: true, createSiteField: 'preset' },
  { id: 'menu', group: 'Structure', question: 'Which menu sections and pages should it have?', hint: 'Show the preset menu and ask what to add, rename or remove. At most two levels: a menu item can have pages under it.', required: false, createSiteField: 'menu' },
  { id: 'hiddenPages', group: 'Structure', question: 'Any pages that should exist without being in the menu?', hint: 'For example a short /book address for a QR code or a flyer.', required: false, createSiteField: 'hiddenPages' },
  { id: 'themeCount', group: 'Look', question: 'How many looks (themes) would you like to try on the draft?', hint: 'Default 3, up to 10. The draft has a picker to switch between them; the live site gets the one chosen.', required: false, createSiteField: 'themeCount' },
  { id: 'mood', group: 'Look', question: 'Which few words describe the feel you want?', hint: 'For example: calm, natural, elegant.', required: false, createSiteField: 'mood' },
  { id: 'colors', group: 'Look', question: 'Any colors to use, or to avoid?', required: false, createSiteField: 'colors' },
  { id: 'likedSites', group: 'Look', question: 'Are there websites whose look you like?', required: false, createSiteField: 'likedSites' },
  { id: 'photos', group: 'Content', question: 'Do you have photos or a logo ready now?', required: false, createSiteField: 'contentNotes' },
  { id: 'existingText', group: 'Content', question: 'Is there existing text to reuse (a bio, a flyer, an old site)?', required: false, createSiteField: 'contentNotes' },
  { id: 'placeholdersOk', group: 'Content', question: 'Is placeholder text fine for now, to be replaced page by page?', required: false, createSiteField: 'contentNotes' },
  { id: 'contactEmail', group: 'Contact', question: 'Which email address should messages from visitors go to?', required: false, createSiteField: 'contactEmail' },
  { id: 'showEmail', group: 'Contact', question: 'Should that email address be shown on the site?', hint: 'Shown addresses attract spam; a contact form can be added later instead.', choices: ['yes', 'no'], required: false, createSiteField: 'showEmail' },
  { id: 'gitName', group: 'Hosting', question: 'Which name should the website\'s history show next to each saved change?', hint: "Anyone who can see the GitHub repository sees it. Default: the site's name with a private placeholder address (never this computer's own git settings). An email is optional (gitEmail).", required: false, createSiteField: 'gitName' },
  { id: 'cloudflareReady', group: 'Hosting', question: 'Is there a Cloudflare account for the website yet?', hint: "If not, that's fine: the setup steps come after the site exists.", required: false, createSiteField: 'hostingNotes' },
  { id: 'deployMode', group: 'Hosting', question: 'Upload drafts from this computer (direct), or through GitHub (git)?', hint: 'Most people: direct. Only ask if the developer brings it up: git mode is not verified end to end yet (D68).', choices: ['direct', 'git'], required: false, createSiteField: 'deployMode' },
  { id: 'domainLater', group: 'Hosting', question: 'Would you like your own web address (like janedoe.com) later?', hint: 'It can be added at any time; the site starts on a free workers.dev address.', required: false, createSiteField: 'hostingNotes' },
];

export const INTERVIEW_QUESTION_IDS = INTERVIEW_QUESTIONS.map((question) => question.id);
