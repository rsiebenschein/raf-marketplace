import { existsSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  HomePageFixedError, MenuInvalidError, MenuSectionExistsError, MenuSectionNotFoundError, NothingToChangeError, PageFileInvalidError, PageNotFoundError,
} from '../../src/site/errors.js';
import { addExternalLink, addMenuSection, removeMenuItemFromMenu, reorderMenu } from '../../src/site/menuOperations.js';
import { movePage, renamePage } from '../../src/site/pageMoves.js';
import { addPage, editPageContent, removePage } from '../../src/site/pageOperations.js';
import { parsePageDocument } from '../../src/site/pageFile.js';
import { createEditingSite, readMenu, readSiteFile } from '../helpers/editingSite.js';
import { TempFolders, writeFiles } from '../helpers/tempFolders.js';

const PAGES = ['src', 'content', 'pages'];
const pageExists = (folder: string, ...file: string[]): boolean => existsSync(path.join(folder, ...PAGES, ...file));

describe('page and menu operations (08)', () => {
  const temp = new TempFolders();
  let folder: string;

  beforeEach(async () => {
    ({ folder } = await createEditingSite(temp, { github: false }));
  });
  afterEach(() => temp.removeAll());

  it('add_menu_section + add_page: a section with pages, and a page added under it at a position', async () => {
    const section = await addMenuSection(folder, { title: 'Workshops', pages: ['Spring Retreat', 'Online Classes'], position: 3 });
    expect(section.pages).toEqual([{ title: 'Spring Retreat', path: '/workshops/spring-retreat' }, { title: 'Online Classes', path: '/workshops/online-classes' }]);
    const added = await addPage(folder, { title: 'Summer Camp', section: 'workshops', position: 1, text: 'Two weeks in July.' });
    expect(added).toMatchObject({ path: '/workshops/summer-camp', section: 'Workshops', inMenu: true, placeholder: false });
    const menu = await readMenu(folder);
    expect(menu.items[2]).toMatchObject({ title: 'Workshops', type: 'section' });
    expect(menu.items[2]?.children?.map((child) => child.path)).toEqual(['/workshops/summer-camp', '/workshops/spring-retreat', '/workshops/online-classes']);
    expect(parsePageDocument('x.md', await readSiteFile(folder, ...PAGES, 'workshops', 'spring-retreat.md')).frontmatter.placeholder).toBe(true);
    expect(parsePageDocument('x.md', await readSiteFile(folder, ...PAGES, 'workshops', 'summer-camp.md')).body).toBe('Two weeks in July.\n');
    await expect(addMenuSection(folder, { title: 'workshops', pages: ['X'] })).rejects.toBeInstanceOf(MenuSectionExistsError);
  });

  it('add_page: unique addresses, hidden pages, and an old redirect from that address is dropped', async () => {
    await writeFiles(folder, { 'public/_redirects': '/book /about 301\n' });
    expect((await addPage(folder, { title: 'About' })).path).toBe('/about-2');
    const hidden = await addPage(folder, { title: 'Book', inMenu: false });
    expect(hidden).toMatchObject({ path: '/book', inMenu: false });
    expect(JSON.stringify(await readMenu(folder))).not.toContain('/book');
    expect(await readSiteFile(folder, 'public', '_redirects')).not.toContain('/book /about');
    await expect(addPage(folder, { title: 'X', section: 'Nope' })).rejects.toBeInstanceOf(MenuSectionNotFoundError);
    await expect(addPage(folder, { title: 'Bad', blocks: [{ type: 'video', provider: 'youtube', id: 'x', title: 'Talk' }] })).rejects.toBeInstanceOf(PageFileInvalidError);
    expect(pageExists(folder, 'bad.md')).toBe(false);
  });

  it('move_page: new address under the section, redirect from the old one, empty section removed', async () => {
    await addMenuSection(folder, { title: 'Workshops', pages: ['Online'] });
    const moved = await movePage(folder, { page: '/workshops/online' });
    expect(moved).toMatchObject({ from: '/workshops/online', to: '/online', redirected: true, removedSections: ['Workshops'] });
    expect(pageExists(folder, 'online.md')).toBe(true);
    expect(pageExists(folder, 'workshops', 'online.md')).toBe(false);
    expect(await readSiteFile(folder, 'public', '_redirects')).toContain('/workshops/online /online 301');
    expect((await readMenu(folder)).items.map((item) => item.title)).toEqual(['Home', 'Services', 'About', 'Gallery', 'Contact', 'Online']);
    const reordered = await movePage(folder, { page: '/online', position: 2 });
    expect(reordered.redirected).toBe(false);
    expect((await readMenu(folder)).items.map((item) => item.title)).toEqual(['Home', 'Online', 'Services', 'About', 'Gallery', 'Contact']);
    await expect(movePage(folder, { page: '/' })).rejects.toBeInstanceOf(HomePageFixedError);
  });

  it('move_page twice keeps a single hop from the first address (no redirect chains)', async () => {
    await addMenuSection(folder, { title: 'Workshops', pages: ['Retreat'] });
    await addMenuSection(folder, { title: 'Events', pages: ['Reading'] });
    await movePage(folder, { page: '/workshops/retreat', section: 'Events' });
    await movePage(folder, { page: '/events/retreat' });
    const rules = await readSiteFile(folder, 'public', '_redirects');
    expect(rules).toContain('/workshops/retreat /retreat 301');
    expect(rules).toContain('/events/retreat /retreat 301');
    expect(rules).not.toContain('/workshops/retreat /events/retreat');
  });

  it('rename_page: title in page, menu and matching hero; the address follows unless told not to', async () => {
    const renamed = await renamePage(folder, { page: '/services', title: 'Classes & Prices' });
    expect(renamed).toMatchObject({ from: '/services', to: '/classes-and-prices', oldTitle: 'Services', redirected: true });
    expect((await readMenu(folder)).items[1]).toEqual({ title: 'Classes & Prices', type: 'page', path: '/classes-and-prices' });
    expect(await readSiteFile(folder, 'public', '_redirects')).toContain('/services /classes-and-prices 301');
    const kept = await renamePage(folder, { page: '/about', title: 'Our Story', changeAddress: false });
    expect(kept).toMatchObject({ to: '/about', redirected: false });
    const home = await renamePage(folder, { page: '/', title: 'Welcome' });
    expect(home.to).toBe('/');
    expect(parsePageDocument('x.md', await readSiteFile(folder, ...PAGES, 'index.md')).frontmatter.title).toBe('Welcome');
  });

  it('reorder_menu, add_external_link and remove_menu_item keep pages and the menu rules', async () => {
    expect(await reorderMenu(folder, ['Home', 'About', 'Services', 'Gallery', 'Contact'])).toEqual(['Home', 'About', 'Services', 'Gallery', 'Contact']);
    await addExternalLink(folder, { title: 'Book a class', url: ' https://booking.example/sunrise ', position: 2 });
    expect((await readMenu(folder)).items[1]).toEqual({ title: 'Book a class', type: 'external', url: 'https://booking.example/sunrise' });
    await expect(addExternalLink(folder, { title: 'Bad', url: 'http://insecure.example' })).rejects.toBeInstanceOf(MenuInvalidError);
    const removed = await removeMenuItemFromMenu(folder, 'gallery');
    expect(removed).toMatchObject({ title: 'Gallery', type: 'page', pagesKept: ['/gallery'] });
    expect(pageExists(folder, 'gallery.md')).toBe(true);
  });

  it('remove_page: deletes the file and menu links, reports pages still linking to it; the home page stays', async () => {
    const removed = await removePage(folder, '/services');
    expect(removed).toMatchObject({ path: '/services', title: 'Services', wasInMenu: true, linkedFrom: ['/'] });
    expect(pageExists(folder, 'services.md')).toBe(false);
    expect(JSON.stringify(await readMenu(folder))).not.toContain('/services');
    await expect(removePage(folder, '/')).rejects.toBeInstanceOf(HomePageFixedError);
    await expect(removePage(folder, '/nope')).rejects.toBeInstanceOf(PageNotFoundError);
  });

  it('edit_page_content: new text clears the starter mark; blocks are checked against the allow-list', async () => {
    const edited = await editPageContent(folder, { page: 'about/', text: '## Our story\n\nIt began in 2019.', addBlocks: [{ type: 'quote', text: 'Best class in town', author: 'Sam' }] });
    expect(edited).toEqual({ path: '/about', title: 'About', changed: ['blocks', 'text'] });
    const page = parsePageDocument('x.md', await readSiteFile(folder, ...PAGES, 'about.md'));
    expect(page.frontmatter.placeholder).toBeUndefined();
    expect(page.frontmatter.blocks).toEqual([{ type: 'image', src: '/images/placeholder-2.svg', alt: 'Placeholder picture', align: 'wide' }, { type: 'quote', text: 'Best class in town', author: 'Sam' }]);
    await editPageContent(folder, { page: '/contact', appendText: 'We answer within a day.' });
    const contact = await readSiteFile(folder, ...PAGES, 'contact.md');
    expect(contact).toContain('We answer within a day.');
    expect(contact).not.toContain('_This is starter text');
    await expect(editPageContent(folder, { page: '/about', blocks: [{ type: 'map', query: 'Leeds' }] })).rejects.toBeInstanceOf(PageFileInvalidError);
    await expect(editPageContent(folder, { page: '/about', text: 'Hi <iframe src="https://evil.example">' })).rejects.toBeInstanceOf(PageFileInvalidError);
    await expect(editPageContent(folder, { page: '/about' })).rejects.toBeInstanceOf(NothingToChangeError);
  });
});
