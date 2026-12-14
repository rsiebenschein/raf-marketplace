/** One canned answer: matched by method and a URL substring or pattern. */
export interface FakeRoute {
  method?: string;
  url: string | RegExp;
  status: number;
  body?: unknown;
}

export interface RecordedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

export type FakeFetch = typeof fetch & { requests: RecordedRequest[] };

/** A fetch that answers only from the given routes and records every request; anything else fails the test. */
export function fakeFetch(routes: readonly FakeRoute[]): FakeFetch {
  const requests: RecordedRequest[] = [];
  const fetchImpl = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = recordRequest(input, init);
    requests.push(request);
    const route = routes.find((candidate) => (candidate.method ?? 'GET') === request.method && matchesUrl(candidate.url, request.url));
    if (route === undefined) {
      return Promise.reject(new Error(`Unexpected request in test: ${request.method} ${request.url}`));
    }
    return Promise.resolve(new Response(route.body === undefined ? null : JSON.stringify(route.body), { status: route.status }));
  };
  const fake: FakeFetch = Object.assign(fetchImpl, { requests });
  return fake;
}

function recordRequest(input: string | URL | Request, init: RequestInit | undefined): RecordedRequest {
  const url = input instanceof Request ? input.url : input.toString();
  const headers = Object.fromEntries(new Headers(init?.headers).entries());
  const body = typeof init?.body === 'string' ? init.body : undefined;
  return { method: init?.method ?? 'GET', url, headers, ...(body === undefined ? {} : { body }) };
}

function matchesUrl(pattern: string | RegExp, url: string): boolean {
  return typeof pattern === 'string' ? url.includes(pattern) : pattern.test(url);
}

/** A fetch whose every request fails like a dropped network connection. */
export function offlineFetch(): typeof fetch {
  return () => Promise.reject(new TypeError('fetch failed'));
}

/** What Node's fetch throws behind antivirus HTTPS scanning or a company proxy it doesn't trust. */
export function untrustedCertificateFetch(): typeof fetch {
  const cause = Object.assign(new Error('self-signed certificate in certificate chain'), { code: 'SELF_SIGNED_CERT_IN_CHAIN' });
  return () => Promise.reject(new TypeError('fetch failed', { cause }));
}

/** Cloudflare's JSON envelope. */
export function cloudflareBody(result: unknown, errors: { code: number; message: string }[] = []): object {
  return { success: errors.length === 0, errors, messages: [], result };
}
