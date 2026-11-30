/** Catalog of events that already exist in the target environment (no create-event flow). */
export const PRECREATED_EVENTS = {
  membership_2026_27: {
    catalogKey: 'annual_convention_2026',
    eventName: '2026 Annual Convention',
    /** Support / Preview 8 — override with PRECREATED_EVENT_ID per environment. */
    eventId: 'dde3c0ed-dd7f-4699-8019-a7b8719b21da',
    notes: 'Default target for payment UI decouple / registration setup tests.',
  },
} as const;

export type PrecreatedEventCatalogKey = keyof typeof PRECREATED_EVENTS;

export const DEFAULT_PRECREATED_EVENT_KEY: PrecreatedEventCatalogKey = 'membership_2026_27';