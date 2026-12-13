/** A value that can go into page front matter. */
export type FrontmatterValue = string | number | boolean | FrontmatterValue[] | { [key: string]: FrontmatterValue | undefined };

/**
 * Renders a Markdown file with YAML front matter. Strings are double-quoted JSON strings, which
 * YAML reads as the same text, so no title or quote can break the file.
 */
export function renderMarkdownPage(data: Record<string, FrontmatterValue | undefined>, body: string): string {
  return `---\n${yamlMapping(data, '').join('\n')}\n---\n\n${body.trim()}\n`;
}

function yamlMapping(mapping: Record<string, FrontmatterValue | undefined>, indent: string): string[] {
  return Object.entries(mapping)
    .filter((entry): entry is [string, FrontmatterValue] => entry[1] !== undefined && (entry[1] as unknown) !== null)
    .flatMap(([key, value]) => yamlEntry(`${indent}${key}:`, value, indent));
}

function yamlEntry(prefix: string, value: FrontmatterValue, indent: string): string[] {
  if (Array.isArray(value)) {
    return value.length === 0 ? [`${prefix} []`] : [prefix, ...value.flatMap((element) => yamlListItem(element, `${indent}  `))];
  }
  if (typeof value === 'object') {
    return [prefix, ...yamlMapping(value, `${indent}  `)];
  }
  return [`${prefix} ${yamlScalar(value)}`];
}

function yamlListItem(element: FrontmatterValue, indent: string): string[] {
  if (Array.isArray(element) || typeof element !== 'object') {
    return yamlEntry(`${indent}-`, element, indent);
  }
  const [first, ...rest] = yamlMapping(element, `${indent}  `);
  return first === undefined ? [`${indent}- {}`] : [`${indent}- ${first.trimStart()}`, ...rest];
}

function yamlScalar(value: string | number | boolean): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}
