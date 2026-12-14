import { buildSite } from '../build/siteBuild.js';
import type { EditableSite } from '../history/siteChange.js';
import type { ServerDependencies } from '../serverDependencies.js';
import type { CloudflareTarget } from './deploySettings.js';
import type { DeployStrategy, DraftRequest, LiveVersions, PublishPlan, RollbackPlan, RollbackVersion, UploadedDraft, WentLive } from './deployStrategy.js';
import { DraftLinkMissingError, DraftUploadFailedError, LiveVersionNotFoundError, NoDraftForCurrentFilesError, RollbackSourceMissingError, VersionNeverLiveError } from './errors.js';
import {
  cloudflareState, findVersionByReference, liveHistory, newestVersionForCommit, PUBLISH_MESSAGE_PREFIX, ROLLBACK_MESSAGE_PREFIX, versionState,
  type CloudflareState, type CloudflareVersion,
} from './liveHistory.js';
import { createPlaceholderWorker, shortMessage, uploadVersion } from './versionUpload.js';
import { createDeployment, enableDraftLinks, listDeployableVersions, listDeployments, readWorkerAddresses, type WorkerAddresses } from './workersApi.js';

/** Mode A (03): build here, `wrangler versions upload` for drafts, the REST API for everything else (G8). */
export class DirectDeployStrategy implements DeployStrategy {
  readonly mode = 'direct';
  readonly #target: CloudflareTarget;
  readonly #dependencies: ServerDependencies;

  constructor(target: CloudflareTarget, dependencies: ServerDependencies) {
    this.#target = target;
    this.#dependencies = dependencies;
  }

  readonly readState = async (): Promise<CloudflareState> => {
    const [versions, deployments] = await Promise.all([listDeployableVersions(this.#target), listDeployments(this.#target)]);
    return cloudflareState(versions, deployments);
  };

  readonly uploadDraft = async (request: DraftRequest): Promise<UploadedDraft> => {
    const addresses = await readWorkerAddresses(this.#target);
    const existing = addresses === undefined ? undefined : await this.#existingDraft(request.commit, addresses);
    return existing ?? this.#buildAndUpload(request, addresses);
  };

  readonly planPublish = async (commit: string): Promise<PublishPlan> => {
    const state = await this.readState();
    const version = newestVersionForCommit(state, commit);
    if (version === undefined) {
      throw new NoDraftForCurrentFilesError(commit);
    }
    return { kind: versionState(state, version.versionId) === 'live' ? 'already-live' : 'ready', version };
  };

  readonly publish = async (version: CloudflareVersion): Promise<WentLive> => {
    await createDeployment(this.#target, version.versionId, shortMessage(`${PUBLISH_MESSAGE_PREFIX}${version.message}`));
    return this.#wentLive();
  };

  readonly listLiveVersions = async (count: number): Promise<LiveVersions> => {
    const history = liveHistory(await this.readState(), count);
    return { ...history, ...await this.#wentLive() };
  };

  readonly planRollback = async (reference: string): Promise<RollbackPlan> => {
    const state = await this.readState();
    const version = findVersionByReference(state, reference);
    if (version === undefined) {
      throw new LiveVersionNotFoundError(reference);
    }
    return rollbackPlanFor(state, version);
  };

  readonly rollback = async (version: RollbackVersion): Promise<WentLive> => {
    await createDeployment(this.#target, version.versionId, shortMessage(`${ROLLBACK_MESSAGE_PREFIX}${version.message}`));
    return this.#wentLive();
  };

  /** Cloudflare already has these exact files: nothing to build or upload again. */
  async #existingDraft(commit: string, addresses: WorkerAddresses): Promise<UploadedDraft | undefined> {
    const state = await this.readState();
    const existing = newestVersionForCommit(state, commit);
    if (existing === undefined || addresses.previewUrlSuffix === undefined) {
      return undefined;
    }
    const versionUrl = `https://${existing.shortId}${addresses.previewUrlSuffix}`;
    return { versionId: existing.versionId, versionUrl, state: versionState(state, existing.versionId), reused: true, createdWorker: false };
  }

  async #buildAndUpload(request: DraftRequest, addresses: WorkerAddresses | undefined): Promise<UploadedDraft> {
    const build = await buildSite(request.site, this.#dependencies);
    await this.#prepareWorker(request.site, addresses);
    const upload = await uploadVersion({ siteFolder: request.site.folder, commit: request.commit, message: request.message }, this.#target, this.#dependencies.nodeExecutable);
    if (upload.previewUrl === undefined) {
      throw new DraftLinkMissingError(upload.versionId);
    }
    return { versionId: upload.versionId, versionUrl: upload.previewUrl, state: 'draft', reused: false, build, createdWorker: addresses === undefined };
  }


  async #wentLive(): Promise<WentLive> {
    const liveUrl = this.#target.productionUrl ?? (await readWorkerAddresses(this.#target))?.liveUrl;
    return liveUrl === undefined ? {} : { liveUrl };
  }

  /** A first upload creates the Worker (D58); draft links are switched on when the dashboard turned them off. */
  async #prepareWorker(site: EditableSite, addresses: WorkerAddresses | undefined): Promise<void> {
    if (addresses === undefined) {
      await createPlaceholderWorker(site.folder, site.manifest.displayName, this.#target, this.#dependencies.nodeExecutable);
      const created = await readWorkerAddresses(this.#target);
      if (created === undefined) {
        throw new DraftUploadFailedError('placeholder deploy succeeded but the Worker is still not found');
      }
      return this.#prepareWorker(site, created);
    }
    if (!addresses.previewsEnabled) {
      await enableDraftLinks(this.#target, addresses.workersDevEnabled);
    }
  }
}

function rollbackPlanFor(state: CloudflareState, version: CloudflareVersion): RollbackPlan {
  const status = versionState(state, version.versionId);
  if (status === 'live') {
    return { kind: 'already-live', version };
  }
  if (status === 'draft') {
    throw new VersionNeverLiveError(version.versionId);
  }
  if (version.commit === undefined) {
    throw new RollbackSourceMissingError(version.versionId, 'the version has no commit tag');
  }
  const liveSince = state.liveEntries.find((entry) => entry.versionId === version.versionId)?.since ?? version.uploadedAt;
  return { kind: 'ready', version: { ...version, commit: version.commit }, liveSince };
}
