import { test as base } from '@playwright/test';
import { getPaymentUiRegistrationUser } from '../data/payment-ui-registration-user';
import { getAdminUser } from '../data/users';
import { HomePage } from '../pages/home.page';
import { LoginPage } from '../pages/login.page';
import { PaymentInvocationGuardStub } from '../pages/MyTransactionPaget/payment-invocation-guard.stub';
import { DirectPrecreatedEventAccessPage } from '../pages/RegistrationtProcess/direct-precreated-event-access.page';
import { RegistrantLoginPage } from '../pages/RegistrationtProcess/registrant-login.page';
import { RegistrationWizardFlowResolver } from '../pages/RegistrationtProcess/registration-wizard-flow.resolver';
import { StubRegistrationWizardFlow } from '../pages/RegistrationtProcess/registration-wizard-flow.stub';
import type { IPaymentInvocationGuard } from '../pages/Abstract/contracts/payment-guard.contracts';
import type {
  IPrecreatedEventAccess,
  IRegistrationWizardFlow,
} from '../pages/Abstract/contracts/registration-setup.contracts';
type PrecreatedEventFixtures = {
  loginPage: LoginPage;
  homePage: HomePage;
  precreatedEventAccess: IPrecreatedEventAccess;
  registrationWizardFlow: IRegistrationWizardFlow;
  registrationWizardResolver: RegistrationWizardFlowResolver;
  paymentGuard: IPaymentInvocationGuard;
};

export const test = base.extend<PrecreatedEventFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  precreatedEventAccess: async ({ page }, use) => {
    await use(new DirectPrecreatedEventAccessPage(page));
  },
  registrationWizardFlow: async ({}, use) => {
    await use(new StubRegistrationWizardFlow());
  },
  registrationWizardResolver: async ({ page }, use) => {
    await use(new RegistrationWizardFlowResolver(page));
  },
  paymentGuard: async ({}, use) => {
    await use(new PaymentInvocationGuardStub());
  },
});

export { expect } from '@playwright/test';

export async function signInAsAdmin(loginPage: LoginPage, homePage: HomePage): Promise<void> {
  const { username, password } = getAdminUser();
  await loginPage.open();
  await loginPage.login(username, password);
  await homePage.expectWelcome();
}

export async function signInAsRegistrationUser(page: import('@playwright/test').Page, homePage: HomePage): Promise<void> {
  const { email, password } = getPaymentUiRegistrationUser();
  const registrantLogin = new RegistrantLoginPage(page);
  await registrantLogin.open();
  await registrantLogin.login(email, password);
  await homePage.expectWelcome();
}