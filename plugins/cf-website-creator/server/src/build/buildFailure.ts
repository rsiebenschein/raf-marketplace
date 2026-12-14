import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import type { BuildProblem } from './errors.js';

const STACK_LINE = /^at\s/;
const SCHEMA_ERROR = /^\[InvalidContentEntryDataError\]\s+\S+\s+→\s+(.+?)\s+data does not match/;
/** Astro prints errors as [ErrorName] message; its own log lines use lowercase tags such as [build]. */
const ASTRO_ERROR = /^\[([A-Z]\w+)\]\s+(.+)$/;
const GENERIC_ERROR = /^(?:Error|SyntaxError|TypeError):\s+(.+)$/;
/** Seen in Workers Builds logs: wrangler's own errors and npm refusing to install. */
const TOOL_ERROR = /^(?:✘ \[ERROR\]|npm error(?! (?:code|errno|path|syscall|command|cwd|signal|A complete log)\b))\s+(.{12,})$/;
/** A file inside the site, as Workers Builds' checkout names it (the checkout folder differs per build). */
const SITE_FILE_IN_CHECKOUT = /(?:^|\/)((?:src|public)\/.+)$/;
/** The starter template's own build guards already speak plain language (D49): pass them through. */
const TEMPLATE_GUARDS = [
  /^The menu links to pages that don't exist/,
  /^Page ".+" contains raw HTML/,
  /^Menu .+ (needs|must|is nested)/,
  /^src\/data\/\S+(:| needs)/,
];
const UNKNOWN_PROBLEM = "the build stopped with an error I don't recognise yet; the technical details are in the log.";

/** Turns a failed build's output into one problem Claude can fix, and the site file it points at. */
export function explainBuildFailure(output: string, siteFolder: string): BuildProblem {
  return explainWith(output, (location) => siteRelativeFile(location, siteFolder));
}

/** The same for a Workers Builds log (git mode): files are named from the build's checkout. */
export function explainRemoteBuildFailure(output: string): BuildProblem {
  return explainWith(output, (location) => SITE_FILE_IN_CHECKOUT.exec(location.replace(/\\/g, '/'))?.[1]);
}

function explainWith(output: string, toSiteFile: (location: string) => string | undefined): BuildProblem {
  const lines = meaningfulLines(output);
  const problem = schemaProblem(lines) ?? templateGuardProblem(lines) ?? namedErrorProblem(lines) ?? UNKNOWN_PROBLEM;
  const location = reportedLocation(lines);
  const file = location === undefined ? undefined : toSiteFile(location);
  return file === undefined || file.split('/').includes('node_modules') ? { problem } : { problem, file };
}

function meaningfulLines(output: string): string[] {
  return stripVTControlCharacters(output).split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '' && !STACK_LINE.test(line));
}

function schemaProblem(lines: readonly string[]): string | undefined {
  const index = lines.findIndex((line) => SCHEMA_ERROR.test(line));
  if (index === -1) {
    return undefined;
  }
  const page = SCHEMA_ERROR.exec(lines[index] ?? '')?.[1] ?? 'a page';
  const detail = lines.slice(index + 1, index + 3).map((line) => line.replace(/\*\*/g, '').replace(/^>\s*/, '')).join(' ');
  return `The page "${page}" has settings at the top of its file (front matter) that don't fit the allowed blocks: ${detail}`;
}

function templateGuardProblem(lines: readonly string[]): string | undefined {
  return lines.find((line) => TEMPLATE_GUARDS.some((guard) => guard.test(line)));
}

function namedErrorProblem(lines: readonly string[]): string | undefined {
  for (const line of lines) {
    const match = ASTRO_ERROR.exec(line) ?? GENERIC_ERROR.exec(line) ?? TOOL_ERROR.exec(line);
    const message = match?.[2] ?? match?.[1];
    if (message !== undefined) {
      return message;
    }
  }
  return undefined;
}

/** Astro prints "Location:" and the file on the next line. */
function reportedLocation(lines: readonly string[]): string | undefined {
  const index = lines.indexOf('Location:');
  return index === -1 ? undefined : lines[index + 1]?.replace(/:\d+:\d+$/, '');
}

/** Only files inside the site count. */
function siteRelativeFile(location: string, siteFolder: string): string | undefined {
  const relative = path.relative(siteFolder, location);
  const insideSite = relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
  return insideSite ? relative.split(path.sep).join('/') : undefined;
}
