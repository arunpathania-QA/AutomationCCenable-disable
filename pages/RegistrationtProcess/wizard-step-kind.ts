import type { Page } from '@playwright/test';

/** Normalized wizard steps (subset may appear per event). */
export type WizardStepKind =
  | 'overview'
  | 'choose-participants'
  | 'confirm-user'
  | 'select-sessions'
  | 'select-classes'
  | 'supporting-documents'
  | 'submit-registration';

const HEADING_PATTERNS: Array<{ kind: WizardStepKind; pattern: RegExp }> = [
  { kind: 'overview', pattern: /Step \d+ - Overview/i },
  { kind: 'choose-participants', pattern: /Step \d+ - Choose Participants/i },
  { kind: 'confirm-user', pattern: /Step \d+ - Confirm\/Update User/i },
  { kind: 'select-sessions', pattern: /Step \d+ - Select Sessions/i },
  { kind: 'select-classes', pattern: /Step \d+ - (?:Select )?Classes/i },
  { kind: 'supporting-documents', pattern: /Step \d+ - Supporting Documents/i },
  { kind: 'submit-registration', pattern: /Step \d+ - Submit Registration/i },
];

const STEPPER_LABELS: Array<{ kind: WizardStepKind; pattern: RegExp }> = [
  { kind: 'overview', pattern: /\bOverview\b/i },
  { kind: 'choose-participants', pattern: /Choose Participants/i },
  { kind: 'confirm-user', pattern: /Confirm\/Update User/i },
  { kind: 'select-sessions', pattern: /Select Sessions/i },
  { kind: 'select-classes', pattern: /(?:Select )?Classes/i },
  { kind: 'supporting-documents', pattern: /Supporting Documents/i },
  { kind: 'submit-registration', pattern: /Submit Registration/i },
];

/** Active step from the wizard heading (highest visible Step N wins — avoids stale lower-step headings). */
export async function detectCurrentWizardStep(page: Page): Promise<WizardStepKind | null> {
  const visible: Array<{ kind: WizardStepKind; stepNum: number }> = [];

  for (const { kind, pattern } of HEADING_PATTERNS) {
    const heading = page.getByRole('heading', { name: pattern }).first();
    if (!(await heading.isVisible().catch(() => false))) continue;

    const text = (await heading.innerText().catch(() => '')).trim();
    const stepNum = Number(text.match(/Step\s+(\d+)/i)?.[1] ?? 0);
    visible.push({ kind, stepNum });
  }

  if (!visible.length) return null;
  visible.sort((a, b) => b.stepNum - a.stepNum);
  return visible[0].kind;
}

/** Step labels visible in the sticky header stepper (registration order). */
export async function readWizardStepPlan(page: Page): Promise<WizardStepKind[]> {
  const sticky = page.locator('#stickyheader');
  const raw =
    (await sticky.innerText().catch(() => '')) ||
    (await page.locator('sd-event-registration, .registration-wizard').first().innerText().catch(() => ''));

  const plan: WizardStepKind[] = [];
  const positions: Array<{ kind: WizardStepKind; index: number }> = [];
  for (const { kind, pattern } of STEPPER_LABELS) {
    const match = raw.match(pattern);
    if (match && match.index !== undefined) {
      positions.push({ kind, index: match.index });
    }
  }
  positions.sort((a, b) => a.index - b.index);
  for (const { kind } of positions) {
    if (!plan.includes(kind)) plan.push(kind);
  }

  if (plan.length >= 2) {
    return plan;
  }

  // Fallback: list step labels in DOM order under the header bar.
  const nodes = sticky.locator('li, .step, [class*="step"], a, span').filter({
    hasText: /Overview|Choose Participants|Confirm\/Update|Select Sessions|Select Classes|Supporting Documents|Submit Registration/i,
  });
  const count = await nodes.count();
  for (let i = 0; i < count; i++) {
    const text = (await nodes.nth(i).innerText().catch(() => '')).trim();
    for (const { kind, pattern } of STEPPER_LABELS) {
      if (pattern.test(text) && !plan.includes(kind)) {
        plan.push(kind);
        break;
      }
    }
  }

  return plan;
}