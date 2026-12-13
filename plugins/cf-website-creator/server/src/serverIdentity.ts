export const SERVER_NAME = 'cf-website-creator';
export const SERVER_VERSION: string = __PLUGIN_VERSION__;

export const SERVER_INSTRUCTIONS = [
  "This server creates and maintains one person's static website, hosted on Cloudflare.",
  'The site owner may not be technical: talk in plain language and keep technical detail out of replies.',
  'Never ask for passwords or API tokens in chat; they live only in the per-site settings file on this computer.',
  'Changes always go to a draft first; nothing goes live until the owner has seen the draft and asked to publish it.',
  "At the start of a session, call detect_site with the session's working folder (or without one in plain chat) to find out which website this is.",
].join('\n');
