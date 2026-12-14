import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { requireEditableSite, saveSiteChange, type EditableSite, type SavedChange } from '../history/siteChange.js';
import { ConfirmationRequiredError } from '../sandbox/errors.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { successResult } from './toolResults.js';

export const SiteFolderField = z.string().min(1).describe('Full path of the website folder, as detect_site returned it.');
export const ConfirmField = z.boolean().optional().describe("true only after the owner clearly said yes to exactly this in the conversation. Without it nothing is changed.");

/** A tool's change: what it does to the site, the line for the history, and what to tell the owner. */
export interface ReportedChange<T extends object> {
  apply: (site: EditableSite) => Promise<T>;
  describe: (result: T) => string;
  tell: (result: T) => string;
}

/** Runs the change through the history pipeline (snapshot, apply, CHANGELOG, summary, commit, backup) and reports it. */
export async function changeSiteAndReport<T extends object>(folder: string, change: ReportedChange<T>, dependencies: ServerDependencies): Promise<CallToolResult> {
  const site = await requireEditableSite(folder);
  const { result, saved } = await saveSiteChange(site, { apply: () => change.apply(site), describe: change.describe }, dependencies);
  return successResult(`${change.tell(result)} ${describeSavedChange(saved)}`, { ...result, saved });
}

export function describeSavedChange(saved: SavedChange): string {
  const notes = [
    saved.sync === 'fast-forwarded' ? 'First brought in the newer version from GitHub.' : '',
    saved.savedOutsideChanges ? 'Changes made outside Claude were saved as their own version first.' : '',
    saved.backup.message,
    saved.snapshot.status === 'failed' ? saved.snapshot.message : '',
    'Nothing is live yet: the owner sees it in the next draft.',
  ];
  return notes.filter((note) => note !== '').join(' ');
}

export function assertConfirmed(confirm: boolean | undefined, action: string): void {
  if (confirm !== true) {
    throw new ConfirmationRequiredError(action);
  }
}
