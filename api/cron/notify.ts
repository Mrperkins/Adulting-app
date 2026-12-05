import { deps, json, requireCron, route } from '../_lib/core.js';

const MAX_LATE_MS = 6 * 3600_000; // after downtime, don't blast reminders that are hours old

/** Called every 5 minutes by Supabase pg_cron. Sends due reminders as Web Push notifications. */
async function run(req: Request): Promise<Response> {
  requireCron(req);
  const svc = deps.service();
  // Keep subscription renewal dates current so their warnings keep coming.
  await svc.rpc('roll_subscription_renewals');
  const now = Date.now();
  const { data: due, error } = await svc.from('reminders')
    .select('id, user_id, kind, title, body, url, fire_at')
    .is('sent_at', null).lte('fire_at', new Date(now).toISOString())
    .order('fire_at').limit(300);
  if (error) throw new Error('reminder query failed: ' + error.message);
  if (!due?.length) return json({ reminders: 0, delivered: 0 });

  const userIds = [...new Set(due.map((r) => r.user_id))];
  const { data: subs } = await svc.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', userIds);
  const dead = new Set<string>();
  let delivered = 0;

  for (const r of due) {
    let count = 0;
    if (now - Date.parse(r.fire_at) <= MAX_LATE_MS) {
      const payload = JSON.stringify({ title: r.title, body: r.body ?? '', url: r.url ?? '/', tag: `${r.kind}-${r.id}` });
      for (const s of (subs ?? []).filter((x) => x.user_id === r.user_id && !dead.has(x.id))) {
        try {
          await deps.sendPush(s, payload);
          count++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) dead.add(s.id);
          else console.error('[notify] push failed', code);
        }
      }
    }
    delivered += count;
    await svc.from('reminders').update({ sent_at: new Date().toISOString(), delivered: count }).eq('id', r.id);
  }
  if (dead.size) await svc.from('push_subscriptions').delete().in('id', [...dead]);
  return json({ reminders: due.length, delivered, removed_subscriptions: dead.size });
}

export const GET = route(run);
export const POST = route(run);
