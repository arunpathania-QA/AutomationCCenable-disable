import type { PrecreatedEventTarget } from '../pages/Abstract/contracts/registration-setup.contracts';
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
  if (workerEventTarget) return workerEventTarget;
  return resolveCatalogPrecreatedEvent();
}