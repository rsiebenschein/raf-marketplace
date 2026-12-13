import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { ServerDependencies } from '../serverDependencies.js';
import { addExternalLink, addMenuSection, removeMenuItemFromMenu, reorderMenu } from '../site/menuOperations.js';
import { movePage, renamePage } from '../site/pageMoves.js';
import { addPage, editPageContent, removePage } from '../site/pageOperations.js';
import { BLOCK_TYPES } from '../site/pageSchema.js';
import { menuMessages, moveMessages, pageMessages } from './editMessages.js';
import { assertConfirmed, changeSiteAndReport, ConfirmField, SiteFolderField } from './siteChangeResults.js';
import { runToolBody } from './toolResults.js';

const PageField = z.string().min(1).describe('The page address, e.g. /about or /workshops/spring-retreat (/ is the home page).');
const SectionField = z.string().min(1).optional().describe('Title of a menu section (a menu item with pages under it). Leave out for the top level of the menu.');
const PositionField = z.number().int().min(1).optional().describe('Place in that level of the menu, counting from 1. Default: last.');
const BLOCKS_HELP = 'Blocks appear after the text, in order. Allowed: image {src, alt, caption?, align: left|right|center|wide}; gallery {heading?, images: [{src, alt, caption?}]}; buttons {buttons: [{label, url, style?: primary|secondary}]}; quote {text, author?, source?}; video {provider: youtube|vimeo, id, title}; map {query, title}; events {heading?, events: [{title, date: YYYY-MM-DD, time?, place?, url?, description?}]}; cards {heading?, columns?: 2|3, cards: [{title, text?, image?, imageAlt?, url?, linkLabel?}]}; contact {heading?, text?}. Pictures: the src add_image returned. Links start with /, https://, mailto: or tel:. No raw HTML, scripts or iframes in the text.';
const ButtonInput = z.object({ label: z.string().min(1), url: z.string().min(1), style: z.enum(['primary', 'secondary']).optional() });
const HeroInput = z.object({ heading: z.string().min(1), text: z.string().optional(), image: z.string().optional(), imageAlt: z.string().optional(), buttons: z.array(ButtonInput).optional() })
  .describe('The banner at the top of the page.');
const BlocksInput = z.array(z.looseObject({ type: z.enum(BLOCK_TYPES) })).describe(BLOCKS_HELP);
const PageContentFields = {
  description: z.string().optional().describe('One sentence for search engines and link previews.'),
  text: z.string().optional().describe('The page text in Markdown (headings ##, lists, **bold**, links). Replaces the current text.'),
  hero: HeroInput.optional(),
  blocks: BlocksInput.optional(),
};

const AddPageInput = z.object({
  folder: SiteFolderField, title: z.string().min(1), section: SectionField, position: PositionField, ...PageContentFields,
  inMenu: z.boolean().optional().describe('false for a page reachable only by its address (e.g. /book for a QR code). Default true.'),
  menuTitle: z.string().min(1).optional().describe('A shorter title for the menu, if different.'),
});
const AddMenuSectionInput = z.object({ folder: SiteFolderField, title: z.string().min(1), pages: z.array(z.string().min(1)).min(1).describe('Titles of the pages to create under it (at least one).'), position: PositionField });
const MovePageInput = z.object({ folder: SiteFolderField, page: PageField, section: SectionField, position: PositionField });
const RenamePageInput = z.object({
  folder: SiteFolderField, page: PageField, title: z.string().min(1).describe('The new title.'), menuTitle: z.string().min(1).optional(),
  changeAddress: z.boolean().optional().describe('Default true: the address follows the new title, and the old address keeps working (redirect). false keeps the address.'),
});
const ReorderMenuInput = z.object({ folder: SiteFolderField, order: z.array(z.string().min(1)).min(1).describe('Every item title of that level, in the new order.'), section: SectionField });
const AddExternalLinkInput = z.object({ folder: SiteFolderField, title: z.string().min(1), url: z.string().min(1).describe('The full web address, starting with https://.'), section: SectionField, position: PositionField });
const RemovePageInput = z.object({ folder: SiteFolderField, page: PageField, confirm: ConfirmField });
const RemoveMenuItemInput = z.object({ folder: SiteFolderField, title: z.string().min(1).describe('The menu item title.'), section: SectionField, confirm: ConfirmField });
const EditPageContentInput = z.object({
  folder: SiteFolderField, page: PageField, ...PageContentFields,
  appendText: z.string().optional().describe('Markdown to add at the end of the current text.'),
  addBlocks: BlocksInput.optional().describe(`Blocks to add after the existing ones. ${BLOCKS_HELP}`),
  removeHero: z.boolean().optional(),
});

const CHANGE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false } as const;
const REMOVAL = { readOnlyHint: false, destructiveHint: true, idempotentHint: false } as const;

