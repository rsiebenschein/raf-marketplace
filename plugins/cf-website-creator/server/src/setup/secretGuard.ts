import { SecretInChatError } from './errors.js';

/**
 * Shapes of the keys this plugin deals with: GitHub tokens (github_pat_, ghp_/gho_/ghu_/ghs_/ghr_),
 * Cloudflare tokens (cfut_, cfat_), and any long mixed-case-and-digit string such as an older
 * Cloudflare token. Names, emails and subdomain names never match.
 */
const SECRET_SHAPES = [
  /github_pat_\w{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bcf(?:ut|at)_\w{20,}/,
  /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)[\w-]{32,}$/,
];

export function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim();
  return SECRET_SHAPES.some((shape) => shape.test(trimmed));
}

/** Secrets never go through chat (09 §3): refuse any tool input that looks like one. */
export function assertNoSecretInInput(fields: Readonly<Record<string, string | undefined>>): void {
  for (const [fieldName, value] of Object.entries(fields)) {
    if (value !== undefined && looksLikeSecret(value)) {
      throw new SecretInChatError(fieldName);
    }
  }
}
