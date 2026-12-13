/**
 * fetch rejects with a TypeError when the network fails (DNS, refused, offline)
 * and with a TimeoutError/AbortError DOMException when AbortSignal.timeout fires.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) {
    return true;
  }
  return error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError');
}
