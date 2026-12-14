import { z } from 'zod';
import { describeErrors, sendCloudflare, type CloudflareReply } from '../setup/cloudflareApi.js';
import { CloudflareUnexpectedResponseError } from '../setup/errors.js';
import type { CloudflareTarget } from './deploySettings.js';
import { BuildsAccessDeniedError } from './errors.js';

/**
 * Workers Builds REST API (git mode, D65). Shapes from Cloudflare's Builds API reference (2026-12-13):
 * builds are addressed by the Worker's tag, not its name, and need a user token with Workers CI Read.
 */
const NOT_FOUND_CODE = 12000;
const AUTH_ERROR_CODES = new Set([10000, 9106, 9109, 12004, 12005]);
const AUTH_STATUSES = new Set([401, 403]);
const VERSION_IDS_PER_REQUEST = 20;
const MAX_LOG_PAGES = 10;

const BuildSchema = z.object({
  build_uuid: z.string(),
  status: z.string().optional(),
  build_outcome: z.string().nullish(),
  created_on: z.string().optional(),
  preview_url: z.string().nullish(),
  build_trigger_metadata: z.object({ branch: z.string().optional(), commit_hash: z.string().optional(), commit_message: z.string().optional() }).optional(),
});
const ConnectionSchema = z.object({
  git_repository: z.object({ branch: z.string().optional(), provider_type: z.string().optional(), provider_account_name: z.string().optional(), repo_name: z.string().optional() }).optional(),
  previews_enabled: z.boolean().optional(),
});
const LogPageSchema = z.object({ lines: z.array(z.array(z.unknown())).optional(), cursor: z.string().optional(), truncated: z.boolean().optional() });

/** One Workers Builds run: status queued → initializing → running → stopped, then an outcome. */
export interface WorkersBuild {
  buildId: string;
  status: string;
  /** success, fail, skipped, cancelled or terminated; undefined until the build stopped. */
  outcome?: string;
  createdOn: string;
  branch?: string;
  commit?: string;
  commitMessage?: string;
  /** Only from readBuild, once the build made one: the link to exactly what this build deployed. */
  previewUrl?: string;
}

/** How the Worker is connected to GitHub in Workers Builds. */
export interface BuildConnection {
  provider?: string;
  /** owner/name as GitHub shows it. */
  repo?: string;
  productionBranch?: string;
  previewsEnabled: boolean;
}

/** Undefined when the Worker isn't connected to a repository yet. */
export async function readBuildConnection(target: CloudflareTarget, workerTag: string): Promise<BuildConnection | undefined> {
  const reply = await callBuildsIfFound(target, `/builds/workers/${workerTag}`);
  if (reply === undefined) {
    return undefined;
  }
  const { git_repository: repository, previews_enabled: previewsEnabled } = parseResult(reply, ConnectionSchema, 'build configuration');
  const repo = repository?.provider_account_name !== undefined && repository.repo_name !== undefined ? `${repository.provider_account_name}/${repository.repo_name}` : undefined;
  return { provider: repository?.provider_type, repo, productionBranch: repository?.branch, previewsEnabled: previewsEnabled ?? false };
}

/** The Worker's recent builds of one branch, newest first: production builds and that branch's Preview builds. */
export async function listBranchBuilds(target: CloudflareTarget, workerTag: string, branch: string): Promise<WorkersBuild[]> {
  const [workerBuilds, previewBuilds] = await Promise.all([listBuilds(target, `/builds/workers/${workerTag}/builds?per_page=50`), listPreviewBuilds(target, workerTag, branch)]);
  const byId = new Map([...workerBuilds, ...previewBuilds].map((build) => [build.buildId, build]));
  return [...byId.values()].filter((build) => build.branch === branch).sort((left, right) => Date.parse(right.createdOn) - Date.parse(left.createdOn));
}

export async function readBuild(target: CloudflareTarget, buildId: string): Promise<WorkersBuild> {
  const reply = await callBuilds(target, `/builds/builds/${buildId}`);
  return toWorkersBuild(parseResult(reply, BuildSchema, 'build'));
}

/** The build's log as text (the error is usually near the end), at most a few pages. */
export async function readBuildLog(target: CloudflareTarget, buildId: string): Promise<string> {
  const lines: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LOG_PAGES; page += 1) {
    const query = cursor === undefined ? '' : `?cursor=${encodeURIComponent(cursor)}`;
    const reply = await callBuilds(target, `/builds/builds/${buildId}/logs${query}`);
    const result = parseResult(reply, LogPageSchema, 'build log');
    lines.push(...(result.lines ?? []).map(logLineText));
    cursor = result.cursor;
    if (result.truncated !== true || cursor === undefined || (result.lines ?? []).length === 0) {
      break;
    }
  }
  return lines.join('\n');
}

