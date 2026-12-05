import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../domain/types';
import { addDays, levelFor, levelName } from '../domain/logic';
import { useAssets, useDoneTasks, useOpenRecalls, useStreak, useToday, useUpdateProfile, useXp } from '../data/hooks';
import { Header, Icon, copy } from '../ui/kit';
import { LIFE_PACKS } from './Onboarding';
import { AREAS } from './Plan';
import type { SheetName } from '../App';

const PLANNED: [string, string, string][] = [
  ['file', 'Life Vault', 'Secure documents with expiry alerts'],
  ['wallet', 'Finance', 'Sub Slayer and Receipt Eater'],
  ['people', 'Family & people', 'Timelines, check-ins, Communication Concierge'],
  ['shield', 'Life Protocols', 'Ready-made checklists for big events'],
  ['food', 'Meals & wellness', 'Decision-free dinners'],
  ['book', 'Curiosity Corner', 'Personal learning plans'],
];

export function Life({ profile, openSheet }: { profile: Profile; openSheet: (s: SheetName) => void }) {
  const today = useToday();
  const xp = useXp();
  const streak = useStreak(today);
  const assets = useAssets();
  const recalls = useOpenRecalls();
  const since = useMemo(() => new Date(addDays(today, -30) + 'T00:00:00').toISOString(), [today]);
  const done = useDoneTasks(since);
  const [editPacks, setEditPacks] = useState(false);
  const update = useUpdateProfile();
  const lv = levelFor(xp.data ?? 0);

  const balance = useMemo(() => {
    const cutoff14 = Date.parse(addDays(today, -14) + 'T00:00:00');
    const map = new Map<string, { month: number; fortnight: number }>();
    for (const a of AREAS) map.set(a, { month: 0, fortnight: 0 });
    for (const t of done.data ?? []) {
      if (!t.area || !map.has(t.area)) continue;
      const m = map.get(t.area)!;
      m.month++;
      if (t.completed_at && Date.parse(t.completed_at) >= cutoff14) m.fortnight++;
    }
    const max = Math.max(1, ...[...map.values()].map((v) => v.month));
    return [...map.entries()].map(([area, v]) => ({ area, ...v, pct: v.month / max }));
  }, [done.data, today]);

  return (
    <div className="enter">
      <Header sub={copy(profile.theme, 'lifeSub')} title={copy(profile.theme, 'lifeTitle')}
        right={<button className="iconbtn" aria-label="Settings" onClick={() => openSheet('settings')}><Icon name="gear" /></button>} />

      <div className="card lvl">
        {profile.gamification ? (
          <svg viewBox="0 0 100 100" style={{ width: 80, height: 80 }} role="img" aria-label={`Level ${lv.level}`}>
            <circle cx="50" cy="50" r="42" stroke="var(--bg2)" strokeWidth="9" fill="none" />
            <circle cx="50" cy="50" r="42" stroke="var(--accent)" strokeWidth="9" fill="none" transform="rotate(-90 50 50)" strokeDasharray="263.9" strokeDashoffset={263.9 * (1 - lv.pct)} />
            <text x="50" y="59" textAnchor="middle" fontSize="27" fill="var(--text)" stroke="none" style={{ fontFamily: 'var(--display)' }}>{lv.level}</text>
          </svg>
        ) : <span className="ticon" style={{ width: 56, height: 56 }}><Icon name="target" /></span>}
        <div className="grow">
          {profile.gamification ? <>
            <div className="label">Level</div>
            <div className="display" style={{ fontSize: 19, marginTop: 3 }}>{levelName(profile.theme, lv.level)}</div>
            <div className="meta">{lv.toNext} XP to level {lv.level + 1}</div>
          </> : <div className="label">Progress</div>}
          <div className="meta" style={{ marginTop: 4 }}>Commitment streak: {streak.data ?? 0} day{streak.data === 1 ? '' : 's'}</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="label">Life profile</div>
          <button className="btn line small" onClick={() => setEditPacks(!editPacks)}>{editPacks ? 'Done' : 'Edit'}</button>
        </div>
        <div className="chips">
          {(editPacks ? LIFE_PACKS : profile.life_packs).map((p) => {
            const on = profile.life_packs.includes(p);
            return editPacks
              ? <button key={p} className={on ? 'on' : ''} aria-pressed={on} onClick={() => update.mutate({ life_packs: on ? profile.life_packs.filter((x) => x !== p) : [...profile.life_packs, p] })}>{on ? '✓ ' : ''}{p}</button>
              : <span key={p} className="tag">{p}</span>;
          })}
          {!editPacks && profile.life_packs.length === 0 && <span className="meta">None selected yet.</span>}
        </div>
      </div>

      <div className="tiles">
        <Link className="tile" to="/life/assets">
          <span className="ic"><Icon name="tool" /></span><b>Assets</b>
          <span className="meta">{assets.data?.length ?? 0} tracked{recalls.data?.length ? ` · ${recalls.data.length} recall${recalls.data.length === 1 ? '' : 's'}` : ''}</span>
        </Link>
        <Link className="tile" to="/plan?tab=projects">
          <span className="ic"><Icon name="target" /></span><b>Projects</b>
          <span className="meta">Carousel and the Hangar</span>
        </Link>
      </div>

      <div className="card">
        <div className="label">Life balance · last 30 days</div>
        {balance.map((b) => (
          <div key={b.area} style={{ display: 'grid', gridTemplateColumns: '78px 1fr 64px', gap: 10, alignItems: 'center', padding: '7px 0' }}>
            <span style={{ fontSize: 14 }}>{profile.theme === 'hacker' ? b.area.toUpperCase() : b.area}</span>
            <div className="bar"><i style={{ width: `${Math.max(b.pct * 100, b.month ? 6 : 0)}%`, background: b.fortnight ? 'var(--accent)' : 'var(--warn)' }} /></div>
            <span className="meta" style={{ textAlign: 'right' }}>{b.month ? `${b.month} done` : 'quiet'}</span>
          </div>
        ))}
        <div className="meta" style={{ marginTop: 6 }}>Tag tasks with a life area to see them here. Amber means nothing in the last 14 days.</div>
      </div>

      <div className="card">
        <div className="label">Coming next</div>
        <div className="meta" style={{ marginTop: 6 }}>Not built yet. They'll appear here when they really work.</div>
        {PLANNED.map(([i, n, s]) => (
          <div key={n} className="row planned">
            <span className="ticon"><Icon name={i} size={19} /></span>
            <div className="grow">{n}<div className="meta">{s}</div></div>
            <span className="tag">Planned</span>
          </div>
        ))}
      </div>
    </div>
  );
}
