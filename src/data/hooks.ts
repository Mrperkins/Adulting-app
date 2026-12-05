import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { must, supabase } from '../lib/supabase';
import { addDays, localDate } from '../domain/logic';
import type {
  Asset, AssetDocument, BarrierLog, CalendarEvent, Capture, Commitment, MaintenanceItem, Profile, Project, Recall,
  ProtocolRun, Reward, RewardClaim, Routine, ServiceRecord, Subscription, Task, VaultDocument, VaultKind,
} from '../domain/types';
import type { PlannedTask } from '../domain/protocols';

/* ---------------- Profile ---------------- */

export function useProfile() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => must(await supabase.from('profiles').select('*').single()) as Profile,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Profile>) => {
      const { data: u } = await supabase.auth.getUser();
      return must(await supabase.from('profiles').update(patch).eq('id', u.user!.id).select('*').single()) as Profile;
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ['profile'] });
      const prev = qc.getQueryData<Profile>(['profile']);
      if (prev) qc.setQueryData(['profile'], { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _p, ctx) => ctx?.prev && qc.setQueryData(['profile'], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}

export function useToday(): string {
  const { data } = useProfile();
  return localDate(data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
}

/* ---------------- Generic mutation helper ---------------- */

export function useAction<A, R = unknown>(fn: (a: A) => Promise<R>, invalidate: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: k }))),
  });
}

/* ---------------- Tasks ---------------- */

export function useTasks() {
  return useQuery({
    queryKey: ['tasks'],
    queryFn: async () => must(await supabase.from('tasks').select('*').eq('status', 'open').order('due_on', { nullsFirst: false }).limit(500)) as Task[],
  });
}

export function useDoneTasks(sinceIso: string) {
  return useQuery({
    queryKey: ['tasks-done', sinceIso],
    queryFn: async () => must(await supabase.from('tasks').select('id, area, completed_at').eq('status', 'done').gte('completed_at', sinceIso).limit(2000)) as Pick<Task, 'id' | 'area' | 'completed_at'>[],
  });
}

export const taskActions = {
  add: async (t: Partial<Task>) => must(await supabase.from('tasks').insert(t).select('*').single()) as Task,
  complete: async (id: string) => must(await supabase.rpc('complete_task', { p_id: id })),
  drop: async (id: string) => must(await supabase.from('tasks').update({ status: 'dropped' }).eq('id', id)),
  update: async ({ id, ...patch }: Partial<Task> & { id: string }) => must(await supabase.from('tasks').update(patch).eq('id', id)),
};

/* ---------------- Daily Commitment Lock ---------------- */

export function useCommitment(date: string) {
  return useQuery({
    queryKey: ['commitment', date],
    queryFn: async () => must(await supabase.from('commitments').select('*').eq('for_date', date).maybeSingle()) as Commitment | null,
  });
}

export const commitmentActions = {
  lock: async (c: { for_date: string; title: string; routine_id?: string | null; task_id?: string | null }) =>
    must(await supabase.from('commitments').insert(c).select('*').single()) as Commitment,
  start: async (id: string) => must(await supabase.from('commitments').update({ status: 'started', started_at: new Date().toISOString() }).eq('id', id)),
  complete: async (id: string) => must(await supabase.rpc('complete_commitment', { p_id: id })),
  miss: async ({ id, reason }: { id: string; reason: string }) => must(await supabase.rpc('miss_commitment', { p_id: id, p_reason: reason })),
  shrink: async ({ id, title }: { id: string; title: string }) =>
    must(await supabase.from('commitments').update({ title: title.startsWith('10 min: ') ? title : `10 min: ${title}`, shrunk: true, status: 'locked' }).eq('id', id)),
  release: async (id: string) => must(await supabase.from('commitments').delete().eq('id', id)),
};

export function useStreak(date: string) {
  return useQuery({
    queryKey: ['streak', date],
    queryFn: async () => must(await supabase.rpc('commitment_streak', { p_today: date })) as number,
  });
}

export function useXp() {
  return useQuery({
    queryKey: ['xp'],
    queryFn: async () => {
      const rows = must(await supabase.from('xp_events').select('amount').limit(10000)) as { amount: number }[];
      return rows.reduce((s, r) => s + r.amount, 0);
    },
  });
}

/* ---------------- Barriers ---------------- */

