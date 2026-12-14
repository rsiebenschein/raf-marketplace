import { SiteError } from '../errors/siteError.js';
import { describeCloudflareTime } from './cloudflareTime.js';
import type { OutsideLiveChange } from './liveFiles.js';
import { DEPLOYED_BY_WORDS } from './liveHistory.js';

export class DeployModeNotReadyError extends SiteError {
  readonly code = 'DEPLOY_MODE_NOT_READY';
  constructor(mode: string) {
    super(
      'This website is set to go online through GitHub (DEPLOY_MODE=git), which this version of the plugin can\'t do yet. To upload drafts from this computer, set DEPLOY_MODE=direct in the settings file (setup_wizard step open-env).',
      `Deploy mode ${mode} is not implemented yet (M6)`,
    );
  }
}

export class DeploySettingsMissingError extends SiteError {
  readonly code = 'DEPLOY_SETTINGS_MISSING';
  override readonly details: { missingKeys: string[] };
  constructor(missingKeys: string[]) {
    super(
      `The settings file doesn't have everything needed to put the website on Cloudflare yet (${missingKeys.join(', ')}). check_setup shows what to fill in.`,
      `Deploy settings missing or invalid: ${missingKeys.join(', ')}`,
    );
    this.details = { missingKeys };
  }
}

export class CloudflareAccessDeniedError extends SiteError {
  readonly code = 'CLOUDFLARE_ACCESS_DENIED';
  constructor(what: string, detail: string) {
    super(
      "Cloudflare didn't accept the website's access key for this. It may have expired or been deleted, or it lacks the \"Workers Scripts: Edit\" permission. check_setup tells exactly what's wrong.",
      `Cloudflare refused ${what}: ${detail}`,
    );
  }
}

export class DraftUploadFailedError extends SiteError {
  readonly code = 'DRAFT_UPLOAD_FAILED';
  constructor(outputTail: string) {
    super(
      "Uploading to Cloudflare didn't work. The live website is unchanged. I'll look at the details.",
      `wrangler failed: ${outputTail}`,
    );
  }
}

export class DraftUploadTimedOutError extends SiteError {
  readonly code = 'DRAFT_UPLOAD_TIMED_OUT';
  constructor(timeoutMs: number) {
    super(
      'Uploading to Cloudflare took far too long and was stopped. The live website is unchanged. Please check the internet connection and try again.',
      `wrangler did not finish within ${String(timeoutMs)} ms`,
    );
  }
}

export class DraftLinkMissingError extends SiteError {
  readonly code = 'DRAFT_LINK_MISSING';
  constructor(versionId: string) {
    super(
      "The draft was uploaded, but Cloudflare gave it no link to look at, so draft links seem to be switched off for this website on Cloudflare. I'll look at the details; the live website is unchanged.",
      `versions upload of ${versionId} returned no preview URL although previews were enabled`,
    );
  }
}

export class FilesChangedSinceDraftError extends SiteError {
  readonly code = 'FILES_CHANGED_SINCE_DRAFT';
  constructor() {
    super(
      "Some of the website's files changed after the last saved version, so no draft shows them yet. Make a new draft first (upload_draft), let the owner look at it, then publish.",
      'Working tree has uncommitted changes; publish refused',
    );
  }
}

export class NoDraftForCurrentFilesError extends SiteError {
  readonly code = 'NO_DRAFT_FOR_CURRENT_FILES';
  constructor(commit: string) {
    super(
      "The latest changes haven't been uploaded as a draft yet, so there's nothing the owner has seen to publish. Make a draft first (upload_draft) and share its link.",
      `No Cloudflare version tagged ${commit}`,
    );
  }
}

export class LiveVersionNotFoundError extends SiteError {
  readonly code = 'LIVE_VERSION_NOT_FOUND';
  constructor(reference: string) {
    super(
      "I can't find that version on Cloudflare. list_live_versions shows the ones I can bring back. Cloudflare keeps only the newest 100 versions: an older one comes back by going back to its saved version (restore_version), making a draft and publishing it.",
      `No deployable Cloudflare version matches ${JSON.stringify(reference)}`,
    );
  }
}

export class VersionNeverLiveError extends SiteError {
  readonly code = 'VERSION_NEVER_LIVE';
  constructor(versionId: string) {
    super(
      "That version was never live: it's a draft, so going back to it isn't a rollback. A draft goes live with publish, and only when it matches the website's current files.",
      `Version ${versionId} never appears in the deployment history`,
    );
  }
}

export class RollbackSourceMissingError extends SiteError {
  readonly code = 'ROLLBACK_SOURCE_MISSING';
  constructor(versionId: string, reason: string) {
    super(
      "That version wasn't uploaded from this website's saved history, so after going back I couldn't bring the website's files in line with it, and the next change would quietly undo the rollback. I stopped before changing anything. The person who looks after the website's technical side can do this rollback in the Cloudflare dashboard.",
      `Rollback to ${versionId} refused: ${reason}`,
    );
  }
}

export class DeploymentRejectedError extends SiteError {
  readonly code = 'CLOUDFLARE_DEPLOY_REJECTED';
  constructor(versionId: string, detail: string) {
    super(
      "Cloudflare didn't make that version live; the live website is unchanged. I'll look at the details.",
      `POST deployments for ${versionId} failed: ${detail}`,
    );
  }
}

export class LiveChangedOutsideClaudeError extends SiteError {
  readonly code = 'LIVE_CHANGED_OUTSIDE_CLAUDE';
  override readonly details: { versionId: string; shortId: string; since: string; by: string };
  constructor(change: OutsideLiveChange) {
    const { entry, version } = change;
    super(
      `The live website was changed ${DEPLOYED_BY_WORDS[entry.by]} on ${describeCloudflareTime(entry.since)}: it now shows "${version.message || version.shortId}", which this draft doesn't include, so publishing would replace it. Nothing was changed. Ask the owner which they want: to keep what's live and build on it, use rollback_live with version ${version.shortId} (it only brings the files in line; the live website stays as it is), then make the changes again and a new draft. To replace it with this draft anyway, call publish again with replaceLiveChange: true.`,
      `Live deployment ${entry.deploymentId} (${entry.by}) serves ${version.versionId} from commit ${version.commit}, which the history does not contain`,
    );
    this.details = { versionId: version.versionId, shortId: version.shortId, since: entry.since, by: entry.by };
  }
}
