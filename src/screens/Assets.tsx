import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { AssetCategory } from '../domain/types';
import { isValidVin } from '../domain/logic';
import { assetActions, useAction, useAssets } from '../data/hooks';
import { api, health } from '../lib/api';
import { ErrorCard, Header, Icon, Loading, useFeedback, useRunner } from '../ui/kit';
import type { SheetName } from '../App';

export const CATEGORY_LABEL: Record<AssetCategory, string> = {
  appliance: 'Appliance', vehicle: 'Vehicle', home_system: 'Home system', electronics: 'Electronics', other: 'Other',
};
export const CATEGORY_ICON: Record<AssetCategory, string> = {
  appliance: 'appliance', vehicle: 'car', home_system: 'home', electronics: 'bolt', other: 'tool',
};

export function Assets({ openSheet }: { openSheet: (s: SheetName) => void }) {
  const assets = useAssets();
  return (
    <div className="enter">
      <Header sub="My life" title="Your assets" right={<button className="iconbtn" aria-label="Settings" onClick={() => openSheet('settings')}><Icon name="gear" /></button>} />
      <Link className="btn line small" to="/life" style={{ marginTop: 4 }}><Icon name="back" size={16} />My life</Link>
      <div className="meta" style={{ marginTop: 12 }}>Manuals, maintenance, service history and recalls, all tied to the real thing.</div>
      <Link className="btn primary" style={{ marginTop: 14 }} to="/life/assets/new"><Icon name="plus" size={18} />Add an asset</Link>
      {assets.isLoading ? <Loading /> : assets.error ? <ErrorCard error={assets.error} retry={() => assets.refetch()} /> : (
        assets.data!.length ? (
          <div className="tiles">
            {assets.data!.map((a) => (
              <Link key={a.id} className="tile" to={`/life/assets/${a.id}`}>
                <span className="ic"><Icon name={CATEGORY_ICON[a.category]} /></span>
                <b>{a.name}</b>
                <span className="meta">{[a.manufacturer, a.model, a.model_year].filter(Boolean).join(' ') || 'Details needed'}</span>
              </Link>
            ))}
          </div>
        ) : <div className="card"><div className="list-empty">Nothing yet. Start with the car or the appliance you worry about most.</div></div>
      )}
    </div>
  );
}

async function fileToJpegBase64(file: File, max = 1600): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1]!;
}

interface Identified { manufacturer: string | null; model: string | null; serial: string | null; vin: string | null; category: AssetCategory | null; confidence: string; visible_text: string }

