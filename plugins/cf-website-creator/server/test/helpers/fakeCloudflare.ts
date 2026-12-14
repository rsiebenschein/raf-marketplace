import { existsSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { DeploymentRecord, WorkerVersionRecord } from '../../src/deploy/workersApi.js';
import { FAKE_CLOUDFLARE_TOKEN } from './fakeEnv.js';
import type { RecordedRequest } from './fakeFetch.js';
import { FAKE_WORKER_TAG, type FakeWorkersBuilds } from './fakeWorkersBuilds.js';

/** One run of the fake wrangler, as it records itself. */
export interface WranglerRunRecord {
  command: string;
  args: string[];
  cwd: string;
  workerName: string;
  versionId: string;
  message?: string;
  tag?: string;
  token?: string;
  accountId?: string;
  builtSite: boolean;
  placeholderPage?: string;
}

export interface FakeCloudflareOptions {
  workerName?: string;
  subdomain?: string;
  workerExists?: boolean;
}

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status });
const ok = (result: unknown): Response => json(200, { success: true, errors: [], messages: [], result });
const failure = (status: number, code: number, message: string): Response => json(status, { success: false, errors: [{ code, message }], messages: [], result: null });

/**
 * A stateful stand-in for the Cloudflare Workers API and the workers.dev addresses. It learns about
 * uploads from the fake wrangler's record file, like the real API learns from real wrangler.
 */
export class FakeCloudflare {
  readonly requests: RecordedRequest[] = [];
  readonly versions: WorkerVersionRecord[] = [];
  readonly deployments: DeploymentRecord[] = [];
  readonly workerName: string;
  readonly subdomain: string;
  workerExists: boolean;
  previewsEnabled = true;
  /** Git mode: Workers Builds behind the Builds API. Without it the Builds API refuses, like for a direct-mode token. */
  workersBuilds: FakeWorkersBuilds | undefined;
  /** How many health checks fail like a missing certificate before the address answers. */
  unreachableAnswers = 0;
  #recordsSeen = 0;
  #clock = 0;

  constructor(readonly recordFile: string, options: FakeCloudflareOptions = {}) {
    this.workerName = options.workerName ?? 'sunrise-yoga';
    this.subdomain = options.subdomain ?? 'raf-test';
    this.workerExists = options.workerExists ?? true;
  }

  readonly fetch = ((input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = input instanceof Request ? input.url : input.toString();
    const request: RecordedRequest = { method: init?.method ?? 'GET', url, headers: Object.fromEntries(new Headers(init?.headers).entries()), ...(typeof init?.body === 'string' ? { body: init.body } : {}) };
    this.requests.push(request);
    this.#learnFromWrangler();
    return url.includes('.workers.dev') ? this.#openAddress() : Promise.resolve(this.#answerApi(request));
  }) as typeof fetch;

  /** Adds an uploaded version, optionally made live, as if done before the test (by Claude, wrangler or the dashboard). */
  addVersion(message: string, options: { tag?: string; liveBy?: 'api' | 'dash' | 'wrangler'; deploymentMessage?: string } = {}): WorkerVersionRecord {
    const version = this.#newVersion(randomUUID(), message, options.tag);
    if (options.liveBy !== undefined) {
      this.#newDeployment(version.id, options.liveBy, options.deploymentMessage ?? 'Deployed');
    }
    return version;
  }

  /** "Promote version" in the dashboard: a rollback when the version was live before (M5 manual check). */
  promoteInDashboard(versionId: string): void {
    this.#newDeployment(versionId, 'dash', 'Promote version to 100%');
  }

  liveVersionId(): string | undefined {
    return [...this.deployments].sort((left, right) => right.created_on.localeCompare(left.created_on))[0]?.versions[0]?.version_id;
  }

  wranglerRuns(): WranglerRunRecord[] {
    if (!existsSync(this.recordFile)) {
      return [];
    }
    return readFileSync(this.recordFile, 'utf8').split('\n').filter((line) => line !== '').map((line) => JSON.parse(line) as WranglerRunRecord);
  }

  #learnFromWrangler(): void {
    const runs = this.wranglerRuns();
    for (const run of runs.slice(this.#recordsSeen)) {
      this.#newVersion(run.versionId, run.message ?? '', run.tag);
      if (run.command === 'deploy') {
        this.workerExists = true;
        this.#newDeployment(run.versionId, 'wrangler', run.message ?? '');
      }
    }
    this.#recordsSeen = runs.length;
  }

