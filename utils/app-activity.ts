import { expect, Page, Request } from '@playwright/test';

/**
 * Knows whether the Engagifii application is still talking to its servers.
 *
 * Playwright's `waitForLoadState('networkidle')` is useless inside this single-page application: it only fires
 * once per page load, so after the first idle it returns immediately even while a wizard step is still loading
 * its data. Clicking then can be swallowed by the application (seen with "Next" on Step 1 and with "Register").
 * This tracker counts the application's own API requests that are still in flight, so a click can wait until the
 * page has really finished loading. Third-party traffic (analytics, Stripe) is ignored.
 */
const API_HOST = /\.azurewebsites\.net$/i;

/** Calls that only read or log; they are not a registration being submitted. */
const NOT_A_SUBMISSION = /TrackActivityStep|Permissions|preference|\/count\b|list|filters|\/Get[A-Za-z]*|\/track$/i;

export interface SeenRequest {
  at: number;
  method: string;
  path: string;
}

export class ActivityTracker {
  private readonly inFlight = new Set<Request>();
  private lastActivity = Date.now();
  /** Every non-GET request to the application's API, in order. */
  readonly writes: SeenRequest[] = [];

  constructor(page: Page) {
    const isApi = (request: Request): boolean => {
      try {
        return API_HOST.test(new URL(request.url()).host);
      } catch {
        return false;
      }
    };
    page.on('request', (request) => {
      if (!isApi(request)) return;
      this.inFlight.add(request);
      this.lastActivity = Date.now();
      if (request.method() !== 'GET' && request.method() !== 'OPTIONS') {
        this.writes.push({ at: Date.now(), method: request.method(), path: new URL(request.url()).pathname });
      }
    });
    const done = (request: Request): void => {
      if (this.inFlight.delete(request)) this.lastActivity = Date.now();
    };
    page.on('requestfinished', done);
    page.on('requestfailed', done);
  }

  /** No API request is running and none has started or finished for `quietMs`. */
  isIdle(quietMs: number): boolean {
    return this.inFlight.size === 0 && Date.now() - this.lastActivity >= quietMs;
  }

  /** Requests since `since` that look like data being saved (not reads, counts or logging). */
  submissionLikeSince(since: number): SeenRequest[] {
    return this.writes.filter((request) => request.at >= since && !NOT_A_SUBMISSION.test(request.path));
  }
}

const trackers = new WeakMap<Page, ActivityTracker>();

/** One tracker per page (the tests share one page, so it is created once and reused). */
export function activityTracker(page: Page): ActivityTracker {
  let tracker = trackers.get(page);
  if (!tracker) {
    tracker = new ActivityTracker(page);
    trackers.set(page, tracker);
  }
  return tracker;
}

/**
 * Waits until the application has been quiet for `quietMs`. Returns false if that did not happen within `timeout`
 * (the caller decides whether that matters). It never fails the test by itself.
 */
export async function waitForAppIdle(page: Page, quietMs = 1_000, timeout = 30_000): Promise<boolean> {
  const tracker = activityTracker(page);
  try {
    await expect
      .poll(() => tracker.isIdle(quietMs), { timeout, intervals: [100, 250, 500] })
      .toBe(true);
    return true;
  } catch {
    return false;
  }
}
