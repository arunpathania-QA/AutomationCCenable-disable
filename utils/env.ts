import * as dotenv from 'dotenv';
import * as path from 'path';

/**
 * Loads environment variables once.
 *
 * ONE codebase serves every environment. The environment is chosen with TEST_ENV (support | qa | hotfix, default
 * "support") and always uses the SAME three variable names:
 *
 *   BASE_URL, LOGIN_USERNAME, LOGIN_PASSWORD
 *
 * Only BASE_URL differs between the environments. LOGIN_USERNAME and LOGIN_PASSWORD are the same everywhere.
 *
 * - In Azure DevOps they come from the variable group of the selected environment
 *   (Engagifii-MOL-Support / Engagifii-MOL-QA / Engagifii-MOL-Hotfix) and are set as process environment variables.
 * - Locally they come from ".env.<TEST_ENV>" (for example ".env.qa", holding only BASE_URL) and then ".env"
 *   (shared credentials; also the Support BASE_URL). Values that are already set (for example by Azure DevOps) are
 *   never overwritten by a file.
 *
 * SAFETY: BASE_URL must belong to the selected environment (see ENVIRONMENT_HOSTS). QA and Hotfix must set it
 * explicitly - they never fall back to the Support URL - and a URL of another environment is rejected before any
 * browser is launched (playwright.config.ts reads it while loading the configuration).
 */
export const ENVIRONMENTS = ['support', 'qa', 'hotfix'] as const;
export type EnvironmentName = (typeof ENVIRONMENTS)[number];

/** The only host each environment may use. */
export const ENVIRONMENT_HOSTS: Record<EnvironmentName, string> = {
  support: 'aasb.engagifii-support.com',
  qa: 'aasb.engagifii-qa.com',
  hotfix: 'aasb.engagifii-hotfix.com',
};

/** The selected environment. Anything other than support / qa / hotfix stops the run before anything is done. */
export function getEnvName(): EnvironmentName {
  const raw = (process.env.TEST_ENV ?? '').trim().toLowerCase();
  if (!raw) return 'support';
  if ((ENVIRONMENTS as readonly string[]).includes(raw)) return raw as EnvironmentName;
  throw new Error(`Unknown TEST_ENV "${raw}". Use one of: ${ENVIRONMENTS.join(', ')} (or leave it unset for support).`);
}

const root = path.resolve(__dirname, '..');
const envName = getEnvName();
if (process.env.TEST_ENV) {
  dotenv.config({ path: path.join(root, `.env.${envName}`) });
}
dotenv.config({ path: path.join(root, '.env') });

export interface EnvConfig {
  baseUrl: string;
  username: string;
  password: string;
}

const PLACEHOLDER = /your-mol-(username|password)-here/i;
/** Azure DevOps leaves "$(NAME)" in place when a variable does not exist in the selected variable group. */
const UNRESOLVED_AZURE_MACRO = /^\$\([^)]*\)$/;

/**
 * The base URL of the SELECTED environment, validated. Throws (without printing any credential) when
 * - QA or Hotfix has no BASE_URL (Support alone may use its default URL), or
 * - BASE_URL is not an https URL, or
 * - its host is not the host of the selected environment (for example the Support URL while TEST_ENV=qa).
 */
export function getBaseUrl(): string {
  const environment = getEnvName();
  const expectedHost = ENVIRONMENT_HOSTS[environment];
  const raw = process.env.BASE_URL?.trim() ?? '';
  const value = raw && !UNRESOLVED_AZURE_MACRO.test(raw) ? raw : '';

  if (!value) {
    if (environment === 'support') return `https://${expectedHost}/`;
    throw new Error(
      `BASE_URL is not set for the "${environment}" environment. It is never taken from Support. ` +
        `Set BASE_URL=https://${expectedHost}/ in ".env.${environment}" (locally) or in the Azure DevOps variable ` +
        `group "Engagifii-MOL-${environment === 'qa' ? 'QA' : environment === 'hotfix' ? 'Hotfix' : 'Support'}".`
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`BASE_URL for the "${environment}" environment is not a valid URL. Expected https://${expectedHost}/.`);
  }
  if (url.protocol !== 'https:' || url.host.toLowerCase() !== expectedHost) {
    throw new Error(
      `BASE_URL does not match the "${environment}" environment: its host is "${url.host}" but "${expectedHost}" ` +
        'is required. Refusing to start the browser. Check ".env.' + environment + '" or the selected MOL variable group ' +
        '(Engagifii-MOL-Support, Engagifii-MOL-QA or Engagifii-MOL-Hotfix), and TEST_ENV.'
    );
  }
  return url.toString();
}

/** "<environment> -> <host>": the environment and the host only. Never the user name or password. */
export function describeEnvironment(): string {
  return `${getEnvName()} -> ${new URL(getBaseUrl()).host}`;
}

/**
 * Returns the validated settings. Error messages only mention the variable
 * NAMES - never the values - so secrets cannot leak into logs.
 * The credentials are shared by all environments.
 */
export function getEnvConfig(): EnvConfig {
  const baseUrl = getBaseUrl(); // validated for the selected environment
  const username = process.env.LOGIN_USERNAME?.trim() ?? '';
  const password = process.env.LOGIN_PASSWORD ?? '';

  const invalid = (value: string): boolean => !value || PLACEHOLDER.test(value) || UNRESOLVED_AZURE_MACRO.test(value);
  const missing: string[] = [];
  if (invalid(username)) missing.push('LOGIN_USERNAME');
  if (invalid(password)) missing.push('LOGIN_PASSWORD');

  if (missing.length > 0) {
    throw new Error(
      `Missing value(s) for the "${getEnvName()}" environment: ${missing.join(', ')}. ` +
        'The credentials are the same in every environment: enter them in the ".env" file locally; in Azure ' +
        'DevOps, add them to the variable group of the selected environment ' +
        '(Engagifii-MOL-Support, Engagifii-MOL-QA or Engagifii-MOL-Hotfix).'
    );
  }

  return { baseUrl, username, password };
}
