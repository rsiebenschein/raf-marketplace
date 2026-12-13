import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { hasErrorCode } from '../errors/siteError.js';
import { RegistryCorruptError, RegistryUnreadableError, RegistryWriteError, SiteNotFoundError } from './errors.js';
import { isSamePath } from './folderPaths.js';
import { registryFilePath, type ConfigLocations } from './locations.js';
import { assertValidSiteId, SITE_ID_PATTERN } from './siteId.js';

const REGISTRY_FORMAT_VERSION = 1;

const RegisteredSiteSchema = z.object({
  siteId: z.string().regex(SITE_ID_PATTERN),
  displayName: z.string().min(1),
  folder: z.string().min(1),
  registeredAt: z.iso.datetime(),
});

const SiteRegistrySchema = z.object({
  version: z.literal(REGISTRY_FORMAT_VERSION),
  sites: z.array(RegisteredSiteSchema),
});

/** One known site. The registry never holds secrets. */
export type RegisteredSite = z.infer<typeof RegisteredSiteSchema>;
export type SiteRegistry = z.infer<typeof SiteRegistrySchema>;
export type SiteRegistration = Omit<RegisteredSite, 'registeredAt'>;

export async function readSiteRegistry(locations: ConfigLocations): Promise<SiteRegistry> {
  const registryPath = registryFilePath(locations);
  const text = await readRegistryText(registryPath);
  return text === undefined ? emptyRegistry() : parseRegistryText(text, registryPath);
}

async function readRegistryText(registryPath: string): Promise<string | undefined> {
  try {
    return await readFile(registryPath, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return undefined;
    }
    throw new RegistryUnreadableError(registryPath, error);
  }
}

function parseRegistryText(text: string, registryPath: string): SiteRegistry {
  const result = SiteRegistrySchema.safeParse(parseJsonOrCorrupt(text, registryPath));
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.') || '(root)');
    throw new RegistryCorruptError(registryPath, `unexpected content at ${fields.join(', ')}`);
  }
  return result.data;
}

function parseJsonOrCorrupt(text: string, registryPath: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new RegistryCorruptError(registryPath, 'not valid JSON');
    }
    throw error;
  }
}

function emptyRegistry(): SiteRegistry {
  return { version: REGISTRY_FORMAT_VERSION, sites: [] };
}

/** Adds the site, or updates its name and folder if the id is already known. */
export async function registerSite(locations: ConfigLocations, registration: SiteRegistration, now: Date = new Date()): Promise<RegisteredSite> {
  assertValidSiteId(registration.siteId);
  const registry = await readSiteRegistry(locations);
  const previous = registry.sites.find((site) => site.siteId === registration.siteId);
  const entry: RegisteredSite = { ...registration, registeredAt: previous?.registeredAt ?? now.toISOString() };
  const others = registry.sites.filter((site) => site.siteId !== registration.siteId);
  await writeSiteRegistry(locations, { ...registry, sites: [...others, entry] });
  return entry;
}

export async function findRegisteredSite(locations: ConfigLocations, siteId: string): Promise<RegisteredSite> {
  assertValidSiteId(siteId);
  const registry = await readSiteRegistry(locations);
  const site = registry.sites.find((candidate) => candidate.siteId === siteId);
  if (!site) {
    throw new SiteNotFoundError(siteId);
  }
  return site;
}

export function isRegisteredAt(registry: SiteRegistry, registration: SiteRegistration): boolean {
  return registry.sites.some((site) => site.siteId === registration.siteId
    && site.displayName === registration.displayName
    && isSamePath(site.folder, registration.folder));
}

/** Writes to a temporary file first, then renames, so a crash never leaves a half-written registry. */
async function writeSiteRegistry(locations: ConfigLocations, registry: SiteRegistry): Promise<void> {
  const registryPath = registryFilePath(locations);
  const temporaryPath = `${registryPath}.${String(process.pid)}.tmp`;
  try {
    await mkdir(path.dirname(registryPath), { recursive: true });
    await writeFile(temporaryPath, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
    await rename(temporaryPath, registryPath);
  } catch (error) {
    throw new RegistryWriteError(registryPath, error);
  }
}
