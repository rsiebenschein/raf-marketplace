import { isNetworkFailure } from '../setup/networkFailure.js';

/**
 * G9: a fresh workers.dev address can fail while its certificate is issued, so the check retries
 * with growing pauses for about two and a half minutes before reporting.
 */
export const HEALTH_CHECK_PAUSES_MS: readonly number[] = [0, 2_000, 4_000, 8_000, 15_000, 30_000, 30_000, 30_000, 30_000];
const REQUEST_TIMEOUT_MS = 10_000;

export interface HealthCheck {
  url: string;
  reachable: boolean;
  attempts: number;
  /** The last HTTP status, or "no-answer" when the connection failed. */
  lastAnswer: number | 'no-answer';
}

export interface HealthCheckTools {
  fetch: typeof fetch;
  wait: (milliseconds: number) => Promise<void>;
}

/** Opens the address until it answers with a page (2xx after redirects) or the pauses run out. */
export async function waitUntilReachable(url: string, tools: HealthCheckTools, pauses: readonly number[] = HEALTH_CHECK_PAUSES_MS): Promise<HealthCheck> {
  let lastAnswer: HealthCheck['lastAnswer'] = 'no-answer';
  for (const [index, pause] of pauses.entries()) {
    if (pause > 0) {
      await tools.wait(pause);
    }
    lastAnswer = await openOnce(url, tools.fetch);
    if (typeof lastAnswer === 'number' && lastAnswer >= 200 && lastAnswer < 300) {
      return { url, reachable: true, attempts: index + 1, lastAnswer };
    }
  }
  return { url, reachable: false, attempts: pauses.length, lastAnswer };
}

async function openOnce(url: string, fetchImpl: typeof fetch): Promise<number | 'no-answer'> {
  try {
    const response = await fetchImpl(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    await response.body?.cancel();
    return response.status;
  } catch (error) {
    if (isNetworkFailure(error)) {
      return 'no-answer';
    }
    throw error;
  }
}
