/** Demo mode only: answers /api calls locally. Live services (AI, NHTSA, CPSC) are not called. */
import { screenHazard, starterSteps } from '../domain/logic';
import type { Barrier } from '../domain/types';
import { demoInsertStuck } from './fakeSupabase';

const logStuck = (b: Record<string, unknown>) => demoInsertStuck(String(b.task ?? ''), String(b.barrier ?? 'start'));

export async function fakeApi(path: string, body: Record<string, unknown> = {}): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 250));
  switch (path) {
    case 'health':
      return { ok: true, ai: false, push: false };
    case 'ai/breakdown':
      return { steps: starterSteps(String(body.task ?? 'this'), (body.barrier as Barrier) ?? 'start'), source: 'starter', log_id: logStuck(body) };
    case 'assets/recalls':
      return { checked: false, reason: 'Demo copy: live NHTSA and CPSC checks run in the deployed app.' };
    case 'assets/troubleshoot': {
      const hazard = body.safety === 'yes' || screenHazard(String(body.description ?? '')).hazard;
      return hazard
        ? { mode: 'stop', matched: [], message: 'Stop using it. Turn it off or unplug it only if that is safe. Leave the area if you smell gas or see smoke, and call 911 for any immediate danger.' }
        : { mode: 'no_source', message: 'There is no manual on file for this item, so I won\'t guess. Upload the manual, or contact the manufacturer with the model number and any error code.' };
    }
    default:
      throw Object.assign(new Error('Not available in the demo copy. This works in the deployed app.'), { status: 503 });
  }
}
