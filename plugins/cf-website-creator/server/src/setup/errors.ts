import { SiteError } from '../errors/siteError.js';
import { connectionProblemOf, describeConnectionFailure, type ConnectionProblem } from './networkFailure.js';

export class UnknownSetupGuideError extends SiteError {
  readonly code = 'UNKNOWN_SETUP_GUIDE';
  constructor(guideId: string) {
    super(
      "There's no setup guide with that name. Use the guide name a setup check returned.",
      `Unknown setup guide id ${JSON.stringify(guideId)}`,
    );
  }
}

export class SetupGuideMissingError extends SiteError {
  readonly code = 'SETUP_GUIDE_MISSING';
  constructor(guidePath: string, cause: unknown) {
    super(
      'A setup guide is missing from the plugin, so it may not be fully installed. Reinstalling or updating the plugin should fix this.',
      `Cannot read setup guide ${guidePath}`,
      { cause },
    );
  }
}

export class SecretInChatError extends SiteError {
  readonly code = 'SECRET_IN_CHAT';
  constructor(fieldName: string) {
    super(
      "That looks like a password or access key, so I didn't use it. Keys never go through the chat: I'll open the settings file on this computer so you can paste it there and save. Because it was typed into the chat, it's safest to delete that key and create a new one.",
      `Refused a value that looks like a secret in the ${fieldName} field`,
    );
  }
}

export class EnvTemplateMissingError extends SiteError {
  readonly code = 'ENV_TEMPLATE_MISSING';
  constructor(templatePath: string, cause: unknown) {
    super(
      "The blank settings form that comes with the plugin is missing, so I can't create the settings file. Reinstalling or updating the plugin should fix this.",
      `Cannot read the .env template ${templatePath}`,
      { cause },
    );
  }
}

export class EnvFileWriteError extends SiteError {
  readonly code = 'ENV_FILE_WRITE_FAILED';
  constructor(envPath: string, cause: unknown) {
    super(
      "I couldn't create the website's settings file. Please check the disk isn't full and try again.",
      `Cannot write ${envPath}`,
      { cause },
    );
  }
}

export class EditorLaunchError extends SiteError {
  readonly code = 'EDITOR_LAUNCH_FAILED';
  constructor(command: string, filePath: string, cause: unknown) {
    super(
      `I couldn't open the settings file in a text editor. You can open it yourself: ${filePath}`,
      `Cannot start ${command} for ${filePath}`,
      { cause },
    );
  }
}

export class NoSiteSelectedError extends SiteError {
  readonly code = 'NO_SITE_SELECTED';
  constructor(reason: string) {
    super(
      "I need to know which website this is about first. Tell me the website's folder or name.",
      `Setup step needs a site: ${reason}`,
    );
  }
}

export class WizardInputMissingError extends SiteError {
  readonly code = 'WIZARD_INPUT_MISSING';
  constructor(ownerMessage: string, fieldName: string) {
    super(ownerMessage, `setup_wizard step called without ${fieldName}`);
  }
}

export class WizardStepNotReadyError extends SiteError {
  readonly code = 'WIZARD_STEP_NOT_READY';
  constructor(ownerMessage: string, reason: string) {
    super(ownerMessage, `setup_wizard step not ready: ${reason}`);
  }
}

export class InvalidGitIdentityError extends SiteError {
  readonly code = 'INVALID_GIT_IDENTITY';
  constructor(fieldName: 'name' | 'email') {
    super(
      fieldName === 'email'
        ? "That doesn't look like an email address. Please check it and try again."
        : 'The name for the history must be one line of text.',
      `Invalid git identity ${fieldName}`,
    );
  }
}

export class InvalidSubdomainError extends SiteError {
  readonly code = 'INVALID_SUBDOMAIN';
  constructor(subdomain: string) {
    super(
      'That name can only use lowercase letters, numbers and dashes, and must start and end with a letter or number (for example "jane-doe").',
      `Invalid workers.dev subdomain ${JSON.stringify(subdomain)}`,
    );
  }
}

