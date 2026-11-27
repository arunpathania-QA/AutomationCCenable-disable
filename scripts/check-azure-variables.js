// Used by azure-pipelines.yml. Checks that the three required settings reached the job, and that BASE_URL belongs to
// the selected environment, BEFORE any test runs.
// It prints variable NAMES, the environment name and (only when the URL is wrong) host names - never a user name,
// a password or any other value - so no credential can reach the log.
//
// Azure DevOps leaves the text "$(NAME)" in place when a variable does not exist in the selected variable group,
// so that text counts as "missing" too.
//
// Keep ENVIRONMENT_HOSTS identical to utils/env.ts.
const ENVIRONMENT_HOSTS = {
  support: 'aasb.engagifii-support.com',
  qa: 'aasb.engagifii-qa.com',
  hotfix: 'aasb.engagifii-hotfix.com',
};
const required = ['BASE_URL', 'LOGIN_USERNAME', 'LOGIN_PASSWORD'];
const environment = (process.env.TEST_ENV || 'support').trim().toLowerCase();

function fail(message) {
  console.error(message);
  process.exit(1);
}

const expectedHost = ENVIRONMENT_HOSTS[environment];
if (!expectedHost) {
  fail(`Unknown TEST_ENV "${environment}". Use one of: ${Object.keys(ENVIRONMENT_HOSTS).join(', ')}.`);
}

const missing = required.filter((name) => {
  const value = (process.env[name] || '').trim();
  return !value || /^\$\([^)]*\)$/.test(value);
});
if (missing.length > 0) {
  fail(
    `Missing variable(s) for the "${environment}" environment: ${missing.join(', ')}. ` +
      'Add them to the Azure DevOps variable group of the selected environment ' +
      '(Engagifii-MOL-Support, Engagifii-MOL-QA or Engagifii-MOL-Hotfix) ' +
      '(LOGIN_USERNAME and LOGIN_PASSWORD are the same in every group; only BASE_URL differs) ' +
      'and authorize the pipeline to use it.'
  );
}

let url;
try {
  url = new URL(process.env.BASE_URL.trim());
} catch {
  fail(`BASE_URL in the selected MOL variable group is not a valid URL. Expected https://${expectedHost}/.`);
}
if (url.protocol !== 'https:' || url.host.toLowerCase() !== expectedHost) {
  fail(
    `BASE_URL in the selected MOL variable group does not match the "${environment}" environment: ` +
      `its host is "${url.host}" but "${expectedHost}" is required.`
  );
}

console.log(
  `Variable group for "${environment}": ${required.join(', ')} are all set and BASE_URL host is ${expectedHost} ` +
    '(credential values are not shown).'
);
