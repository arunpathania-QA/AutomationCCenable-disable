// Used by azure-pipelines.yml when SUITE is payment-ui or both.
// Validates Payment UI pipeline variables (names only; no secret values in logs).
// Keep ENVIRONMENT_HOSTS aligned with utils/env.ts for MOL tiers (support | qa | hotfix).
const ENVIRONMENT_HOSTS = {
  support: 'aasb.engagifii-support.com',
  qa: 'aasb.engagifii-qa.com',
  hotfix: 'aasb.engagifii-hotfix.com',
};
const registrantRequired = [
  'BASE_URL',
  'PAYMENT_UI_REGISTRATION_EMAIL',
  'PAYMENT_UI_REGISTRATION_PASSWORD',
  'PAYMENT_UI_PARTICIPANT_MATCH',
  'PAYMENT_UI_FINANCE_ORG_NAME',
];

function createEventModeEnabled() {
  const raw = (process.env.PAYMENT_UI_CREATE_EVENT || '1').trim().toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'no');
}

function adminPrepEnabled() {
  const raw = (process.env.PAYMENT_UI_ADMIN_PREP || '1').trim().toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'no');
}

const required = [...registrantRequired];
if (createEventModeEnabled() && adminPrepEnabled()) {
  required.push('LOGIN_USERNAME', 'LOGIN_PASSWORD');
}
const environment = (process.env.TEST_ENV || 'support').trim().toLowerCase();

function fail(message) {
  console.error(message);
  process.exit(1);
}

const expectedHost = ENVIRONMENT_HOSTS[environment];
if (!expectedHost) {
  fail(`Unknown TEST_ENV "${environment}" for Payment UI. Use support, qa, or hotfix in the pipeline.`);
}

const missing = required.filter((name) => {
  const value = (process.env[name] || '').trim();
  return !value || /^\$\([^)]*\)$/.test(value);
});
if (missing.length > 0) {
  const onlyPassword =
    missing.length === 1 && missing[0] === 'PAYMENT_UI_REGISTRATION_PASSWORD';
  fail(
    `Missing Payment UI variable(s) for "${environment}": ${missing.join(', ')}. ` +
      (onlyPassword
        ? 'Add PAYMENT_UI_REGISTRATION_PASSWORD (secret, same value on support/qa/hotfix) to Engagifii-MOL-' +
          `${environment === 'support' ? 'Support' : environment === 'qa' ? 'QA' : 'Hotfix'}. ` +
          'Other PAYMENT_UI_* and PRECREATED_* values are set in azure-pipelines.yml.'
        : 'Add missing names to the MOL variable group for this environment or azure-pipelines.yml. ') +
      (missing.some((n) => n.startsWith('LOGIN_'))
        ? ' With PAYMENT_UI_CREATE_EVENT=1, admin LOGIN_USERNAME/LOGIN_PASSWORD must reach the Payment UI test step (see azure-pipelines.yml env block). '
        : '') +
      'See docs/azure-devops-payment-ui-variables.md',
  );
}

let url;
try {
  url = new URL(process.env.BASE_URL.trim());
} catch {
  fail(`BASE_URL is not a valid URL. Expected https://${expectedHost}/.`);
}
if (url.protocol !== 'https:' || url.host.toLowerCase() !== expectedHost) {
  fail(
    `BASE_URL host "${url.host}" does not match "${environment}" (required host: ${expectedHost}).`,
  );
}

console.log(
  `Payment UI variable group for "${environment}": ${required.join(', ')} are set; BASE_URL host is ${expectedHost}.`,
);