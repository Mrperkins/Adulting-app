import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Commitment, Energy, Profile, Task } from '../domain/types';
import { daysBetween, levelFor, protectedTask, tasksForToday, visibleLimit } from '../domain/logic';
import {
  captureActions, commitmentActions, taskActions, useAction, useAssets, useCaptures, useCommitment, useDueMaintenance,
  useOpenRecalls, useProjects, useRoutines, useStreak, useSubscriptions, useTasks, useToday, useUpdateProfile, useVault, useXp,
} from '../data/hooks';
import { effectiveRenewal } from '../domain/admin';
import { ErrorCard, Header, Icon, Loading, copy, useFeedback, useRunner } from '../ui/kit';
import { Breathe, FocusLock, MissSheet, Steps, StuckSheet } from './Overlays';
import type { SheetName } from '../App';

type Overlay = { kind: 'focus' } | { kind: 'stuck' } | { kind: 'miss' } | { kind: 'breathe' } | { kind: 'steps'; steps: string[]; source: 'ai' | 'starter'; logId: string | null } | null;

export function Now({ profile, openSheet }: { profile: Profile; openSheet: (s: SheetName) => void }) {
  const today = useToday();
  const commitment = useCommitment(today);
  const tasks = useTasks();
  const streak = useStreak(today);
  const xp = useXp();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const radarCount = useRadarCount(today);
  const t = profile.theme;
  const h = new Date().getHours();
  const name = profile.display_name ? `, ${profile.display_name}` : '';
  const greet = t === 'hacker' ? 'ADULTING_OS' : t === 'calm' ? 'Your life, in order.' : `${h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}${name}`;
  const dateLine = t === 'hacker' ? `> session_${today}` : (t === 'calm' ? 'Personal briefing · ' : '') +
    new Date(today + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  const right = (
    <>
      <button className="iconbtn" aria-label={copy(t, 'radar')} onClick={() => openSheet('radar')}>
        <Icon name="bell" />{radarCount > 0 && <span className="dot" />}
      </button>
      <button className="iconbtn" aria-label="Settings" onClick={() => openSheet('settings')}><Icon name="gear" /></button>
    </>
  );
  const c = commitment.data ?? null;

  return (
    <div className="enter">
      <Header sub={dateLine} title={greet} right={right} />
      <div className="pills">
        <div className="pill">Streak <b>{streak.data ?? 0}</b></div>
        {profile.gamification && <div className="pill">Level <b>{levelFor(xp.data ?? 0).level}</b></div>}
        {radarCount > 0 && <button className="pill" onClick={() => openSheet('radar')}>{radarCount} heads-up</button>}
      </div>

      {profile.essential_mode
        ? <Essential profile={profile} today={today} tasks={tasks.data ?? []} commitment={c} onBreathe={() => setOverlay({ kind: 'breathe' })}
            onGuide={() => setOverlay({ kind: 'stuck' })} />
        : <>
          <EnergyCard profile={profile} today={today} />
          {commitment.isLoading ? <Loading /> : commitment.error ? <ErrorCard error={commitment.error} retry={() => commitment.refetch()} />
            : <Hero profile={profile} today={today} commitment={c} tasks={tasks.data ?? []} setOverlay={setOverlay} />}
          {tasks.isLoading ? <Loading /> : tasks.error ? <ErrorCard error={tasks.error} retry={() => tasks.refetch()} />
            : <UpNext profile={profile} today={today} tasks={tasks.data ?? []} />}
          <Inbox profile={profile} />
          <Shortcuts />
          <EssentialToggle profile={profile} />
        </>}

      {overlay?.kind === 'focus' && c && <FocusLock profile={profile} commitment={c} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'stuck' && c && <StuckSheet profile={profile} commitment={c} onClose={() => setOverlay(null)} onSteps={(steps, source, logId) => setOverlay({ kind: 'steps', steps, source, logId })} />}
      {overlay?.kind === 'steps' && <Steps steps={overlay.steps} source={overlay.source} logId={overlay.logId} gamification={profile.gamification} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'miss' && c && <MissSheet profile={profile} commitment={c} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'breathe' && <Breathe profile={profile} onClose={() => setOverlay(null)} />}
    </div>
  );
}

export function useRadarCount(today: string): number {
  const recalls = useOpenRecalls();
  const due = useDueMaintenance(today);
  const vault = useVault();
  const subs = useSubscriptions();
  const docs = (vault.data ?? []).filter((d) => d.expires_on && daysBetween(today, d.expires_on) <= d.remind_days_before).length;
  const renewals = (subs.data ?? []).filter((s) => s.status !== 'cancelled' && daysBetween(today, effectiveRenewal(s.next_renewal, s.cycle, today)) <= s.remind_days_before).length;
  return (recalls.data?.length ?? 0) + (due.data?.length ?? 0) + docs + renewals;
}

function EnergyCard({ profile, today }: { profile: Profile; today: string }) {
  const update = useUpdateProfile();
  const { toast } = useFeedback();
  const fresh = profile.energy_on === today;
  const segs = { low: 2, ok: 5, high: 8 }[profile.energy];
  const set = (e: Energy) => update.mutate({ energy: e, energy_on: today }, {
    onSuccess: () => toast(e === 'low' ? 'Low capacity: only easy, essential items shown' : e === 'high' ? 'Bigger tasks unlocked' : 'Steady. Normal list.'),
  });
  return (
    <div className="card">
      <div className="label">{copy(profile.theme, 'energyQ')}</div>
      <div className="capacity">{Array.from({ length: 8 }, (_, i) => <b key={i} className={fresh && i < segs ? 'on' : ''} />)}</div>
      <div className="grid3">
        {([['low', 'Low', 'go easy'], ['ok', 'Okay', 'steady'], ['high', 'Charged', 'let\'s go']] as [Energy, string, string][]).map(([k, l, s]) => (
          <button key={k} className={`chip ${fresh && profile.energy === k ? 'on' : ''}`} aria-pressed={fresh && profile.energy === k} onClick={() => set(k)}>{l}<small>{s}</small></button>
        ))}
      </div>
      <div className="meta" style={{ marginTop: 10 }}>
        {!fresh ? 'Check in once a day. Your list adapts to it.'
          : profile.energy === 'low' ? 'Plan kept light. Only quick and essential items shown.'
            : profile.energy === 'high' ? 'Bigger tasks unlocked. Still one main thing.' : 'Room left for whatever comes up today.'}
      </div>
    </div>
  );
}

function Hero({ profile, today, commitment, tasks, setOverlay }: {
  profile: Profile; today: string; commitment: Commitment | null; tasks: Task[]; setOverlay: (o: Overlay) => void;
}) {
  const t = profile.theme;
  const [text, setText] = useState('');
  const lock = useAction(commitmentActions.lock, [['commitment'], ['tasks']]);
  const complete = useAction(commitmentActions.complete, [['commitment'], ['streak'], ['xp'], ['tasks']]);
  const routines = useRoutines();
  const { toast, celebrate } = useFeedback();
  const doneBtn = useRef<HTMLButtonElement>(null);
  const suggestions = useMemo(() => tasksForToday(tasks, profile.energy, today).slice(0, 3), [tasks, profile.energy, today]);

  const doLock = (title: string, extra: { routine_id?: string; task_id?: string } = {}) => {
    const v = title.trim();
    if (!v) { toast('Type it or tap a suggestion'); return; }
    lock.mutate({ for_date: today, title: v.slice(0, 200), ...extra }, {
      onSuccess: () => toast(t === 'hacker' ? 'TARGET LOCKED' : 'Locked in. You\'ve got this.'),
      onError: (e) => toast(e.message),
    });
  };

  if (!commitment) {
    return (
      <div className="card hero">
        <div className="label">{copy(t, 'oneThing')}</div>
        <h2 style={{ fontSize: t === 'hacker' ? 15 : 20, color: 'var(--muted)' }}>{copy(t, 'setQ')}</h2>
        <input aria-label="Today's one thing" placeholder={t === 'hacker' ? '> target_' : 'e.g. Schedule the oil change'} maxLength={200}
          value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && doLock(text)} style={{ marginTop: 10 }} />
        {(suggestions.length > 0 || (routines.data?.length ?? 0) > 0) && (
          <div className="chips">
            {suggestions.map((s) => <button key={s.id} onClick={() => doLock(s.title, { task_id: s.id })}>{s.title}</button>)}
            {(routines.data ?? []).slice(0, 2).map((r) => <button key={r.id} onClick={() => doLock(r.name, { routine_id: r.id })}>{r.name}</button>)}
          </div>
        )}
        <button className="btn primary" style={{ marginTop: 14 }} disabled={lock.isPending} onClick={() => doLock(text)}>{copy(t, 'setBtn')}</button>
      </div>
    );
  }

  if (commitment.status === 'done' || commitment.status === 'missed') {
    return (
      <div className="card hero">
        <div className="label">{copy(t, 'oneThing')}</div>
        <h2>{commitment.title}</h2>
        <div className="coachline">{commitment.status === 'done'
          ? (t === 'hacker' ? 'TARGET NEUTRALIZED. STREAK +1.' : 'Done. Today is already a win. Everything else is a bonus.')
          : 'Logged, not judged. Tomorrow is a fresh slot.'}</div>
      </div>
    );
  }

  const now = new Date(), end = new Date(), st = new Date();
  end.setHours(23, 0, 0, 0); st.setHours(7, 0, 0, 0);
  const left = Math.max(0, end.getTime() - now.getTime());
  const pct = Math.max(0, Math.min(1, left / (end.getTime() - st.getTime())));
  return (
    <div className="card hero">
      <div className="label">{copy(t, 'oneThing')}{commitment.status === 'started' ? ' · in progress' : ''}</div>
      <h2>{commitment.title}</h2>
      <div className="bar" style={{ margin: '14px 0 6px' }}><i style={{ width: `${pct * 100}%` }} /></div>
      <div className="meta">{Math.floor(left / 36e5)}h {Math.floor((left % 36e5) / 6e4)}m of today left</div>
      <button className="btn primary" style={{ marginTop: 16 }} onClick={() => setOverlay({ kind: 'focus' })}><Icon name="play" size={16} />{copy(t, 'start')}</button>
      <div className="grid3">
        <button className="btn line" onClick={() => setOverlay({ kind: 'stuck' })}>{copy(t, 'stuck')}</button>
        <button ref={doneBtn} className="btn line" disabled={complete.isPending} onClick={() => complete.mutate(commitment.id, {
          onSuccess: () => { celebrate(doneBtn.current); toast(profile.gamification ? '+100 XP. Today is a win.' : 'Done. Today is a win.'); },
          onError: (e) => toast(e.message),
        })}>{copy(t, 'done')}</button>
        <button className="btn line" onClick={() => setOverlay({ kind: 'miss' })}>{copy(t, 'miss')}</button>
      </div>
    </div>
  );
}

