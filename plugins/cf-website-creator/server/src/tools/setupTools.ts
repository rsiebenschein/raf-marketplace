import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { runSetupChecks } from '../setup/checkSetup.js';
import { SETUP_GUIDE_IDS } from '../setup/guideIds.js';
import { readSetupGuide } from '../setup/setupGuides.js';
import { WIZARD_STEPS } from '../setup/setupItems.js';
import { runSetupWizard } from '../setup/setupWizard.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { describeSetupReport, describeWizardOutcome } from './setupMessages.js';
import { runToolBody, successResult } from './toolResults.js';

const FOLDER_DESCRIPTION = 'Full path of the website folder (as detect_site returned it). Leave out to use siteId, or the only website on this computer.';
const SITE_ID_DESCRIPTION = 'The website id from list_sites, when there is no folder.';

const CheckSetupInput = z.object({
  folder: z.string().min(1).optional().describe(FOLDER_DESCRIPTION),
  siteId: z.string().min(1).optional().describe(SITE_ID_DESCRIPTION),
});

const GetSetupGuideInput = z.object({
  id: z.enum(SETUP_GUIDE_IDS).describe('The guide id a setup check returned, e.g. git-windows. Load only the guide for the failing check.'),
});

const SetupWizardInput = CheckSetupInput.extend({
  step: z.enum(WIZARD_STEPS).default('next').describe('next = report what to do next. detect-tools / verify-cloudflare / verify-github = check those. create-env / open-env = open the settings file in the text editor. git-identity = set the name/email shown in the history of this website only. install-dependencies = run npm ci in the website folder. enable-preview-urls = turn on draft links in wrangler.jsonc. register-subdomain = register the workers.dev name. create-worker = git mode: create the Worker on Cloudflare (a "being prepared" page) so it can be connected to GitHub. verify-workers-builds = check the Worker builds from GitHub.'),
  gitName: z.string().min(1).optional().describe("git-identity only: the name to show in the history (and on GitHub), e.g. when the owner asks to change it. Default: the site's name; never the computer's git settings."),
  gitEmail: z.string().min(1).optional().describe('git-identity only: the email to show in the history, if the owner chose one. Default: a private placeholder address.'),
  subdomain: z.string().min(1).optional().describe('register-subdomain only: the workers.dev name the owner chose.'),
});

export function registerSetupTools(server: McpServer, dependencies: ServerDependencies): void {
  registerCheckSetupTool(server, dependencies);
  registerGetSetupGuideTool(server, dependencies);
  registerSetupWizardTool(server, dependencies);
}

function registerCheckSetupTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('check_setup', {
    title: 'Check the website setup',
    description: 'Runs every setup check (Node, Git, settings file, website history, building tools, draft links, Cloudflare token/account/workers.dev, GitHub token/repo/push, backup folder) and returns a checklist. Each failing item has a plain-language fix, whether the owner must act, and a guide id: load only that guide (website-setup skill or get_setup_guide). Never shows secret values.',
    inputSchema: CheckSetupInput,
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, ({ folder, siteId }) => runToolBody(async () => {
    const report = await runSetupChecks({ folder, siteId }, dependencies);
    return successResult(describeSetupReport(report), report);
  }));
}

function registerGetSetupGuideTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('get_setup_guide', {
    title: 'Get a setup guide',
    description: "Returns one step-by-step setup guide by id (the same text as the website-setup skill's guides). Use the guide id a failing setup check returned; for clients where the skill isn't loaded.",
    inputSchema: GetSetupGuideInput,
    annotations: { readOnlyHint: true },
  }, ({ id }) => runToolBody(async () => {
    const guide = await readSetupGuide(dependencies.pluginRoot, id);
    return { content: [{ type: 'text', text: guide.text }], structuredContent: { id: guide.id } };
  }));
}

function registerSetupWizardTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('setup_wizard', {
    title: 'Guided setup',
    description: 'Walks through setup one step at a time and re-runs every check after each step. Start with step "next". Never takes access keys: the owner pastes them into the settings file the wizard opens. Refuses input that looks like a token.',
    inputSchema: SetupWizardInput,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  }, (request) => runToolBody(async () => {
    const outcome = await runSetupWizard(request, dependencies);
    return successResult(describeWizardOutcome(outcome), outcome);
  }));
}
