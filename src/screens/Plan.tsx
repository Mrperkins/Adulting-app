import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Energy, Profile, Project, Recurrence } from '../domain/types';
import { addDays, weekStart } from '../domain/logic';
import {
  commitmentActions, eventActions, projectActions, routineActions, taskActions, useAction, useCommitment, useEvents,
  useProjects, useRoutines, useTasks, useToday,
} from '../data/hooks';
import { ErrorCard, Header, Icon, Loading, Sheet, copy, useFeedback, useRunner } from '../ui/kit';
import { TaskRows } from './Now';
import type { SheetName } from '../App';

type Tab = 'schedule' | 'projects' | 'routines';
export const AREAS = ['Home', 'Finance', 'Health', 'Family', 'Career', 'Business', 'Fitness', 'Skills', 'Admin'];

export function Plan({ profile, openSheet }: { profile: Profile; openSheet: (s: SheetName) => void }) {
  const [params, setParams] = useSearchParams();
  const tab = (['schedule', 'projects', 'routines'].includes(params.get('tab') ?? '') ? params.get('tab') : 'schedule') as Tab;
  return (
    <div className="enter">
      <Header sub={copy(profile.theme, 'planSub')} title={copy(profile.theme, 'planTitle')}
        right={<button className="iconbtn" aria-label="Settings" onClick={() => openSheet('settings')}><Icon name="gear" /></button>} />
      <div className="seg" role="tablist">
        {(['schedule', 'projects', 'routines'] as Tab[]).map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? 'on' : ''} onClick={() => setParams({ tab: x })}>
            {x[0]!.toUpperCase() + x.slice(1)}
          </button>
        ))}
      </div>
      {tab === 'schedule' && <Schedule profile={profile} />}
      {tab === 'projects' && <Projects profile={profile} />}
      {tab === 'routines' && <Routines />}
    </div>
  );
}

/* ---------------- Schedule ---------------- */

