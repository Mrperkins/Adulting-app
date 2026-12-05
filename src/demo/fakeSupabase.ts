/**
 * Demo mode only (VITE_DEMO=1): an in-memory stand-in for Supabase so the real app can run with
 * no backend. It mirrors the database rules from the migrations (slot limit, recurrence, XP,
 * streaks, maintenance due dates). Nothing is persisted; data resets when the page closes.
 */
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const USER = '00000000-0000-0000-0000-00000000demo';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now());
const nowIso = () => new Date().toISOString();
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
};

const DEFAULTS: Record<string, Row> = {
  tasks: { status: 'open', energy: 'ok', priority: 'normal', essential: false, notes: null, area: null, effort_minutes: null, due_on: null, due_at: null,
    recurrence: null, completed_at: null, project_id: null, asset_id: null, protocol_run_id: null, source: 'manual' },
  commitments: { status: 'locked', shrunk: false, routine_id: null, task_id: null, started_at: null, completed_at: null },
  projects: { status: 'active', progress: 0, resume_note: null, purpose: null },
  routines: { streak: 0, last_done_on: null, cadence: 'weekly', steps: [] },
  events: { duration_minutes: 60, notes: null, remind_minutes_before: null },
  assets: { manufacturer: null, model: null, serial: null, model_year: null, vin: null, location: null, purchased_on: null, odometer: null,
    odometer_on: null, identified_by: 'user', notes: null, recalls_checked_at: null },
  maintenance_items: { status: 'proposed', document_id: null, source_page: null, source_quote: null, last_done_on: null, last_done_odometer: null,
    next_due_on: null, next_due_odometer: null, interval_value: null, interval_unit: null },
  service_records: { maintenance_item_id: null, odometer: null, vendor: null, cost: null },
  captures: { processed_at: null },
  asset_documents: { asset_id: null, page_count: null, pages: null, extracted_at: null, expires_on: null, remind_days_before: 30, notes: null, storage_path: null },
  subscriptions: { status: 'active', remind_days_before: 3, category: null, cancel_url: null, notes: null, cancelled_on: null },
  protocol_runs: { status: 'active' },
};

function seed(): Record<string, Row[]> {
  const t = todayLocal();
  const db: Record<string, Row[]> = {
    profiles: [{ id: USER, display_name: null, theme: 'premium', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, energy: 'ok', energy_on: null,
      coach_tone: 'direct', gamification: true, calm_motion: false, show_less: false, essential_mode: false, life_packs: [],
      checkin_midday: '12:30:00', checkin_evening: '20:00:00', onboarded: false }],
    tasks: [], commitments: [], projects: [], routines: [], events: [], captures: [], xp_events: [], barrier_logs: [], assets: [],
    maintenance_items: [], service_records: [], recalls: [], asset_documents: [], push_subscriptions: [], subscriptions: [], protocol_runs: [],
  };
  const task = (o: Row) => db.tasks!.push({ id: uid(), user_id: USER, created_at: nowIso(), updated_at: nowIso(), ...DEFAULTS.tasks, ...o });
  task({ title: 'Pay the electric bill', due_on: addDays(t, 1), essential: true, energy: 'low', effort_minutes: 5, area: 'Finance', recurrence: { freq: 'monthly', interval: 1 } });
  task({ title: 'Reply to the school email', energy: 'low', effort_minutes: 5, area: 'Family' });
  task({ title: 'Inspect the HVAC filter', energy: 'low', effort_minutes: 5, area: 'Home', due_on: t });
  task({ title: '30-minute study block', energy: 'high', effort_minutes: 30, area: 'Career' });
  task({ title: 'Meal prep for shift days', energy: 'high', effort_minutes: 60, area: 'Health' });
  task({ title: 'Clean out the car', energy: 'ok', effort_minutes: 15, area: 'Home' });
  db.projects!.push(
    { id: uid(), user_id: USER, name: 'Launch side business', status: 'active', progress: 35, resume_note: null, purpose: null, created_at: nowIso(), updated_at: nowIso() },
    { id: uid(), user_id: USER, name: 'Get debt-free', status: 'active', progress: 60, resume_note: null, purpose: null, created_at: nowIso(), updated_at: nowIso() },
    { id: uid(), user_id: USER, name: 'Learn Spanish', status: 'hangar', progress: 20, resume_note: 'Finished unit 3. Start unit 4 vocab.', purpose: null, created_at: nowIso(), updated_at: nowIso() },
  );
  const car = { id: uid(), user_id: USER, name: 'My truck', category: 'vehicle', created_at: nowIso(), updated_at: nowIso(), ...DEFAULTS.assets, odometer: 41200, odometer_on: t };
  db.assets!.push(car);
  const item = { id: uid(), user_id: USER, created_at: nowIso(), updated_at: nowIso(), ...DEFAULTS.maintenance_items, asset_id: car.id,
    task: 'Oil change (my schedule)', interval_value: 5000, interval_unit: 'miles', source: 'user', status: 'active', last_done_odometer: 37000, next_due_odometer: 42000 };
  db.maintenance_items!.push(item);
  db.service_records!.push({ id: uid(), user_id: USER, asset_id: car.id, maintenance_item_id: item.id, performed_on: addDays(t, -120), odometer: 37000,
    description: 'Oil change', vendor: 'Local shop', cost: 54.99, created_at: nowIso() });
  db.barrier_logs!.push(
    { id: uid(), user_id: USER, occurred_at: new Date(Date.now() - 2 * 864e5).toISOString(), kind: 'missed', barrier: null, reason: 'Too tired after shift', task_title: 'Workout' },
    { id: uid(), user_id: USER, occurred_at: new Date(Date.now() - 9 * 864e5).toISOString(), kind: 'stuck', barrier: 'big', reason: null, task_title: 'Taxes' },
  );
  db.asset_documents!.push({ id: uid(), user_id: USER, created_at: nowIso(), ...DEFAULTS.asset_documents, kind: 'id', title: 'Driver\'s license', expires_on: addDays(t, 24) },
    { id: uid(), user_id: USER, created_at: nowIso(), ...DEFAULTS.asset_documents, kind: 'insurance', title: 'Auto insurance card', expires_on: addDays(t, 140) });
  db.subscriptions!.push({ id: uid(), user_id: USER, created_at: nowIso(), updated_at: nowIso(), ...DEFAULTS.subscriptions, name: 'Streaming', amount: 15.99, cycle: 'monthly', next_renewal: addDays(t, 2) },
    { id: uid(), user_id: USER, created_at: nowIso(), updated_at: nowIso(), ...DEFAULTS.subscriptions, name: 'Cloud storage', amount: 99.99, cycle: 'yearly', next_renewal: addDays(t, 75) });
  db.xp_events!.push({ id: 1, amount: 625, reason: 'demo start', created_at: nowIso() });
  return db;
}

