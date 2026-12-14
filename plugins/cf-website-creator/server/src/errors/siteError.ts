/**
 * Base class for every error the server expects and explains.
 * `ownerMessage` is plain language for the site owner; `technicalDetail` goes to logs only.
 * Neither may ever contain a secret value.
 */
export abstract class SiteError extends Error {
  abstract readonly code: string;
  readonly ownerMessage: string;
  /** Structured facts Claude needs to fix the problem (never a secret); returned beside the error code. */
  readonly details: object = {};

  constructor(ownerMessage: string, technicalDetail: string, options?: ErrorOptions) {
    super(technicalDetail, options);
    this.name = new.target.name;
    this.ownerMessage = ownerMessage;
  }

  get technicalDetail(): string {
    return this.message;
  }
}

/** Node's fs and child_process errors carry a string `code` such as ENOENT. */
export function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === code;
}
