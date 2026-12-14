import type { CallToolResult } from '@modelcontextprotocol/server';
import { SiteError } from '../errors/siteError.js';
import { logTechnicalDetail } from '../logging/technicalLog.js';

/** A plain-language line for the owner, plus the structured details Claude works from. */
export function successResult(message: string, details: object): CallToolResult {
  const structuredContent = JSON.parse(JSON.stringify(details)) as Record<string, unknown>;
  return {
    content: [{ type: 'text', text: message }, { type: 'text', text: JSON.stringify(structuredContent, null, 2) }],
    structuredContent,
  };
}

/** The owner sees only the plain-language message; the technical detail goes to the log. */
export function siteErrorResult(error: SiteError): CallToolResult {
  logTechnicalDetail(error);
  return {
    isError: true,
    content: [{ type: 'text', text: error.ownerMessage }],
    structuredContent: { errorCode: error.code, ...error.details },
  };
}

/** Runs a tool body; expected SiteErrors become error results, anything else propagates to the SDK. */
export async function runToolBody(body: () => Promise<CallToolResult>): Promise<CallToolResult> {
  try {
    return await body();
  } catch (error) {
    if (error instanceof SiteError) {
      return siteErrorResult(error);
    }
    throw error;
  }
}
