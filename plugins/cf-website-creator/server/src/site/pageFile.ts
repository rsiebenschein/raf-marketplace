import { parse as parseYaml, YAMLParseError } from 'yaml';
import { PageFileInvalidError } from './errors.js';
import { renderMarkdownPage, type FrontmatterValue } from './frontmatter.js';
import { pageProblems, type PageFrontmatter } from './pageSchema.js';

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** A page split into its settings (front matter) and its Markdown text. */
export interface PageDocument {
  frontmatter: PageFrontmatter & Record<string, unknown>;
  body: string;
}

/** Reads a page; a file without valid front matter or breaking the page rules is refused. */
export function parsePageDocument(relativePath: string, text: string): PageDocument {
  const match = FRONTMATTER.exec(text);
  if (match === null) {
    throw new PageFileInvalidError(relativePath, ['it has no settings block between --- lines at the top']);
  }
  const frontmatter = parseFrontmatterYaml(relativePath, match[1] ?? '');
  const body = text.slice(match[0].length).replace(/^\s*\n/, '');
  assertValidPage(relativePath, frontmatter, body);
  return { frontmatter: frontmatter as PageDocument['frontmatter'], body };
}

function parseFrontmatterYaml(relativePath: string, yamlText: string): unknown {
  try {
    return parseYaml(yamlText);
  } catch (error) {
    if (error instanceof YAMLParseError) {
      throw new PageFileInvalidError(relativePath, [`its settings block can't be read (${error.message.split('\n')[0] ?? ''})`]);
    }
    throw error;
  }
}

export function assertValidPage(relativePath: string, frontmatter: unknown, body: string): void {
  const problems = pageProblems(frontmatter, body);
  if (problems.length > 0) {
    throw new PageFileInvalidError(relativePath, problems);
  }
}

/** Checks the page rules, then renders it (front matter strings JSON-quoted, D46). */
export function renderPageDocument(relativePath: string, page: PageDocument): string {
  assertValidPage(relativePath, page.frontmatter, page.body);
  return renderMarkdownPage(page.frontmatter as Record<string, FrontmatterValue | undefined>, page.body);
}
