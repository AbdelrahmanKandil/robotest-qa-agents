// Test-management adapters. Each one builds the payload for its provider from the same
// inputs (a story, its cases, a run report). Payload generation is implemented and tested;
// the HTTP calls are not, and the docs say so.
import { xray } from './xray.mjs';
import { zephyr } from './zephyr.mjs';
import { azureTestPlans } from './azure-test-plans.mjs';
import { clickup } from './clickup.mjs';

export const trackers = { xray, zephyr, 'azure-test-plans': azureTestPlans, clickup };

export function getTracker(id) {
  const t = trackers[id];
  if (!t) throw new Error(`unknown test management provider "${id}". Known: ${Object.keys(trackers).join(', ')}`);
  return t;
}
