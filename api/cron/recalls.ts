import { deps, json, requireCron, route } from '../_lib/core.js';
import { checkAndStore } from '../_lib/recalls.js';

/** Daily (Vercel cron): re-check assets not checked in the last 7 days against NHTSA / CPSC. */
async function run(req: Request): Promise<Response> {
  requireCron(req);
  const svc = deps.service();
  const cutoff = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data: assets } = await svc.from('assets')
    .select('id, user_id, category, manufacturer, model, model_year')
    .or(`recalls_checked_at.is.null,recalls_checked_at.lt.${cutoff}`)
    .not('manufacturer', 'is', null)
    .limit(40);
  let checked = 0, failed = 0;
  for (const a of assets ?? []) {
    try {
      const r = await checkAndStore(svc, a);
      if (r.checked) checked++;
    } catch (e) {
      failed++;
      console.error('[recalls] check failed', a.id, e instanceof Error ? e.message : e);
    }
  }
  return json({ candidates: assets?.length ?? 0, checked, failed });
}

export const GET = route(run);
