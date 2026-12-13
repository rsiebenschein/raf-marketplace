/** One line of public/_redirects: an old address that now points to a new one. */
export interface RedirectRule {
  from: string;
  to: string;
  status: number;
}

/** A page that was renamed or moved. */
export interface PathChange {
  from: string;
  to: string;
}

const PERMANENT = 301;
export const REDIRECTS_HEADER = [
  '# Old address → new address. Written by cf-website-creator when a page is renamed or moved,',
  '# so printed links and QR codes keep working. One rule per line: /old /new 301',
];

/** Reads the rules, skipping comments and blank lines (Cloudflare's _redirects format). */
export function parseRedirects(text: string): RedirectRule[] {
  return text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split(/\s+/))
    .filter((parts): parts is [string, string, ...string[]] => parts.length >= 2)
    .map(([from, to, status]) => ({ from, to, status: status === undefined ? PERMANENT : Number(status) }));
}

export function renderRedirects(rules: readonly RedirectRule[]): string {
  return [...REDIRECTS_HEADER, ...rules.map((rule) => `${rule.from} ${rule.to} ${String(rule.status)}`)].join('\n') + '\n';
}

/**
 * Adds a permanent redirect for each moved page. Earlier rules that pointed to a moved page are
 * pointed straight at its new address (no chains), and a rule that would loop is dropped.
 */
export function applyPathChanges(rules: readonly RedirectRule[], changes: readonly PathChange[]): RedirectRule[] {
  return changes.reduce<RedirectRule[]>((current, change) => applyOneChange(current, change), [...rules]);
}

function applyOneChange(rules: readonly RedirectRule[], change: PathChange): RedirectRule[] {
  if (change.from === change.to) {
    return [...rules];
  }
  const repointed = rules.map((rule) => (rule.to === change.from ? { ...rule, to: change.to } : rule));
  const kept = repointed.filter((rule) => rule.from !== rule.to && rule.from !== change.from && rule.from !== change.to);
  return [...kept, { from: change.from, to: change.to, status: PERMANENT }];
}
