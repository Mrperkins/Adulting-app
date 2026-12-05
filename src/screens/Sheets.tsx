import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Profile } from '../domain/types';
import { addDays } from '../domain/logic';
import { captureActions, exportAll, useAction, useAssets, useDueMaintenance, useOpenRecalls, useSubscriptions, useToday, useUpdateProfile, useVault } from '../data/hooks';
import { effectiveRenewal, vaultStatus } from '../domain/admin';
import { daysBetween } from '../domain/logic';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import { supabase } from '../lib/supabase';
import { Icon, Sheet, Toggle, copy, useFeedback, useRunner } from '../ui/kit';
import { ThemeCards } from './Onboarding';
import { EventSheet, TaskSheet } from './Plan';

/* ---------------- Universal capture ---------------- */

type SpeechCtor = new () => { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function speechCtor(): SpeechCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function CaptureSheet({ profile, onClose, onNewAsset }: { profile: Profile; onClose: () => void; onNewAsset: () => void }) {
  const [type, setType] = useState<'Thought' | 'Task' | 'Event' | 'Asset'>('Thought');
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const rec = useRef<InstanceType<SpeechCtor> | null>(null);
  const add = useAction(captureActions.add, [['captures']]);
  const { toast } = useFeedback();
  const today = useToday();
  const Speech = speechCtor();

  useEffect(() => () => rec.current?.stop(), []);
  const dictate = () => {
    if (!Speech) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new Speech();
    r.lang = navigator.language || 'en-US';
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim();
      setText((t) => (t ? `${t} ${said}` : said));
    };
    r.onend = () => setListening(false);
    r.onerror = () => { setListening(false); toast('Couldn\'t hear that. Try again or type it.'); };
    rec.current = r;
    setListening(true);
    r.start();
  };

  if (type === 'Event') return <EventSheet day={today} onClose={onClose} />;
  if (type === 'Task') return <TaskSheet day={null} initialTitle={text} onClose={onClose} />;
  return (
    <Sheet title={copy(profile.theme, 'capTitle')} sub="No need to organize it first." onClose={onClose}>
      <div className="chips">
        {(['Thought', 'Task', 'Event', 'Asset'] as const).map((n) => (
          <button key={n} className={type === n ? 'on' : ''} onClick={() => (n === 'Asset' ? onNewAsset() : setType(n))}>{n}</button>
        ))}
      </div>
      <textarea aria-label="What's on your mind?" style={{ marginTop: 12 }} placeholder="Call dentist, buy cat food, that idea…" value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} />
      <div className="grid2">
        {Speech
          ? <button className="btn line" onClick={dictate}><Icon name="mic" size={18} />{listening ? 'Listening… tap to stop' : 'Speak it'}</button>
          : <button className="btn line" onClick={onClose}>Cancel</button>}
        <button className="btn primary" disabled={add.isPending || !text.trim()} onClick={() => add.mutate(text.trim(), {
          onSuccess: () => { toast('Captured. Out of your head.'); onClose(); }, onError: (e) => toast(e.message),
        })}>Save to inbox</button>
      </div>
      <div className="meta" style={{ marginTop: 8 }}>Captures wait in your inbox on Now until you sort them.</div>
    </Sheet>
  );
}

/* ---------------- Life radar ---------------- */

