const CHANGELOG_HEADER = '# Changes\n\nWhat changed on this website, newest first. Written by cf-website-creator.\n';
const BULLET_LINE = /^\s*[-*]\s+/;

/** One line: a description can't break the bullet list the summary reads (D36). */
export function changelogBullet(date: string, description: string): string {
  return `- ${date}: ${description.replace(/\s+/g, ' ').trim()}`;
}

/** Puts the new bullet above the newest one (newest first); creates the file's header when missing. */
export function addChangelogEntry(text: string | undefined, date: string, description: string): string {
  const bullet = changelogBullet(date, description);
  const lines = (text ?? CHANGELOG_HEADER).replace(/\s+$/, '').split(/\r?\n/);
  const firstBullet = lines.findIndex((line) => BULLET_LINE.test(line));
  if (firstBullet === -1) {
    return `${lines.join('\n')}\n\n${bullet}\n`;
  }
  return [...lines.slice(0, firstBullet), bullet, ...lines.slice(firstBullet)].join('\n') + '\n';
}
