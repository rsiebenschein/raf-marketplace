import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { requireEditableSite } from '../history/siteChange.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { listThemes, setTheme, type ThemeOverview } from '../site/siteThemes.js';
import { themeMessages } from './editMessages.js';
import { changeSiteAndReport, SiteFolderField } from './siteChangeResults.js';
import { runToolBody, successResult } from './toolResults.js';

const ListThemesInput = z.object({ folder: SiteFolderField });
const SetThemeInput = z.object({
  folder: SiteFolderField,
  theme: z.string().min(1).describe('Theme id from list_themes (one of the site\'s looks, or one from the library to add).'),
  layout: z.object({
    header: z.enum(['centered', 'left', 'banner']).optional(),
    hero: z.enum(['split', 'full', 'cover']).optional(),
    footer: z.enum(['simple', 'columns']).optional(),
  }).optional().describe('Layout overrides, e.g. "Garden but with the Classic header" → header: centered.'),
  tokens: z.record(z.string(), z.string()).optional().describe('Design token overrides by name (bg, surface, ink, muted, primary, primary-ink, accent, line, font-heading, font-body, radius, shadow, heading-weight), e.g. primary: "#2f5a43" for a darker green.'),
  pruneOthers: z.boolean().optional().describe('true once the owner made a final choice: the draft picker then offers only this look.'),
});

export function registerSiteThemeTools(server: McpServer, dependencies: ServerDependencies): void {
  registerListThemesTool(server, dependencies);
  registerSetThemeTool(server, dependencies);
}

function registerListThemesTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('list_themes', {
    title: 'List the looks',
    description: "Lists the website's looks (themes) with a short description and layout, marks the active one, and lists more looks from the plugin's library that could be added.",
    inputSchema: ListThemesInput,
    annotations: { readOnlyHint: true },
  }, ({ folder }) => runToolBody(async () => {
    const site = await requireEditableSite(folder);
    const overview = await listThemes(site.folder, dependencies.pluginRoot);
    return successResult(describeThemeOverview(overview), overview);
  }));
}

function describeThemeOverview(overview: ThemeOverview): string {
  const own = overview.siteThemes.map((theme) => `${theme.name}${theme.active ? ' (active)' : ''}: ${theme.description}`);
  const more = overview.moreThemes.length > 0 ? ` More looks that can be added: ${overview.moreThemes.map((theme) => theme.name).join(', ')}.` : '';
  return `The website's looks: ${own.join(' / ')}.${more} On a draft or local preview, the Theme picker switches between them.`;
}

function registerSetThemeTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('set_theme', {
    title: 'Choose the look',
    description: 'Makes a look the active one (adding it from the library if needed), with optional layout and color/font overrides, and can remove the other looks from the draft picker once the owner decided. Saved as a version.',
    inputSchema: SetThemeInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => setTheme(site.folder, dependencies.pluginRoot, request), describe: themeMessages.setHistory, tell: themeMessages.set,
  }, dependencies)));
}
