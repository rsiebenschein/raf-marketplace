import { z } from 'zod';
import { describeErrors, sendCloudflare, type CloudflareReply, type CloudflareRequest } from '../setup/cloudflareApi.js';
import { CloudflareUnexpectedResponseError } from '../setup/errors.js';
import type { CloudflareTarget } from './deploySettings.js';
import { CloudflareAccessDeniedError, DeploymentRejectedError } from './errors.js';

const WORKER_NOT_FOUND_CODE = 10007;
const AUTH_ERROR_CODES = new Set([10000, 9106, 9109]);
const AUTH_STATUSES = new Set([401, 403]);
/** Selects the subdomain API's current meaning of previews_enabled, as wrangler 4.173 does. */
const SCRIPT_API_DATE_HEADER = { 'Cloudflare-Workers-Script-Api-Date': '2025-08-01' };

const VersionSchema = z.object({
  id: z.string(),
  number: z.number(),
  metadata: z.object({ created_on: z.string(), source: z.string().optional(), has_preview: z.boolean().optional() }),
  annotations: z.record(z.string(), z.string()).optional(),
});
const DeploymentSchema = z.object({
  id: z.string(),
  created_on: z.string(),
  source: z.string().optional(),
  author_email: z.string().optional(),
  annotations: z.record(z.string(), z.string()).optional(),
  versions: z.array(z.object({ version_id: z.string(), percentage: z.number() })),
});
const WorkerSubdomainSchema = z.object({
  enabled: z.boolean().optional(),
  previews_enabled: z.boolean().optional(),
  url: z.string().optional(),
  preview_url_suffix: z.string().optional(),
});

export type WorkerVersionRecord = z.infer<typeof VersionSchema>;
export type DeploymentRecord = z.infer<typeof DeploymentSchema>;

/** Where the Worker answers: its workers.dev address and the suffix of every draft link. */
export interface WorkerAddresses {
  workersDevEnabled: boolean;
  previewsEnabled: boolean;
  liveUrl?: string;
  /** "-<worker>.<subdomain>.workers.dev": a draft link is https://<first 8 of the version id><suffix>. */
  previewUrlSuffix?: string;
}

const workerPath = (target: CloudflareTarget): string => `/accounts/${target.accountId}/workers/scripts/${target.workerName}`;

/** Undefined when the Worker doesn't exist yet (a site that was never uploaded). */
export async function readWorkerAddresses(target: CloudflareTarget): Promise<WorkerAddresses | undefined> {
  const reply = await callWorkers(target, { method: 'GET', apiPath: `/accounts/${target.accountId}/workers/workers/${target.workerName}` }, { allowMissingWorker: true });
  if (reply === undefined) {
    return undefined;
  }
  const subdomain = z.object({ subdomain: WorkerSubdomainSchema }).safeParse(reply.result).data?.subdomain ?? {};
  return {
    workersDevEnabled: subdomain.enabled ?? false,
    previewsEnabled: subdomain.previews_enabled ?? false,
    ...(subdomain.url === undefined ? {} : { liveUrl: subdomain.url }),
    ...(subdomain.preview_url_suffix === undefined ? {} : { previewUrlSuffix: subdomain.preview_url_suffix }),
  };
}

/** The Worker's tag, an id that never changes: the Builds API addresses Workers by it. Undefined when the Worker doesn't exist. */
export async function readWorkerTag(target: CloudflareTarget): Promise<string | undefined> {
  const reply = await callWorkers(target, { method: 'GET', apiPath: `/accounts/${target.accountId}/workers/scripts` }, { allowMissingWorker: false });
  const scripts = reply === undefined ? [] : parseResult(reply, z.array(z.object({ id: z.string(), tag: z.string().optional() })), 'scripts');
  return scripts.find((script) => script.id === target.workerName)?.tag;
}

/** Turns on draft links for the Worker, keeping its workers.dev address as it is (what wrangler deploy does for preview_urls: true). */
export async function enableDraftLinks(target: CloudflareTarget, workersDevEnabled: boolean): Promise<void> {
  const body = { enabled: workersDevEnabled, previews_enabled: true };
  await callWorkers(target, { method: 'POST', apiPath: `${workerPath(target)}/subdomain`, body, headers: SCRIPT_API_DATE_HEADER }, { allowMissingWorker: false });
}

/** The versions Cloudflare can still deploy (its newest 100), newest first; empty when the Worker doesn't exist. */
export async function listDeployableVersions(target: CloudflareTarget): Promise<WorkerVersionRecord[]> {
  const reply = await callWorkers(target, { method: 'GET', apiPath: `${workerPath(target)}/versions?deployable=true` }, { allowMissingWorker: true });
  const items = reply === undefined ? [] : parseResult(reply, z.object({ items: z.array(VersionSchema) }), 'versions').items;
  return items.sort((left, right) => right.number - left.number);
}

/** What was live when, newest first (Cloudflare's latest 100 deployments); empty when the Worker doesn't exist. */
export async function listDeployments(target: CloudflareTarget): Promise<DeploymentRecord[]> {
  const reply = await callWorkers(target, { method: 'GET', apiPath: `${workerPath(target)}/deployments?per_page=100` }, { allowMissingWorker: true });
  const deployments = reply === undefined ? [] : parseResult(reply, z.object({ deployments: z.array(DeploymentSchema) }), 'deployments').deployments;
  return deployments.sort((left, right) => right.created_on.localeCompare(left.created_on));
}

/** Sends all traffic to one version: publish and rollback are the same operation to Cloudflare (03). */
export async function createDeployment(target: CloudflareTarget, versionId: string, message: string): Promise<string> {
  const body = { strategy: 'percentage', versions: [{ version_id: versionId, percentage: 100 }], annotations: { 'workers/message': message } };
  const reply = await sendCloudflare(target.client, { method: 'POST', apiPath: `${workerPath(target)}/deployments`, body });
  if (!reply.success) {
    throw isAuthFailure(reply) ? new CloudflareAccessDeniedError('a deployment', describeErrors(reply)) : new DeploymentRejectedError(versionId, describeErrors(reply));
  }
  return parseResult(reply, z.object({ id: z.string() }), 'deployment').id;
}

async function callWorkers(target: CloudflareTarget, request: CloudflareRequest, options: { allowMissingWorker: boolean }): Promise<CloudflareReply | undefined> {
  const reply = await sendCloudflare(target.client, request);
  if (reply.success) {
    return reply;
  }
  if (options.allowMissingWorker && reply.errors.some((error) => error.code === WORKER_NOT_FOUND_CODE)) {
    return undefined;
  }
  throw isAuthFailure(reply) ? new CloudflareAccessDeniedError(request.apiPath, describeErrors(reply)) : new CloudflareUnexpectedResponseError(request.apiPath, describeErrors(reply));
}

function isAuthFailure(reply: CloudflareReply): boolean {
  return AUTH_STATUSES.has(reply.httpStatus) || reply.errors.some((error) => AUTH_ERROR_CODES.has(error.code));
}

function parseResult<T>(reply: CloudflareReply, schema: z.ZodType<T>, what: string): T {
  const parsed = schema.safeParse(reply.result);
  if (!parsed.success) {
    throw new CloudflareUnexpectedResponseError(what, `result does not have the expected shape: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`);
  }
  return parsed.data;
}