let db = seed();

class PgError extends Error {}

/* ---------------- rules mirrored from SQL ---------------- */

function computeDue(m: Row) {
  if (m.status !== 'active' || !m.interval_unit) { m.next_due_on = null; m.next_due_odometer = null; return; }
  if (m.interval_unit === 'miles') { m.next_due_on = null; m.next_due_odometer = m.last_done_odometer == null ? null : m.last_done_odometer + m.interval_value; return; }
  if (m.interval_unit === 'hours') { m.next_due_on = null; return; }
  const base = m.last_done_on ?? todayLocal();
  const v = m.interval_value as number;
  m.next_due_on = m.interval_unit === 'days' ? addDays(base, v) : m.interval_unit === 'weeks' ? addDays(base, 7 * v)
    : m.interval_unit === 'months' ? addMonths(base, v) : addMonths(base, 12 * v);
}

function slotCheck(row: Row, changing: boolean) {
  if (row.status === 'active' && changing && db.projects!.filter((p) => p.status === 'active' && p.id !== row.id).length >= 3) {
    throw new PgError('PROJECT_SLOTS_FULL');
  }
}

function xp(amount: number, reason: string) {
  if (db.profiles![0]!.gamification) db.xp_events!.push({ id: Date.now(), amount, reason, created_at: nowIso() });
}

function nextOccurrence(d: string, rec: Row): string {
  const n = rec.interval ?? 1;
  return rec.freq === 'daily' ? addDays(d, n) : rec.freq === 'weekly' ? addDays(d, 7 * n) : rec.freq === 'monthly' ? addMonths(d, n) : addMonths(d, 12 * n);
}

