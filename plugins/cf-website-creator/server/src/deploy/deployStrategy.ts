import type { SiteBuild } from '../build/siteBuild.js';
import type { EditableSite } from '../history/siteChange.js';
import type { CloudflareState, CloudflareVersion, LiveHistory, VersionState } from './liveHistory.js';

export interface DraftRequest {
  site: EditableSite;
  /** Full commit id of the saved version the draft is made from. */
  commit: string;
  /** The last change's plain description: the version message (03). */
  message: string;
}

export interface UploadedDraft {
  /** The Cloudflare version (direct mode) or the Workers Builds build (git mode) of the draft. */
  versionId: string;
  versionUrl: string;
  /** 'live' when this exact version is already what visitors see. */
  state: VersionState;
  /** True when Cloudflare already had a draft of these exact files, so nothing was built or uploaded. */
  reused: boolean;
  build?: SiteBuild;
  /** True when this first upload had to create the Worker, with a placeholder page live (D58). */
  createdWorker: boolean;
}

/**
 * What publish makes live: in direct mode an uploaded Cloudflare version, in git mode the Workers
 * Builds draft build of the same commit (versionId is then that build's id).
 */
export interface PublishableDraft {
  versionId: string;
  shortId: string;
  message: string;
  commit?: string;
}

export type PublishPlan = { kind: 'already-live'; version: PublishableDraft } | { kind: 'ready'; version: PublishableDraft };

/** A previously live version and the saved version its files come from. */
export type RollbackVersion = CloudflareVersion & { commit: string };
export type RollbackPlan = { kind: 'already-live'; version: CloudflareVersion } | { kind: 'ready'; version: RollbackVersion; liveSince: string };

export interface WentLive {
  /** Undefined when the Worker has neither a workers.dev address nor SITE_PRODUCTION_URL. */
  liveUrl?: string;
}

export interface LiveVersions extends LiveHistory, WentLive {}

/**
 * How a site goes online (03, D15): `direct` uploads from this computer (M5); `git` pushes to GitHub
 * and lets Workers Builds do it (M6, D65). Snapshots, confirmation and file sync stay outside, the same for both.
 */
export interface DeployStrategy {
  readonly mode: 'direct' | 'git';
  /** Versions and what was live when, read fresh from Cloudflare (D30), each version with its commit when known. */
  readState: () => Promise<CloudflareState>;
  uploadDraft: (request: DraftRequest) => Promise<UploadedDraft>;
  planPublish: (commit: string) => Promise<PublishPlan>;
  publish: (version: PublishableDraft) => Promise<WentLive>;
  listLiveVersions: (count: number) => Promise<LiveVersions>;
  planRollback: (reference: string) => Promise<RollbackPlan>;
  rollback: (version: RollbackVersion) => Promise<WentLive>;
}
