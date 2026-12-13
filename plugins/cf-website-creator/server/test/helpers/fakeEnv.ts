/** Obviously fake secrets: tests assert these never appear in any output. */
export const FAKE_CLOUDFLARE_TOKEN = 'fake-cloudflare-token-0000';
export const FAKE_GITHUB_TOKEN = 'github_pat_fake_0000';
export const FAKE_FORM_KEY = 'fake-form-key-0000';

const COMPLETE_ENV: Record<string, string> = {
  SITE_DISPLAY_NAME: '"Jane Doe"',
  SITE_SOURCE_DIR: '/Users/jane/AuthorWebsite',
  SITE_BUILD_COMMAND: '"npm run build"',
  SITE_OUTPUT_DIR: 'dist',
  CONTACT_EMAIL: 'jane@example.com',
  DEPLOY_MODE: 'direct',
  CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  CLOUDFLARE_API_TOKEN: FAKE_CLOUDFLARE_TOKEN,
  CLOUDFLARE_WORKER_NAME: 'jane-doe',
  SITE_PRODUCTION_URL: '',
  BACKUP_DIR: '',
  BACKUP_KEEP_DAYS: '90',
  GITHUB_REPO: 'jane/jane-doe-site',
  GITHUB_PRODUCTION_BRANCH: 'main',
  GITHUB_DRAFT_BRANCH: 'draft',
  GIT_AUTH: 'https',
  GITHUB_TOKEN: FAKE_GITHUB_TOKEN,
  CONTACT_FORM_KEY: FAKE_FORM_KEY,
};

/** A complete fake .env, with optional overrides; `undefined` removes a key. */
export function fakeEnvText(overrides: Record<string, string | undefined> = {}, lineEnding = '\n'): string {
  const merged: Record<string, string | undefined> = { ...COMPLETE_ENV, ...overrides };
  return Object.entries(merged)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => `${key}=${value}`)
    .join(lineEnding) + lineEnding;
}

export function expectNoSecretIn(text: string): void {
  for (const secret of [FAKE_CLOUDFLARE_TOKEN, FAKE_GITHUB_TOKEN, FAKE_FORM_KEY]) {
    if (text.includes(secret)) {
      throw new Error('A secret value leaked into output');
    }
  }
}