const RPC: Record<string, (a: Row) => unknown> = {
  complete_task: ({ p_id }) => {
    const t = db.tasks!.find((x) => x.id === p_id && x.status === 'open');
    if (!t) throw new PgError('TASK_NOT_OPEN');
    t.status = 'done'; t.completed_at = nowIso();
    if (t.recurrence) {
      const base = t.due_on ?? todayLocal();
      db.tasks!.push({ ...t, id: uid(), status: 'open', completed_at: null, due_on: nextOccurrence(base, t.recurrence), due_at: null, created_at: nowIso() });
    }
    xp(25, 'task');
    return t;
  },
  complete_commitment: ({ p_id }) => {
    const c = db.commitments!.find((x) => x.id === p_id && ['locked', 'started'].includes(x.status));
    if (!c) throw new PgError('COMMITMENT_NOT_OPEN');
    c.status = 'done'; c.completed_at = nowIso();
    if (c.routine_id) {
      const r = db.routines!.find((x) => x.id === c.routine_id);
      if (r) { r.streak += 1; r.last_done_on = c.for_date; }
    }
    if (c.task_id) { const t = db.tasks!.find((x) => x.id === c.task_id && x.status === 'open'); if (t) { t.status = 'done'; t.completed_at = nowIso(); } }
    xp(100, 'commitment');
    return c;
  },
  miss_commitment: ({ p_id, p_reason }) => {
    const c = db.commitments!.find((x) => x.id === p_id && ['locked', 'started'].includes(x.status));
    if (!c) throw new PgError('COMMITMENT_NOT_OPEN');
    c.status = 'missed';
    db.barrier_logs!.push({ id: uid(), user_id: USER, occurred_at: nowIso(), kind: 'missed', barrier: null, reason: p_reason, task_title: c.title, energy: db.profiles![0]!.energy });
    return c;
  },
  commitment_streak: ({ p_today }) => {
    const done = new Set(db.commitments!.filter((c) => c.status === 'done').map((c) => c.for_date));
    let d = done.has(p_today) ? p_today : addDays(p_today, -1);
    let n = 0;
    while (done.has(d)) { n++; d = addDays(d, -1); }
    return n;
  },
};

/* ---------------- query builder ---------------- */

type Filter = (r: Row) => boolean;
const cmp = (a: unknown, b: unknown) => String(a ?? '') < String(b ?? '') ? -1 : String(a ?? '') > String(b ?? '') ? 1 : 0;