  #openAddress(): Promise<Response> {
    if (this.unreachableAnswers > 0) {
      this.unreachableAnswers -= 1;
      return Promise.reject(new TypeError('fetch failed'));
    }
    return Promise.resolve(new Response('<html>ok</html>', { status: 200 }));
  }

  #answerApi(request: RecordedRequest): Response {
    if (request.headers.authorization !== `Bearer ${FAKE_CLOUDFLARE_TOKEN}`) {
      return failure(403, 10000, 'Authentication error');
    }
    const accountPath = `${new URL(request.url).pathname.replace(/^.*\/accounts\/[^/]+/, '')}${new URL(request.url).search}`;
    if (accountPath.startsWith('/builds/')) {
      return this.#answerBuilds(accountPath);
    }
    const route = `${request.method} ${accountPath.replace(/^\/workers/, '')}`;
    if (route === 'GET /scripts') {
      return ok(this.workerExists ? [{ id: this.workerName, tag: FAKE_WORKER_TAG }] : []);
    }
    if (!this.workerExists && !route.endsWith('/subdomain')) {
      return failure(404, 10007, 'This Worker does not exist on your account.');
    }
    return this.#answerWorkerRoute(route, request.body);
  }

  #answerBuilds(path: string): Response {
    if (this.workersBuilds === undefined) {
      return failure(403, 10000, 'Authentication error');
    }
    const answer = this.workersBuilds.answer(path);
    if (answer === undefined) {
      throw new Error(`Unexpected Builds API request in test: ${path}`);
    }
    return answer.status === 404 ? failure(404, 12000, 'not found') : ok(answer.result);
  }

  #answerWorkerRoute(route: string, body: string | undefined): Response {
    const worker = `/scripts/${this.workerName}`;
    const routes: Record<string, () => Response> = {
      [`GET /workers/${this.workerName}`]: () => ok({ subdomain: this.#subdomainResult() }),
      [`POST ${worker}/subdomain`]: () => this.#setPreviews(body),
      // Like the real API (2026-12-13), this endpoint answers "errors": null on success.
      [`GET ${worker}/versions?deployable=true`]: () => json(200, { success: true, errors: null, messages: [], result: { items: [...this.versions].reverse() } }),
      [`GET ${worker}/deployments?per_page=100`]: () => ok({ deployments: [...this.deployments].reverse() }),
      [`POST ${worker}/deployments`]: () => this.#deploy(body),
    };
    const answer = routes[route];
    if (answer === undefined) {
      throw new Error(`Unexpected Cloudflare request in test: ${route}`);
    }
    return answer();
  }

  #subdomainResult(): object {
    const host = `${this.workerName}.${this.subdomain}.workers.dev`;
    return { enabled: true, previews_enabled: this.previewsEnabled, url: `https://${host}`, preview_url_suffix: `-${host}` };
  }

  #setPreviews(body: string | undefined): Response {
    this.previewsEnabled = (JSON.parse(body ?? '{}') as { previews_enabled?: boolean }).previews_enabled === true;
    return ok(this.#subdomainResult());
  }

  #deploy(body: string | undefined): Response {
    const request = JSON.parse(body ?? '{}') as { versions: { version_id: string }[]; annotations?: Record<string, string> };
    const versionId = request.versions[0]?.version_id ?? '';
    if (!this.versions.some((version) => version.id === versionId)) {
      return failure(400, 10200, 'version not found');
    }
    return ok({ id: this.#newDeployment(versionId, 'api', request.annotations?.['workers/message'] ?? '').id });
  }

  #newVersion(id: string, message: string, tag: string | undefined): WorkerVersionRecord {
    const annotations: Record<string, string> = { 'workers/message': message, 'workers/triggered_by': 'version_upload', ...(tag === undefined ? {} : { 'workers/tag': tag }) };
    const version: WorkerVersionRecord = { id, number: this.versions.length + 1, metadata: { created_on: this.#tick(), source: 'wrangler', has_preview: true }, annotations };
    this.versions.push(version);
    return version;
  }

  #newDeployment(versionId: string, source: string, message: string): DeploymentRecord {
    const deployment: DeploymentRecord = { id: randomUUID(), created_on: this.#tick(), source, annotations: { 'workers/message': message, 'workers/triggered_by': 'deployment' }, versions: [{ version_id: versionId, percentage: 100 }] };
    this.deployments.push(deployment);
    return deployment;
  }

  #tick(): string {
    this.#clock += 1;
    return new Date(Date.UTC(2026, 11, 13, 10, this.#clock)).toISOString();
  }
}
