import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { createSite } from '../create/createSite.js';
import { startSiteInterview } from '../interview/siteInterview.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { SITE_PRESETS } from '../site/presets.js';
import { readThemeLibrary } from '../site/themeLibrary.js';
import { describeCreatedSite, describeInterviewPlan } from './creationMessages.js';
import { runToolBody, successResult } from './toolResults.js';

const StartInterviewInput = z.object({
  folder: z.string().min(1).optional().describe('Full path of the folder for the new website; its spec/brief.md (if any) counts as known answers.'),
  request: z.string().min(1).optional().describe("The owner's request in their own words, e.g. \"a sample website for my yoga studio\"."),
  known: z.record(z.string(), z.string()).optional().describe('Answers already clear from the request or the chat, by question id (siteName, purpose, audience, tone, preset, …).'),
});

const MenuLink = { title: z.string().min(1), url: z.string().optional().describe('Only for a link to another website (https://…).') };
const MenuGrandchild = z.object(MenuLink);
const MenuChild = z.object({ ...MenuLink, children: z.array(MenuGrandchild).optional().describe('Not allowed: menus have two levels. Refused with an explanation.') });
const MenuItem = z.object({ ...MenuLink, children: z.array(MenuChild).optional().describe('Makes this a menu section with these pages under it.') });

const CreateSiteInput = z.object({
  folder: z.string().min(1).describe('Full path of the new website folder (empty, or created if only the last folder is missing).'),
  siteName: z.string().min(1).describe('Name of the site, person or business.'),
  siteId: z.string().min(1).optional().describe('Short id: lowercase letters, numbers and dashes. Defaults to the name; also the Cloudflare Worker name.'),
  tagline: z.string().optional(),
  purpose: z.string().min(1),
  audience: z.string().min(1),
  tone: z.string().min(1),
  preset: z.enum(SITE_PRESETS),
  menu: z.array(MenuItem).optional().describe("The owner's menu, replacing the preset's. A Home page is added first when missing."),
  hiddenPages: z.array(z.string().min(1)).optional().describe("Titles of pages that exist without a menu entry, e.g. [\"Book\"] for /book; replaces the preset's."),
  themes: z.array(z.string().min(1)).optional().describe("Theme ids to try: pick from start_site_interview's list the ones whose description fits the owner's mood, colors and purpose; default: the first themeCount."),
  themeCount: z.number().int().min(1).max(10).optional(),
  activeTheme: z.string().min(1).optional(),
  mood: z.string().optional(),
  colors: z.string().optional(),
  likedSites: z.string().optional(),
  contentNotes: z.string().optional().describe('Photos, existing text, whether placeholders are fine.'),
  contactEmail: z.string().optional(),
  showEmail: z.boolean().optional(),
  deployMode: z.enum(['direct', 'git']).optional(),
  hostingNotes: z.string().optional().describe('Cloudflare account ready? Own domain later?'),
  gitName: z.string().min(1).optional().describe('Name saved with each change, if the owner chose one (setup_wizard git-identity).'),
  gitEmail: z.string().min(1).optional().describe('Email saved with each change, if the owner chose one.'),
  adopt: z.boolean().optional().describe('Only after the owner agreed: add the website to a folder that already has other files (nothing is overwritten).'),
});

export function registerSiteCreationTools(server: McpServer, dependencies: ServerDependencies): void {
  registerStartInterviewTool(server, dependencies);
  registerCreateSiteTool(server, dependencies);
}

function registerStartInterviewTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('start_site_interview', {
    title: 'Start the new-website interview',
    description: 'Returns the questions to ask before creating a website (basics, structure, look, content, contact, hosting), minus anything already known from spec/brief.md or the request, plus the presets and themes to offer. Ask a few at a time, then call create_site.',
    inputSchema: StartInterviewInput,
    annotations: { readOnlyHint: true },
  }, (request) => runToolBody(async () => {
    const plan = await startSiteInterview(request, await readThemeLibrary(dependencies.pluginRoot));
    return successResult(describeInterviewPlan(plan), plan);
  }));
}

function registerCreateSiteTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('create_site', {
    title: 'Create the website',
    description: 'Creates a new website from the starter template with the interview answers: menu and pages with starter text, the chosen looks, spec/brief.md, history (git) with a first saved version, the settings file (secrets left blank), then runs check_setup. Refuses home folders, drive roots and folders with files (unless adopt). Call after the owner agreed to the plan.',
    inputSchema: CreateSiteInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, (request) => runToolBody(async () => {
    const site = await createSite(request, dependencies);
    return successResult(describeCreatedSite(site), site);
  }));
}
