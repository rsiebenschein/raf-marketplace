import { slugFromTitle } from '../site/slugs.js';

/**
 * Snapshot zip names (04, D69): <site>_<YYYY-MM-DD>_<HHMMSS>_<kind>_<commit8>_<slug>.zip in local time,
 * so they sort by date, say what they are, and name the saved version they hold. A site id never
 * contains "_", so the parts split cleanly. Names from v0.8.0 have HHMM (no seconds) and still parse.
 */
export const SNAPSHOT_KINDS = ['published', 'daily', 'manual'] as const;
export type SnapshotKind = (typeof SNAPSHOT_KINDS)[number];

const MAX_NAME_SLUG_LENGTH = 40;
const ZIP_EXTENSION = '.zip';
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{4}(\d{2})?$/;
const COMMIT_PATTERN = /^[0-9a-f]{8}$/;
const MILLISECONDS_PER_DAY = 86_400_000;

export interface SnapshotName {
  siteId: string;
  /** Local date, YYYY-MM-DD. */
  day: string;
  /** Local time, HHMMSS (HHMM in names written by v0.8.0). */
  time: string;
  kind: SnapshotKind;
  /** The first 8 characters of the saved version's commit. */
  commit: string;
  slug: string;
}

export interface NamedSnapshot extends SnapshotName {
  fileName: string;
}

export interface SnapshotNameRequest {
  siteId: string;
  kind: SnapshotKind;
  commit: string;
  description: string;
  at: Date;
}

export function snapshotFileName(request: SnapshotNameRequest): string {
  const { day, time } = localStamp(request.at);
  const slug = slugFromTitle(request.description).slice(0, MAX_NAME_SLUG_LENGTH).replace(/-+$/, '');
  return [request.siteId, day, time, request.kind, request.commit.slice(0, 8).toLowerCase(), slug].join('_') + ZIP_EXTENSION;
}

/** Undefined for any file that isn't one of these snapshots (never touched by retention). */
export function parseSnapshotFileName(fileName: string): NamedSnapshot | undefined {
  if (!fileName.endsWith(ZIP_EXTENSION)) {
    return undefined;
  }
  const [siteId = '', day = '', time = '', kind = '', commit = '', slug = '', ...rest] = fileName.slice(0, -ZIP_EXTENSION.length).split('_');
  const valid = rest.length === 0 && siteId !== '' && slug !== '' && DAY_PATTERN.test(day) && TIME_PATTERN.test(time) && COMMIT_PATTERN.test(commit) && isSnapshotKind(kind);
  return valid ? { fileName, siteId, day, time, kind, commit, slug } : undefined;
}

/** The computer's local date (YYYY-MM-DD) and time (HHMMSS): what the owner sees in the folder. */
export function localStamp(at: Date): { day: string; time: string } {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return { day: `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: `${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}` };
}

/** Whole calendar days from one YYYY-MM-DD to another. */
export function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((dayNumber(toDay) - dayNumber(fromDay)) / MILLISECONDS_PER_DAY);
}

function dayNumber(day: string): number {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date);
}

function isSnapshotKind(kind: string): kind is SnapshotKind {
  return (SNAPSHOT_KINDS as readonly string[]).includes(kind);
}
