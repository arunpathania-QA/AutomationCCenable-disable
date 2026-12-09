import type { PrecreatedEventTarget } from '../pages/Abstract/contracts/registration-setup.contracts';
import { isPaymentUiCreateEventMode } from './payment-ui-create-event-mode';
import { resolvePrecreatedEvent as resolveCatalogPrecreatedEvent } from './precreated-event-resolver';

let workerEventTarget: PrecreatedEventTarget | undefined;

export function setPaymentUiWorkerEventTarget(target: PrecreatedEventTarget): void {
  workerEventTarget = target;
}

export function clearPaymentUiWorkerEventTarget(): void {
  workerEventTarget = undefined;
}

export function getPaymentUiWorkerEventTarget(): PrecreatedEventTarget | undefined {
  return workerEventTarget;
}

/** Registration target: worker-created event when bootstrap ran, else catalog/env. */
export function resolvePaymentUiEventTarget(): PrecreatedEventTarget {
  if (workerEventTarget) {
    console.log(
      `[Payment UI] registration target: created event "${workerEventTarget.eventName}" (${workerEventTarget.eventId})`,
    );
    return workerEventTarget;
  }
  const catalog = resolveCatalogPrecreatedEvent();
  if (isPaymentUiCreateEventMode()) {
    console.warn(
      `[Payment UI] PAYMENT_UI_CREATE_EVENT=1 but using catalog event "${catalog.eventName}" (${catalog.eventId}). ` +
        'Admin bootstrap did not create an event — ensure LOGIN_USERNAME and LOGIN_PASSWORD are passed to the Payment UI pipeline step.',
    );
  } else {
    console.log(
      `[Payment UI] registration target: catalog event "${catalog.eventName}" (${catalog.eventId})`,
    );
  }
  return catalog;
}