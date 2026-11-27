import { EVENT_NAME } from './test-data';

/**
 * An event that already exists in the MOL workspace. The same four tests run once for every entry,
 * in this order, in the same browser session. To add another event, add one entry here - nothing else
 * has to be copied.
 */
export interface MolEvent {
  /**
   * Short, unique, lower-case key. It names this event's state files in ".auth/"
   * (for example "last-run-registration-aaaa.json"), so events never share data.
   */
  key: string;
  /** Exact event name as shown in Events > All Events. */
  name: string;
  /** Also check that the My Registrations row of the new registration shows this event name. */
  verifyNameInRegistrationRow: boolean;
}

export const EVENTS: readonly MolEvent[] = [
  // The original event. Its tests behave exactly as before.
  { key: 'acsba', name: EVENT_NAME, verifyNameInRegistrationRow: false },
  { key: 'aaaa', name: '2026-27 AAAA Membership', verifyNameInRegistrationRow: true },
];

// Fail early (when the tests are listed) on a configuration mistake, before anything is registered.
const keys = EVENTS.map((event) => event.key);
const names = EVENTS.map((event) => event.name);
if (new Set(keys).size !== keys.length || new Set(names).size !== names.length) {
  throw new Error('utils/events.ts: every event needs its own unique key and name.');
}
for (const key of keys) {
  if (!/^[a-z0-9-]+$/.test(key)) throw new Error(`utils/events.ts: event key "${key}" must be lower-case letters, digits or "-".`);
}
