import { z } from 'zod';
import type { Secret } from '../config/secret.js';
import { CloudflareUnexpectedResponseError, CloudflareUnreachableError, SubdomainRejectedError } from './errors.js';
import { isNetworkFailure } from './networkFailure.js';

const REQUEST_TIMEOUT_MS = 15_000;
const SERVER_ERROR_STATUS = 500;
const NOT_FOUND_STATUS = 404;

const CloudflareEnvelopeSchema = z.object({
  success: z.boolean(),
  /** Some endpoints (versions?deployable=true) answer "errors": null on success. */
  /** The Builds API documents an error's code as optional. */
  errors: z.array(z.object({ code: z.number().default(0), message: z.string() })).nullish().transform((errors) => errors ?? []),
  result: z.unknown(),
});

export interface CloudflareClient {
  fetch: typeof fetch;
  baseUrl: string;
  token: Secret;
}

export interface CloudflareReply {
  httpStatus: number;
  success: boolean;
  errors: { code: number; message: string }[];
  result: unknown;
}

export interface CloudflareRequest {
  method: 'GET' | 'PUT' | 'POST';
  apiPath: string;
  body?: object;
  /** Extra headers for this call only, e.g. an API date that selects newer behaviour. */
  headers?: Readonly<Record<string, string>>;
}

/** One Cloudflare API call. Network failures, 5xx and non-JSON answers become typed errors. */
export async function requestCloudflare(client: CloudflareClient, method: 'GET' | 'PUT', apiPath: string, body?: object): Promise<CloudflareReply> {
  return sendCloudflare(client, { method, apiPath, body });
}

export async function sendCloudflare(client: CloudflareClient, request: CloudflareRequest): Promise<CloudflareReply> {
  const { apiPath } = request;
  const response = await sendCloudflareRequest(client, request);
  if (response.status >= SERVER_ERROR_STATUS) {
    throw new CloudflareUnexpectedResponseError(apiPath, `HTTP ${String(response.status)}`);
  }
  const envelope = CloudflareEnvelopeSchema.safeParse(await readJsonOrUndefined(response));
  if (!envelope.success) {
    throw new CloudflareUnexpectedResponseError(apiPath, `HTTP ${String(response.status)} without the usual JSON envelope`);
  }
  return { httpStatus: response.status, ...envelope.data };
}

async function sendCloudflareRequest(client: CloudflareClient, request: CloudflareRequest): Promise<Response> {
  const headers = { 'Authorization': `Bearer ${client.token.reveal()}`, 'Content-Type': 'application/json', ...request.headers };
  try {
    const init = { method: request.method, headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) };
    return await client.fetch(`${client.baseUrl}${request.apiPath}`, request.body === undefined ? init : { ...init, body: JSON.stringify(request.body) });
  } catch (error) {
    if (isNetworkFailure(error)) {
      throw new CloudflareUnreachableError(request.apiPath, error);
    }
    throw error;
  }
}

async function readJsonOrUndefined(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

export type TokenVerification =
  | { outcome: 'valid'; kind: 'user' | 'account' }
  | { outcome: 'inactive'; kind: 'user' | 'account'; tokenStatus: string }
  | { outcome: 'rejected' };

/**
 * User tokens verify at /user/tokens/verify, account tokens (cfat_) at /accounts/:id/tokens/verify.
 * Each endpoint rejects the other kind with "Invalid API Token", so only both rejecting means a bad token.
 */
export async function verifyCloudflareToken(client: CloudflareClient, accountId: string | undefined): Promise<TokenVerification> {
  const user = await requestCloudflare(client, 'GET', '/user/tokens/verify');
  if (user.success) {
    return verificationFrom(user, 'user');
  }
  if (accountId === undefined) {
    return { outcome: 'rejected' };
  }
  const account = await requestCloudflare(client, 'GET', `/accounts/${accountId}/tokens/verify`);
  return account.success ? verificationFrom(account, 'account') : { outcome: 'rejected' };
}

function verificationFrom(reply: CloudflareReply, kind: 'user' | 'account'): TokenVerification {
  const tokenStatus = z.object({ status: z.string() }).safeParse(reply.result).data?.status ?? 'unknown';
  return tokenStatus === 'active' ? { outcome: 'valid', kind } : { outcome: 'inactive', kind, tokenStatus };
}

export type AccountAccess = 'ok' | 'missing-workers-permission' | 'account-not-reachable';

/** Listing Workers proves the token reaches this account with Workers Scripts permission. */
export async function checkWorkersAccountAccess(client: CloudflareClient, accountId: string): Promise<AccountAccess> {
  const scripts = await requestCloudflare(client, 'GET', `/accounts/${accountId}/workers/scripts`);
  if (scripts.success) {
    return 'ok';
  }
  const account = await requestCloudflare(client, 'GET', `/accounts/${accountId}`);
  return account.success ? 'missing-workers-permission' : 'account-not-reachable';
}

/** The account's workers.dev subdomain, or undefined when none is registered yet. */
export async function readWorkersSubdomain(client: CloudflareClient, accountId: string): Promise<string | undefined> {
  const apiPath = `/accounts/${accountId}/workers/subdomain`;
  const reply = await requestCloudflare(client, 'GET', apiPath);
  if (reply.success) {
    return subdomainOf(reply.result);
  }
  if (reply.httpStatus === NOT_FOUND_STATUS) {
    return undefined;
  }
  throw new CloudflareUnexpectedResponseError(apiPath, describeErrors(reply));
}

export async function registerWorkersSubdomain(client: CloudflareClient, accountId: string, subdomain: string): Promise<string> {
  const reply = await requestCloudflare(client, 'PUT', `/accounts/${accountId}/workers/subdomain`, { subdomain });
  if (!reply.success) {
    throw new SubdomainRejectedError(subdomain, reply.errors);
  }
  return subdomainOf(reply.result) ?? subdomain;
}

function subdomainOf(result: unknown): string | undefined {
  const subdomain = z.object({ subdomain: z.string() }).safeParse(result).data?.subdomain;
  return subdomain === '' ? undefined : subdomain;
}

export function describeErrors(reply: CloudflareReply): string {
  const errors = reply.errors.map((error) => `${String(error.code)} ${error.message}`).join('; ');
  return `HTTP ${String(reply.httpStatus)}: ${errors || 'no error details'}`;
}
