import fs from 'node:fs';
import path from 'node:path';

export type PaymentUiEnvironmentName = 'support' | 'preview8' | 'qa' | 'hotfix' | 'prod';

const ENVIRONMENTS: readonly PaymentUiEnvironmentName[] = [
  'support',
  'preview8',
  'qa',
  'hotfix',
  'prod',
];

const projectRoot = path.resolve(__dirname, '..');

function applyEnvFile(filePath: string, options?: { override?: boolean }) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!key || !value) continue;
    if (options?.override || !process.env[key]?.trim()) {
      process.env[key] = value;
    }
  }
}

function isEnvironmentName(value: string): value is PaymentUiEnvironmentName {
  return (ENVIRONMENTS as readonly string[]).includes(value);
}

/**
 * Payment UI env loader (does not use load-env.ts).
 * Requires BASE_URL plus either registrant creds or legacy admin LOGIN_*.
 */
export function loadPaymentUiEnvironment(): PaymentUiEnvironmentName {
  const selected = (process.env.TEST_ENV?.trim() || 'support').toLowerCase();
  if (!isEnvironmentName(selected)) {
    throw new Error(`TEST_ENV must be one of: ${ENVIRONMENTS.join(', ')}.`);
  }
  process.env.TEST_ENV = selected;

  const isCi = !!(process.env.CI?.trim() || process.env.TF_BUILD?.trim());
  const envFile = path.join(projectRoot, 'env', `${selected}.env`);
  if (!fs.existsSync(envFile)) {
    if (!isCi) {
      throw new Error(
        `Missing ${envFile}. Copy env/${selected}.env.example to env/${selected}.env (Preview 8: BASE_URL=https://aasb.engagifii-preview8.com/).`,
      );
    }
  } else {
    // Local: file wins over stale shell vars. CI/Azure: pipeline variables win; file only fills gaps (e.g. copied .example).
    applyEnvFile(envFile, { override: !isCi });
  }
  if (selected === 'support') {
    applyEnvFile(path.join(projectRoot, '.env'));
  }
  applyEnvFile(path.join(projectRoot, 'env', 'payment-ui', `${selected}.env`), { override: !isCi });

  if (!process.env.BASE_URL?.trim()) {
    throw new Error(
      `Missing BASE_URL for environment "${selected}". Copy env/${selected}.env.example to env/${selected}.env and set BASE_URL.`,
    );
  }

  const hasAdminLogin =
    !!process.env.LOGIN_USERNAME?.trim() && !!process.env.LOGIN_PASSWORD?.trim();
  const hasRegistrantLogin = !!process.env.PAYMENT_UI_REGISTRATION_PASSWORD?.trim();

  if (!hasAdminLogin && !hasRegistrantLogin) {
    throw new Error(
      `Missing credentials for "${selected}". Set PAYMENT_UI_REGISTRATION_PASSWORD in env/${selected}.env (Payment UI registrant login), or LOGIN_USERNAME and LOGIN_PASSWORD.`,
    );
  }

  const base = process.env.BASE_URL?.trim() ?? '';
  if (selected === 'preview8' && !/preview8/i.test(base)) {
    throw new Error(
      `Payment UI Preview 8 requires a preview8 BASE_URL in env/preview8.env. Current BASE_URL="${base}". Expected host containing "preview8" (e.g. https://aasb.engagifii-preview8.com/).`,
    );
  }

  console.log(`[Payment UI] TEST_ENV=${selected} BASE_URL=${base}`);

  return selected;
}

export function currentTestEnvironment(): PaymentUiEnvironmentName {
  const value = process.env.TEST_ENV?.trim()?.toLowerCase();
  if (value && isEnvironmentName(value)) {
    return value;
  }
  return 'support';
}