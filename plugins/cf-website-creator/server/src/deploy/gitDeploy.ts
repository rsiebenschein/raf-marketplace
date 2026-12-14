import { explainRemoteBuildFailure } from '../build/buildFailure.js';
import type { EditableSite } from '../history/siteChange.js';
import type { ConfiguredRemote } from '../history/githubBackup.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { buildsForVersions, listBranchBuilds, readBuild, readBuildConnection, readBuildLog, type WorkersBuild } from './buildsApi.js';
import { isSameCommit, waitForFinishedBuild, type FinishedBuild } from './buildWait.js';
import { liveAddressOf, liveVersionsIn, planRollbackIn } from './cloudflareLive.js';
import type { CloudflareTarget } from './deploySettings.js';
import type { DeployStrategy, DraftRequest, LiveVersions, PublishableDraft, PublishPlan, RollbackPlan, RollbackVersion, UploadedDraft, WentLive } from './deployStrategy.js';
import { DraftBuildFailedError, DraftLinkMissingError, NoDraftForCurrentFilesError, PublishBuildFailedError, WorkersBuildsNotConnectedError } from './errors.js';
import { fastForwardBranchOnGitHub } from './githubBranches.js';
import { markWorkersBuildsDeployments, withBuildCommits } from './gitLiveState.js';
import { cloudflareState, ROLLBACK_MESSAGE_PREFIX, type CloudflareState } from './liveHistory.js';
import { shortMessage } from './versionUpload.js';
import { createDeployment, listDeployableVersions, listDeployments, readWorkerAddresses, readWorkerTag } from './workersApi.js';

export interface GitDeployTarget {
  site: EditableSite;
  cloudflare: CloudflareTarget;
  github: ConfiguredRemote;
}

/**
 * Mode B (03, D65): GitHub holds the files and Cloudflare Workers Builds builds them. A draft is a
 * push of the draft branch (Cloudflare builds a Preview); publish fast-forwards the production branch
 * (Cloudflare builds and deploys). Lists and rollbacks use the same REST calls as direct mode.
 */
export class GitDeployStrategy implements DeployStrategy {
  readonly mode = 'git';
  readonly #target: GitDeployTarget;
  readonly #dependencies: ServerDependencies;
  #workerTag: string | undefined;

  constructor(target: GitDeployTarget, dependencies: ServerDependencies) {
    this.#target = target;
    this.#dependencies = dependencies;
  }

  readonly readState = async (): Promise<CloudflareState> => {
    const { cloudflare } = this.#target;
    const [versions, deployments] = await Promise.all([listDeployableVersions(cloudflare), listDeployments(cloudflare)]);
    const builds = await buildsForVersions(cloudflare, versions.filter((version) => version.annotations?.['workers/tag'] === undefined).map((version) => version.id));
    return markWorkersBuildsDeployments(cloudflareState(withBuildCommits(versions, builds), deployments), builds);
  };