/** Which build made each version (git mode): the commit behind versions Workers Builds uploaded. */
export async function buildsForVersions(target: CloudflareTarget, versionIds: readonly string[]): Promise<Map<string, WorkersBuild>> {
  const found = new Map<string, WorkersBuild>();
  for (let start = 0; start < versionIds.length; start += VERSION_IDS_PER_REQUEST) {
    const ids = versionIds.slice(start, start + VERSION_IDS_PER_REQUEST).join(',');
    const reply = await callBuildsIfFound(target, `/builds/builds?version_ids=${ids}`);
    const builds = reply === undefined ? {} : parseResult(reply, z.object({ builds: z.record(z.string(), BuildSchema) }), 'builds by version').builds;
    for (const [versionId, build] of Object.entries(builds)) {
      found.set(versionId, toWorkersBuild(build));
    }
  }
  return found;
}

async function listPreviewBuilds(target: CloudflareTarget, workerTag: string, branch: string): Promise<WorkersBuild[]> {
  const reply = await callBuildsIfFound(target, `/builds/workers/${workerTag}/previews`);
  const previews = reply === undefined ? [] : parseResult(reply, z.array(z.object({ preview_id: z.string(), branch: z.string().optional() })), 'previews');
  const preview = previews.find((candidate) => candidate.branch === branch);
  return preview === undefined ? [] : listBuilds(target, `/builds/workers/${workerTag}/previews/${preview.preview_id}/builds`);
}

async function listBuilds(target: CloudflareTarget, apiPath: string): Promise<WorkersBuild[]> {
  const reply = await callBuildsIfFound(target, apiPath);
  return reply === undefined ? [] : parseResult(reply, z.array(BuildSchema), 'builds').map(toWorkersBuild);
}

function toWorkersBuild(record: z.infer<typeof BuildSchema>): WorkersBuild {
  const trigger = record.build_trigger_metadata ?? {};
  const build: WorkersBuild = { buildId: record.build_uuid, status: record.status ?? 'queued', createdOn: record.created_on ?? '' };
  return {
    ...build,
    ...(record.build_outcome ? { outcome: record.build_outcome } : {}),
    ...(trigger.branch === undefined ? {} : { branch: trigger.branch }),
    ...(trigger.commit_hash === undefined ? {} : { commit: trigger.commit_hash.toLowerCase() }),
    ...(trigger.commit_message === undefined ? {} : { commitMessage: trigger.commit_message }),
    ...(record.preview_url ? { previewUrl: record.preview_url } : {}),
  };
}

/** A log line is [timestamp, text] (the timestamp a number); the text is the last string in it. */
function logLineText(line: readonly unknown[]): string {
  const text = line.findLast((part) => typeof part === 'string');
  return typeof text === 'string' ? text : line.map(String).join(' ');
}

async function callBuilds(target: CloudflareTarget, path: string): Promise<CloudflareReply> {
  const reply = await callBuildsIfFound(target, path);
  if (reply === undefined) {
    throw new CloudflareUnexpectedResponseError(path, 'not found');
  }
  return reply;
}

/** Undefined for "not found" (a Worker not connected yet, no build for those versions). */
async function callBuildsIfFound(target: CloudflareTarget, path: string): Promise<CloudflareReply | undefined> {
  const apiPath = `/accounts/${target.accountId}${path}`;
  const reply = await sendCloudflare(target.client, { method: 'GET', apiPath });
  if (reply.success) {
    return reply;
  }
  if (AUTH_STATUSES.has(reply.httpStatus) || reply.errors.some((error) => AUTH_ERROR_CODES.has(error.code))) {
    throw new BuildsAccessDeniedError(describeErrors(reply));
  }
  if (reply.httpStatus === 404 || reply.errors.some((error) => error.code === NOT_FOUND_CODE)) {
    return undefined;
  }
  throw new CloudflareUnexpectedResponseError(apiPath, describeErrors(reply));
}

function parseResult<T>(reply: CloudflareReply, schema: z.ZodType<T>, what: string): T {
  const parsed = schema.safeParse(reply.result);
  if (!parsed.success) {
    throw new CloudflareUnexpectedResponseError(what, `result does not have the expected shape: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`);
  }
  return parsed.data;
}