const AREA_ICON: Record<string, string> = {
  Finance: 'wallet', Home: 'home', Family: 'people', Health: 'food', Career: 'book', Business: 'target', Fitness: 'bolt', Skills: 'book', Admin: 'file',
};

export function TaskRows({ list, gamification }: { list: Task[]; gamification: boolean }) {
  const complete = useAction(taskActions.complete, [['tasks'], ['xp'], ['tasks-done']]);
  const { toast, celebrate } = useFeedback();
  if (!list.length) return <div className="list-empty">Nothing else needed today.</div>;
  return <>{list.map((x) => (
    <div key={x.id} className="row">
      <span className="ticon"><Icon name={x.asset_id ? 'tool' : x.source === 'capture' ? 'mic' : AREA_ICON[x.area ?? ''] ?? 'target'} size={19} /></span>
      <div className="grow">
        <div className="tt">{x.title}</div>
        <div className="meta">{[x.effort_minutes ? `${x.effort_minutes} min` : null, x.area, x.due_on ? `due ${x.due_on}` : null, x.recurrence ? `repeats ${x.recurrence.freq}` : null].filter(Boolean).join(' · ') || 'Anytime'}</div>
      </div>
      <button className="check" aria-label={`Complete ${x.title}`} disabled={complete.isPending}
        onClick={(e) => { const el = e.currentTarget; complete.mutate(x.id, { onSuccess: () => { celebrate(el); toast(gamification ? 'One less thing to carry. XP added.' : 'One less thing to carry.'); }, onError: (er) => toast(er.message) }); }} />
    </div>
  ))}</>;
}

