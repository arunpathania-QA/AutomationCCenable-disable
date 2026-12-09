import { PRECREATED_EVENTS, type PrecreatedEventCatalogKey } from '../data/precreated-events.config';
import { defaultPrecreatedEventKeyForEnv } from '../data/payment-ui-environment-defaults';
import type {
  IPrecreatedEventResolver,
  PrecreatedEventTarget,
} from '../pages/Abstract/contracts/registration-setup.contracts';
import { currentTestEnvironment } from './payment-ui-environment';
import { resolvePrecreatedEventId } from './precreated-event-id-resolver';

function isCatalogKey(value: string): value is PrecreatedEventCatalogKey {
  return value in PRECREATED_EVENTS;
}

/** Resolve event name + id for direct navigation (no All Events list). */
export class PrecreatedEventResolver implements IPrecreatedEventResolver {
  resolve(): PrecreatedEventTarget {
    const env = currentTestEnvironment();
    const nameOverride = process.env.PRECREATED_EVENT_NAME?.trim();

    if (nameOverride) {
      const eventId = resolvePrecreatedEventId(
        (process.env.PRECREATED_EVENT_KEY?.trim() as PrecreatedEventCatalogKey) ||
          defaultPrecreatedEventKeyForEnv(env),
      );
      return {
        eventName: nameOverride,
        eventId,
        catalogKey: 'env:PRECREATED_EVENT_NAME',
      };
    }

    const keyRaw =
      process.env.PRECREATED_EVENT_KEY?.trim() || defaultPrecreatedEventKeyForEnv(env);
    if (!isCatalogKey(keyRaw)) {
      const known = Object.keys(PRECREATED_EVENTS).join(', ');
      throw new Error(
        `Unknown PRECREATED_EVENT_KEY="${keyRaw}". Known keys: ${known}. Or set PRECREATED_EVENT_NAME + PRECREATED_EVENT_ID.`,
      );
    }

    const entry = PRECREATED_EVENTS[keyRaw];
    return {
      eventName: entry.eventName,
      eventId: resolvePrecreatedEventId(keyRaw),
      catalogKey: entry.catalogKey,
    };
  }
}

export function resolvePrecreatedEvent(): PrecreatedEventTarget {
  return new PrecreatedEventResolver().resolve();
}