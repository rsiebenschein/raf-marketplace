/**
 * fetch rejects with a TypeError when the network fails (DNS, refused, offline, untrusted certificate)
 * and with a TimeoutError/AbortError DOMException when AbortSignal.timeout fires.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) {
    return true;
  }
  return error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

/** Why a connection failed, in the terms the owner can act on. */
export type ConnectionProblem = 'offline' | 'certificate';

/**
 * Node's TLS codes for a certificate it doesn't trust. On Windows these usually mean antivirus
 * "HTTPS scanning" or a company network inspecting secure connections: Node doesn't use the
 * Windows certificate store, so their certificate isn't trusted (found in the M5 manual check).
 */
const CERTIFICATE_ERROR_CODES = new Set([
  'SELF_SIGNED_CERT_IN_CHAIN', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'CERT_UNTRUSTED', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID',
]);

export const CONNECTION_FIXES: Readonly<Record<ConnectionProblem, string>> = {
  offline: 'Check the internet connection, then run check_setup again.',
  certificate: 'Something on this computer or network checks secure connections (often an antivirus "HTTPS scanning" or "web shield" feature, or a company network). Turn that feature off for a moment, or ask whoever looks after the computer, then run check_setup again.',
};

export function connectionProblemOf(error: unknown): ConnectionProblem {
  return CERTIFICATE_ERROR_CODES.has(causeCodeOf(error) ?? '') ? 'certificate' : 'offline';
}

/** "TypeError: fetch failed (SELF_SIGNED_CERT_IN_CHAIN)": for logs, never shown to the owner. */
export function describeConnectionFailure(error: unknown): string {
  const code = causeCodeOf(error);
  const base = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return code === undefined ? base : `${base} (${code})`;
}

function causeCodeOf(error: unknown): string | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  const code = cause instanceof Error ? (cause as NodeJS.ErrnoException).code : undefined;
  return typeof code === 'string' ? code : undefined;
}
