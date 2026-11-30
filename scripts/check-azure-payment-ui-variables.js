// Used by azure-pipelines.yml when SUITE is payment-ui or both.
// Validates Payment UI pipeline variables (names only; no secret values in logs).
// Keep ENVIRONMENT_HOSTS aligned with utils/env.ts for MOL tiers (support | qa | hotfix).
const ENVIRONMENT_HOSTS = {
  support: 'aasb.engagifii-support.com',
  qa: 'aasb.engagifii-qa.com',
  hotfix: 'aasb.engagifii-hotfix.com',
};
const required = [
  'BASE_URL',
  'PAYMENT_UI_REGISTRATION_EMAIL',
  'PAYMENT_UI_REGISTRATION_PASSWORD',
  'PAYMENT_UI_PARTICIPANT_MATCH',
  'PAYMENT_UI_FINANCE_ORG_NAME',
];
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
  fail(
    `Missing Payment UI variable(s) for "${environment}": ${missing.join(', ')}. ` +
      'Add them to the same MOL variable group for this environment (Engagifii-MOL-Support / QA / Hotfix) ' +
      'and authorize the pipeline.',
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