function Schedule({ profile }: { profile: Profile }) {
  const today = useToday();
  const monday = weekStart(today);
  const [day, setDay] = useState(today);
  const events = useEvents(monday, 7);
  const tasks = useTasks();
  const [sheet, setSheet] = useState<'event' | 'task' | null>(null);
  const remove = useAction(eventActions.remove, [['events']]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const dayEvents = (events.data ?? []).filter((e) => toLocalDate(e.starts_at) === day);
  const dayTasks = (tasks.data ?? []).filter((t) => t.due_on === day || (day === today && t.due_on !== null && t.due_on < today));
  const label = new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <>
      <div className="week">
        {days.map((d, i) => (
          <button key={d} className={`day ${d === day ? 'sel' : ''}`} onClick={() => setDay(d)} aria-pressed={d === day}>
            {'MTWTFSS'[i]}<strong>{Number(d.slice(8))}</strong>
          </button>
        ))}
      </div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div className="label">{label}</div>
          <div className="inline-row">
            <button className="btn line small" onClick={() => setSheet('task')}><Icon name="plus" size={16} />Task</button>
            <button className="btn line small" onClick={() => setSheet('event')}><Icon name="plus" size={16} />Event</button>
          </div>
        </div>
        {events.isLoading ? <Loading /> : events.error ? <ErrorCard error={events.error} retry={() => events.refetch()} /> : (
          dayEvents.length ? (
            <div className="timeline">
              {dayEvents.map((e) => (
                <div key={e.id} className="event">
                  <div className="meta">{new Date(e.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · {e.duration_minutes} min</div>
                  <b style={{ fontWeight: 600 }}>{e.title}</b>
                  {e.remind_minutes_before != null && <div className="meta">Reminder {e.remind_minutes_before} min before</div>}
                  <button className="linkbtn" onClick={() => remove.mutate(e.id)}>Remove</button>
                </div>
              ))}
            </div>
          ) : <div className="list-empty">Nothing scheduled. Open time is allowed.</div>
        )}
      </div>
      <div className="card">
        <div className="label">{day === today ? 'Due today or overdue' : 'Due this day'}</div>
        <TaskRows list={dayTasks} gamification={profile.gamification} />
      </div>
      <div className="meta" style={{ marginTop: 10 }}>Google Calendar sync is on the roadmap. Events here are stored in your account and send reminders.</div>
      {sheet === 'event' && <EventSheet day={day} onClose={() => setSheet(null)} />}
      {sheet === 'task' && <TaskSheet day={day} onClose={() => setSheet(null)} />}
    </>
  );
}

function toLocalDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function EventSheet({ day, onClose }: { day: string; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(day);
  const [time, setTime] = useState('12:00');
  const [dur, setDur] = useState(60);
  const [remind, setRemind] = useState<string>('30');
  const add = useAction(eventActions.add, [['events']]);
  const { toast } = useFeedback();
  const save = () => {
    if (!title.trim()) { toast('Name the event'); return; }
    const starts = new Date(`${date}T${time}:00`);
    add.mutate({ title: title.trim(), starts_at: starts.toISOString(), duration_minutes: dur, remind_minutes_before: remind === 'none' ? null : Number(remind) }, {
      onSuccess: () => { toast('Added to your plan'); onClose(); }, onError: (e) => toast(e.message),
    });
  };
  return (
    <Sheet title="Add to your plan" onClose={onClose}>
      <div className="field"><label htmlFor="ev-t">Event or appointment</label><input id="ev-t" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="ev-d">Date</label><input id="ev-d" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="field"><label htmlFor="ev-h">Time</label><input id="ev-h" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
      </div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="ev-l">Length</label>
          <select id="ev-l" value={dur} onChange={(e) => setDur(Number(e.target.value))}>{[15, 30, 60, 90, 120, 240].map((m) => <option key={m} value={m}>{m} min</option>)}</select></div>
        <div className="field"><label htmlFor="ev-r">Remind me</label>
          <select id="ev-r" value={remind} onChange={(e) => setRemind(e.target.value)}>
            <option value="none">No reminder</option><option value="0">At start</option><option value="15">15 min before</option>
            <option value="30">30 min before</option><option value="60">1 hour before</option><option value="1440">1 day before</option>
          </select></div>
      </div>
      <button className="btn primary" style={{ marginTop: 14 }} disabled={add.isPending} onClick={save}>Save event</button>
    </Sheet>
  );
}

export function TaskSheet({ day, onClose, initialTitle = '' }: { day: string | null; onClose: () => void; initialTitle?: string }) {
  const [title, setTitle] = useState(initialTitle);
  const [due, setDue] = useState(day ?? '');
  const [time, setTime] = useState('');
  const [effort, setEffort] = useState('15');
  const [energy, setEnergy] = useState<Energy>('ok');
  const [area, setArea] = useState('');
  const [rec, setRec] = useState('');
  const [essential, setEssential] = useState(false);
  const add = useAction(taskActions.add, [['tasks']]);
  const { toast } = useFeedback();
  const save = () => {
    if (!title.trim()) { toast('What needs doing?'); return; }
    add.mutate({
      title: title.trim(), due_on: due || null, due_at: due && time ? new Date(`${due}T${time}:00`).toISOString() : null,
      effort_minutes: Number(effort), energy, area: area || null, essential,
      recurrence: rec ? ({ freq: rec, interval: 1 } as Recurrence) : null,
    }, { onSuccess: () => { toast('Added to your list'); onClose(); }, onError: (e) => toast(e.message) });
  };
  return (
    <Sheet title="New task" onClose={onClose}>
      <div className="field"><label htmlFor="tk-t">What needs doing?</label><input id="tk-t" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="tk-d">Due date</label><input id="tk-d" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></div>
        <div className="field"><label htmlFor="tk-h">Remind at (optional)</label><input id="tk-h" type="time" value={time} disabled={!due} onChange={(e) => setTime(e.target.value)} /></div>
      </div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="tk-e">Effort</label>
          <select id="tk-e" value={effort} onChange={(e) => setEffort(e.target.value)}>{[5, 15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} hr`}</option>)}</select></div>
        <div className="field"><label htmlFor="tk-n">Energy it takes</label>
          <select id="tk-n" value={energy} onChange={(e) => setEnergy(e.target.value as Energy)}><option value="low">Low</option><option value="ok">Medium</option><option value="high">High</option></select></div>
      </div>
      <div className="grid2" style={{ marginTop: 0 }}>
        <div className="field"><label htmlFor="tk-a">Life area</label>
          <select id="tk-a" value={area} onChange={(e) => setArea(e.target.value)}><option value="">None</option>{AREAS.map((a) => <option key={a}>{a}</option>)}</select></div>
        <div className="field"><label htmlFor="tk-r">Repeats</label>
          <select id="tk-r" value={rec} onChange={(e) => setRec(e.target.value)}><option value="">Never</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>
      </div>
      <div className="toggle" style={{ marginTop: 6 }}>
        <div><div>Essential</div><div className="meta">Bills, deadlines. Stays visible even on low-energy days.</div></div>
        <button className={`sw ${essential ? 'on' : ''}`} role="switch" aria-checked={essential} aria-label="Essential" onClick={() => setEssential(!essential)} />
      </div>
      <button className="btn primary" style={{ marginTop: 10 }} disabled={add.isPending} onClick={save}>Add task</button>
    </Sheet>
  );
}

/* ---------------- Project Carousel and the Hangar ---------------- */

function Projects({ profile }: { profile: Profile }) {
  const projects = useProjects();
  const [name, setName] = useState('');
  const [parking, setParking] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { run, busy } = useRunner();
  const refresh = () => projects.refetch();
  if (projects.isLoading) return <Loading />;
  if (projects.error) return <ErrorCard error={projects.error} retry={refresh} />;
  const active = (projects.data ?? []).filter((p) => p.status === 'active');
  const hangar = (projects.data ?? []).filter((p) => p.status === 'hangar');

  const add = () => run(async () => {
    if (!name.trim()) return;
    const full = active.length >= 3;
    await projectActions.add({ name: name.trim(), status: full ? 'hangar' : 'active', resume_note: full ? 'Waiting for an open slot' : null });
    setName('');
    await refresh();
  }, active.length >= 3 ? 'Slots full. Saved to the Hangar.' : 'Project added');
  const park = (p: Project) => run(async () => {
    await projectActions.update({ id: p.id, status: 'hangar', resume_note: note.trim() || `${p.progress}% done` });
    setParking(null); setNote('');
    await refresh();
  }, 'Resting, not quit.');
  const wake = (p: Project) => run(async () => { await projectActions.update({ id: p.id, status: 'active' }); await refresh(); });
  const progress = (p: Project) => run(async () => { await projectActions.update({ id: p.id, progress: Math.min(100, p.progress + 10) }); await refresh(); });
  const finish = (p: Project) => run(async () => { await projectActions.update({ id: p.id, status: 'done', progress: 100 }); await refresh(); }, 'Project complete. Slot opened.');

  return (
    <>
      <div className="card">
        <div className="label">{active.length} of 3 slots active</div>
        <div className="meta" style={{ marginTop: 6 }}>Bills, appointments and life admin don't count toward this limit.</div>
        {active.map((p) => (
          <div key={p.id} className="slot">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span className="display" style={{ fontSize: 18 }}>{p.name}</span><span className="meta">{p.progress}%</span>
            </div>
            <div className="bar" style={{ margin: '10px 0' }}><i style={{ width: `${p.progress}%` }} /></div>
            {parking === p.id ? (
              <>
                <input aria-label="Where did you stop?" placeholder="Note to future you: where did you stop?" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
                <button className="btn primary" style={{ marginTop: 8 }} disabled={busy} onClick={() => park(p)}>Rest it, not quit it</button>
              </>
            ) : (
              <div className="grid3" style={{ marginTop: 4 }}>
                <button className="btn line" disabled={busy} onClick={() => progress(p)}>+10%</button>
                <button className="btn line" onClick={() => setParking(p.id)}>Rest it</button>
                <button className="btn line" disabled={busy} onClick={() => finish(p)}>Finished</button>
              </div>
            )}
          </div>
        ))}
        {Array.from({ length: Math.max(0, 3 - active.length) }, (_, i) => <div key={i} className="slot empty">Open slot</div>)}
        <div className="inline-row" style={{ marginTop: 12 }}>
          <input aria-label="New project" placeholder="Start something new" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button className="btn primary small" disabled={busy} onClick={add}>Add</button>
        </div>
      </div>
      <div className="card">
        <div className="label">{profile.theme === 'hacker' ? 'THE_HANGAR' : 'The Hangar'}</div>
        <div className="meta" style={{ marginTop: 6 }}>Parked projects keep their context without adding to today's load.</div>
        {hangar.length ? hangar.map((p) => (
          <div key={p.id} className="slot">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span>{p.name}</span>
              <button className="btn line small" disabled={busy || active.length >= 3} onClick={() => wake(p)}>{active.length >= 3 ? 'Slots full' : 'Wake up'}</button>
            </div>
            {p.resume_note && <div className="meta" style={{ marginTop: 6 }}>Where you left off: {p.resume_note}</div>}
          </div>
        )) : <div className="list-empty">Nothing resting.</div>}
      </div>
    </>
  );
}

/* ---------------- Routines ---------------- */

function Routines() {
  const routines = useRoutines();
  const today = useToday();
  const commitment = useCommitment(today);
  const lock = useAction(commitmentActions.lock, [['commitment']]);
  const remove = useAction(routineActions.remove, [['routines']]);
  const add = useAction(routineActions.add, [['routines']]);
  const [name, setName] = useState('');
  const [steps, setSteps] = useState('');
  const [cadence, setCadence] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const { toast } = useFeedback();
  const nav = useNavigate();
  if (routines.isLoading) return <Loading />;
  if (routines.error) return <ErrorCard error={routines.error} retry={() => routines.refetch()} />;
  const start = (id: string, title: string) => {
    if (commitment.data) { toast('Today already has a commitment. Finish or close it first.'); return; }
    lock.mutate({ for_date: today, title, routine_id: id }, { onSuccess: () => { toast(`${title} is today's one thing`); nav('/'); }, onError: (e) => toast(e.message) });
  };
  return (
    <>
      <div className="meta" style={{ marginTop: 14 }}>Starting a routine makes it today's one thing. Finishing it grows the streak.</div>
      {(routines.data ?? []).map((r) => (
        <div key={r.id} className="card" style={{ padding: 15 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="ticon"><Icon name="clock" size={19} /></span>
            <div className="grow"><b style={{ fontWeight: 600 }}>{r.name}</b>
              <div className="meta">{r.cadence} · {r.steps.length} steps · {r.streak} in a row</div></div>
            <button className="btn line small" onClick={() => start(r.id, r.name)}>Start</button>
          </div>
          {r.steps.length > 0 && <div className="meta" style={{ marginTop: 8 }}>{r.steps.join(' → ')}</div>}
          <button className="linkbtn" onClick={() => remove.mutate(r.id)}>Delete</button>
        </div>
      ))}
      <div className="card">
        <div className="label">New routine</div>
        <div className="field"><label htmlFor="rt-n">Name</label><input id="rt-n" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="rt-s">Steps (one per line)</label><textarea id="rt-s" value={steps} onChange={(e) => setSteps(e.target.value)} /></div>
        <div className="field"><label htmlFor="rt-c">How often</label>
          <select id="rt-c" value={cadence} onChange={(e) => setCadence(e.target.value as typeof cadence)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></div>
        <button className="btn primary" style={{ marginTop: 12 }} disabled={add.isPending} onClick={() => {
          if (!name.trim()) { toast('Name the routine'); return; }
          add.mutate({ name: name.trim(), cadence, steps: steps.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 20) },
            { onSuccess: () => { setName(''); setSteps(''); toast('Routine saved'); } });
        }}>Save routine</button>
      </div>
    </>
  );
}
