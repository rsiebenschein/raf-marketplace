import { describe, expect, it } from 'vitest';
import { HEALTH_CHECK_PAUSES_MS, waitUntilReachable } from '../../src/deploy/healthCheck.js';

const URL_UNDER_TEST = 'https://3f2a9c1b-sunrise-yoga.raf-test.workers.dev';

/** Answers in turn: a number is an HTTP status, 'offline' a failed connection. */
function answering(...answers: (number | 'offline')[]): { fetch: typeof fetch; calls: () => number } {
  let calls = 0;
  const fetchImpl = (): Promise<Response> => {
    const answer = answers[Math.min(calls, answers.length - 1)];
    calls += 1;
    return answer === 'offline' ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(new Response('page', { status: answer }));
  };
  return { fetch: fetchImpl, calls: () => calls };
}

describe('waitUntilReachable (G9)', () => {
  it('retries with growing pauses while a new address gets its certificate', async () => {
    const waited: number[] = [];
    const server = answering('offline', 523, 200);
    const check = await waitUntilReachable(URL_UNDER_TEST, { fetch: server.fetch, wait: (milliseconds) => Promise.resolve(void waited.push(milliseconds)) });
    expect(check).toEqual({ url: URL_UNDER_TEST, reachable: true, attempts: 3, lastAnswer: 200 });
    expect(waited).toEqual([2_000, 4_000]);
  });

  it('gives up after about two and a half minutes and reports the last answer', async () => {
    let waitedMs = 0;
    const server = answering(503);
    const check = await waitUntilReachable(URL_UNDER_TEST, { fetch: server.fetch, wait: (milliseconds) => Promise.resolve(void (waitedMs += milliseconds)) });
    expect(check).toEqual({ url: URL_UNDER_TEST, reachable: false, attempts: HEALTH_CHECK_PAUSES_MS.length, lastAnswer: 503 });
    expect(waitedMs).toBeGreaterThanOrEqual(120_000);
    expect(waitedMs).toBeLessThanOrEqual(180_000);
  });

  it('a page that answers 404 is not healthy; a programming error is not swallowed', async () => {
    expect((await waitUntilReachable(URL_UNDER_TEST, { fetch: answering(404).fetch, wait: () => Promise.resolve() }, [0])).reachable).toBe(false);
    const broken = (() => Promise.reject(new RangeError('bug'))) as typeof fetch;
    await expect(waitUntilReachable(URL_UNDER_TEST, { fetch: broken, wait: () => Promise.resolve() }, [0])).rejects.toThrow(RangeError);
  });
});
