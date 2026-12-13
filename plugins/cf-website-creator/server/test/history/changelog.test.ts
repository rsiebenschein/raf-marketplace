import { describe, expect, it } from 'vitest';
import { parseRecentChanges } from '../../src/config/siteSummaryFacts.js';
import { addChangelogEntry } from '../../src/history/changelog.js';
import { describeSavedAt } from '../../src/history/versions.js';

describe('CHANGELOG.md (newest first, D36)', () => {
  it('puts the new bullet above the newest one, keeping the header', () => {
    const existing = '# Changes\n\nWhat changed, newest first.\n\n- 2026-12-12: Created the website\n';
    const updated = addChangelogEntry(existing, '2026-12-13', 'Added the page "Events"\n(/events)');
    expect(updated).toBe('# Changes\n\nWhat changed, newest first.\n\n- 2026-12-13: Added the page "Events" (/events)\n- 2026-12-12: Created the website\n');
    expect(parseRecentChanges(updated)[0]).toBe('2026-12-13: Added the page "Events" (/events)');
  });

  it('creates the file when missing and appends to a header without bullets', () => {
    expect(addChangelogEntry(undefined, '2026-12-13', 'First')).toMatch(/^# Changes\n\n.*\n\n- 2026-12-13: First\n$/);
    expect(addChangelogEntry('# Log\r\n', '2026-12-13', 'First')).toBe('# Log\n\n- 2026-12-13: First\n');
  });
});

describe('describeSavedAt', () => {
  it('writes the saved local time in plain words', () => {
    expect(describeSavedAt('2026-12-03T09:05:00+01:00')).toBe('Dec 3, 2026 09:05');
    expect(describeSavedAt('not a date')).toBe('not a date');
  });
});
