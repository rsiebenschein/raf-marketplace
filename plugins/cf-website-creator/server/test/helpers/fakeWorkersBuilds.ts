import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { WorkerVersionRecord } from '../../src/deploy/workersApi.js';

export const FAKE_WORKER_TAG = '296c398817e14841b6c7f4f3ca86185c';

/** One build as the Builds API returns it (Builds API reference, 2026-12-13). */
export interface FakeBuild {
  build_uuid: string;
  status: 'running' | 'stopped';
  build_outcome: 'success' | 'fail' | null;
  created_on: string;
  preview_url?: string;
  build_trigger_metadata: { branch: string; commit_hash: string; commit_message: string };
}

export interface FakeWorkersBuildsOptions {
  /** The bare repository standing in for GitHub; branches moving there trigger builds. */
  githubRepository: string;
  workerName: string;
  subdomain: string;
  productionBranch?: string;
  /** Called when a production build finishes well: the fake Cloudflare adds the version and makes it live. */
  deployVersion: (message: string) => WorkerVersionRecord;
}

/**
 * A stand-in for Workers Builds: a push to any branch starts a build (preview for the draft branch,
 * production for main), which finishes after `pollsPerBuild` looks at the build list.
 */
export class FakeWorkersBuilds {
  readonly builds: FakeBuild[] = [];
  readonly buildsByVersion = new Map<string, FakeBuild>();
  connected = true;
  previewsEnabled = true;
  pollsPerBuild = 1;
  givesPreviewUrl = true;
  /** The next build fails with this log text. */
  failNextBuildWith: string | undefined;
  readonly #seenTips = new Map<string, string>();
  readonly #pollsLeft = new Map<string, number>();
  readonly #logs = new Map<string, string>();
  #clock = 0;

  constructor(readonly options: FakeWorkersBuildsOptions) {}

  /** Answers a Builds API path (after /accounts/:id), or undefined when it isn't one. */
  answer(path: string): { status: number; result: unknown } | undefined {
    this.#learnFromGitHub();
    const base = `/builds/workers/${FAKE_WORKER_TAG}`;
    const routes: Record<string, () => { status: number; result: unknown }> = {
      [base]: () => this.#connection(),
      [`${base}/builds?per_page=50`]: () => ({ status: 200, result: this.#listAndAdvance() }),
      [`${base}/previews`]: () => ({ status: 200, result: [] }),
    };
    return routes[path]?.() ?? this.#answerBuild(path);
  }

  #connection(): { status: number; result: unknown } {
    if (!this.connected) {
      return { status: 404, result: null };
    }
    const repository = { branch: this.options.productionBranch ?? 'main', provider_type: 'github', provider_account_name: 'jane', repo_name: 'jane-doe-site' };
    return { status: 200, result: { git_repository: repository, previews_enabled: this.previewsEnabled } };
  }

  #answerBuild(path: string): { status: number; result: unknown } | undefined {
    const byVersion = /^\/builds\/builds\?version_ids=(.+)$/.exec(path);
    if (byVersion !== null) {
      const ids = (byVersion[1] ?? '').split(',');
      return { status: 200, result: { builds: Object.fromEntries(ids.flatMap((id) => this.#buildEntry(id))) } };
    }
    const single = /^\/builds\/builds\/([^/?]+)(\/logs)?$/.exec(path);
    const build = this.builds.find((candidate) => candidate.build_uuid === single?.[1]);
    if (single === null || build === undefined) {
      return undefined;
    }
    const lines = (this.#logs.get(build.build_uuid) ?? 'Build finished').split('\n').map((line) => [1_797_156_000, line]);
    return { status: 200, result: single[2] === undefined ? build : { lines, truncated: false } };
  }

  #buildEntry(versionId: string): [string, FakeBuild][] {
    const build = this.buildsByVersion.get(versionId);
    return build === undefined ? [] : [[versionId, build]];
  }

  #listAndAdvance(): FakeBuild[] {
    for (const build of this.builds.filter((candidate) => candidate.status === 'running')) {
      const left = (this.#pollsLeft.get(build.build_uuid) ?? 0) - 1;
      this.#pollsLeft.set(build.build_uuid, left);
      if (left <= 0) {
        this.#finish(build);
      }
    }
    return [...this.builds].reverse();
  }

  #finish(build: FakeBuild): void {
    build.status = 'stopped';
    build.build_outcome = this.#logs.has(build.build_uuid) ? 'fail' : 'success';
    const trigger = build.build_trigger_metadata;
    if (build.build_outcome === 'success' && trigger.branch === (this.options.productionBranch ?? 'main')) {
      this.buildsByVersion.set(this.options.deployVersion('').id, build);
    } else if (build.build_outcome === 'success' && this.givesPreviewUrl) {
      build.preview_url = `https://${build.build_uuid.slice(0, 8)}-${this.options.workerName}.${this.options.subdomain}.workers.dev`;
    }
  }

  #learnFromGitHub(): void {
    if (!this.connected) {
      return;
    }
    for (const [branch, tip] of this.#branchTips()) {
      if (this.#seenTips.get(branch) !== tip) {
        this.#seenTips.set(branch, tip);
        this.#startBuild(branch, tip);
      }
    }
  }

  #startBuild(branch: string, commit: string): void {
    const build: FakeBuild = {
      build_uuid: randomUUID(), status: 'running', build_outcome: null, created_on: this.#tick(),
      build_trigger_metadata: { branch, commit_hash: commit, commit_message: this.#git(['log', '-1', '--format=%B', commit]).trim() },
    };
    if (this.failNextBuildWith !== undefined) {
      this.#logs.set(build.build_uuid, this.failNextBuildWith);
      this.failNextBuildWith = undefined;
    }
    this.#pollsLeft.set(build.build_uuid, this.pollsPerBuild);
    this.builds.push(build);
  }

  #branchTips(): [string, string][] {
    const output = this.#git(['for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads']);
    return output.split('\n').filter((line) => line !== '').map((line) => line.split(' ') as [string, string]);
  }

  #git(args: string[]): string {
    return execFileSync('git', ['--git-dir', this.options.githubRepository, ...args], { encoding: 'utf8' });
  }

  #tick(): string {
    this.#clock += 1;
    return new Date(Date.UTC(2026, 11, 13, 11, this.#clock)).toISOString();
  }
}
