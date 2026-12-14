import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { listSiteBackups, takeSnapshot, type SavedSnapshot, type SiteBackups } from '../backup/siteSnapshots.js';
import type { NamedSnapshot, SnapshotKind } from '../backup/snapshotNames.js';
import { requireEditableSite, snapshotOutsideChanges } from '../history/siteChange.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { SiteFolderField } from './siteChangeResults.js';
import { runToolBody, successResult } from './toolResults.js';

const DEFAULT_BACKUP_LIST_COUNT = 20;
const FolderInput = z.object({ folder: SiteFolderField });
const ListBackupsInput = z.object({
  folder: SiteFolderField,
  count: z.number().int().min(1).max(500).optional().describe(`How many copies to list, newest first (default ${String(DEFAULT_BACKUP_LIST_COUNT)}).`),
});

const KIND_WORDS: Record<SnapshotKind, string> = {
  published: 'when it went live',
  daily: 'daily copy',
  manual: 'saved on request',
};

export function registerSiteBackupTools(server: McpServer, dependencies: ServerDependencies): void {
  registerBackupNowTool(server, dependencies);
  registerListBackupsTool(server, dependencies);
}

function registerBackupNowTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('backup_now', {
    title: 'Save a backup copy now',
    description: "Saves a zip of the website's latest saved version in the backup folder (BACKUP_DIR, usually synced to Google Drive). Changes made outside Claude are saved as a version first. Copies are also made automatically when something goes live and once a day after changes; this one is kept forever.",
    inputSchema: FolderInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, ({ folder }) => runToolBody(async () => {
    const site = await requireEditableSite(folder);
    const savedOutsideChanges = await snapshotOutsideChanges(site.folder, dependencies.gitExecutable);
    const snapshot = await takeSnapshot({ folder: site.folder, siteId: site.manifest.siteId }, 'manual', dependencies);
    return successResult(describeBackupNow(snapshot, savedOutsideChanges), { ...snapshot, savedOutsideChanges });
  }));
}

function describeBackupNow(snapshot: SavedSnapshot, savedOutsideChanges: boolean): string {
  return [
    savedOutsideChanges ? 'Changes made outside Claude were saved as their own version first.' : '',
    `Saved a copy of the website ("${snapshot.description}", version ${snapshot.version}) in the backup folder: ${snapshot.file}.`,
    snapshot.alreadyThere ? 'That exact copy was already there, so nothing new was written.' : '',
    describeRemovedCopies(snapshot),
  ].filter((line) => line !== '').join(' ');
}

function describeRemovedCopies(snapshot: SavedSnapshot): string {
  const count = snapshot.removedOld.length;
  return count === 0 ? '' : `Removed ${String(count)} daily ${count === 1 ? 'copy' : 'copies'} older than ${String(snapshot.keepDays)} days (copies of live versions and copies saved on request are always kept).`;
}

function registerListBackupsTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('list_backups', {
    title: 'List backup copies',
    description: 'Lists the zip copies of the website in the backup folder, newest first: when, why (went live, daily, on request) and which saved version each holds. To go back to a version, use restore_version with that version id; a zip is for when this computer is lost.',
    inputSchema: ListBackupsInput,
    annotations: { readOnlyHint: true },
  }, ({ folder, count }) => runToolBody(async () => {
    const site = await requireEditableSite(folder);
    const backups = await listSiteBackups(site.manifest.siteId, dependencies);
    const shown = backups.snapshots.slice(0, count ?? DEFAULT_BACKUP_LIST_COUNT);
    return successResult(describeBackupList(backups, shown), { folder: backups.folder, keepDays: backups.keepDays, total: backups.snapshots.length, snapshots: shown });
  }));
}

function describeBackupList(backups: SiteBackups, shown: readonly NamedSnapshot[]): string {
  if (shown.length === 0) {
    return `No backup copies yet in ${backups.folder}. One is made when something goes live, once a day after changes, or with backup_now.`;
  }
  const lines = shown.map((snapshot) => `- ${snapshot.day} ${snapshot.time.slice(0, 2)}:${snapshot.time.slice(2, 4)}, ${KIND_WORDS[snapshot.kind]}: version ${snapshot.commit} (${snapshot.fileName})`);
  const more = backups.snapshots.length > shown.length ? `\n(${String(backups.snapshots.length - shown.length)} older copies not shown.)` : '';
  return `Backup copies in ${backups.folder}, newest first:\n${lines.join('\n')}${more}`;
}