  readonly uploadDraft = async (request: DraftRequest): Promise<UploadedDraft> => {
    const { draftBranch } = this.#target.github;
    await this.#pushTo(draftBranch);
    const finished = await this.#finishedBuild(draftBranch, request.commit);
    if (finished.build.outcome !== 'success') {
      throw new DraftBuildFailedError(await this.#explainFailure(finished.build), finished.build.buildId, finished.build.outcome ?? 'no outcome');
    }
    const versionUrl = await this.#draftLink(finished.build);
    const live = (await this.readState()).liveEntries[0]?.version?.commit;
    const state = live !== undefined && isSameCommit(live, request.commit) ? 'live' : 'draft';
    return { versionId: finished.build.buildId, versionUrl, state, reused: finished.wasReady, createdWorker: false };
  };

  /** Only a draft the owner could see: a successful draft-branch build of exactly these files. */
  readonly planPublish = async (commit: string): Promise<PublishPlan> => {
    const live = (await this.readState()).liveEntries[0]?.version;
    if (live?.commit !== undefined && isSameCommit(live.commit, commit)) {
      return { kind: 'already-live', version: live };
    }
    const builds = await listBranchBuilds(this.#target.cloudflare, await this.#requireWorkerTag(), this.#target.github.draftBranch);
    const draft = builds.find((build) => build.outcome === 'success' && build.commit !== undefined && isSameCommit(build.commit, commit));
    if (draft === undefined) {
      throw new NoDraftForCurrentFilesError(commit);
    }
    return { kind: 'ready', version: draftVersionOf(draft, commit) };
  };

  readonly publish = async (version: PublishableDraft): Promise<WentLive> => {
    const { productionBranch } = this.#target.github;
    await this.#pushTo(productionBranch);
    const { build } = await this.#finishedBuild(productionBranch, version.commit ?? '');
    if (build.outcome !== 'success') {
      throw new PublishBuildFailedError(await this.#explainFailure(build), build.buildId, build.outcome ?? 'no outcome');
    }
    return liveAddressOf(this.#target.cloudflare);
  };

  readonly listLiveVersions = async (count: number): Promise<LiveVersions> => liveVersionsIn(await this.readState(), count, this.#target.cloudflare);

  readonly planRollback = async (reference: string): Promise<RollbackPlan> => planRollbackIn(await this.readState(), reference);

  /** Same REST call as direct mode; the production branch stays where it is and the next publish moves it on. */
  readonly rollback = async (version: RollbackVersion): Promise<WentLive> => {
    await createDeployment(this.#target.cloudflare, version.versionId, shortMessage(`${ROLLBACK_MESSAGE_PREFIX}${version.message}`));
    return liveAddressOf(this.#target.cloudflare);
  };

  async #pushTo(branch: string): Promise<void> {
    await this.#requireWorkerTag();
    const { site, github } = this.#target;
    await fastForwardBranchOnGitHub({ folder: site.folder, remote: github, branch, gitExecutable: this.#dependencies.gitExecutable });
  }

  async #finishedBuild(branch: string, commit: string): Promise<FinishedBuild> {
    const workerTag = await this.#requireWorkerTag();
    const find = async (): Promise<WorkersBuild | undefined> => (await listBranchBuilds(this.#target.cloudflare, workerTag, branch))
      .find((build) => build.commit !== undefined && isSameCommit(build.commit, commit));
    return waitForFinishedBuild({ branch, commit, find, wait: this.#dependencies.wait });
  }

  /** The Worker must exist and be connected to a repository before anything is pushed. */
  async #requireWorkerTag(): Promise<string> {
    if (this.#workerTag !== undefined) {
      return this.#workerTag;
    }
    const { cloudflare } = this.#target;
    const workerTag = await readWorkerTag(cloudflare);
    if (workerTag === undefined || (await readBuildConnection(cloudflare, workerTag)) === undefined) {
      throw new WorkersBuildsNotConnectedError(cloudflare.workerName);
    }
    this.#workerTag = workerTag;
    return workerTag;
  }

  async #explainFailure(build: WorkersBuild): Promise<ReturnType<typeof explainRemoteBuildFailure>> {
    return explainRemoteBuildFailure(await readBuildLog(this.#target.cloudflare, build.buildId));
  }

  /** The link to exactly this build (Workers Builds' preview_url), else the draft branch's Preview URL. */
  async #draftLink(build: WorkersBuild): Promise<string> {
    const previewUrl = (await readBuild(this.#target.cloudflare, build.buildId)).previewUrl;
    if (previewUrl !== undefined) {
      return previewUrl;
    }
    const suffix = (await readWorkerAddresses(this.#target.cloudflare))?.previewUrlSuffix;
    if (suffix === undefined) {
      throw new DraftLinkMissingError(build.buildId);
    }
    return `https://${previewNameOf(this.#target.github.draftBranch)}${suffix}`;
  }
}

function draftVersionOf(build: WorkersBuild, commit: string): PublishableDraft {
  const message = (build.commitMessage ?? '').split('\n')[0]?.trim() ?? '';
  return { versionId: build.buildId, shortId: build.buildId.slice(0, 8), message, commit };
}

/** A branch's Preview name as it appears in its address: lowercase letters, digits and dashes. */
function previewNameOf(branch: string): string {
  return branch.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