function UpNext({ profile, today, tasks }: { profile: Profile; today: string; tasks: Task[] }) {
  const [all, setAll] = useState(false);
  const list = tasksForToday(tasks, profile.energy_on === today ? profile.energy : 'ok', today);
  const lim = visibleLimit(profile.show_less);
  const shown = all ? list : list.slice(0, lim);
  const hidden = list.length - shown.length;
  return (
    <div className="card">
      <div className="label" style={{ marginBottom: 2 }}>{copy(profile.theme, 'upNext')}</div>
      <TaskRows list={shown} gamification={profile.gamification} />
      {(hidden > 0 || all) && <button className="more" onClick={() => setAll(!all)}>{all ? 'Show less' : `${hidden} more hidden so you can focus · show`}</button>}
    </div>
  );
}

function Inbox({ profile }: { profile: Profile }) {
  const caps = useCaptures();
  const [open, setOpen] = useState(false);
  const { run, busy } = useRunner();
  const list = caps.data ?? [];
  if (!list.length) return null;
  return (
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="grow"><div className="label">{copy(profile.theme, 'inbox')}</div>
          <div className="meta" style={{ marginTop: 4 }}>{list.length} waiting · latest: {list[0]!.body.slice(0, 60)}</div></div>
        <button className="btn line small" onClick={() => setOpen(!open)}>{open ? 'Done' : 'Sort'}</button>
      </div>
      {open && list.map((c) => (
        <div key={c.id} className="row">
          <div className="grow">{c.body}</div>
          <button className="btn line small" disabled={busy} onClick={() => run(() => captureActions.toTask(c).then(() => { void caps.refetch(); }), 'Moved to your list')}>Task</button>
          <button className="btn line small" disabled={busy} onClick={() => run(() => captureActions.dismiss(c.id).then(() => { void caps.refetch(); }))}>Clear</button>
        </div>
      ))}
    </div>
  );
}