export class SubdomainAlreadySetError extends SiteError {
  readonly code = 'SUBDOMAIN_ALREADY_SET';
  constructor(existing: string) {
    super(
      `This Cloudflare account already has its workers.dev address: ${existing}.workers.dev. Nothing to change.`,
      `workers.dev subdomain already registered: ${existing}`,
    );
  }
}

export class SubdomainRejectedError extends SiteError {
  readonly code = 'SUBDOMAIN_REJECTED';
  constructor(subdomain: string, errors: readonly { code: number; message: string }[]) {
    super(
      `Cloudflare didn't accept "${subdomain}" as the workers.dev address. It may already be taken: please choose another name.`,
      `PUT workers/subdomain ${subdomain} failed: ${errors.map((error) => `${String(error.code)} ${error.message}`).join('; ')}`,
    );
  }
}

const UNTRUSTED_CONNECTION = 'this computer doesn\'t trust the secure connection: something on it or on the network (often antivirus "HTTPS scanning" or a company network) is checking secure connections. Turning that off for a moment, or asking whoever looks after the computer, usually fixes it.';

/** Offline and untrusted-certificate failures get different words: the owner fixes them differently. */
export class CloudflareUnreachableError extends SiteError {
  readonly code = 'CLOUDFLARE_UNREACHABLE';
  readonly problem: ConnectionProblem;
  constructor(apiPath: string, cause: unknown) {
    const problem = connectionProblemOf(cause);
    super(
      problem === 'certificate' ? `I couldn't connect to Cloudflare: ${UNTRUSTED_CONNECTION}` : "I couldn't reach Cloudflare. Please check the internet connection and try again.",
      `Request to Cloudflare ${apiPath} failed or timed out: ${describeConnectionFailure(cause)}`,
      { cause },
    );
    this.problem = problem;
  }
}

export class CloudflareUnexpectedResponseError extends SiteError {
  readonly code = 'CLOUDFLARE_UNEXPECTED_RESPONSE';
  constructor(apiPath: string, detail: string) {
    super(
      'Cloudflare answered in a way I didn\'t expect, possibly a temporary problem on their side. Please try again in a few minutes.',
      `Unexpected Cloudflare response for ${apiPath}: ${detail}`,
    );
  }
}

export class GitHubUnreachableError extends SiteError {
  readonly code = 'GITHUB_UNREACHABLE';
  readonly problem: ConnectionProblem;
  constructor(url: string, cause: unknown) {
    const problem = connectionProblemOf(cause);
    super(
      problem === 'certificate' ? `I couldn't connect to GitHub: ${UNTRUSTED_CONNECTION}` : "I couldn't reach GitHub. Please check the internet connection and try again.",
      `Request to ${url} failed or timed out: ${describeConnectionFailure(cause)}`,
      { cause },
    );
    this.problem = problem;
  }
}

export class ProgramNotFoundError extends SiteError {
  readonly code = 'PROGRAM_NOT_FOUND';
  constructor(executable: string, cause: unknown) {
    super(
      `A program setup needs (${executable}) isn't installed on this computer.`,
      `Cannot start ${executable}: not found on PATH`,
      { cause },
    );
  }
}

export class NpmInstallFailedError extends SiteError {
  readonly code = 'NPM_INSTALL_FAILED';
  constructor(folder: string, exitCode: number, outputTail: string) {
    super(
      "Installing the website's building tools didn't work. This usually means the internet connection dropped; please check it and try again. If it keeps failing, I'll look at the details.",
      `npm in ${folder} exited with ${String(exitCode)}: ${outputTail}`,
    );
  }
}

export class NpmInstallTimedOutError extends SiteError {
  readonly code = 'NPM_INSTALL_TIMED_OUT';
  constructor(folder: string, timeoutMs: number) {
    super(
      "Installing the website's building tools took too long and was stopped. Please check the internet connection and try again.",
      `npm in ${folder} did not finish within ${String(timeoutMs)} ms`,
    );
  }
}
