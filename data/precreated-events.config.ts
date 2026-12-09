/** Catalog of events that already exist in the target environment (no create-event flow). */
export const PRECREATED_EVENTS = {
  policy_pipeline_2026_27: {
    catalogKey: 'policy_pipeline_2026_27',
    eventName: '2026-2027 Policy Pipeline',
    /** Override with PRECREATED_EVENT_ID per environment when the UUID differs. */
    eventId: 'e5c6a717-6e94-4433-055e-08dee1d99de5',
    notes: 'Default target for Payment UI decouple / registration setup tests.',
  },
} as const;

export type PrecreatedEventCatalogKey = keyof typeof PRECREATED_EVENTS;

export const DEFAULT_PRECREATED_EVENT_KEY: PrecreatedEventCatalogKey = 'policy_pipeline_2026_27';