function Shortcuts() {
  const projects = useProjects();
  const assets = useAssets();
  const active = (projects.data ?? []).filter((p) => p.status === 'active').length;
  return (
    <div className="tiles">
      <Link className="tile" to="/plan?tab=projects"><span className="ic"><Icon name="target" /></span><b>{active}/3 projects active</b><span className="meta">Project Carousel</span></Link>
      <Link className="tile" to="/life/assets"><span className="ic"><Icon name="tool" /></span><b>Life maintenance</b><span className="meta">{assets.data?.length ?? 0} assets tracked</span></Link>
    </div>
  );
}

function EssentialToggle({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  return <button className="softlink" onClick={() => update.mutate({ essential_mode: !profile.essential_mode })}>{copy(profile.theme, 'essentialLink')}</button>;
}

function Essential({ profile, today, tasks, commitment, onBreathe, onGuide }: {
  profile: Profile; today: string; tasks: Task[]; commitment: Commitment | null; onBreathe: () => void; onGuide: () => void;
}) {
  const next = protectedTask(tasks, today);
  const open = commitment && (commitment.status === 'locked' || commitment.status === 'started');
  const thing = open ? commitment.title : next?.title;
  const update = useUpdateProfile();
  return (
    <>
      <div className="card hero"><div className="label">{copy(profile.theme, 'essentialLbl')}</div><h2>One thing at a time.</h2>
        <div className="meta">Everything flexible is hidden. Essentials stay protected. Nothing here counts against you.</div></div>
      <div className="card">
        <div className="label">Next manageable action</div>
        <div className="display" style={{ fontSize: 21, margin: '8px 0 4px' }}>{thing ? `Just get "${thing}" in front of you.` : 'Drink a glass of water.'}</div>
        <div className="meta">You don't need to finish it. Locating it counts.</div>
        {open && <button className="btn primary" style={{ marginTop: 14 }} onClick={onGuide}><Icon name="bolt" size={18} />Guide me</button>}
        <button className="btn ghost" style={{ marginTop: 10 }} onClick={onBreathe}>Breathe first</button>
      </div>
      {next && <div className="card"><div className="label">Protected responsibility</div><TaskRows list={[next]} gamification={profile.gamification} /></div>}
      <button className="softlink" onClick={() => update.mutate({ essential_mode: false })}>Return to normal view</button>
    </>
  );
}
