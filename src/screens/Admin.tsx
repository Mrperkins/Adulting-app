import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Cycle, Subscription, VaultDocument, VaultKind } from '../domain/types';
import { effectiveRenewal, monthlyCost, sortVault, subscriptionTotals, vaultStatus } from '../domain/admin';
import { PROTOCOLS, planProtocol } from '../domain/protocols';
import { addDays, daysBetween } from '../domain/logic';
import {
  assetActions, protocolActions, subscriptionActions, taskActions, useAction, useProtocolRuns, useSubscriptions, useToday, useVault, vaultActions,
} from '../data/hooks';
import { ErrorCard, Header, Icon, Loading, Sheet, openAfter, useFeedback, useRunner } from '../ui/kit';

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const Back = () => <Link className="btn line small" to="/life"><Icon name="back" size={16} />My life</Link>;
const toneOf = (s: string) => (s === 'expired' ? 'bad' : s === 'soon' ? 'warn' : s === 'ok' ? 'good' : '');

/* ================= Life Vault ================= */

const KIND_LABEL: Record<VaultKind, string> = {
  id: 'ID or license', insurance: 'Insurance', medical: 'Medical', vehicle: 'Vehicle', home: 'Home or lease',
  legal: 'Legal', finance: 'Finance or tax', warranty: 'Warranty', other: 'Other',
};

