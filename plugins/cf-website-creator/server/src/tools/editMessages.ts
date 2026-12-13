import type { AddedImage } from '../media/addImage.js';
import type { AddedMenuSection, AddExternalLinkRequest, RemovedMenuItem } from '../site/menuOperations.js';
import type { AddedPage, EditedPage, RemovedPage } from '../site/pageOperations.js';
import type { MovedPage, RenamedPage } from '../site/pageMoves.js';
import type { ThemeChange } from '../site/siteThemes.js';

const list = (items: readonly string[]): string => items.join(', ');
const goneSections = (sections: readonly string[]): string => (sections.length > 0 ? ` The menu section ${list(sections)} had nothing left in it, so it is gone too.` : '');

export const pageMessages = {
  addedHistory: (page: AddedPage): string => `Added the page "${page.title}" (${page.path})${page.section === undefined ? '' : ` under ${page.section}`}`,
  added: (page: AddedPage): string => {
    const where = page.section === undefined ? '' : ` under ${page.section}`;
    const menu = page.inMenu ? '' : ' (not in the menu)';
    return `Added the page "${page.title}" at ${page.path}${where}${menu}${page.placeholder ? ', with starter text to replace' : ''}.`;
  },
  editedHistory: (page: EditedPage): string => `Updated the ${list(page.changed)} of "${page.title}"`,
  edited: (page: EditedPage): string => `Updated the ${list(page.changed)} of "${page.title}" (${page.path}).`,
  removedHistory: (page: RemovedPage): string => `Took down the page "${page.title}" (${page.path})`,
  removed: (page: RemovedPage): string => {
    const links = page.linkedFrom.length > 0 ? ` These pages still link to it, and those links should be fixed: ${list(page.linkedFrom)}.` : '';
    return `Took down the page "${page.title}" (${page.path})${page.wasInMenu ? ' and took it out of the menu' : ''}.${goneSections(page.removedSections)}${links}`;
  },
};

export const moveMessages = {
  movedHistory: (move: MovedPage): string => `Moved "${move.title}" ${move.section === undefined ? 'to the top level of the menu' : `under ${move.section}`}${move.redirected ? ` (${move.from} → ${move.to})` : ''}`,
  moved: (move: MovedPage): string => {
    const where = move.section === undefined ? 'to the top level of the menu' : `under ${move.section}`;
    const address = move.redirected ? ` Its address is now ${move.to}; the old one (${move.from}) still leads there.` : '';
    return `Moved "${move.title}" ${where}.${address}${goneSections(move.removedSections)}`;
  },
  renamedHistory: (rename: RenamedPage): string => `Renamed "${rename.oldTitle}" to "${rename.title}"${rename.redirected ? ` (${rename.from} → ${rename.to})` : ''}`,
  renamed: (rename: RenamedPage): string => {
    const address = rename.redirected ? ` Its address is now ${rename.to}; the old one (${rename.from}) still leads there, so printed links and QR codes keep working.` : '';
    return `Renamed "${rename.oldTitle}" to "${rename.title}" in the page and the menu.${address}`;
  },
};

export const menuMessages = {
  sectionAddedHistory: (section: AddedMenuSection): string => `Added the menu section ${section.title} (${list(section.pages.map((page) => page.title))})`,
  sectionAdded: (section: AddedMenuSection): string => `Added the menu section "${section.title}" with ${list(section.pages.map((page) => `"${page.title}" (${page.path})`))}, each with starter text to replace.`,
  linkAddedHistory: (link: AddExternalLinkRequest): string => `Added the menu link ${link.title} (${link.url})`,
  linkAdded: (link: AddExternalLinkRequest): string => `Added "${link.title}" to the menu, linking to ${link.url}${link.section === undefined ? '' : ` under ${link.section}`}.`,
  reorderedHistory: (order: readonly string[]): string => `Reordered the menu: ${list(order)}`,
  reordered: (order: readonly string[]): string => `The menu now reads: ${list(order)}.`,
  itemRemovedHistory: (item: RemovedMenuItem): string => `Took "${item.title}" out of the menu`,
  itemRemoved: (item: RemovedMenuItem): string => {
    const kept = item.pagesKept.length > 0 ? ` The page${item.pagesKept.length > 1 ? 's' : ''} ${list(item.pagesKept)} still exist${item.pagesKept.length > 1 ? '' : 's'} and can be reached by address.` : '';
    return `Took "${item.title}" out of the menu.${kept}${goneSections(item.removedSections)}`;
  },
};

export const themeMessages = {
  setHistory: (change: ThemeChange): string => `Switched the look to ${change.name}${change.changedSettings.length > 0 ? ` (adjusted ${list(change.changedSettings)})` : ''}`,
  set: (change: ThemeChange): string => {
    const added = change.addedFromLibrary ? ' It was added to the looks the draft picker offers.' : '';
    const adjusted = change.changedSettings.length > 0 ? ` Adjusted: ${list(change.changedSettings)}.` : '';
    const removed = change.removedThemes.length > 0 ? ` Removed the other looks from the picker: ${list(change.removedThemes)}.` : '';
    return `The website now uses the ${change.name} look.${added}${adjusted}${removed}`;
  },
};

export const imageMessages = {
  addedHistory: (image: AddedImage): string => `Added the picture ${image.src}`,
  added: (image: AddedImage): string => {
    const size = `${String(Math.round(image.bytes / 1024))} KB`;
    const resized = image.resized ? `It was ${String(image.originalWidth)} px wide and ${String(Math.round(image.originalBytes / (1024 * 1024)))} MB; I resized it to ${String(image.width)} px (${size}) so the page loads quickly.` : `Saved it as ${image.format.toUpperCase()} (${size}).`;
    const original = image.originalSavedTo === undefined ? ' The original stays where it was (no backup folder is set up).' : ' The original is saved in the backups.';
    const alt = image.altSuggestion === undefined ? '' : ` A starting point for its description: "${image.altSuggestion}".`;
    return `Added the picture as ${image.src}. ${resized}${original}${alt} Look at the picture and propose a short description (alt text) to the owner before putting it on a page.${image.warnings.map((warning) => ` ${warning}`).join('')}`;
  },
};
