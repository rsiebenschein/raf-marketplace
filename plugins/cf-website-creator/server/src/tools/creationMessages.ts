import type { CreatedSite } from '../create/createSite.js';
import type { InterviewPlan } from '../interview/siteInterview.js';
import { describeSetupReport } from './setupMessages.js';

export function describeInterviewPlan(plan: InterviewPlan): string {
  const known = Object.keys(plan.known);
  const knownText = known.length === 0 ? 'Nothing is known yet.' : `Already known: ${known.join(', ')}.`;
  const preset = plan.suggestedPreset === undefined ? '' : ` The request sounds like the "${plan.suggestedPreset}" preset; confirm it with the owner.`;
  if (plan.readyToCreate) {
    return `${knownText}${preset} The required answers are in: ask any remaining optional questions the owner cares about, summarize the plan, and call create_site once they agree.`;
  }
  const next = plan.askNext.map((question) => question.question).join(' / ');
  return `${knownText}${preset} Ask conversationally, a few questions at a time, starting with: ${next}`;
}

export function describeCreatedSite(site: CreatedSite): string {
  const menuPages = site.pages.filter((page) => page.inMenu).length;
  const hidden = site.pages.length - menuPages;
  const pages = `${String(site.pages.length)} pages${hidden > 0 ? ` (${String(hidden)} not in the menu)` : ''}`;
  const looks = site.themes.length > 1 ? `${String(site.themes.length)} looks to try (starting with ${site.manifest.activeTheme})` : `the ${site.manifest.activeTheme} look`;
  const created = `Created the website "${site.manifest.displayName}" with ${pages} of starter text and ${looks}, and saved this first version in its history.`;
  return `${created} ${describeSetupReport(site.setup)}`;
}