export function registerSiteNavigationTools(server: McpServer, dependencies: ServerDependencies): void {
  registerAddPageTool(server, dependencies);
  registerAddMenuSectionTool(server, dependencies);
  registerMovePageTool(server, dependencies);
  registerRenamePageTool(server, dependencies);
  registerReorderMenuTool(server, dependencies);
  registerAddExternalLinkTool(server, dependencies);
  registerRemovePageTool(server, dependencies);
  registerRemoveMenuItemTool(server, dependencies);
  registerEditPageContentTool(server, dependencies);
}

function registerAddPageTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('add_page', {
    title: 'Add a page',
    description: 'Adds a page with its address made from the title, under a menu section or at the top level, and links it from the menu (unless inMenu is false). Without text it gets starter text. Saved as a version.',
    inputSchema: AddPageInput, annotations: CHANGE,
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => addPage(site.folder, request), describe: pageMessages.addedHistory, tell: pageMessages.added,
  }, dependencies)));
}

function registerAddMenuSectionTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('add_menu_section', {
    title: 'Add a menu section',
    description: 'Adds a menu item with pages under it (menus have two levels). Creates its pages with starter text; edit them with edit_page_content. Saved as a version.',
    inputSchema: AddMenuSectionInput, annotations: CHANGE,
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => addMenuSection(site.folder, request), describe: menuMessages.sectionAddedHistory, tell: menuMessages.sectionAdded,
  }, dependencies)));
}

function registerMovePageTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('move_page', {
    title: 'Move a page',
    description: "Moves a page to another menu section or to the top level (and position). Its address moves with it, and the old address keeps working (redirect). A section left empty is removed. The home page can't move. Saved as a version.",
    inputSchema: MovePageInput, annotations: CHANGE,
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => movePage(site.folder, request), describe: moveMessages.movedHistory, tell: moveMessages.moved,
  }, dependencies)));
}

function registerRenamePageTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('rename_page', {
    title: 'Rename a page',
    description: 'Changes a page title in the page and the menu. By default the address follows the title and the old address keeps working (redirect), so printed links and QR codes never break. Saved as a version.',
    inputSchema: RenamePageInput, annotations: CHANGE,
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => renamePage(site.folder, request), describe: moveMessages.renamedHistory, tell: moveMessages.renamed,
  }, dependencies)));
}

function registerReorderMenuTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('reorder_menu', {
    title: 'Reorder the menu',
    description: 'Puts the items of one menu level (the top level, or one section) in a new order. List every item title of that level once. Saved as a version.',
    inputSchema: ReorderMenuInput, annotations: CHANGE,
  }, ({ folder, order, section }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: async (site) => ({ order: await reorderMenu(site.folder, order, section) }),
    describe: ({ order: newOrder }) => menuMessages.reorderedHistory(newOrder), tell: ({ order: newOrder }) => menuMessages.reordered(newOrder),
  }, dependencies)));
}

function registerAddExternalLinkTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('add_external_link', {
    title: 'Add a menu link to another website',
    description: "Adds a menu item that links to another website (a shop, a publisher, a podcast). The address must start with https://. Saved as a version.",
    inputSchema: AddExternalLinkInput, annotations: CHANGE,
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => addExternalLink(site.folder, request), describe: menuMessages.linkAddedHistory, tell: menuMessages.linkAdded,
  }, dependencies)));
}

function registerRemovePageTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('remove_page', {
    title: 'Take down a page',
    description: "Deletes a page and its menu links, after the owner confirmed (confirm: true). It stays in the history (restore_version). Reports other pages that still link to it. The home page can't be removed.",
    inputSchema: RemovePageInput, annotations: REMOVAL,
  }, ({ folder, page, confirm }) => runToolBody(() => {
    assertConfirmed(confirm, `Taking down the page ${page}`);
    return changeSiteAndReport(folder, { apply: (site) => removePage(site.folder, page), describe: pageMessages.removedHistory, tell: pageMessages.removed }, dependencies);
  }));
}

function registerRemoveMenuItemTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('remove_menu_item', {
    title: 'Take an item out of the menu',
    description: 'Removes a menu item (a page link, an external link, or a whole section) after the owner confirmed (confirm: true). Pages are kept and stay reachable by their address; use remove_page to delete a page.',
    inputSchema: RemoveMenuItemInput, annotations: REMOVAL,
  }, ({ folder, title, section, confirm }) => runToolBody(() => {
    assertConfirmed(confirm, `Taking "${title}" out of the menu`);
    return changeSiteAndReport(folder, { apply: (site) => removeMenuItemFromMenu(site.folder, title, section), describe: menuMessages.itemRemovedHistory, tell: menuMessages.itemRemoved }, dependencies);
  }));
}

function registerEditPageContentTool(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('edit_page_content', {
    title: 'Change what a page says',
    description: 'Changes a page: replace or add to its text, its description, the banner (hero) or the blocks. Replacing the text also clears the starter-text mark. Checked against the page rules before saving; saved as a version. Use rename_page for the title.',
    inputSchema: EditPageContentInput, annotations: CHANGE,
  }, ({ folder, ...edit }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => editPageContent(site.folder, edit), describe: pageMessages.editedHistory, tell: pageMessages.edited,
  }, dependencies)));
}
