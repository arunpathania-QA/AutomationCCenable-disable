import { expect, type Page } from '@playwright/test';
import {
  buildEventSetupData,
  type EventSetupData,
} from '../../data/event-creation.data';
import { getPaymentUiAdminUser } from '../../data/payment-ui-admin-user';
import { dateLabel } from '../../utils/report-meta';
import { EventDetailsPage } from '../event-details.page';
import { EventsPage } from '../events.page';
import { HomePage } from '../home.page';
import { LoginPage } from '../login.page';
import { NavigationPage } from '../navigation.page';
import { paymentUiAdminPrepOptionsFromEnv } from '../../data/payment-ui-admin-prep.config';
import { PaymentUiAdminPrepPage } from './payment-ui-admin-prep.page';

export type CreatedEventHandoff = {
  eventId: string;
  eventUrl: string;
  eventName: string;
  eventTypeName: string;
  /** Omitted when admin setup skips session/class creation (Payment UI create mode). */
  sessionName?: string;
  className?: string;
  scheduleDateLabel: string;
  createdAt: string;
  /** True when General-tab visibility was set to Everyone during admin create. */
  visibilityEveryone?: boolean;
};

/**
 * Admin: add event (existing type) → registration setup → Everyone visibility.
 * Does not create sessions, classes, event types, workflows, or register a participant.
 */
export class EventCreationOrchestrator {
  private readonly loginPage: LoginPage;
  private readonly homePage: HomePage;
  private readonly navigation: NavigationPage;
  private readonly eventsPage: EventsPage;
  private readonly eventDetailsPage: EventDetailsPage;

  constructor(private readonly page: Page) {
    this.loginPage = new LoginPage(page);
    this.homePage = new HomePage(page);
    this.navigation = new NavigationPage(page);
    this.eventsPage = new EventsPage(page);
    this.eventDetailsPage = new EventDetailsPage(page);
  }

  async loginAsAdmin() {
    const { email, password } = getPaymentUiAdminUser();
    await this.loginPage.open();
    await this.loginPage.login(email, password);
    await this.homePage.open();
    await this.homePage.expectWelcome();
    await this.homePage.expectAdminSettingsMenu();
    const signedIn = await this.homePage.welcomeHeading.innerText().catch(() => '');
    console.log(
      `[Admin login] complete — this signed-in admin will create the event. welcome="${signedIn.replace(/\s+/g, ' ').trim()}" url=${this.page.url()}`,
    );
    await this.page
      .addStyleTag({
        content: '#hubspot-messages-iframe-container{display:none!important;pointer-events:none!important}',
      })
      .catch(() => undefined);
  }

  async createEventReadyForRegistration(setup?: EventSetupData): Promise<CreatedEventHandoff> {
    const data = setup ?? buildEventSetupData();

    console.log(`[Event navigation] opening All Events list from url=${this.page.url()}`);
    await this.navigation.goToAllEvents();
    const savedEvent = await this.eventsPage.createEvent({
      name: data.eventName,
      eventTypeName: data.eventTypeName,
      defaultPrice: data.defaultPrice,
      scheduleDate: data.scheduleDate,
    });

    expect(savedEvent.eventId).toBeTruthy();
    expect(this.page.url()).toContain(savedEvent.eventId);

    if (!this.page.url().includes(savedEvent.eventId)) {
      await this.page.goto(savedEvent.eventUrl);
      await expect(this.page).toHaveURL(new RegExp(savedEvent.eventId, 'i'));
    }

    await this.eventDetailsPage.configureRegistration({
      registrantCount: data.registrantCount,
      registrationEndDate: data.registrationEndDate,
    });
    await this.eventDetailsPage.expectRegistrationEnabled();

    console.log('[Event creation] setting visibility to Everyone on new event');
    const prep = new PaymentUiAdminPrepPage(this.page);
    await prep.ensureEventVisibleToEveryone(paymentUiAdminPrepOptionsFromEnv(savedEvent.eventId));

    return {
      eventId: savedEvent.eventId,
      eventUrl: savedEvent.eventUrl,
      eventName: savedEvent.eventName,
      eventTypeName: savedEvent.eventTypeName,
      scheduleDateLabel: dateLabel(data.scheduleDate),
      createdAt: new Date().toISOString(),
      visibilityEveryone: true,
    };
  }

  /** Login + full create. */
  async runFullSetup(setup?: EventSetupData): Promise<CreatedEventHandoff> {
    await this.loginAsAdmin();
    return this.createEventReadyForRegistration(setup);
  }
}