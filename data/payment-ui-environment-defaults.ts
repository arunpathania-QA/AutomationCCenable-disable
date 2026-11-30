import {
  DEFAULT_PRECREATED_EVENT_KEY,
  type PrecreatedEventCatalogKey,
} from './precreated-events.config';

/**
 * Default pre-created event catalog key per Engagifii environment when PRECREATED_EVENT_KEY is unset.
 * Override per env in env/{env}.env or env/payment-ui/{env}.env.
 */
export const DEFAULT_PRECREATED_EVENT_KEY_BY_ENV: Record<string, PrecreatedEventCatalogKey> = {
  support: 'membership_2026_27',
  preview8: 'membership_2026_27',
  qa: 'membership_2026_27',
  hotfix: 'membership_2026_27',
  prod: 'membership_2026_27',
};

export function defaultPrecreatedEventKeyForEnv(env: string): PrecreatedEventCatalogKey {
  return DEFAULT_PRECREATED_EVENT_KEY_BY_ENV[env] ?? DEFAULT_PRECREATED_EVENT_KEY;
}