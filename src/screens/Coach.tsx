import { useMemo, useState } from 'react';
import type { Profile, Tone } from '../domain/types';
import { BARRIER_LABEL, coachLine, topReasons } from '../domain/logic';
import { useBarrierLogs, useUpdateProfile } from '../data/hooks';
import { ErrorCard, Header, Icon, Loading, copy, useFeedback } from '../ui/kit';
import type { SheetName } from '../App';

export function Coach({ profile, openSheet }: { profile: Profile; openSheet: (s: SheetName) => void }) {
  const logs = useBarrierLogs();
  const update = useUpdateProfile();
  const { toast } = useFeedback();
  const [mid, setMid] = useState(profile.checkin_midday.slice(0, 5));
  const [eve, setEve] = useState(profile.checkin_evening.slice(0, 5));
  const line = useMemo(() => coachLine(profile.coach_tone, logs.data ?? []), [profile.coach_tone, logs.data]);
  const reasons = useMemo(() => topReasons(logs.data ?? []), [logs.data]);
  const stuck = (logs.data ?? []).filter((l) => l.kind === 'stuck');
  const stuckTop = useMemo(() => {
    const m = new Map<string, number>();
    stuck.forEach((l) => l.barrier && m.set(l.barrier, (m.get(l.barrier) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0];
  }, [stuck]);

  return (
    <div className="enter">
      <Header sub={copy(profile.theme, 'coachSub')} title={copy(profile.theme, 'coachTitle')}
        right={<button className="iconbtn" aria-label="Settings" onClick={() => openSheet('settings')}><Icon name="gear" /></button>} />
      <div className="card">
        <div className="label">Coach tone</div>
        <div className="grid3">
          {([['gentle', 'Gentle', 'support'], ['direct', 'Direct', 'straight talk'], ['firm', 'Firm', 'no excuses']] as [Tone, string, string][]).map(([k, l, s]) => (
            <button key={k} className={`chip ${profile.coach_tone === k ? 'on' : ''}`} aria-pressed={profile.coach_tone === k}
              onClick={() => update.mutate({ coach_tone: k })}>{l}<small>{s}</small></button>
          ))}
        </div>
        <div className="coachline">{line}</div>
        <div className="meta" style={{ marginTop: 8 }}>The coach leans in harder after misses this week, but never past the tone you picked.</div>
      </div>

      <div className="card">
        <div className="label">Daily check-ins</div>
        <div className="meta" style={{ marginTop: 6 }}>Push notifications about your one thing. Turn notifications on in settings.</div>
        <div className="grid2">
          <div className="field" style={{ marginTop: 0 }}><label htmlFor="ci-m">“Did you start it?”</label><input id="ci-m" type="time" value={mid} onChange={(e) => setMid(e.target.value)} /></div>
          <div className="field" style={{ marginTop: 0 }}><label htmlFor="ci-e">“Did you finish it?”</label><input id="ci-e" type="time" value={eve} onChange={(e) => setEve(e.target.value)} /></div>
        </div>
        <button className="btn line" style={{ marginTop: 10 }} disabled={update.isPending}
          onClick={() => update.mutate({ checkin_midday: mid, checkin_evening: eve }, { onSuccess: () => toast('Check-in times saved. They apply from your next commitment.') })}>Save times</button>
      </div>

      <div className="card">
        <div className="label">What usually gets in the way</div>
        {logs.isLoading ? <Loading /> : logs.error ? <ErrorCard error={logs.error} retry={() => logs.refetch()} /> : reasons.length ? <>
          {reasons.map((r) => <div key={r.reason} className="row"><div className="grow">{r.reason}</div><span className="meta">{r.count}×</span></div>)}
          {stuckTop && <div className="meta" style={{ marginTop: 8 }}>When you get stuck, it's most often “{BARRIER_LABEL[stuckTop[0] as keyof typeof BARRIER_LABEL]}”.</div>}
        </> : <div className="list-empty">Nothing logged yet. When you miss or get stuck, the reason lands here so patterns show up.</div>}
      </div>

      <div className="card planned">
        <div className="label">Stakes and accountability partners</div>
        <div className="meta" style={{ marginTop: 6 }}>Planned, and only with your explicit consent: money on the line, a buddy who gets notified, SMS or call check-ins.</div>
        <span className="tag">Planned</span>
      </div>
    </div>
  );
}