export function Vault() {
  const today = useToday();
  const vault = useVault();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<VaultDocument | null>(null);
  const { busy, run } = useRunner();
  const docs = useMemo(() => sortVault(vault.data ?? []), [vault.data]);
  const open = (d: VaultDocument) => run(() => openAfter(() => assetActions.openDocument(d.storage_path!)));

  return (
    <div className="enter">
      <Header sub="My life" title="Life Vault" />
      <Back />
      <div className="meta" style={{ marginTop: 12 }}>IDs, insurance, leases and records in one private place. I'll warn you before anything expires.</div>
      <button className="btn primary" style={{ marginTop: 14 }} onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add a document</button>
      {vault.isLoading ? <Loading /> : vault.error ? <ErrorCard error={vault.error} retry={() => vault.refetch()} /> : (
        <div className="card">
          {docs.length ? docs.map((d) => {
            const s = vaultStatus(d, today);
            return (
              <div key={d.id} className="row" style={{ alignItems: 'flex-start' }}>
                <span className="ticon"><Icon name="file" size={19} /></span>
                <div className="grow">
                  <div>{d.title}</div>
                  <div className="meta">{KIND_LABEL[d.kind as VaultKind] ?? 'Document'}{d.storage_path ? ' · file saved' : ''}</div>
                  <span className={`tag ${toneOf(s.status)}`} style={{ marginTop: 6 }}>{s.label}</span>
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {d.storage_path && <button className="btn line small" disabled={busy} onClick={() => open(d)}>Open</button>}
                  <button className="btn line small" onClick={() => setEditing(d)}>Edit</button>
                </div>
              </div>
            );
          }) : <div className="list-empty">Start with the things that hurt to lose track of: license, insurance cards, lease.</div>}
        </div>
      )}
      {adding && <VaultSheet onClose={() => setAdding(false)} />}
      {editing && <VaultSheet doc={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function VaultSheet({ doc, onClose }: { doc?: VaultDocument; onClose: () => void }) {
  const [title, setTitle] = useState(doc?.title ?? '');
  const [kind, setKind] = useState<VaultKind>((doc?.kind as VaultKind) ?? 'id');
  const [expires, setExpires] = useState(doc?.expires_on ?? '');
  const [remind, setRemind] = useState(String(doc?.remind_days_before ?? 30));
  const [notes, setNotes] = useState(doc?.notes ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useAction(async () => {
    if (!title.trim()) throw new Error('Name the document');
    if (file && file.size > 50 * 1024 * 1024) throw new Error('That file is over 50 MB');
    const fields = { title: title.trim(), kind, expires_on: expires || null, remind_days_before: Number(remind), notes: notes.trim() || null };
    return doc ? vaultActions.update({ id: doc.id, ...fields }) : vaultActions.add({ ...fields, file });
  }, [['vault']]);
  const del = useAction(vaultActions.remove, [['vault']]);
  const { toast } = useFeedback();
  return (
    <Sheet title={doc ? 'Edit document' : 'Add to the Vault'} sub="Files stay private to your account." onClose={onClose}>
      <div className="field"><label htmlFor="v-t">Name</label><input id="v-t" value={title} maxLength={200} placeholder="e.g. Driver's license" onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="field"><label htmlFor="v-k">Type</label>
        <select id="v-k" value={kind} onChange={(e) => setKind(e.target.value as VaultKind)}>
          {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="v-e">Expires or renews</label><input id="v-e" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></div>
        <div className="field"><label htmlFor="v-r">Warn me</label>
          <select id="v-r" value={remind} onChange={(e) => setRemind(e.target.value)}>
            {[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>{d} days before</option>)}
          </select></div>
      </div>
      {!doc && (
        <div className="field"><label htmlFor="v-f">Photo or PDF (optional)</label>
          <input id="v-f" type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
      )}
      <div className="field"><label htmlFor="v-n">Notes (optional)</label><input id="v-n" value={notes} maxLength={2000} placeholder="Where the original is kept, policy number location…" onChange={(e) => setNotes(e.target.value)} /></div>
      <button className="btn primary" style={{ marginTop: 14 }} disabled={save.isPending}
        onClick={() => save.mutate(undefined, { onSuccess: () => { toast(doc ? 'Saved' : 'Added to the Vault'); onClose(); }, onError: (e) => toast(e.message) })}>
        {save.isPending ? 'Saving…' : 'Save'}
      </button>
      {doc && (confirmDelete
        ? <button className="btn line" style={{ marginTop: 10, color: 'var(--bad)' }} disabled={del.isPending}
            onClick={() => del.mutate(doc, { onSuccess: () => { toast('Deleted'); onClose(); } })}>Delete document and file for good</button>
        : <button className="softlink" onClick={() => setConfirmDelete(true)}>Delete</button>)}
    </Sheet>
  );
}

/* ================= Sub Slayer ================= */

export function Subscriptions() {
  const today = useToday();
  const subs = useSubscriptions();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = (subs.data ?? []).find((s) => s.id === openId) ?? null;
  const totals = subscriptionTotals(subs.data ?? []);
  const live = (subs.data ?? []).filter((s) => s.status !== 'cancelled')
    .map((s) => ({ ...s, renews: effectiveRenewal(s.next_renewal, s.cycle, today) }))
    .sort((a, b) => a.renews.localeCompare(b.renews));
  const cancelled = (subs.data ?? []).filter((s) => s.status === 'cancelled');

  return (
    <div className="enter">
      <Header sub="My life" title="Sub Slayer" />
      <Back />
      {subs.isLoading ? <Loading /> : subs.error ? <ErrorCard error={subs.error} retry={() => subs.refetch()} /> : <>
        <div className="card hero">
          <div className="label">Recurring costs</div>
          <h2>{money(totals.monthly)}<span className="meta" style={{ fontSize: 15 }}> / month</span></h2>
          <div className="meta">{money(totals.yearly)} a year across {totals.count} subscription{totals.count === 1 ? '' : 's'}
            {totals.savedYearly > 0 ? ` · ${money(totals.savedYearly)} a year saved by cancelling` : ''}</div>
        </div>
        <button className="btn primary" style={{ marginTop: 14 }} onClick={() => setAdding(true)}><Icon name="plus" size={18} />Add a subscription</button>
        <div className="card">
          <div className="label">Renewing next</div>
          {live.length ? live.map((s) => {
            const d = daysBetween(today, s.renews);
            return (
              <button key={s.id} className="row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpenId(s.id)}>
                <div className="grow">
                  <div>{s.name}{s.status === 'cancelling' && <span className="tag warn" style={{ marginLeft: 8 }}>Cancelling</span>}</div>
                  <div className="meta">{money(Number(s.amount))} {s.cycle} · {money(monthlyCost(s) * 12)} a year</div>
                </div>
                <span className={`tag ${d <= s.remind_days_before ? 'warn' : ''}`}>{d === 0 ? 'Renews today' : `Renews in ${d}d`}</span>
              </button>
            );
          }) : <div className="list-empty">Add every recurring charge, even small ones. They add up.</div>}
        </div>
        {cancelled.length > 0 && (
          <div className="card">
            <div className="label">Slain</div>
            {cancelled.map((s) => <div key={s.id} className="row"><div className="grow">{s.name}<div className="meta">Cancelled {s.cancelled_on ?? ''} · saves {money(monthlyCost(s) * 12)} a year</div></div></div>)}
          </div>
        )}
        <div className="meta" style={{ marginTop: 10 }}>ADULTING_OS never cancels or charges anything for you. It reminds you, and tracks what you decide.</div>
      </>}
      {adding && <SubSheet today={today} onClose={() => setAdding(false)} />}
      {open && <SubDetail sub={open} today={today} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function SubSheet({ today, onClose }: { today: string; onClose: () => void }) {
  const [f, setF] = useState({ name: '', amount: '', cycle: 'monthly' as Cycle, next_renewal: addDays(today, 30), remind: '3', url: '' });
  const add = useAction(subscriptionActions.add, [['subscriptions']]);
  const { toast } = useFeedback();
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });
  const save = () => {
    const amount = Number(f.amount);
    if (!f.name.trim() || !(amount >= 0) || f.amount === '') { toast('Add a name and an amount'); return; }
    const url = f.url.trim();
    if (url && !/^https:\/\//.test(url)) { toast('The cancel link must start with https://'); return; }
    add.mutate({ name: f.name.trim(), amount, cycle: f.cycle, next_renewal: f.next_renewal, remind_days_before: Number(f.remind), category: null, cancel_url: url || null, notes: null },
      { onSuccess: () => { toast('Tracking it'); onClose(); }, onError: (e) => toast(e.message) });
  };
  return (
    <Sheet title="Add a subscription" onClose={onClose}>
      <div className="field"><label htmlFor="s-n">Name</label><input id="s-n" value={f.name} maxLength={120} placeholder="e.g. Netflix" onChange={(e) => set('name', e.target.value)} /></div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="s-a">Amount ($)</label><input id="s-a" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.]/g, ''))} /></div>
        <div className="field"><label htmlFor="s-c">Billed</label>
          <select id="s-c" value={f.cycle} onChange={(e) => set('cycle', e.target.value)}>
            <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option>
          </select></div>
      </div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="s-d">Next charge</label><input id="s-d" type="date" value={f.next_renewal} onChange={(e) => set('next_renewal', e.target.value)} /></div>
        <div className="field"><label htmlFor="s-r">Warn me</label>
          <select id="s-r" value={f.remind} onChange={(e) => set('remind', e.target.value)}>{[1, 3, 7, 14].map((d) => <option key={d} value={d}>{d} day{d === 1 ? '' : 's'} before</option>)}</select></div>
      </div>
      <div className="field"><label htmlFor="s-u">Cancel page link (optional)</label><input id="s-u" type="url" value={f.url} placeholder="https://…" onChange={(e) => set('url', e.target.value)} /></div>
      <button className="btn primary" style={{ marginTop: 14 }} disabled={add.isPending} onClick={save}>Save</button>
    </Sheet>
  );
}

function SubDetail({ sub, today, onClose }: { sub: Subscription; today: string; onClose: () => void }) {
  const update = useAction(subscriptionActions.update, [['subscriptions']]);
  const remove = useAction(subscriptionActions.remove, [['subscriptions']]);
  const addTask = useAction(taskActions.add, [['tasks']]);
  const { toast } = useFeedback();
  const renews = effectiveRenewal(sub.next_renewal, sub.cycle, today);
  const decideBy = addDays(renews, -1) < today ? today : addDays(renews, -1);
  return (
    <Sheet title={sub.name} sub={`${money(Number(sub.amount))} ${sub.cycle} · renews ${renews}`} onClose={onClose}>
      <div className="coachline">That's {money(monthlyCost(sub) * 12)} a year. Still worth it?</div>
      {sub.status === 'active' && <>
        <button className="btn ghost" style={{ marginTop: 14 }} disabled={addTask.isPending}
          onClick={() => addTask.mutate({ title: `Decide: keep or cancel ${sub.name}`, due_on: decideBy, effort_minutes: 5, energy: 'low', area: 'Finance', essential: true },
            { onSuccess: () => { toast('Decision task added before the renewal'); onClose(); } })}>Remind me to decide before it renews</button>
        <button className="btn line" style={{ marginTop: 10 }} onClick={() => update.mutate({ id: sub.id, status: 'cancelling' }, { onSuccess: () => toast('Marked as cancelling') })}>I'm cancelling it</button>
      </>}
      {sub.status === 'cancelling' && <>
        <div className="meta" style={{ marginTop: 12 }}>Cancel on the provider's site, and save the confirmation email or screenshot.</div>
        {sub.cancel_url && <a className="btn ghost" style={{ marginTop: 10 }} href={sub.cancel_url} target="_blank" rel="noreferrer">Open the cancel page</a>}
        <button className="btn primary" style={{ marginTop: 10 }} onClick={() => update.mutate({ id: sub.id, status: 'cancelled', cancelled_on: today }, { onSuccess: () => { toast('Slain. Reminders stopped.'); onClose(); } })}>Cancellation confirmed</button>
        <button className="btn line" style={{ marginTop: 10 }} onClick={() => update.mutate({ id: sub.id, status: 'active' }, { onSuccess: () => toast('Kept') })}>Actually, keep it</button>
      </>}
      {sub.status === 'cancelled' && <div className="meta" style={{ marginTop: 12 }}>Cancelled {sub.cancelled_on}. No more reminders.</div>}
      <button className="softlink" onClick={() => remove.mutate(sub.id, { onSuccess: onClose })}>Delete from the list</button>
    </Sheet>
  );
}

/* ================= Life Protocols ================= */

export function Protocols() {
  const today = useToday();
  const runs = useProtocolRuns();
  const [picked, setPicked] = useState<string | null>(null);
  const setStatus = useAction(protocolActions.setStatus, [['protocol-runs'], ['tasks']]);
  const active = (runs.data ?? []).filter((r) => r.status === 'active');
  return (
    <div className="enter">
      <Header sub="My life" title="Life Protocols" />
      <Back />
      <div className="meta" style={{ marginTop: 12 }}>Pick a life event and a date. Every step lands on your list on the right day.</div>
      {runs.isLoading ? <Loading /> : runs.error ? <ErrorCard error={runs.error} retry={() => runs.refetch()} /> : active.length > 0 && (
        <div className="card">
          <div className="label">In progress</div>
          {active.map((r) => (
            <div key={r.id} className="slot">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b style={{ fontWeight: 600 }}>{r.name}</b><span className="meta">{r.done}/{r.total} done</span></div>
              <div className="bar" style={{ margin: '10px 0' }}><i style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%` }} /></div>
              <div className="meta">Target {r.target_date}</div>
              <div className="grid2">
                <button className="btn line" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: r.id, status: 'done' })}>Mark finished</button>
                <button className="btn line" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: r.id, status: 'cancelled' })}>Cancel plan</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <div className="label">Start one</div>
        {PROTOCOLS.map((p) => (
          <div key={p.key} className="row">
            <span className="ticon"><Icon name="shield" size={19} /></span>
            <div className="grow">{p.name}<div className="meta">{p.description} {p.steps.length} steps.</div></div>
            <button className="btn line small" onClick={() => setPicked(p.key)}>Use</button>
          </div>
        ))}
      </div>
      {picked && <ProtocolSheet protocolKey={picked} today={today} onClose={() => setPicked(null)} />}
    </div>
  );
}

function ProtocolSheet({ protocolKey, today, onClose }: { protocolKey: string; today: string; onClose: () => void }) {
  const p = PROTOCOLS.find((x) => x.key === protocolKey)!;
  const [date, setDate] = useState(p.key === 'sunday_reset' ? today : addDays(today, 30));
  const plan = useMemo(() => planProtocol(p, date || today, today), [p, date, today]);
  const apply = useAction(protocolActions.apply, [['protocol-runs'], ['tasks']]);
  const { toast } = useFeedback();
  return (
    <Sheet title={p.name} sub={p.description} onClose={onClose}>
      <div className="field"><label htmlFor="p-d">{p.targetLabel}</label><input id="p-d" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      <div className="card" style={{ padding: 14 }}>
        {plan.map((t, i) => (
          <div key={i} className="row"><div className="grow">{t.title}<div className="meta">{t.due_on}{t.essential ? ' · essential' : ''}</div></div></div>
        ))}
      </div>
      <button className="btn primary" style={{ marginTop: 14 }} disabled={apply.isPending || !date}
        onClick={() => apply.mutate({ key: p.key, name: p.name, target_date: date, tasks: plan }, {
          onSuccess: () => { toast(`${plan.length} steps added to your list`); onClose(); }, onError: (e) => toast(e.message),
        })}>Add all {plan.length} steps</button>
      <div className="meta" style={{ marginTop: 8 }}>General planning steps, not legal or financial advice. Edit or drop any step later.</div>
    </Sheet>
  );
}
