const HIDDEN = '[hidden]';

/**
 * Holds a secret so it can't leak by accident: printing, logging, string
 * interpolation and JSON all show "[hidden]". Only `reveal()` returns the value,
 * and only code that hands it to Cloudflare, GitHub or git should call it.
 */
export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return HIDDEN;
  }

  toJSON(): string {
    return HIDDEN;
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `Secret(${HIDDEN})`;
  }
}
