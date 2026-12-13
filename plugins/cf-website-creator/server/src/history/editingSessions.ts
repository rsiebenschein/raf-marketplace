import path from 'node:path';

/**
 * Remembers, for this server process (one Claude session), which site folders were already
 * brought up to date from GitHub: G3 pulls once before the first change of a session.
 */
export class EditingSessions {
  readonly #synced = new Set<string>();

  isSynced(folder: string): boolean {
    return this.#synced.has(path.resolve(folder));
  }

  markSynced(folder: string): void {
    this.#synced.add(path.resolve(folder));
  }
}
