import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer } from '../src/server.js';
import { createEditingSite, type EditingSiteFixture } from './helpers/editingSite.js';
import { expectNoSecretIn } from './helpers/fakeEnv.js';
import { TempFolders } from './helpers/tempFolders.js';

interface ToolResult {
  isError?: boolean;
  content: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
}

describe('backup tools over MCP (M7)', () => {
  const temp = new TempFolders();
  let client: Client;
  let fixture: EditingSiteFixture;

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fixture = await createEditingSite(temp);
    client = new Client({ name: 'backup-contract-test', version: '0.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await createServer(fixture.dependencies).connect(serverTransport);
    await client.connect(clientTransport);
  });

  afterEach(async () => {
    await client.close();
    await temp.removeAll();
    vi.restoreAllMocks();
  });

  async function callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    const result = await client.callTool({ name, arguments: { folder: fixture.folder, ...args } }) as ToolResult;
    expectNoSecretIn(JSON.stringify(result));
    return result;
  }

  const text = (result: ToolResult): string => result.content[0]?.text ?? '';

  it('backup_now saves outside changes first, then a zip of that version', async () => {
    await writeFile(path.join(fixture.folder, 'src', 'styles', 'extra.css'), 'h1 { color: teal; }\n', 'utf8');

    const result = await callTool('backup_now');

    expect(result.isError).toBeUndefined();
    expect(text(result)).toMatch(/^Changes made outside Claude were saved as their own version first\. Saved a copy of the website \("Saved changes made outside Claude", version [0-9a-f]{7,}\) in the backup folder: .+_manual_[0-9a-f]{8}_saved-changes-made-outside-claude\.zip\.$/);
    expect(result.structuredContent).toMatchObject({ savedOutsideChanges: true, alreadyThere: false });
  });

  it('list_backups lists copies newest first and says why each was made', async () => {
    expect(text(await callTool('list_backups'))).toMatch(/^No backup copies yet in .+snapshots\. One is made when something goes live/);
    await callTool('add_page', { title: 'Timetable', text: 'Mondays.' });
    await callTool('backup_now');

    const list = await callTool('list_backups');

    expect(text(list)).toMatch(/^Backup copies in .+snapshots, newest first:\n- \d{4}-\d{2}-\d{2} \d{2}:\d{2}, (saved on request|daily copy): version [0-9a-f]{8} \(.+\.zip\)\n- .+(daily copy|saved on request)/);
    expect(list.structuredContent).toMatchObject({ total: 2, keepDays: 90 });
  });

  it('without a backup folder: a plain error that points to the setup guide', async () => {
    const envPath = path.join(fixture.dependencies.locations.configHome, 'sites', 'sunrise-yoga.env');
    await writeFile(envPath, (await readFile(envPath, 'utf8')).replace(/^BACKUP_DIR=.*$/m, 'BACKUP_DIR='), 'utf8');

    const result = await callTool('backup_now');

    expect(result.isError).toBe(true);
    expect(result.structuredContent).toEqual({ errorCode: 'BACKUP_FOLDER_NOT_SET', guide: 'backup-folder', wizardStep: 'open-env' });
    expect(text(result)).toMatch(/^No backup folder is set up yet/);
  });
});
