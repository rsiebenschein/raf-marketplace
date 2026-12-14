import type { DeploymentRecord, WorkerVersionRecord } from './workersApi.js';

/** Deployment messages written by this plugin, so its own publishes and rollbacks can be told apart. */
export const PUBLISH_MESSAGE_PREFIX = 'Published: ';
export const ROLLBACK_MESSAGE_PREFIX = 'Went back to: ';
/** The first upload's "being prepared" page (D58): deployed by Claude through wrangler. */
export const PLACEHOLDER_MESSAGE = 'Placeholder page until the first publish';
const COMMIT_TAG = /^[0-9a-f]{7,40}$/i;
const SHORT_ID_LENGTH = 8;
const MAX_DRAFTS_SHOWN = 5;

/** One uploaded version on Cloudflare, with the plain message and the commit it was built from (03). */
export interface CloudflareVersion {
  versionId: string;
  shortId: string;
  number: number;
  uploadedAt: string;
  message: string;
  commit?: string;
}

export type DeployedBy = 'claude' | 'github' | 'dashboard' | 'wrangler' | 'api' | 'other';

/** Who made a version live, in the owner's words. */
export const DEPLOYED_BY_WORDS: Readonly<Record<DeployedBy, string>> = {
  claude: 'by Claude',
  github: 'from GitHub (built by Cloudflare)',
  dashboard: 'in the Cloudflare dashboard',
  wrangler: 'with wrangler (command line)',
  api: 'through the Cloudflare API',
  other: 'by another tool',
};

/** One time a version went live. */
export interface LiveEntry {
  /** Cloudflare's deployment id: recorded in the commit that brings the files in line with it. */
  deploymentId: string;
  since: string;
  by: DeployedBy;
  versionId: string;
  /** Undefined when Cloudflare no longer keeps that version (older than its newest 100). */
  version?: CloudflareVersion;
  /** Set when traffic was split between versions in the dashboard. */
  splitWith?: string[];
}

/** Everything Cloudflare knows about the Worker, newest first. */
export interface CloudflareState {
  versions: CloudflareVersion[];
  liveEntries: LiveEntry[];
}

export interface LiveHistory {
  live?: LiveEntry;
  earlier: LiveEntry[];
  drafts: CloudflareVersion[];
}

export type VersionState = 'live' | 'was-live' | 'draft';

export function cloudflareState(versions: readonly WorkerVersionRecord[], deployments: readonly DeploymentRecord[]): CloudflareState {
  const known = versions.map(toCloudflareVersion);
  const byId = new Map(known.map((version) => [version.versionId, version]));
  const entries = deployments.map((deployment) => toLiveEntry(deployment, byId));
  return { versions: known, liveEntries: entries.filter((entry, index) => entries[index - 1]?.versionId !== entry.versionId) };
}

function toCloudflareVersion(record: WorkerVersionRecord): CloudflareVersion {
  const tag = record.annotations?.['workers/tag'];
  const version: CloudflareVersion = {
    versionId: record.id, shortId: record.id.slice(0, SHORT_ID_LENGTH), number: record.number,
    uploadedAt: record.metadata.created_on, message: record.annotations?.['workers/message'] ?? '',
  };
  return tag !== undefined && COMMIT_TAG.test(tag) ? { ...version, commit: tag.toLowerCase() } : version;
}

function toLiveEntry(deployment: DeploymentRecord, byId: ReadonlyMap<string, CloudflareVersion>): LiveEntry {
  const [main, ...others] = [...deployment.versions].sort((left, right) => right.percentage - left.percentage);
  const versionId = main?.version_id ?? '';
  const entry: LiveEntry = { deploymentId: deployment.id, since: deployment.created_on, by: deployedBy(deployment), versionId };
  const version = byId.get(versionId);
  const withVersion = version === undefined ? entry : { ...entry, version };
  return others.length === 0 ? withVersion : { ...withVersion, splitWith: others.map((other) => other.version_id) };
}

function deployedBy(deployment: DeploymentRecord): DeployedBy {
  const message = deployment.annotations?.['workers/message'] ?? '';
  if (deployment.source === 'api' && (message.startsWith(PUBLISH_MESSAGE_PREFIX) || message.startsWith(ROLLBACK_MESSAGE_PREFIX))) {
    return 'claude';
  }
  if (deployment.source === 'wrangler' && message === PLACEHOLDER_MESSAGE) {
    return 'claude';
  }
  const known: Record<string, DeployedBy> = { dash: 'dashboard', wrangler: 'wrangler', api: 'api' };
  return known[deployment.source ?? ''] ?? 'other';
}

export function versionState(state: CloudflareState, versionId: string): VersionState {
  if (state.liveEntries[0]?.versionId === versionId) {
    return 'live';
  }
  const wasLive = state.liveEntries.some((entry) => entry.versionId === versionId || (entry.splitWith ?? []).includes(versionId));
  return wasLive ? 'was-live' : 'draft';
}

/** The newest upload built from this commit (tags hold full commit ids; short ones are accepted). */
export function newestVersionForCommit(state: CloudflareState, commit: string): CloudflareVersion | undefined {
  const wanted = commit.toLowerCase();
  return state.versions.find((version) => version.commit !== undefined && (wanted.startsWith(version.commit) || version.commit.startsWith(wanted)));
}

/** A version by its full id, its first 8+ characters (as list_live_versions shows them), or its number (#12; up to 7 digits, so an all-digit id prefix stays an id). */
export function findVersionByReference(state: CloudflareState, reference: string): CloudflareVersion | undefined {
  const wanted = reference.trim().toLowerCase();
  const number = /^#?(\d{1,7})$/.exec(wanted)?.[1];
  if (number !== undefined) {
    return state.versions.find((version) => version.number === Number(number));
  }
  return wanted.length < SHORT_ID_LENGTH ? undefined : state.versions.find((version) => version.versionId.toLowerCase().startsWith(wanted));
}

/** What list_live_versions shows: live now, what was live before (newest first), and drafts never live. */
export function liveHistory(state: CloudflareState, count: number): LiveHistory {
  const everLive = new Set(state.liveEntries.flatMap((entry) => [entry.versionId, ...(entry.splitWith ?? [])]));
  const drafts = state.versions.filter((version) => !everLive.has(version.versionId)).slice(0, MAX_DRAFTS_SHOWN);
  const [live, ...earlier] = state.liveEntries;
  return live === undefined ? { earlier: [], drafts } : { live, earlier: earlier.slice(0, count), drafts };
}
