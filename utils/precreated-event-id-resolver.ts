import { PRECREATED_EVENTS, type PrecreatedEventCatalogKey } from '../data/precreated-events.config';
import { defaultPrecreatedEventKeyForEnv } from '../data/payment-ui-environment-defaults';
import { currentTestEnvironment } from './payment-ui-environment';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolvePrecreatedEventId(catalogKey: PrecreatedEventCatalogKey): string {
  const fromEnv = process.env.PRECREATED_EVENT_ID?.trim();
  if (fromEnv) {
    if (!UUID.test(fromEnv)) {
      throw new Error(`PRECREATED_EVENT_ID must be a UUID. Got: ${fromEnv}`);
    }
    return fromEnv;
  }

  const entry = PRECREATED_EVENTS[catalogKey];
  if (entry.eventId) {
    return entry.eventId;
  }

  throw new Error(
    `No event id for catalog key "${catalogKey}". Set PRECREATED_EVENT_ID in env/${currentTestEnvironment()}.env.`,
  );
}

export function defaultCatalogKeyForCurrentEnv(): PrecreatedEventCatalogKey {
  const env = currentTestEnvironment();
  const keyRaw = process.env.PRECREATED_EVENT_KEY?.trim() || defaultPrecreatedEventKeyForEnv(env);
  if (!(keyRaw in PRECREATED_EVENTS)) {
    throw new Error(`Unknown PRECREATED_EVENT_KEY="${keyRaw}"`);
  }
  return keyRaw as PrecreatedEventCatalogKey;
}