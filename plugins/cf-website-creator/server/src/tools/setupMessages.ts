import type { SetupReport } from '../setup/checkSetup.js';
import type { SetupCheckId, SetupCheckItem, WizardStep } from '../setup/setupItems.js';
import type { WizardOutcome } from '../setup/setupWizard.js';

const GUIDE_RULE = 'For a failing item with a guide, load only that guide: skills/website-setup/guides/<guide>.md, or get_setup_guide with that id. Never ask for access keys in the chat.';

/** Which items a check-only wizard step reports on. */
const STEP_FOCUS: Partial<Record<WizardStep, readonly string[]>> = {
  'detect-tools': ['node', 'git'],
  'verify-cloudflare': ['cloudflare.'],
  'verify-github': ['github.'],
  'install-dependencies': ['site.dependencies'],
  'enable-preview-urls': ['site.preview-urls'],
  'create-worker': ['cloudflare.builds'],
  'verify-workers-builds': ['cloudflare.builds'],
};

export function describeSetupReport(report: SetupReport): string {
  const failing = report.items.filter((item) => item.status !== 'ok');
  if (report.ready) {
    const optional = failing.length > 0 ? ` Recommended: ${failing.map((item) => item.title).join(', ')}.` : '';
    return `Everything needed is set up${siteSuffix(report)}.${optional}`;
  }
  const required = failing.filter((item) => item.optional !== true);
  const next = report.nextItem === undefined ? '' : ` ${describeNextItem(report.nextItem)}`;
  return `${String(required.length)} setup ${required.length === 1 ? 'item needs' : 'items need'} attention${siteSuffix(report)}: ${required.map((item) => item.title).join(', ')}.${next} ${GUIDE_RULE}`;
}

function siteSuffix(report: SetupReport): string {
  return report.site === undefined ? '' : ` for "${report.site.displayName}"`;
}

function describeNextItem(item: SetupCheckItem): string {
  const who = item.humanMustAct ? 'The owner needs to do this one.' : 'I can do this one.';
  const guide = item.guide === undefined ? '' : ` Guide: ${item.guide}.`;
  return `Next: ${item.title}. ${item.explanation} ${who} Fix: ${item.fix}${guide}`;
}

export function describeWizardOutcome(outcome: WizardOutcome): string {
  const focus = STEP_FOCUS[outcome.step];
  const focused = focus === undefined ? '' : describeFocusedItems(outcome.report.items, focus);
  return [outcome.done, focused, describeSetupReport(outcome.report)].filter((part) => part !== undefined && part !== '').join(' ');
}

function describeFocusedItems(items: readonly SetupCheckItem[], prefixes: readonly string[]): string {
  const matches = (id: SetupCheckId): boolean => prefixes.some((prefix) => id === prefix || id.startsWith(prefix));
  const focused = items.filter((item) => matches(item.id));
  if (focused.length === 0) {
    return 'Those checks could not run yet; see the next item below.';
  }
  return focused.map((item) => `${item.title}: ${item.status === 'ok' ? 'OK' : item.status}. ${item.explanation}`).join(' ');
}