export function AssetNew() {
  const nav = useNavigate();
  const { toast } = useFeedback();
  const { busy, run } = useRunner();
  const [ai, setAi] = useState(false);
  const [f, setF] = useState({ name: '', category: 'appliance' as AssetCategory, manufacturer: '', model: '', serial: '', model_year: '', vin: '', location: '', odometer: '' });
  const [identifiedBy, setIdentifiedBy] = useState<'user' | 'photo_confirmed' | 'vin_decode'>('user');
  const [readNote, setReadNote] = useState<string | null>(null);
  const add = useAction(assetActions.add, [['assets']]);
  useEffect(() => { void health().then((h) => setAi(h.ai)); }, []);
  const set = (k: keyof typeof f, v: string) => setF({ ...f, [k]: v });

  const readPhoto = (file: File) => run(async () => {
    const image = await fileToJpegBase64(file);
    const r = await api<Identified>('assets/identify', { image, mime: 'image/jpeg' });
    setF((x) => ({
      ...x, manufacturer: r.manufacturer ?? x.manufacturer, model: r.model ?? x.model, serial: r.serial ?? x.serial,
      vin: r.vin ?? x.vin, category: r.category ?? x.category,
      name: x.name || [r.manufacturer, r.category ? CATEGORY_LABEL[r.category] : ''].filter(Boolean).join(' '),
    }));
    setIdentifiedBy('photo_confirmed');
    setReadNote(`Read from the label (${r.confidence} confidence). Check every field before saving.`);
  });

  const decode = () => run(async () => {
    const vin = f.vin.trim().toUpperCase();
    if (!isValidVin(vin)) throw new Error('A VIN is 17 letters and numbers (no I, O or Q).');
    const r = await api<{ make: string; model: string; model_year: number | null }>('assets/vin', { vin });
    setF((x) => ({ ...x, vin, manufacturer: r.make, model: r.model, model_year: r.model_year ? String(r.model_year) : x.model_year, name: x.name || `${r.model_year ?? ''} ${r.make} ${r.model}`.trim() }));
    setIdentifiedBy('vin_decode');
    setReadNote('Decoded by NHTSA.');
  });

  const save = () => {
    if (!f.name.trim()) { toast('Give it a name'); return; }
    const vin = f.vin.trim().toUpperCase();
    if (vin && !isValidVin(vin)) { toast('That VIN doesn\'t look right'); return; }
    const year = f.model_year ? Number(f.model_year) : null;
    const odo = f.odometer ? Number(f.odometer) : null;
    add.mutate({
      name: f.name.trim(), category: f.category, manufacturer: f.manufacturer.trim() || null, model: f.model.trim() || null,
      serial: f.serial.trim() || null, model_year: year && year > 1900 ? year : null, vin: vin || null, location: f.location.trim() || null,
      odometer: odo != null && odo >= 0 ? Math.round(odo) : null, odometer_on: odo != null ? new Date().toISOString().slice(0, 10) : null, identified_by: identifiedBy,
    }, { onSuccess: (a) => { toast('Asset added'); nav(`/life/assets/${a.id}`, { replace: true }); }, onError: (e) => toast(e.message) });
  };

  const vehicle = f.category === 'vehicle';
  return (
    <div className="enter">
      <Header sub="Assets" title="Add an asset" />
      <Link className="btn line small" to="/life/assets"><Icon name="back" size={16} />Back</Link>
      {ai && (
        <div className="card">
          <div className="label">Fastest: photo of the label</div>
          <div className="meta" style={{ marginTop: 6 }}>The model/serial sticker, or the VIN plate. I'll only read what's printed.</div>
          <label className="btn ghost" style={{ marginTop: 12 }}>
            <Icon name="camera" size={18} />{busy ? 'Reading…' : 'Take or choose a photo'}
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && readPhoto(e.target.files[0])} />
          </label>
        </div>
      )}
      {readNote && <div className="coachline">{readNote}</div>}
      <div className="card">
        <div className="field" style={{ marginTop: 0 }}><label htmlFor="a-c">Type</label>
          <select id="a-c" value={f.category} onChange={(e) => set('category', e.target.value)}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        {vehicle && (
          <div className="field"><label htmlFor="a-v">VIN (recommended)</label>
            <div className="inline-row"><input id="a-v" value={f.vin} maxLength={17} autoCapitalize="characters" onChange={(e) => set('vin', e.target.value)} />
              <button className="btn line small" disabled={busy} onClick={decode}>Look up</button></div></div>
        )}
        <div className="field"><label htmlFor="a-n">Name</label><input id="a-n" value={f.name} maxLength={120} placeholder={vehicle ? 'e.g. My truck' : 'e.g. Kitchen dishwasher'} onChange={(e) => set('name', e.target.value)} /></div>
        <div className="grid2" style={{ marginTop: 0 }}>
          <div className="field"><label htmlFor="a-m">{vehicle ? 'Make' : 'Manufacturer'}</label><input id="a-m" value={f.manufacturer} maxLength={120} onChange={(e) => set('manufacturer', e.target.value)} /></div>
          <div className="field"><label htmlFor="a-mo">Model</label><input id="a-mo" value={f.model} maxLength={120} onChange={(e) => set('model', e.target.value)} /></div>
        </div>
        <div className="grid2" style={{ marginTop: 0 }}>
          {vehicle
            ? <div className="field"><label htmlFor="a-y">Year</label><input id="a-y" inputMode="numeric" value={f.model_year} onChange={(e) => set('model_year', e.target.value.replace(/\D/g, '').slice(0, 4))} /></div>
            : <div className="field"><label htmlFor="a-s">Serial (optional)</label><input id="a-s" value={f.serial} maxLength={120} onChange={(e) => set('serial', e.target.value)} /></div>}
          {vehicle
            ? <div className="field"><label htmlFor="a-o">Current mileage</label><input id="a-o" inputMode="numeric" value={f.odometer} onChange={(e) => set('odometer', e.target.value.replace(/\D/g, ''))} /></div>
            : <div className="field"><label htmlFor="a-l">Location (optional)</label><input id="a-l" value={f.location} maxLength={120} onChange={(e) => set('location', e.target.value)} /></div>}
        </div>
        <div className="meta" style={{ marginTop: 10 }}>Unknown details are fine. Manufacturer and model unlock recall checks and manual reading.</div>
        <button className="btn primary" style={{ marginTop: 14 }} disabled={add.isPending} onClick={save}>Save asset</button>
      </div>
    </div>
  );
}
