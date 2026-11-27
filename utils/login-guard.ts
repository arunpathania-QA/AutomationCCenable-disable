import * as fs from 'fs';
import * as path from 'path';

/**
 * Stops the run from submitting the MOL credentials again after the login has failed.
 *
 * When the shared login fails, Playwright starts a NEW worker for each remaining test, and every new worker would
 * log in again - repeated submissions that can get the account throttled or locked. The failure is therefore
 * recorded in a small file (reason only, no credentials) tagged with this run's id (set in playwright.config.ts);
 * later workers of the SAME run read it and fail at once without touching the login page.
 * A new run has a new id, so an old file never blocks it.
 */
const FILE = path.resolve(__dirname, '..', 'test-results', '.mol-login-failed.json');
const runId = (): string => process.env.MOL_RUN_ID ?? 'no-run-id';

/** The recorded failure reason if the login already failed earlier in THIS run. */
export function loginFailureEarlierInThisRun(): string | undefined {
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8')) as { runId?: string; reason?: string };
    return data.runId === runId() ? (data.reason ?? 'no reason recorded') : undefined;
  } catch {
    return undefined;
  }
}

/** Call with an already-sanitized reason (no credentials). */
export function recordLoginFailure(reason: string): void {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ runId: runId(), reason, at: new Date().toISOString() }), 'utf8');
  } catch {
    // Best effort.
  }
}
