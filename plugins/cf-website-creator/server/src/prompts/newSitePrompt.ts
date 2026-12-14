import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

const NewSiteArguments = z.object({
  request: z.string().optional().describe('What the website is for, in the owner\'s words (e.g. "my yoga studio").'),
  folder: z.string().optional().describe('Full path of the folder for the new website.'),
});

/** The steps Claude follows to create a website; also reachable as /new-site in clients that show prompts. */
export function newSiteInstructions(request: string | undefined, folder: string | undefined): string {
  const asked = request === undefined || request.trim() === '' ? 'The owner wants a new website.' : `The owner wants a new website: "${request.trim()}".`;
  const where = folder === undefined || folder.trim() === '' ? "Use the session's working folder, or ask where the website should live." : `Folder: ${folder.trim()}.`;
  return [
    `${asked} ${where}`,
    '1. Call detect_site with the folder. Continue only if it is empty or new (if it holds other files, ask before using it; never the home folder or a whole drive).',
    '2. Call start_site_interview with the folder, the request, and any answers already clear from it (known; include language when the owner writes in another language than English).',
    '3. Ask the remaining questions in plain language and in the owner\'s language, a few at a time; suggest the preset and show its menu. Placeholder text is fine.',
    '4. Pick the looks to try (themes) whose descriptions fit the mood, colors and purpose. Summarize the plan (name, website language, purpose, menu, looks to try, the name the history shows) and ask the owner to confirm.',
    '5. Call create_site with the answers, including language and, if the owner chose one, gitName/gitEmail.',
    '6. Tell the owner what was created, then work through check_setup\'s next item (setup_wizard; install-dependencies needs the internet). Never ask for access keys in the chat.',
  ].join('\n');
}

export function registerNewSitePrompt(server: McpServer): void {
  server.registerPrompt('new-site', {
    title: 'Create a new website',
    description: 'Interview the owner about a new website, then create it from the starter template.',
    argsSchema: NewSiteArguments,
  }, ({ request, folder }) => ({
    messages: [{ role: 'user' as const, content: { type: 'text' as const, text: newSiteInstructions(request, folder) } }],
  }));
}