export function useBarrierLogs() {
  return useQuery({
    queryKey: ['barriers'],
    queryFn: async () => must(await supabase.from('barrier_logs').select('*').order('occurred_at', { ascending: false }).limit(200)) as BarrierLog[],
  });
}

/* ---------------- Projects ---------------- */

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: async () => must(await supabase.from('projects').select('*').neq('status', 'done').order('updated_at', { ascending: false })) as Project[],
  });
}

export const projectActions = {
  add: async (p: { name: string; purpose?: string | null; status: 'active' | 'hangar'; resume_note?: string | null }) =>
    must(await supabase.from('projects').insert(p)),
  update: async ({ id, ...patch }: Partial<Project> & { id: string }) => must(await supabase.from('projects').update(patch).eq('id', id)),
};

/* ---------------- Routines ---------------- */

export function useRoutines() {
  return useQuery({
    queryKey: ['routines'],
    queryFn: async () => must(await supabase.from('routines').select('*').order('created_at')) as Routine[],
  });
}

export const routineActions = {
  add: async (r: { name: string; cadence: Routine['cadence']; steps: string[] }) => must(await supabase.from('routines').insert(r)),
  remove: async (id: string) => must(await supabase.from('routines').delete().eq('id', id)),
};

/* ---------------- Events ---------------- */

export function useEvents(fromDate: string, days = 7) {
  return useQuery({
    queryKey: ['events', fromDate, days],
    queryFn: async () => must(await supabase.from('events').select('*')
      .gte('starts_at', new Date(fromDate + 'T00:00:00').toISOString())
      .lt('starts_at', new Date(addDays(fromDate, days) + 'T00:00:00').toISOString())
      .order('starts_at')) as CalendarEvent[],
  });
}

export const eventActions = {
  add: async (e: { title: string; starts_at: string; duration_minutes: number; remind_minutes_before: number | null }) =>
    must(await supabase.from('events').insert(e)),
  remove: async (id: string) => must(await supabase.from('events').delete().eq('id', id)),
};

/* ---------------- Captures ---------------- */

export function useCaptures() {
  return useQuery({
    queryKey: ['captures'],
    queryFn: async () => must(await supabase.from('captures').select('*').is('processed_at', null).order('created_at', { ascending: false })) as Capture[],
  });
}

export const captureActions = {
  add: async (body: string) => must(await supabase.from('captures').insert({ body })),
  toTask: async (c: Capture) => {
    must(await supabase.from('tasks').insert({ title: c.body.slice(0, 300), source: 'capture', energy: 'low' }));
    must(await supabase.from('captures').update({ processed_at: new Date().toISOString() }).eq('id', c.id));
  },
  dismiss: async (id: string) => must(await supabase.from('captures').update({ processed_at: new Date().toISOString() }).eq('id', id)),
};

/* ---------------- Assets ---------------- */

export function useAssets() {
  return useQuery({
    queryKey: ['assets'],
    queryFn: async () => must(await supabase.from('assets').select('*').order('created_at')) as Asset[],
  });
}

export interface AssetBundle {
  asset: Asset;
  items: MaintenanceItem[];
  records: ServiceRecord[];
  recalls: Recall[];
  docs: AssetDocument[];
}

export function useAsset(id: string) {
  return useQuery({
    queryKey: ['asset', id],
    queryFn: async (): Promise<AssetBundle> => {
      const [asset, items, records, recalls, docs] = await Promise.all([
        supabase.from('assets').select('*').eq('id', id).single(),
        supabase.from('maintenance_items').select('*').eq('asset_id', id).neq('status', 'dismissed').order('created_at'),
        supabase.from('service_records').select('*').eq('asset_id', id).order('performed_on', { ascending: false }),
        supabase.from('recalls').select('*').eq('asset_id', id).order('recall_date', { ascending: false }),
        supabase.from('asset_documents').select('id, asset_id, kind, title, storage_path, page_count, extracted_at, expires_on').eq('asset_id', id),
      ]);
      return {
        asset: must(asset) as Asset, items: must(items) as MaintenanceItem[], records: must(records) as ServiceRecord[],
        recalls: must(recalls) as Recall[], docs: must(docs) as AssetDocument[],
      };
    },
  });
}

export function useOpenRecalls() {
  return useQuery({
    queryKey: ['recalls-open'],
    queryFn: async () => must(await supabase.from('recalls').select('id, asset_id, title').eq('status', 'new')) as Pick<Recall, 'id' | 'asset_id' | 'title'>[],
  });
}

