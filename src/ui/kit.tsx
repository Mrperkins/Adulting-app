import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Theme } from '../domain/types';

/* ---------------- Icons ---------------- */

const P: Record<string, string> = {
  now: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  life: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  coach: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9 7 7m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  car: '<path d="m4 10 2-6h12l2 6M3 10h18v8H3zM6 18v2m12-2v2M6 14h2m8 0h2"/>',
  home: '<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',
  appliance: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 7h14M8 11h8v7H8z"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M21 10h-7v5h7"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  shield: '<path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z"/>',
  food: '<path d="M5 3v7m3-7v7m3-7v7M5 8c0 5 6 5 6 0M8 13v9m10-19c-4 4-4 9 0 10v9"/>',
  book: '<path d="M12 6c-3-3-6-3-10-2v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-4-1-7-1-10 2zM12 6v15"/>',
  tool: '<path d="M15 3a6 6 0 0 0-7 8l-5 5a3 3 0 0 0 4 4l5-5a6 6 0 0 0 8-9l-4 4-4-4z"/>',
  camera: '<rect x="3" y="6" width="18" height="15" rx="3"/><circle cx="12" cy="13" r="4"/><path d="m8 6 1-3h6l1 3"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v2a7 7 0 0 0 14 0v-2m-7 9v2"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  alert: '<path d="M12 3 2 20h20L12 3zM12 10v4m0 3h.01"/>',
};

export function Icon({ name, size = 22, style }: { name: string; size?: number; style?: React.CSSProperties }) {
  return <svg viewBox="0 0 24 24" style={{ width: size, height: size, ...style }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[name] ?? P.life! }} />;
}

/* ---------------- Theme-aware copy ---------------- */

const BASE = {
  energyQ: 'How much do you have today?', oneThing: 'Today\'s one thing', upNext: 'Then, if you have room',
  essentialLink: 'Too much right now? Switch to essential mode', essentialLbl: 'Essential mode', radar: 'Life radar',
  planTitle: 'Make room for life.', planSub: 'Your plan', lifeTitle: 'Everything, remembered.', lifeSub: 'My life',
  coachTitle: 'Your coach', coachSub: 'How hard should I push?', capTitle: 'Get it out of your head', focusLbl: 'Focus Lock',
  start: 'Start', stuck: 'I\'m stuck', done: 'Done', miss: 'Not today', inbox: 'Captured thoughts',
  setQ: 'What\'s the one thing that would make today a win?', setBtn: 'Lock it in',
};
type CopyKey = keyof typeof BASE;
const COPY: Record<Theme, Partial<Record<CopyKey, string>>> = {
  premium: {},
  calm: { energyQ: 'Available capacity', oneThing: 'Today\'s commitment', upNext: 'Needs your attention', start: 'Start with one action', setQ: 'One specific, achievable outcome for today.' },
  hacker: {
    energyQ: 'SYS_POWER // CAPACITY', oneThing: 'PRIMARY_TARGET // 24H', upNext: 'SECONDARY_QUEUE', essentialLink: '> SYSTEM OVERLOAD? INITIATE SURVIVAL_PROTOCOL',
    essentialLbl: 'SURVIVAL_PROTOCOL', radar: 'THREAT_RADAR', planTitle: 'SCHEDULER', planSub: 'TIME_ALLOCATION', lifeTitle: 'WORLD_MODEL',
    lifeSub: 'ASSETS // RECORDS // BALANCE', coachTitle: 'COACH.EXE', coachSub: 'ESCALATION_PROFILE', capTitle: 'BRAIN_DUMP',
    focusLbl: 'BODY_DOUBLE // FOCUS_LOCK', start: 'EXECUTE', stuck: 'STUCK', done: 'COMPLETE', miss: 'ABORT', inbox: 'DUMP_BUFFER',
    setQ: 'ENTER PRIMARY TARGET. MEASURABLE. BINARY. TODAY.', setBtn: 'LOCK TARGET',
  },
};
export const copy = (theme: Theme, k: CopyKey): string => COPY[theme][k] ?? BASE[k];

/* ---------------- Toasts and celebration ---------------- */

const ToastCtx = createContext<{ toast: (m: string) => void; celebrate: (el?: Element | null) => void; calm: boolean }>(
  { toast: () => {}, celebrate: () => {}, calm: false },
);

export function FeedbackProvider({ calm, children }: { calm: boolean; children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(undefined);
  const toast = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2400);
  }, []);
  const celebrate = useCallback((el?: Element | null) => {
    if (calm || !el) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.className = 'spark';
      s.style.left = r.left + r.width / 2 + 'px';
      s.style.top = r.top + r.height / 2 + 'px';
      const a = Math.random() * 6.28, d = 40 + Math.random() * 50;
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d + 'px');
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 750);
    }
  }, [calm]);
  return (
    <ToastCtx.Provider value={{ toast, celebrate, calm }}>
      {children}
      <div className={`toast ${msg ? 'show' : ''}`} role="status" aria-live="polite">{msg}</div>
    </ToastCtx.Provider>
  );
}
export const useFeedback = () => useContext(ToastCtx);

/** Run an async action with a busy flag and friendly error toast. */
export function useRunner() {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> => {
    setBusy(true);
    try {
      const r = await fn();
      if (okMsg) toast(okMsg);
      return r;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Something went wrong');
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [toast]);
  return { busy, run };
}

/* ---------------- Sheets and overlays ---------------- */

export function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet anim" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        <div className="sheethead">
          <div><h2>{title}</h2>{sub && <div className="meta">{sub}</div>}</div>
          <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        </div>
        {children}
      </div>
    </>,
    document.body,
  );
}

export function Full({ children }: { children: ReactNode }) {
  return createPortal(<div className="full" role="dialog" aria-modal="true"><div className="inner">{children}</div></div>, document.body);
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`sw ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Toggle({ title, meta, on, onChange }: { title: string; meta?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="toggle">
      <div><div>{title}</div>{meta && <div className="meta">{meta}</div>}</div>
      <Switch on={on} onChange={onChange} label={title} />
    </div>
  );
}

export function Header({ sub, title, right }: { sub: string; title: string; right?: ReactNode }) {
  return (
    <div className="top">
      <div className="grow"><div className="date">{sub}</div><h1>{title}</h1></div>
      {right}
    </div>
  );
}

export function Loading() {
  return <div className="card"><div className="skeleton" /><div className="skeleton" style={{ width: '60%' }} /></div>;
}

export function ErrorCard({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="card">
      <div className="label">Couldn't load this</div>
      <div className="meta" style={{ marginTop: 6 }}>{error instanceof Error ? error.message : 'Unknown error'}</div>
      {retry && <button className="btn line" style={{ marginTop: 10 }} onClick={retry}>Try again</button>}
    </div>
  );
}

/**
 * Open a link we only get after an async call (e.g. a signed file URL). Phones block popups that
 * aren't opened directly from a tap, so open the tab first, then point it at the URL.
 */
export async function openAfter(getUrl: () => Promise<string>): Promise<void> {
  const w = window.open('', '_blank');
  try {
    const url = await getUrl();
    if (w) { w.opener = null; w.location.href = url; } else window.location.href = url;
  } catch (e) {
    w?.close();
    throw e;
  }
}