function builder(table: string) {
  db[table] ??= [];
  const filters: Filter[] = [];
  let op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  let payload: Row | Row[] | undefined;
  let single: 'one' | 'maybe' | null = null;
  let returning = false;
  let head = false;
  let count = false;
  let order: { col: string; asc: boolean } | null = null;
  let limitN: number | null = null;

  const exec = (): { data: unknown; error: { message: string } | null; count?: number } => {
    try {
      const rows = db[table]!;
      let out: Row[];
      if (op === 'insert' || op === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]) as Row[];
        out = list.map((r) => {
          const row: Row = { id: uid(), user_id: USER, created_at: nowIso(), updated_at: nowIso(), ...(DEFAULTS[table] ?? {}), ...r };
          if (table === 'projects') slotCheck(row, true);
          if (table === 'commitments' && rows.some((c) => c.for_date === row.for_date)) {
            throw new PgError('duplicate key value violates unique constraint "commitments_user_id_for_date_key"');
          }
          if (table === 'maintenance_items') computeDue(row);
          return row;
        });
        rows.push(...out);
        if (table === 'service_records') {
          for (const r of out) {
            const m = db.maintenance_items!.find((x) => x.id === r.maintenance_item_id);
            if (m) { m.last_done_on = r.performed_on > (m.last_done_on ?? '') ? r.performed_on : m.last_done_on; if (r.odometer != null) m.last_done_odometer = r.odometer; computeDue(m); }
            const a = db.assets!.find((x) => x.id === r.asset_id);
            if (a && r.odometer != null) { a.odometer = Math.max(a.odometer ?? 0, r.odometer); a.odometer_on = r.performed_on; }
          }
        }
      } else {
        out = rows.filter((r) => filters.every((f) => f(r)));
        if (op === 'update') {
          for (const r of out) {
            if (table === 'projects' && (payload as Row).status === 'active' && r.status !== 'active') slotCheck({ ...r, ...(payload as Row) }, true);
            if (table === 'commitments' && (payload as Row).for_date && rows.some((c) => c.id !== r.id && c.for_date === (payload as Row).for_date)) {
              throw new PgError('duplicate key value violates unique constraint "commitments_user_id_for_date_key"');
            }
            const wasCancelled = r.status === 'cancelled';
            Object.assign(r, payload, { updated_at: nowIso() });
            if (table === 'maintenance_items') computeDue(r);
            if (table === 'protocol_runs' && r.status === 'cancelled' && !wasCancelled) {
              db.tasks!.filter((t) => t.protocol_run_id === r.id && t.status === 'open').forEach((t) => { t.status = 'dropped'; });
            }
          }
        } else if (op === 'delete') {
          db[table] = rows.filter((r) => !out.includes(r));
          if (table === 'assets') {
            const ids = new Set(out.map((a) => a.id));
            for (const t of ['maintenance_items', 'service_records', 'recalls', 'asset_documents']) db[t] = db[t]!.filter((r) => !ids.has(r.asset_id));
          }
        }
      }
      if (op === 'select') {
        if (order) { const o = order; out = [...out].sort((a, b) => (o.asc ? 1 : -1) * cmp(a[o.col], b[o.col])); }
        if (limitN != null) out = out.slice(0, limitN);
      }
      const copy = JSON.parse(JSON.stringify(out)) as Row[];
      if (head) return { data: null, error: null, count: copy.length };
      if (op !== 'select' && !returning) return { data: null, error: null };
      if (single) {
        if (!copy[0] && single === 'one') return { data: null, error: { message: 'No rows found' } };
        return { data: copy[0] ?? null, error: null };
      }
      return { data: copy, error: null, ...(count ? { count: copy.length } : {}) };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : 'error' } };
    }
  };

  const b = {
    select: (_cols?: string, opts?: { count?: string; head?: boolean }) => { if (op !== 'select') returning = true; head = Boolean(opts?.head); count = Boolean(opts?.count); return b; },
    insert: (p: Row | Row[]) => { op = 'insert'; payload = p; return b; },
    upsert: (p: Row | Row[]) => { op = 'upsert'; payload = p; return b; },
    update: (p: Row) => { op = 'update'; payload = p; return b; },
    delete: () => { op = 'delete'; return b; },
    eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v || String(r[c]) === String(v)); return b; },
    neq: (c: string, v: unknown) => { filters.push((r) => r[c] !== v); return b; },
    is: (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return b; },
    in: (c: string, v: unknown[]) => { filters.push((r) => v.includes(r[c])); return b; },
    gte: (c: string, v: string) => { filters.push((r) => r[c] != null && String(r[c]) >= v); return b; },
    lte: (c: string, v: string) => { filters.push((r) => r[c] != null && String(r[c]) <= v); return b; },
    lt: (c: string, v: string) => { filters.push((r) => r[c] != null && String(r[c]) < v); return b; },
    not: (c: string, _op: string, v: unknown) => { filters.push((r) => (r[c] ?? null) !== v); return b; },
    or: () => b,
    order: (col: string, o?: { ascending?: boolean }) => { order = { col, asc: o?.ascending !== false }; return b; },
    limit: (n: number) => { limitN = n; return b; },
    single: () => { single = 'one'; return b; },
    maybeSingle: () => { single = 'maybe'; return b; },
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => new Promise((r) => setTimeout(r, 60)).then(exec).then(res, rej),
  };
  return b;
}

/* ---------------- auth and storage ---------------- */

type AuthCb = (event: string, session: unknown) => void;
const listeners = new Set<AuthCb>();
let session: Row | null = { access_token: 'demo', user: { id: USER, email: 'demo@adulting.os' } };
const setSession = (s: Row | null) => { session = s; listeners.forEach((cb) => cb(s ? 'SIGNED_IN' : 'SIGNED_OUT', s)); };
const files = new Map<string, Blob>();

export const fakeSupabase = {
  from: (t: string) => builder(t),
  rpc: async (fn: string, args: Row) => {
    await new Promise((r) => setTimeout(r, 60));
    try {
      return { data: RPC[fn]!(args), error: null };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : 'error' } };
    }
  },
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    getUser: async () => ({ data: { user: session ? (session.user as Row) : null }, error: null }),
    onAuthStateChange: (cb: AuthCb) => { listeners.add(cb); return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }; },
    signOut: async () => { setSession(null); return { error: null }; },
    signInWithOtp: async () => ({ error: null }),
    verifyOtp: async () => { setSession({ access_token: 'demo', user: { id: USER, email: 'demo@adulting.os' } }); return { error: null }; },
  },
  storage: {
    from: () => ({
      upload: async (path: string, file: Blob) => { files.set(path, file); return { data: { path }, error: null }; },
      remove: async (paths: string[]) => { paths.forEach((p) => files.delete(p)); return { data: null, error: null }; },
      download: async (path: string) => (files.has(path) ? { data: files.get(path)!, error: null } : { data: null, error: { message: 'not found' } }),
      createSignedUrl: async (path: string) => (files.has(path)
        ? { data: { signedUrl: URL.createObjectURL(files.get(path)!) }, error: null }
        : { data: null, error: { message: 'not found' } }),
    }),
  },
};

export function resetDemo() { db = seed(); }