export function RadarSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const today = useToday();
  const recalls = useOpenRecalls();
  const due = useDueMaintenance(addDays(today, 14));
  const assets = useAssets();
  const vault = useVault();
  const subs = useSubscriptions();
  const nav = useNavigate();
  const name = (id: string) => assets.data?.find((a) => a.id === id)?.name ?? 'Asset';
  const go = (to: string) => { onClose(); nav(to); };
  const items = [
    ...(recalls.data ?? []).map((r) => ({ key: r.id, icon: 'alert', text: `${name(r.asset_id)}: ${r.title}`, to: `/life/assets/${r.asset_id}` })),
    ...(due.data ?? []).map((m) => ({ key: m.id, icon: 'tool', text: `${name(m.asset_id)}: ${m.task} · ${m.next_due_on! <= today ? 'due now' : `due ${m.next_due_on}`}`, to: `/life/assets/${m.asset_id}` })),
    ...(vault.data ?? []).filter((d) => d.expires_on && daysBetween(today, d.expires_on) <= d.remind_days_before)
      .map((d) => ({ key: d.id, icon: 'file', text: `${d.title}: ${vaultStatus(d, today).label.toLowerCase()}`, to: '/life/vault' })),
    ...(subs.data ?? []).filter((s) => s.status !== 'cancelled').map((s) => ({ s, renews: effectiveRenewal(s.next_renewal, s.cycle, today) }))
      .filter(({ s, renews }) => daysBetween(today, renews) <= Math.max(7, s.remind_days_before))
      .map(({ s, renews }) => ({ key: s.id, icon: 'wallet', text: `${s.name} renews ${renews === today ? 'today' : `on ${renews}`} ($${Number(s.amount).toFixed(2)})`, to: '/life/subscriptions' })),
  ];
  return (
    <Sheet title={copy(profile.theme, 'radar')} sub="Things coming up before they become problems." onClose={onClose}>
      {items.length ? items.map((x) => (
        <div key={x.key} className="row">
          <span className="ticon"><Icon name={x.icon} size={19} /></span>
          <div className="grow">{x.text}</div>
          <button className="btn line small" onClick={() => go(x.to)}>Open</button>
        </div>
      )) : <div className="list-empty">All clear. Recalls, maintenance, expiring documents and upcoming renewals show up here.</div>}
    </Sheet>
  );
}

/* ---------------- Settings ---------------- */

export function SettingsSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const update = useUpdateProfile();
  const [push, setPush] = useState<PushState | null>(null);
  const { busy, run } = useRunner();
  const { toast } = useFeedback();
  useEffect(() => { void pushState().then(setPush); }, []);

  const togglePush = () => run(async () => {
    if (push === 'on') { await disablePush(); setPush('off'); toast('Notifications off for this device'); return; }
    const s = await enablePush();
    setPush(s);
    toast(s === 'on' ? 'Notifications on for this device' : s === 'denied' ? 'Notifications are blocked in your browser settings' : 'Notifications not enabled');
  });
  const doExport = () => run(async () => {
    const blob = await exportAll();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `adulting-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }, 'Backup downloaded');

  const pushMeta = push === 'unsupported' ? 'This browser can\'t receive push. On iPhone, add the app to your Home Screen first.'
    : push === 'not_configured' ? 'The server isn\'t set up for push yet (see DEPLOY.md).'
      : push === 'denied' ? 'Blocked in browser settings. Allow notifications for this site, then try again.'
        : 'Check-ins, due tasks, maintenance and recalls.';

  return (
    <Sheet title="Look and feel" sub="Switch anytime. Your data stays the same." onClose={onClose}>
      <ThemeCards value={profile.theme} onPick={(theme) => update.mutate({ theme })} />
      <div style={{ marginTop: 14 }}>
        <Toggle title="Calm motion" meta="Turns off animations" on={profile.calm_motion} onChange={(v) => update.mutate({ calm_motion: v })} />
        <Toggle title="Show me less" meta="Only 2 tasks under the main one" on={profile.show_less} onChange={(v) => update.mutate({ show_less: v })} />
        <Toggle title="XP, levels and rewards" meta="Optional. Streaks still count either way." on={profile.gamification} onChange={(v) => update.mutate({ gamification: v })} />
        <div className="toggle">
          <div><div>Notifications on this device</div><div className="meta">{pushMeta}</div></div>
          {(push === 'on' || push === 'off') && <button className={`sw ${push === 'on' ? 'on' : ''}`} role="switch" aria-checked={push === 'on'} aria-label="Notifications" disabled={busy} onClick={togglePush} />}
        </div>
        <div className="toggle">
          <div><div>Back up my data</div><div className="meta">Download everything as a JSON file</div></div>
          <button className="btn line small" disabled={busy} onClick={doExport}>Export</button>
        </div>
        <div className="toggle">
          <div><div>Sign out</div><div className="meta">Your data stays in your account</div></div>
          <button className="btn line small" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
      <button className="btn primary" style={{ marginTop: 10 }} onClick={onClose}>Done</button>
    </Sheet>
  );
}
