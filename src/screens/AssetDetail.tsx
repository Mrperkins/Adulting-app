import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { IntervalUnit, MaintenanceItem, Profile } from '../domain/types';
import { maintenanceStatus, screenHazard } from '../domain/logic';
import { assetActions, taskActions, useAction, useAsset, useToday, type AssetBundle } from '../data/hooks';
import { api, health } from '../lib/api';
import { ErrorCard, Header, Icon, Loading, Sheet, useFeedback, useRunner } from '../ui/kit';
import { CATEGORY_ICON, CATEGORY_LABEL } from './Assets';

function every(m: Pick<MaintenanceItem, 'interval_value' | 'interval_unit'>): string {
  if (!m.interval_value || !m.interval_unit) return 'No interval stated';
  return m.interval_value === 1 ? `Every ${m.interval_unit.replace(/s$/, '')}` : `Every ${m.interval_value.toLocaleString()} ${m.interval_unit}`;
}

export function AssetDetail({ profile }: { profile: Profile }) {
  const { id = '' } = useParams();
  const q = useAsset(id);
  const today = useToday();
  const [sheet, setSheet] = useState<'service' | 'item' | 'trouble' | null>(null);
  const [ai, setAi] = useState(false);
  useEffect(() => { void health().then((h) => setAi(h.ai)); }, []);
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <><Link className="btn line small" to="/life/assets" style={{ marginTop: 20 }}><Icon name="back" size={16} />Assets</Link><ErrorCard error={q.error} retry={() => q.refetch()} /></>;
  const { asset } = q.data;
  const proposed = q.data.items.filter((i) => i.status === 'proposed');
  const active = q.data.items.filter((i) => i.status === 'active');

  return (
    <div className="enter">
      <Header sub={CATEGORY_LABEL[asset.category]} title={asset.name} />
      <Link className="btn line small" to="/life/assets"><Icon name="back" size={16} />Assets</Link>

      <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <span className="ticon" style={{ width: 52, height: 52 }}><Icon name={CATEGORY_ICON[asset.category]} /></span>
        <div className="grow">
          <div>{[asset.model_year, asset.manufacturer, asset.model].filter(Boolean).join(' ') || 'Model not recorded'}</div>
          <div className="meta">{[asset.vin && `VIN ${asset.vin}`, asset.serial && `Serial ${asset.serial}`, asset.odometer != null && `${asset.odometer.toLocaleString()} mi`].filter(Boolean).join(' · ') || (asset.manufacturer ? '' : 'Add the manufacturer to unlock recalls')}</div>
          <div className="meta">{asset.identified_by === 'vin_decode' ? 'Identified by NHTSA VIN decode' : asset.identified_by === 'photo_confirmed' ? 'Read from label photo, confirmed by you' : 'Entered by you'}</div>
        </div>
      </div>

      <Recalls bundle={q.data} />
      <Manuals bundle={q.data} ai={ai} />

      {proposed.length > 0 && (
        <div className="card">
          <div className="label">From your manual · needs your review</div>
          <div className="meta" style={{ marginTop: 6 }}>Each item quotes the manual. Nothing is scheduled until you confirm it.</div>
          {proposed.map((m) => <ProposedRow key={m.id} item={m} />)}
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="label">Maintenance schedule</div>
          <button className="btn line small" onClick={() => setSheet('item')}><Icon name="plus" size={16} />Add</button>
        </div>
        {active.length ? active.map((m) => {
          const s = maintenanceStatus(m, today, asset.odometer);
          return (
            <div key={m.id} className="row">
              <div className="grow">
                <div>{m.task}</div>
                <div className="meta">{every(m)} · {m.source === 'manual' ? `manual p.${m.source_page}` : 'your schedule'}</div>
              </div>
              <span className={`tag ${s.tone === 'muted' ? '' : s.tone}`}>{s.label}</span>
            </div>
          );
        }) : <div className="list-empty">No schedule yet. Upload the manual, or add your own interval. I won't invent one.</div>}
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="label">Service history</div>
          <button className="btn line small" onClick={() => setSheet('service')}><Icon name="plus" size={16} />Log</button>
        </div>
        {q.data.records.length ? q.data.records.map((r) => (
          <div key={r.id} className="row">
            <Icon name="check" size={18} />
            <div className="grow">{r.description}<div className="meta">{[r.performed_on, r.odometer != null && `${r.odometer.toLocaleString()} mi`, r.vendor, r.cost != null && `$${r.cost}`].filter(Boolean).join(' · ')}</div></div>
          </div>
        )) : <div className="list-empty">Nothing logged yet.</div>}
      </div>

      <button className="btn primary" style={{ marginTop: 14 }} onClick={() => setSheet('trouble')}><Icon name="tool" size={18} />Something isn't working</button>
      <DeleteAsset id={asset.id} />

      {sheet === 'service' && <ServiceSheet bundle={q.data} onClose={() => setSheet(null)} />}
      {sheet === 'item' && <ItemSheet assetId={asset.id} vehicle={asset.category === 'vehicle'} onClose={() => setSheet(null)} />}
      {sheet === 'trouble' && <TroubleSheet bundle={q.data} ai={ai} theme={profile.theme} onClose={() => setSheet(null)} />}
    </div>
  );
}

function Recalls({ bundle }: { bundle: AssetBundle }) {
  const { asset, recalls } = bundle;
  const { busy, run } = useRunner();
  const setStatus = useAction(assetActions.setRecall, [['asset', asset.id], ['recalls-open']]);
  const [note, setNote] = useState<string | null>(null);
  const { toast } = useFeedback();
  const qc = useQueryClient();
  const check = () => run(async () => {
    const r = await api<{ checked: boolean; reason?: string; source?: string; found?: number }>('assets/recalls', { asset_id: asset.id });
    if (!r.checked) { setNote(r.reason ?? 'Not enough details to check.'); return; }
    setNote(`Checked ${r.source} just now · ${r.found} recall${r.found === 1 ? '' : 's'} on record.`);
    toast(`Checked ${r.source}`);
    await Promise.all([qc.invalidateQueries({ queryKey: ['asset', asset.id] }), qc.invalidateQueries({ queryKey: ['recalls-open'] })]);
  });
  const open = recalls.filter((r) => r.status === 'new' || r.status === 'acknowledged');
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="label">Recalls</div>
        <button className="btn line small" disabled={busy} onClick={() => void check()}>{busy ? 'Checking…' : 'Check now'}</button>
      </div>
      <div className="meta" style={{ marginTop: 6 }}>
        {note ?? (asset.recalls_checked_at ? `Last checked ${new Date(asset.recalls_checked_at).toLocaleDateString()} · rechecked weekly` : `Source: ${asset.category === 'vehicle' ? 'NHTSA' : 'CPSC'}. Not checked yet.`)}
      </div>
      {open.map((r) => (
        <div key={r.id} className="slot">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <b style={{ fontWeight: 600 }}>{r.title}</b>
            <span className={`tag ${r.match_confidence === 'exact_vehicle' ? 'bad' : 'warn'}`}>{r.match_confidence === 'exact_vehicle' ? 'Your vehicle' : 'Possible match'}</span>
          </div>
          {r.summary && <div className="meta" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{r.summary}</div>}
          {r.remedy && <div className="meta" style={{ marginTop: 6 }}>Remedy: {r.remedy}</div>}
          <div className="inline-row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            {r.url && <a className="btn line small" href={r.url} target="_blank" rel="noreferrer">Official notice</a>}
            <button className="btn line small" onClick={() => setStatus.mutate({ id: r.id, status: 'resolved' })}>Fixed</button>
            <button className="btn line small" onClick={() => setStatus.mutate({ id: r.id, status: 'not_applicable' })}>Not mine</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Manuals({ bundle, ai }: { bundle: AssetBundle; ai: boolean }) {
  const { asset, docs } = bundle;
  const { busy, run } = useRunner();
  const [result, setResult] = useState<string | null>(null);
  const refresh = useAction(async () => undefined, [['asset', asset.id]]);
  const manuals = docs.filter((d) => d.kind === 'manual');

  const read = (documentId: string) => run(async () => {
    const r = await api<{ proposed: number; dropped: number; pages: number; analyzed_pages: number; message?: string }>('assets/manual', { document_id: documentId });
    setResult(r.message ?? `Read ${r.analyzed_pages} of ${r.pages} pages. ${r.proposed} maintenance item${r.proposed === 1 ? '' : 's'} found with quotes${r.dropped ? `; ${r.dropped} discarded because the quote couldn't be verified` : ''}.`);
    refresh.mutate(undefined);
  });
  const upload = (file: File) => run(async () => {
    if (file.type !== 'application/pdf') throw new Error('Upload the manual as a PDF');
    if (file.size > 50 * 1024 * 1024) throw new Error('That file is over 50 MB');
    const doc = await assetActions.uploadManual({ asset_id: asset.id, file, title: file.name.replace(/\.pdf$/i, '').slice(0, 200) });
    refresh.mutate(undefined);
    if (ai) await read(doc.id);
  });
  const open = (path: string) => run(async () => { window.open(await assetActions.openDocument(path), '_blank', 'noopener'); });

  return (
    <div className="card">
      <div className="label">Manual</div>
      <div className="meta" style={{ marginTop: 6 }}>
        {asset.manufacturer && asset.model
          ? <>Download the PDF from the {asset.manufacturer} support site (search "{asset.manufacturer} {asset.model} manual"), then upload it here.</>
          : 'Upload the owner\'s manual PDF. It becomes the only source for maintenance and troubleshooting.'}
      </div>
      {manuals.map((d) => (
        <div key={d.id} className="row">
          <Icon name="file" size={18} />
          <div className="grow">{d.title}<div className="meta">{d.extracted_at ? `${d.page_count} pages read` : 'Not read yet'}</div></div>
          <button className="btn line small" disabled={busy} onClick={() => open(d.storage_path)}>Open</button>
          {ai && <button className="btn line small" disabled={busy} onClick={() => read(d.id)}>{d.extracted_at ? 'Re-read' : 'Read'}</button>}
        </div>
      ))}
      <label className="btn ghost" style={{ marginTop: 12 }}>
        <Icon name="file" size={18} />{busy ? 'Working… (big manuals take up to a minute)' : 'Upload manual (PDF)'}
        <input type="file" accept="application/pdf" hidden disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </label>
      {!ai && <div className="meta" style={{ marginTop: 8 }}>Manual reading needs the AI key on the server. Uploads are still stored safely.</div>}
      {result && <div className="coachline">{result}</div>}
    </div>
  );
}

function ProposedRow({ item }: { item: MaintenanceItem }) {
  const set = useAction(assetActions.setItemStatus, [['asset', item.asset_id], ['maintenance-due']]);
  return (
    <div className="slot">
      <b style={{ fontWeight: 600 }}>{item.task}</b>
      <div className="meta">{every(item)} · page {item.source_page}</div>
      <div className="quote">“{item.source_quote}”</div>
      <div className="grid2">
        <button className="btn primary" disabled={set.isPending} onClick={() => set.mutate({ id: item.id, status: 'active' })}>Add to schedule</button>
        <button className="btn line" disabled={set.isPending} onClick={() => set.mutate({ id: item.id, status: 'dismissed' })}>Skip</button>
      </div>
    </div>
  );
}

function ItemSheet({ assetId, vehicle, onClose }: { assetId: string; vehicle: boolean; onClose: () => void }) {
  const [task, setTask] = useState('');
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState<IntervalUnit>(vehicle ? 'miles' : 'months');
  const add = useAction(assetActions.addItem, [['asset', assetId], ['maintenance-due']]);
  const { toast } = useFeedback();
  return (
    <Sheet title="Your own schedule item" sub="Use the interval you trust (your mechanic, your manual, your habit)." onClose={onClose}>
      <div className="field"><label htmlFor="it-t">Task</label><input id="it-t" value={task} maxLength={200} placeholder={vehicle ? 'e.g. Oil change' : 'e.g. Replace water filter'} onChange={(e) => setTask(e.target.value)} /></div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="it-v">Every</label><input id="it-v" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} /></div>
        <div className="field"><label htmlFor="it-u">Unit</label>
          <select id="it-u" value={unit} onChange={(e) => setUnit(e.target.value as IntervalUnit)}>
            {(['days', 'weeks', 'months', 'years', 'miles', 'hours'] as IntervalUnit[]).map((u) => <option key={u}>{u}</option>)}
          </select></div>
      </div>
      <button className="btn primary" style={{ marginTop: 14 }} disabled={add.isPending} onClick={() => {
        if (!task.trim() || !Number(value)) { toast('Add a task and an interval'); return; }
        add.mutate({ asset_id: assetId, task: task.trim(), interval_value: Number(value), interval_unit: unit }, { onSuccess: () => { toast('Scheduled'); onClose(); }, onError: (e) => toast(e.message) });
      }}>Save</button>
    </Sheet>
  );
}

function ServiceSheet({ bundle, onClose }: { bundle: AssetBundle; onClose: () => void }) {
  const { asset, items } = bundle;
  const [itemId, setItemId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [desc, setDesc] = useState('');
  const [odo, setOdo] = useState('');
  const [vendor, setVendor] = useState('');
  const [cost, setCost] = useState('');
  const add = useAction(assetActions.addRecord, [['asset', asset.id], ['maintenance-due']]);
  const { toast } = useFeedback();
  const active = items.filter((i) => i.status === 'active');
  return (
    <Sheet title="Log a service" onClose={onClose}>
      {active.length > 0 && (
        <div className="field"><label htmlFor="sv-i">Which scheduled item? (optional)</label>
          <select id="sv-i" value={itemId} onChange={(e) => { setItemId(e.target.value); const m = active.find((x) => x.id === e.target.value); if (m && !desc) setDesc(m.task); }}>
            <option value="">Something else</option>{active.map((m) => <option key={m.id} value={m.id}>{m.task}</option>)}
          </select></div>
      )}
      <div className="field"><label htmlFor="sv-d">What was done?</label><input id="sv-d" value={desc} maxLength={500} onChange={(e) => setDesc(e.target.value)} /></div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="sv-t">Date</label><input id="sv-t" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        {asset.category === 'vehicle'
          ? <div className="field"><label htmlFor="sv-o">Mileage</label><input id="sv-o" inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value.replace(/\D/g, ''))} /></div>
          : <div className="field"><label htmlFor="sv-c">Cost (optional)</label><input id="sv-c" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ''))} /></div>}
      </div>
      <div className="field"><label htmlFor="sv-v">Who did it? (optional)</label><input id="sv-v" value={vendor} maxLength={120} onChange={(e) => setVendor(e.target.value)} /></div>
      <button className="btn primary" style={{ marginTop: 14 }} disabled={add.isPending} onClick={() => {
        if (!desc.trim() || !date) { toast('Add what was done and when'); return; }
        add.mutate({ asset_id: asset.id, maintenance_item_id: itemId || null, performed_on: date, odometer: odo ? Number(odo) : null,
          description: desc.trim(), vendor: vendor.trim() || null, cost: cost ? Number(cost) : null },
        { onSuccess: () => { toast('Service logged'); onClose(); }, onError: (e) => toast(e.message) });
      }}>Save</button>
    </Sheet>
  );
}

type Trouble = { mode: 'stop'; message: string; matched: string[] } | { mode: 'no_source'; message: string }
  | { mode: 'grounded'; document: string; steps: { text: string; page: number; quote: string }[] };

function TroubleSheet({ bundle, ai, onClose }: { bundle: AssetBundle; ai: boolean; theme: string; onClose: () => void }) {
  const { asset } = bundle;
  const [desc, setDesc] = useState('');
  const [step, setStep] = useState<'describe' | 'safety' | 'result'>('describe');
  const [result, setResult] = useState<Trouble | null>(null);
  const { busy, run } = useRunner();
  const followUp = useAction(async () => {
    return taskActions.add({ title: `Follow up: ${asset.name} — ${desc}`.slice(0, 300), asset_id: asset.id, energy: 'ok', source: 'manual', area: 'Home' });
  }, [['tasks']]);
  const { toast } = useFeedback();

  const submit = (safety: 'yes' | 'no') => run(async () => {
    if (safety === 'yes' || screenHazard(desc).hazard || !ai) {
      if (safety === 'yes' || screenHazard(desc).hazard) {
        setResult({ mode: 'stop', matched: screenHazard(desc).matched, message: 'Stop using it. Turn it off or unplug it only if that is safe to do. Leave the area if you smell gas or see smoke, and call 911 for any immediate danger. Then contact the manufacturer or a qualified technician.' });
      } else {
        setResult({ mode: 'no_source', message: 'Troubleshooting help needs the AI key on the server. Contact the manufacturer with the model number and any error code.' });
      }
    } else {
      setResult(await api<Trouble>('assets/troubleshoot', { asset_id: asset.id, description: desc, safety }));
    }
    setStep('result');
  });

  return (
    <Sheet title="Troubleshooting" sub={asset.name} onClose={onClose}>
      {step === 'describe' && <>
        <div className="field"><label htmlFor="tr-d">What's happening? Include any error code or sound.</label>
          <textarea id="tr-d" value={desc} maxLength={1000} onChange={(e) => setDesc(e.target.value)} /></div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={desc.trim().length < 3} onClick={() => setStep('safety')}>Continue</button>
      </>}
      {step === 'safety' && <>
        <div style={{ marginTop: 12, fontWeight: 600 }}>Any immediate safety concern?</div>
        <div className="meta">Smoke, burning smell, gas, sparks, water near electrical, or a brake/steering problem.</div>
        <div className="grid2">
          <button className="btn ghost" disabled={busy} onClick={() => submit('yes')}>Yes or not sure</button>
          <button className="btn ghost" disabled={busy} onClick={() => submit('no')}>No obvious hazard</button>
        </div>
        {busy && <div className="meta" style={{ marginTop: 10 }}>Checking your manual…</div>}
      </>}
      {step === 'result' && result && <>
        {result.mode === 'stop' && <div className="coachline" style={{ borderColor: 'var(--bad)' }}><b>Stop using it.</b><br />{result.message}</div>}
        {result.mode === 'no_source' && <div className="coachline">{result.message}</div>}
        {result.mode === 'grounded' && <>
          <div className="meta" style={{ marginTop: 10 }}>From “{result.document}”. Each step is quoted from your manual.</div>
          {result.steps.map((s, i) => (
            <div key={i} className="slot"><b style={{ fontWeight: 600 }}>{i + 1}. {s.text}</b><div className="quote">p.{s.page}: “{s.quote}”</div></div>
          ))}
          <div className="meta" style={{ marginTop: 8 }}>If anything looks unsafe or the steps don't fix it, stop and contact a technician.</div>
        </>}
        <button className="btn primary" style={{ marginTop: 14 }} disabled={followUp.isPending} onClick={() => followUp.mutate(undefined, { onSuccess: () => { toast('Follow-up added to your list'); onClose(); } })}>Create follow-up task</button>
      </>}
    </Sheet>
  );
}

function DeleteAsset({ id }: { id: string }) {
  const [confirm, setConfirm] = useState(false);
  const del = useAction(assetActions.remove, [['assets'], ['recalls-open'], ['maintenance-due']]);
  const nav = useNavigate();
  return confirm
    ? <div className="grid2"><button className="btn line" onClick={() => setConfirm(false)}>Keep it</button>
      <button className="btn line" style={{ color: 'var(--bad)' }} disabled={del.isPending} onClick={() => del.mutate(id, { onSuccess: () => nav('/life/assets', { replace: true }) })}>Delete for good</button></div>
    : <button className="softlink" onClick={() => setConfirm(true)}>Delete this asset and its history</button>;
}
