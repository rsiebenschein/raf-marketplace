import { SiteError } from '../errors/siteError.js';

export class BuildToolsMissingError extends SiteError {
  readonly code = 'BUILD_TOOLS_MISSING';
  constructor(folder: string, missing: string) {
    super(
      "The tools that build and upload the website aren't installed in its folder yet (or need updating). setup_wizard step install-dependencies installs them: about a minute, and it needs the internet.",
      `${missing} in ${folder}`,
    );
  }
}

export class BuildCommandUnsupportedError extends SiteError {
  readonly code = 'BUILD_COMMAND_UNSUPPORTED';
  constructor() {
    super(
      'The settings file names a build command I can\'t run safely (SITE_BUILD_COMMAND). It must look like "npm run build". Please correct that line or remove it to use the default.',
      'SITE_BUILD_COMMAND is not of the form "npm run <script>"',
    );
  }
}

/** What went wrong, in words Claude can act on, and the file it happened in when the build says so. */
export interface BuildProblem {
  problem: string;
  file?: string;
}

export class BuildFailedError extends SiteError {
  readonly code = 'BUILD_FAILED';
  override readonly details: BuildProblem;
  constructor(problem: BuildProblem, outputTail: string) {
    super(
      `The website couldn't be built, so nothing was uploaded and the live website is unchanged. The problem: ${problem.problem}`,
      `Site build failed: ${outputTail}`,
    );
    this.details = problem;
  }
}

export class BuildTimedOutError extends SiteError {
  readonly code = 'BUILD_TIMED_OUT';
  constructor(folder: string, timeoutMs: number) {
    super(
      'Building the website took far too long and was stopped. Nothing was uploaded. Please try again; if it happens again, I\'ll look at the details.',
      `Build in ${folder} did not finish within ${String(timeoutMs)} ms`,
    );
  }
}

export class BuildOutputMissingError extends SiteError {
  readonly code = 'BUILD_OUTPUT_MISSING';
  constructor(outputDir: string) {
    super(
      "The build finished but produced no home page, so there's nothing to upload. Check SITE_OUTPUT_DIR in the settings file (normally dist).",
      `No index.html in ${outputDir} after the build`,
    );
  }
}
