import fs from 'node:fs';
import path from 'node:path';
import type { CreatedEventHandoff } from '../pages/Admin/event-creation.orchestrator';

const AUTH_DIR = path.resolve(__dirname, '..', 'playwright', '.auth');
export const EVENT_CREATION_HANDOFF_PATH = path.join(AUTH_DIR, 'created-event-handoff.json');

export function saveCreatedEventHandoff(payload: CreatedEventHandoff): CreatedEventHandoff {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(EVENT_CREATION_HANDOFF_PATH, JSON.stringify(payload, null, 2));
  return payload;
}

export function readCreatedEventHandoff(): CreatedEventHandoff {
  if (!fs.existsSync(EVENT_CREATION_HANDOFF_PATH)) {
    throw new Error(
      `No created event handoff at ${EVENT_CREATION_HANDOFF_PATH}. Run tests/Admin/event-creation.spec.ts first.`,
    );
  }
  return JSON.parse(fs.readFileSync(EVENT_CREATION_HANDOFF_PATH, 'utf8')) as CreatedEventHandoff;
}