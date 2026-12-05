import { useEffect, useMemo, useRef, useState } from 'react';
import type { Barrier, Commitment, Profile } from '../domain/types';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { addDays, coachLine } from '../domain/logic';
import { commitmentActions, rewardActions, taskActions, useAction, useBarrierLogs } from '../data/hooks';
import { Full, Icon, Sheet, copy, useFeedback, useRunner } from '../ui/kit';

const INVALIDATE = [['commitment'], ['streak'], ['xp'], ['tasks'], ['barriers']];

/* ---------------- Focus Lock: one task, a real timer, nothing else ---------------- */

export function FocusLock({ profile, commitment, onClose }: { profile: Profile; commitment: Commitment; onClose: () => void }) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const { toast, celebrate } = useFeedback();
  const complete = useAction(commitmentActions.complete, INVALIDATE);
  const start = useAction(commitmentActions.start, [['commitment']]);
  const doneBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!endsAt) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [endsAt]);

  const begin = (m: number) => {
    setMinutes(m);
    setEndsAt(Date.now() + m * 60_000);
    setNow(Date.now());
    if (commitment.status === 'locked') start.mutate(commitment.id);
  };
  const left = endsAt ? Math.max(0, endsAt - now) : 0;
  const total = (minutes ?? 25) * 60_000;
  const mm = Math.floor(left / 60_000), ss = Math.floor((left % 60_000) / 1000);
  const hacker = profile.theme === 'hacker';
  const msg = !endsAt ? null : left === 0
    ? (hacker ? 'TIME. DID YOU HIT THE TARGET?' : 'Time\'s up. Did you get it done?')
    : left <= 5 * 60_000 ? (hacker ? 'T-MINUS 5. HOLD THE LINE.' : 'Five minutes left. Don\'t switch tasks now.')
      : total - left >= total / 3 ? (hacker ? 'CHECK-IN: STILL ON TARGET?' : 'Still with you. How\'s it going?')
        : (hacker ? 'BODY DOUBLE ONLINE. ONE TARGET.' : 'I\'m here with you. Just this one thing.');

  const finish = async () => {
    try {
      await complete.mutateAsync(commitment.id);
      celebrate(doneBtn.current);
      toast(profile.gamification ? '+100 XP. Today is a win.' : 'Done. Today is a win.');
      onClose();
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save'); }
  };

  return (
    <Full>
      <div className="label">{copy(profile.theme, 'focusLbl')}</div>
      <h2 style={{ fontSize: 25, marginTop: 10 }}>{commitment.title}</h2>
      {!endsAt ? (
        <>
          <div className="meta" style={{ marginTop: 18 }}>How long will you give it?</div>
          <div className="grid3">{[10, 25, 45].map((m) => <button key={m} className="chip" onClick={() => begin(m)}>{m} min</button>)}</div>
          <button className="btn line" style={{ marginTop: 18 }} onClick={onClose}>Not now</button>
        </>
      ) : (
        <>
          <div className="ring">
            <svg viewBox="0 0 100 100" role="img" aria-label={`${mm} minutes ${ss} seconds left`}>
              <circle cx="50" cy="50" r="44" stroke="var(--card)" strokeWidth="5" fill="none" />
              <circle cx="50" cy="50" r="44" stroke="var(--accent)" strokeWidth="5" fill="none" transform="rotate(-90 50 50)"
                strokeDasharray="276.5" strokeDashoffset={276.5 * (1 - left / total)} strokeLinecap="round" />
              <text x="50" y="55" textAnchor="middle" fontSize="16" fill="var(--text)" stroke="none" style={{ fontFamily: 'var(--display)' }}>
                {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
              </text>
            </svg>
          </div>
          <div className="coachline" style={{ textAlign: 'left' }}>{msg}</div>
          <div className="grid2" style={{ marginTop: 20 }}>
            <button className="btn line" onClick={() => { toast('Break taken. No penalty.'); onClose(); }}>Take a break</button>
            <button ref={doneBtn} className="btn primary" disabled={complete.isPending} onClick={finish}>I did it</button>
          </div>
        </>
      )}
    </Full>
  );
}

/* ---------------- Unstuck Protocol ---------------- */

const BARRIER_OPTIONS: [Barrier, string][] = [
  ['start', 'I can\'t make myself start'], ['big', 'It feels too big'], ['feel', 'It makes me feel bad'],
  ['how', 'I don\'t know how'], ['missing', 'I\'m missing something'], ['energy', 'Not enough time or energy'],
];

export function StuckSheet({ profile, commitment, onClose, onSteps }: {
  profile: Profile; commitment: Commitment; onClose: () => void;
  onSteps: (steps: string[], source: 'ai' | 'starter', logId: string | null) => void;
}) {
  const [advice, setAdvice] = useState<Barrier | null>(null);
  const { busy, run } = useRunner();
  const shrink = useAction(commitmentActions.shrink, INVALIDATE);

  const choose = (b: Barrier) => run(async () => {
    if (b === 'missing' || b === 'energy') {
      await supabase.from('barrier_logs').insert({ kind: 'stuck', barrier: b, task_title: commitment.title, energy: profile.energy });
      setAdvice(b);
      return;
    }
    const r = await api<{ steps: string[]; source: 'ai' | 'starter'; log_id: string | null }>('ai/breakdown', { task: commitment.title, barrier: b });
    onSteps(r.steps, r.source, r.log_id);
  });

  const addMissing = () => run(async () => {
    await taskActions.add({ title: `Get what's missing for: ${commitment.title}`.slice(0, 300), energy: 'low', effort_minutes: 10, source: 'unstuck' });
    onClose();
  }, 'Added. Finding the missing piece counts as progress.');

  const moveTomorrow = () => run(async () => {
    const res = await supabase.from('commitments').update({ for_date: addDays(commitment.for_date, 1) }).eq('id', commitment.id);
    if (res.error) throw new Error('Tomorrow already has a commitment.');
    onClose();
  }, 'Moved to tomorrow. Not a miss.');

  if (advice) {
    return (
      <Sheet title="Make it easier." onClose={onClose}>
        <div className="coachline">{advice === 'missing'
          ? 'Note what\'s missing. Don\'t force a task that can\'t be done yet.'
          : 'Shrink it to 10 minutes, or move it to tomorrow. Neither counts as a miss.'}</div>
        {advice === 'missing'
          ? <button className="btn primary" style={{ marginTop: 14 }} disabled={busy} onClick={addMissing}>Add "get the missing piece" as a task</button>
          : <>
            <button className="btn primary" style={{ marginTop: 14 }} disabled={shrink.isPending}
              onClick={() => shrink.mutate({ id: commitment.id, title: commitment.title }, { onSuccess: onClose })}>Make it a 10-minute version</button>
            <button className="btn line" style={{ marginTop: 10 }} disabled={busy} onClick={moveTomorrow}>Move to tomorrow</button>
          </>}
      </Sheet>
    );
  }
  return (
    <Sheet title="What's in the way?" sub="Pick the obstacle, not a judgment." onClose={onClose}>
      <div style={{ display: 'grid', gap: 9, marginTop: 14 }}>
        {BARRIER_OPTIONS.map(([k, l]) => <button key={k} className="btn ghost" disabled={busy} onClick={() => choose(k)}>{l}</button>)}
      </div>
      {busy && <div className="meta" style={{ marginTop: 10 }}>Breaking it down…</div>}
    </Sheet>
  );
}

export function Steps({ steps: initial, source, logId, gamification, onClose }: {
  steps: string[]; source: 'ai' | 'starter'; logId: string | null; gamification: boolean; onClose: () => void;
}) {
  const [steps, setSteps] = useState(initial);
  const [i, setI] = useState(0);
  const { celebrate, toast } = useFeedback();
  const btn = useRef<HTMLButtonElement>(null);
  const finish = useAction(rewardActions.finishUnstuck, [['xp']]);
  const rewarded = useRef(false);
  useEffect(() => {
    if (i >= steps.length && logId && !rewarded.current) {
      rewarded.current = true;
      finish.mutate(logId, { onSuccess: (xp) => { if (gamification && xp > 0) toast(`+${xp} XP for getting unstuck`); } });
    }
  }, [i, steps.length, logId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (i >= steps.length) {
    return (
      <Full>
        <div className="stepcard"><div className="big">You started. That was the hardest part.</div><div className="meta">Momentum counts.</div></div>
        <button className="btn primary" style={{ marginTop: 16 }} onClick={onClose}>Back to today</button>
      </Full>
    );
  }
  return (
    <Full>
      <div className="label">One step at a time</div>
      <div className="stepcard">
        <div className="label">Step {i + 1} of {steps.length}</div>
        <div className="big">{steps[i]}</div>
        <div className="meta">Only this. Nothing else is visible on purpose.</div>
        <div className="dots">{steps.map((_, k) => <i key={k} className={k <= i ? 'f' : ''} />)}</div>
      </div>
      <button ref={btn} className="btn primary" style={{ marginTop: 16 }} onClick={() => { celebrate(btn.current); setI(i + 1); }}>Done</button>
      <div className="grid2">
        <button className="btn line" onClick={() => setSteps([...steps.slice(0, i), 'Just stand up and go to where it happens', ...steps.slice(i)])}>Still too big</button>
        <button className="btn line" onClick={onClose}>Exit</button>
      </div>
      <div className="meta" style={{ marginTop: 12 }}>{source === 'ai' ? 'Steps written by AI for this task.' : 'Standard starter steps (AI unavailable).'}</div>
    </Full>
  );
}

/* ---------------- Missed commitment ---------------- */

const REASONS = ['Too tired after shift', 'Ran out of time', 'Forgot', 'Felt overwhelmed', 'Didn\'t want to', 'Something came up'];

export function MissSheet({ profile, commitment, onClose }: { profile: Profile; commitment: Commitment; onClose: () => void }) {
  const [logged, setLogged] = useState(false);
  const miss = useAction(commitmentActions.miss, INVALIDATE);
  const shrink = useAction(commitmentActions.shrink, INVALIDATE);
  const logs = useBarrierLogs();
  const { toast } = useFeedback();
  const line = useMemo(() => coachLine(profile.coach_tone, logs.data ?? []), [profile.coach_tone, logs.data]);

  return (
    <Sheet title="That's okay. What happened?" sub="Logged to spot patterns, not to judge." onClose={onClose}>
      {!logged ? (
        <div className="chips">
          {REASONS.map((r) => (
            <button key={r} disabled={miss.isPending} onClick={() => miss.mutate({ id: commitment.id, reason: r }, {
              onSuccess: () => setLogged(true), onError: (e) => toast(e.message),
            })}>{r}</button>
          ))}
        </div>
      ) : (
        <>
          <div className="coachline">{line}</div>
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            <button className="btn primary" disabled={shrink.isPending}
              onClick={() => shrink.mutate({ id: commitment.id, title: commitment.title }, { onSuccess: () => { toast('Smaller target set. Still counts.'); onClose(); } })}>
              Do a 10-minute version instead
            </button>
            <button className="btn line" onClick={onClose}>Close</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

/* ---------------- Essential mode breathing ---------------- */

const CALM_STEPS = ['Drink a glass of water.', 'Put your phone face down for 2 minutes.', 'Step outside for one minute.', 'Write the loudest worry on paper.', 'Wash your face with cool water.'];

export function Breathe({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [k, setK] = useState(0);
  return (
    <Full>
      <div className="label">{copy(profile.theme, 'essentialLbl')}</div>
      <h2 style={{ fontSize: 25, marginTop: 12 }}>Everything else can wait.</h2>
      <div className="breath" />
      <div className="meta">Breathe in as it grows. Out as it shrinks.</div>
      <div className="card"><div className="label">Just this</div><div className="display" style={{ fontSize: 19, marginTop: 8 }}>{CALM_STEPS[k % CALM_STEPS.length]}</div></div>
      <div className="grid2" style={{ marginTop: 14 }}>
        <button className="btn line" onClick={() => setK(k + 1)}>Something else</button>
        <button className="btn primary" onClick={onClose}><Icon name="check" size={18} />I'm okay now</button>
      </div>
    </Full>
  );
}
