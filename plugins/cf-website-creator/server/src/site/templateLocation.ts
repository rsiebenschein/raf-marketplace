import path from 'node:path';

/** Inside the plugin folder, next to skills/ (resolved from the plugin root like the guides, D41). */
export const STARTER_TEMPLATE_FOLDER = path.join('templates', 'astro-starter');

export function starterTemplatePath(pluginRoot: string): string {
  return path.join(pluginRoot, STARTER_TEMPLATE_FOLDER);
}
