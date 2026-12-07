import { expect, test } from '@playwright/test';
import { EventCreationOrchestrator } from '../../pages/Admin/event-creation.orchestrator';
import { annotateCase } from '../../utils/report-meta';
import { saveCreatedEventHandoff } from '../../utils/event-creation-handoff';

/**
 * Admin-only: creates a new event with registration enabled (no session/class creation).
 * Does not submit a registration. Output: playwright/.auth/created-event-handoff.json
 */
test.describe('Event creation (admin)', () => {
  test('TC-EVENT-CREATE-001 — create event ready for registration', async ({ page }) => {
    if (test.info().retry > 0) {
      throw new Error('Refusing to retry event creation (would create another real event).');
    }
    test.setTimeout(600_000);

    annotateCase({
      id: 'TC-EVENT-CREATE-001',
      title: 'Admin creates event with registration enabled',
      module: 'Events / Event creation',
      preconditions:
        'PAYMENT_UI_ADMIN_EMAIL/PASSWORD or LOGIN_USERNAME/LOGIN_PASSWORD; existing event type "Conference- New" (or EVENT_TYPE_NAME).',
      expected:
        'New event saved; registration enabled; handoff JSON written for Payment UI.',
      testData: {
        baseUrl: process.env.BASE_URL?.trim() ?? '',
      },
    });

    const orchestrator = new EventCreationOrchestrator(page);
    const handoff = await orchestrator.runFullSetup();
    saveCreatedEventHandoff(handoff);

    test.info().annotations.push({
      type: 'created-event',
      description: `eventId=${handoff.eventId} url=${handoff.eventUrl} name=${handoff.eventName}`,
    });

    expect(handoff.eventId).toBeTruthy();
    expect(handoff.eventUrl).toMatch(/\/pages\/events\//i);
  });
});