export function useDueMaintenance(untilDate: string) {
  return useQuery({
    queryKey: ['maintenance-due', untilDate],
    queryFn: async () => must(await supabase.from('maintenance_items').select('id, asset_id, task, next_due_on').eq('status', 'active').lte('next_due_on', untilDate)) as Pick<MaintenanceItem, 'id' | 'asset_id' | 'task' | 'next_due_on'>[],
  });
}

export const assetActions = {
  add: async (a: Partial<Asset>) => must(await supabase.from('assets').insert(a).select('*').single()) as Asset,
  update: async ({ id, ...patch }: Partial<Asset> & { id: string }) => must(await supabase.from('assets').update(patch).eq('id', id)),
  remove: async (id: string) => must(await supabase.from('assets').delete().eq('id', id)),
  addItem: async (m: { asset_id: string; task: string; interval_value: number | null; interval_unit: MaintenanceItem['interval_unit'] }) =>
    must(await supabase.from('maintenance_items').insert({ ...m, source: 'user', status: 'active' })),
  setItemStatus: async ({ id, status }: { id: string; status: MaintenanceItem['status'] }) =>
    must(await supabase.from('maintenance_items').update({ status }).eq('id', id)),
  addRecord: async (r: { asset_id: string; maintenance_item_id: string | null; performed_on: string; odometer: number | null; description: string; vendor: string | null; cost: number | null }) =>
    must(await supabase.from('service_records').insert(r)),
  setRecall: async ({ id, status }: { id: string; status: Recall['status'] }) => must(await supabase.from('recalls').update({ status }).eq('id', id)),
  uploadManual: async ({ asset_id, file, title }: { asset_id: string; file: File; title: string }) => {
    const { data: u } = await supabase.auth.getUser();
    const path = `${u.user!.id}/${asset_id}/${crypto.randomUUID()}.pdf`;
    const up = await supabase.storage.from('documents').upload(path, file, { contentType: 'application/pdf' });
    if (up.error) throw new Error(up.error.message);
    return must(await supabase.from('asset_documents').insert({ asset_id, kind: 'manual', title, storage_path: path }).select('id').single()) as { id: string };
  },
  openDocument: async (path: string) => {
    const { data, error } = await supabase.storage.from('documents').createSignedUrl(path, 300);
    if (error) throw new Error(error.message);
    return data.signedUrl;
  },
};

/* ---------------- Export (user-owned backup) ---------------- */

export async function exportAll(): Promise<Blob> {
  const tables = ['profiles', 'tasks', 'commitments', 'barrier_logs', 'projects', 'routines', 'events', 'captures', 'xp_events',
    'assets', 'maintenance_items', 'service_records', 'recalls', 'asset_documents', 'subscriptions', 'protocol_runs', 'rewards', 'reward_claims'];
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), app: 'ADULTING_OS', version: 1 };
  for (const t of tables) {
    const sel = t === 'asset_documents' ? 'id, asset_id, kind, title, storage_path, page_count, expires_on, notes, created_at' : '*';
    out[t] = must(await supabase.from(t).select(sel).limit(10000));
  }
  return new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
}

/* ---------------- Life Vault ---------------- */

const VAULT_KINDS = ['id', 'insurance', 'medical', 'vehicle', 'home', 'legal', 'finance', 'warranty', 'other'];

export function useVault() {
  return useQuery({
    queryKey: ['vault'],
    queryFn: async () => must(await supabase.from('asset_documents')
      .select('id, kind, title, storage_path, expires_on, remind_days_before, notes, created_at')
      .in('kind', VAULT_KINDS).is('asset_id', null)) as VaultDocument[],
  });
}

export const vaultActions = {
  add: async ({ file, ...doc }: { kind: VaultKind; title: string; expires_on: string | null; remind_days_before: number; notes: string | null; file: File | null }) => {
    let storage_path: string | null = null;
    if (file) {
      const { data: u } = await supabase.auth.getUser();
      const ext = (file.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5);
      storage_path = `${u.user!.id}/vault/${crypto.randomUUID ? crypto.randomUUID() : Date.now()}.${ext}`;
      const up = await supabase.storage.from('documents').upload(storage_path, file, { contentType: file.type || undefined });
      if (up.error) throw new Error(up.error.message);
    }
    return must(await supabase.from('asset_documents').insert({ ...doc, asset_id: null, storage_path }));
  },
  update: async ({ id, ...patch }: Partial<VaultDocument> & { id: string }) => must(await supabase.from('asset_documents').update(patch).eq('id', id)),
  remove: async (d: Pick<VaultDocument, 'id' | 'storage_path'>) => {
    if (d.storage_path) await supabase.storage.from('documents').remove([d.storage_path]);
    return must(await supabase.from('asset_documents').delete().eq('id', d.id));
  },
};

