import { existsSync } from 'node:fs';
import path from 'node:path';
import type { EditableSite } from '../history/siteChange.js';
import type { ServerDependencies } from '../serverDependencies.js';
import { checkSiteDependencies } from '../setup/siteFileChecks.js';
import { runProgram } from '../system/runProgram.js';
import { readBuildSettings } from './buildSettings.js';
import { explainBuildFailure } from './buildFailure.js';
import { BuildFailedError, BuildOutputMissingError, BuildTimedOutError, BuildToolsMissingError } from './errors.js';
import { auditBuiltImages, listBuiltFiles, type ImageAudit } from './imageAudit.js';

const BUILD_TIMEOUT_MS = 10 * 60 * 1000;
const OUTPUT_TAIL_LENGTH = 4000;
const QUIET_BUILD_ENVIRONMENT = { ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' };

export interface SiteBuild {
  /** The finished website, ready to upload. */
  outputDir: string;
  pageCount: number;
  audit: ImageAudit;
}

/** Runs the site's build script (npm run build) and checks the result, including the image audit (12). */
export async function buildSite(site: EditableSite, dependencies: ServerDependencies): Promise<SiteBuild> {
  assertBuildToolsInstalled(site.folder);
  const settings = await readBuildSettings(site, dependencies.locations);
  await runBuildScript(site.folder, settings.script, dependencies);
  if (!existsSync(path.join(settings.outputDir, 'index.html'))) {
    throw new BuildOutputMissingError(settings.outputDir);
  }
  const pageCount = (await listBuiltFiles(settings.outputDir)).filter((file) => file.endsWith('.html')).length;
  return { outputDir: settings.outputDir, pageCount, audit: await auditBuiltImages(settings.outputDir) };
}

function assertBuildToolsInstalled(folder: string): void {
  const check = checkSiteDependencies(folder);
  if (check === undefined) {
    throw new BuildToolsMissingError(folder, 'no package.json');
  }
  if (check.status !== 'ok') {
    throw new BuildToolsMissingError(folder, `site.dependencies is ${check.status}`);
  }
}

async function runBuildScript(folder: string, script: string, dependencies: ServerDependencies): Promise<void> {
  const { executable, prefixArgs } = dependencies.npm;
  const result = await runProgram(executable, [...prefixArgs, 'run', script], { cwd: folder, timeoutMs: BUILD_TIMEOUT_MS, extraEnv: QUIET_BUILD_ENVIRONMENT });
  if (result === 'timed-out') {
    throw new BuildTimedOutError(folder, BUILD_TIMEOUT_MS);
  }
  if (result.exitCode !== 0) {
    const output = `${result.stdout}\n${result.stderr}`;
    throw new BuildFailedError(explainBuildFailure(output, folder), output.trim().slice(-OUTPUT_TAIL_LENGTH));
  }
}
