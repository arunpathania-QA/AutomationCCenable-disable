import * as fs from 'fs';
import * as path from 'path';
import { getEnvName } from './env';

/**
 * Records kept in ".auth/" for Support, ".auth/qa/" for QA and ".auth/hotfix/" for Hotfix (all git-ignored and
 * never published by the pipeline). The file names below are the same in every folder. Per event: ONE PAIR OF FILES PER EVENT (named with the event key from
 * utils/events.ts, e.g. "acsba" or "aaaa"). Neither file is ever used to skip registration - every
 * `npm run test:mol` run creates a brand-new registration for every event.
 *
 * - LAST_RUN file  ".auth/last-run-registration-<key>.json"
 *     The details of the registration created by the most recent run for that event. It is written ONLY
 *     after the registration was confirmed (its Group ID and Registration ID were read from the
 *     confirmation page), so the previous run's record is preserved until the new one is confirmed.
 *
 * - PENDING file   ".auth/pending-registration-<key>.json"
 *     Written just BEFORE the Register button is clicked and removed once the registration is confirmed.
 *     If it is still there at the start of the next run, the previous run clicked Register for that event
 *     but never confirmed the result, so a registration may exist - the report says so.
 *
 * Older files without an event key (".auth/last-run-registration.json", ".auth/registration-state.json")
 * are never read, changed or deleted by the tests.
 */
/**
 * The folder of the selected environment (TEST_ENV, see utils/env.ts). Registration state is NEVER shared between
 * environments: Support keeps the existing ".auth/" folder (so existing files keep working), QA uses ".auth/qa/"
 * and Hotfix uses ".auth/hotfix/". Every read, write and scan below goes through this one function.
 */
function stateDir(): string {
  const env = getEnvName();
  const root = path.resolve(__dirname, '..', '.auth');
  return env === 'support' ? root : path.join(root, env);
}

function authFile(prefix: string, eventKey: string): string {
  if (!/^[a-z0-9-]+$/.test(eventKey)) throw new Error(`Invalid event key "${eventKey}".`);
  return path.join(stateDir(), `${prefix}-${eventKey}.json`);
}

export const registrationStateFile = (eventKey: string): string => authFile('last-run-registration', eventKey);
export const pendingSubmissionFile = (eventKey: string): string => authFile('pending-registration', eventKey);

/** A confirmed registration created by a run. */
export interface RegistrationState {
  status: 'complete';
  source: 'created-by-test';
  groupId: string;
  registrationId: string;
  registrationDetailUrl: string;
  participantName: string;
  invoiceNumber?: string;
  invoiceDetailUrl?: string;
  savedAt?: string;
  /**
   * True when the registration detail page never opened after Register and the registration was found afterwards
   * in My Registrations (see MyRegistrationsPage.findSubmittedRegistration). It is then not read from the detail page.
   */
  recovered?: boolean;
}

/** Register was clicked but the result has not been confirmed (yet). */
export interface PendingSubmission {
  participantName: string;
  submittedAt?: string;
}

function readJson<T>(file: string): T | undefined {
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

function writeJson(file: string, data: object): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...data, savedAt: new Date().toISOString() }, null, 2), 'utf8');
}

// ---------------------------------------------------------------- pending marker

export function loadPendingSubmission(eventKey: string): PendingSubmission | undefined {
  return readJson<PendingSubmission>(pendingSubmissionFile(eventKey));
}

/** Call right before clicking Register. */
export function savePendingSubmission(eventKey: string, pending: PendingSubmission): void {
  writeJson(pendingSubmissionFile(eventKey), { ...pending, submittedAt: new Date().toISOString() });
}

/** Call only after the registration has been confirmed. */
export function clearPendingSubmission(eventKey: string): void {
  fs.rmSync(pendingSubmissionFile(eventKey), { force: true });
}

// ---------------------------------------------------------- confirmed registration

/**
 * Saves the confirmed registration of the current run (replaces the previous run's record of this event).
 * If the file holds a DIFFERENT registration, that record is first copied to
 * "last-run-registration-<key>.previous.json", so nothing from an earlier run is lost.
 */
export function saveRegistrationState(eventKey: string, state: RegistrationState): void {
  const file = registrationStateFile(eventKey);
  const existing = readJson<RegistrationState>(file);
  if (existing && existing.groupId !== state.groupId) {
    try {
      fs.copyFileSync(file, file.replace(/\.json$/, '.previous.json'));
    } catch {
      // Best effort: the backup must never block saving the new record.
    }
  }
  writeJson(file, state);
}

/**
 * Records a registration of an EARLIER run that was only found afterwards (its Register click was never confirmed).
 * It goes into its own file ".auth/recovered-registration-<key>-<groupId>.json", so neither the last-run record of
 * that event nor any other event's file is touched, and the registration is no longer lost. Returns the file path.
 */
export function saveRecoveredRegistration(eventKey: string, state: RegistrationState): string {
  const file = authFile('recovered-registration', `${eventKey}-${state.groupId.toLowerCase()}`);
  writeJson(file, { ...state, recovered: true });
  return file;
}

/**
 * Group IDs recorded by earlier runs (every event, including the old unsuffixed files). They are used to make sure
 * an old registration is never mistaken for the one created in the current run.
 */
export function knownGroupIdsFromEarlierRuns(): string[] {
  const dir = stateDir(); // only this environment's records: another environment's IDs are meaningless here
  const ids = new Set<string>();
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!/^(last-run-registration.*|registration-state|recovered-registration.*)\.json$/.test(name)) continue;
      const data = readJson<{ groupId?: string }>(path.join(dir, name));
      if (data?.groupId) ids.add(data.groupId);
    }
  } catch {
    // No .auth folder yet.
  }
  return [...ids];
}

/**
 * Adds details (for example the invoice number) to the record of the current run.
 * The Group ID must match, so a record from an older run can never be changed by mistake.
 */
export function updateRegistrationState(
  eventKey: string,
  groupId: string,
  changes: Partial<RegistrationState>
): void {
  const current = readJson<RegistrationState>(registrationStateFile(eventKey));
  if (!current || current.groupId !== groupId) return;
  saveRegistrationState(eventKey, { ...current, ...changes });
}