/* ---------------- Sub Slayer ---------------- */

export function useSubscriptions() {
  return useQuery({
    queryKey: ['subscriptions'],
    queryFn: async () => must(await supabase.from('subscriptions').select('*').order('next_renewal')) as Subscription[],
  });
}

export const subscriptionActions = {
  add: async (s: Omit<Subscription, 'id' | 'status' | 'cancelled_on'>) => must(await supabase.from('subscriptions').insert(s)),
  update: async ({ id, ...patch }: Partial<Subscription> & { id: string }) => must(await supabase.from('subscriptions').update(patch).eq('id', id)),
  remove: async (id: string) => must(await supabase.from('subscriptions').delete().eq('id', id)),
};

/* ---------------- Life Protocols ---------------- */

export function useProtocolRuns() {
  return useQuery({
    queryKey: ['protocol-runs'],
    queryFn: async () => {
      const runs = must(await supabase.from('protocol_runs').select('*').neq('status', 'cancelled').order('target_date')) as ProtocolRun[];
      if (!runs.length) return [] as (ProtocolRun & { done: number; total: number })[];
      const tasks = must(await supabase.from('tasks').select('protocol_run_id, status').in('protocol_run_id', runs.map((r) => r.id))) as { protocol_run_id: string; status: string }[];
      return runs.map((r) => {
        const mine = tasks.filter((t) => t.protocol_run_id === r.id && t.status !== 'dropped');
        return { ...r, total: mine.length, done: mine.filter((t) => t.status === 'done').length };
      });
    },
  });
}

export const protocolActions = {
  apply: async ({ key, name, target_date, tasks }: { key: string; name: string; target_date: string; tasks: PlannedTask[] }) => {
    const run = must(await supabase.from('protocol_runs').insert({ protocol_key: key, name, target_date }).select('id').single()) as { id: string };
    const res = await supabase.from('tasks').insert(tasks.map((t) => ({ ...t, protocol_run_id: run.id, source: 'protocol' })));
    if (res.error) {
      await supabase.from('protocol_runs').delete().eq('id', run.id);
      throw new Error(res.error.message);
    }
    return run;
  },
  setStatus: async ({ id, status }: { id: string; status: ProtocolRun['status'] }) => must(await supabase.from('protocol_runs').update({ status }).eq('id', id)),
};

/* ---------------- Growth Engine and Dopamine Menu ---------------- */

export function useLifetimeXp() {
  return useQuery({
    queryKey: ['xp', 'lifetime'],
    queryFn: async () => must(await supabase.rpc('lifetime_xp')) as number,
  });
}

export function useRecentXp() {
  return useQuery({
    queryKey: ['xp', 'recent'],
    queryFn: async () => must(await supabase.from('xp_events').select('amount, event_type, created_at').order('created_at', { ascending: false }).limit(20)) as { amount: number; event_type: string; created_at: string }[],
  });
}

export function useRewards() {
  return useQuery({
    queryKey: ['rewards'],
    queryFn: async () => must(await supabase.from('rewards').select('*').eq('archived', false).order('created_at')) as Reward[],
  });
}

export function useClaims() {
  return useQuery({
    queryKey: ['reward-claims'],
    queryFn: async () => must(await supabase.from('reward_claims').select('*').order('claimed_at', { ascending: false })) as RewardClaim[],
  });
}

export const rewardActions = {
  add: async (r: { title: string; kind: Reward['kind']; est_cost: number | null } | { title: string; kind: Reward['kind']; est_cost: number | null }[]) =>
    must(await supabase.from('rewards').insert(r)),
  archive: async (id: string) => must(await supabase.from('rewards').update({ archived: true }).eq('id', id)),
  claim: async ({ milestone, reward_id }: { milestone: number; reward_id: string }) =>
    must(await supabase.rpc('claim_milestone', { p_milestone: milestone, p_reward: reward_id })) as RewardClaim,
  finishUnstuck: async (logId: string) => must(await supabase.rpc('finish_unstuck', { p_log: logId })) as number,
};
