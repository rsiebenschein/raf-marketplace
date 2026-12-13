import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { addImage } from '../media/addImage.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { imageMessages } from './editMessages.js';
import { changeSiteAndReport, SiteFolderField } from './siteChangeResults.js';
import { runToolBody } from './toolResults.js';

const AddImageInput = z.object({
  folder: SiteFolderField,
  source: z.string().min(1).describe('Full path of the picture on this computer (JPEG, PNG, WebP, AVIF, GIF, SVG, TIFF; iPhone HEIC on a Mac).'),
  page: z.string().min(1).optional().describe('The page it is for (e.g. /about): it is stored in that page\'s picture folder.'),
  name: z.string().min(1).optional().describe('A short name for the file, e.g. "author photo". Default: the original file name.'),
  tryLargeFile: z.boolean().optional().describe('Only after the owner asked to try a file over 50 MB anyway.'),
});

export function registerSiteImageTools(server: McpServer, dependencies: ServerDependencies): void {
  server.registerTool('add_image', {
    title: 'Add a picture',
    description: "Copies a picture into the website: checks it really is an image, turns it upright, removes hidden data such as GPS location, shrinks it to at most 2400 px and saves it as WebP (SVG logos are cleaned of scripts). The original goes to the backup folder, not the website. Returns src for an image block or hero, and a starting point for the alt text: look at the picture and propose a real description. Saved as a version.",
    inputSchema: AddImageInput,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  }, ({ folder, ...request }) => runToolBody(() => changeSiteAndReport(folder, {
    apply: (site) => addImage(site, request, dependencies), describe: imageMessages.addedHistory, tell: imageMessages.added,
  }, dependencies)));
}
