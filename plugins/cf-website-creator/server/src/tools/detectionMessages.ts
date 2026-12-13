import type { SiteConfigStatus } from '../config/siteConfigStatus.js';
import type {
  ExistingWebsiteDetection,
  ManagedSiteDetection,
  NewFolderDetection,
  NoFolderDetection,
  SiteDetection,
} from '../config/siteDetection.js';

/** One or two plain-language sentences per folder state (09 §2), for Claude to relay or adapt. */
export function describeDetection(detection: SiteDetection): string {
  switch (detection.state) {
    case 'managed-site':
      return describeManagedSite(detection);
    case 'existing-website':
      return describeExistingWebsite(detection);
    case 'new-folder':
      return describeNewFolder(detection);
    case 'no-folder':
      return describeNoFolder(detection);
  }
}

function describeManagedSite(detection: ManagedSiteDetection): string {
  const found = `Found the website "${detection.manifest.displayName}" (theme ${detection.manifest.activeTheme}).`;
  return `${found} ${describeConfigStatus(detection.config)}`;
}

function describeConfigStatus(config: SiteConfigStatus): string {
  const messages: Record<SiteConfigStatus['status'], string> = {
    'ready': 'Its settings file is complete.',
    'needs-attention': "Its settings file needs a few values before drafts can be uploaded; the setup check will help.",
    'missing': "Its settings file doesn't exist yet; the setup check will create it.",
    'unreadable': "Its settings file couldn't be opened; it may be locked by another program.",
    'syntax-error': 'Some lines in its settings file need fixing; the setup check will point to them.',
  };
  return messages[config.status];
}

function describeExistingWebsite(detection: ExistingWebsiteDetection): string {
  const pages = detection.htmlPageCount > 0 ? ` with ${String(detection.htmlPageCount)} HTML pages` : '';
  return `This folder has a website${pages} that I haven't looked after before. Ask the owner whether I should take it over; nothing changes until they agree.`;
}

function describeNewFolder(detection: NewFolderDetection): string {
  if (detection.unsafeReason) {
    return "This is the owner's personal folder or a whole drive, so a website can't be created right here. Suggest making a new folder for the site.";
  }
  return detection.isEmpty
    ? 'This folder is empty. Offer to create a new website here, starting with a few questions about what it is for.'
    : `This folder has ${String(detection.visibleEntryCount)} other files or folders but no website. Ask before creating a website here.`;
}

function describeNoFolder(detection: NoFolderDetection): string {
  const names = detection.sites.map((site) => site.displayName).join(', ');
  const messages: Record<NoFolderDetection['nextStep'], string> = {
    'use-only-site': `There is one website on this computer: ${names}.`,
    'ask-which-site': `There are ${String(detection.sites.length)} websites on this computer: ${names}. Ask which one to work on.`,
    'ask-where-to-create': 'There are no websites on this computer yet. Ask where to create one.',
  };
  return messages[detection.nextStep];
}
