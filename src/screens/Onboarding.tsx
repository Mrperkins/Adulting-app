import { useState } from 'react';
import type { Profile, Theme } from '../domain/types';
import { useUpdateProfile } from '../data/hooks';
import { useRunner } from '../ui/kit';
import { supabase } from '../lib/supabase';
import { REWARD_IDEAS } from '../domain/growth';
import { RewardIdeasPicker } from './Rewards';

export const LIFE_PACKS = ['Parenting', 'Renting', 'Homeownership', 'Vehicles', 'Pets', 'Shift work', 'Business', 'Education', 'Caregiving', 'Travel', 'Health', 'Relationships'];

export function ThemeCards({ value, onPick }: { value: Theme; onPick: (t: Theme) => void }) {
  const cards: [Theme, string, string][] = [
    ['premium', 'Elevated', 'Calm, warm, editorial. Quiet luxury.'],
    ['calm', 'Calm', 'Soft sage, gentle, low-stimulation.'],
    ['hacker', 'HACKER_OS', 'Terminal, high-stakes, mission control.'],
  ];
  return <>{cards.map(([k, t, s]) => (
    <button key={k} className={`themecard tc-${k} ${value === k ? 'sel' : ''}`} onClick={() => onPick(k)} aria-pressed={value === k}>
      <div className="t">{t}</div><div className="s">{s}</div><div className="b" />
    </button>
  ))}</>;
}

/** Starter routines so the Plan isn't empty; the user can delete them. */
const STARTER_ROUTINES = [
  { name: 'Morning triage', cadence: 'daily', steps: ['Check your energy', 'Lock one commitment', 'Glance at today\'s plan'] },
  { name: 'Sunday reset', cadence: 'weekly', steps: ['Laundry', 'Clear the fridge', 'Review next week', 'Pay anything due'] },
  { name: 'Evening close-out', cadence: 'daily', steps: ['Mark what got done', 'Capture loose thoughts'] },
];

export function Onboarding({ profile }: { profile: Profile }) {
  const [step, setStep] = useState(1);
  const [theme, setTheme] = useState<Theme>(profile.theme);
  const [name, setName] = useState(profile.display_name ?? '');
  const [packs, setPacks] = useState<string[]>(profile.life_packs);
  const [rewards, setRewards] = useState<string[]>([]);
  const update = useUpdateProfile();
  const { busy, run } = useRunner();

  const pick = (t: Theme) => { setTheme(t); document.documentElement.dataset.theme = t; };
  const finish = () => run(async () => {
    const { count } = await supabase.from('routines').select('id', { count: 'exact', head: true });
    if (!count) await supabase.from('routines').insert(STARTER_ROUTINES);
    if (rewards.length) {
      await supabase.from('rewards').insert(rewards.map((title) => {
        const idea = REWARD_IDEAS.find((r) => r.title === title);
        return { title, kind: idea?.kind ?? 'free', est_cost: idea?.kind === 'paid' ? idea.est_cost ?? null : null };
      }));
    }
    await update.mutateAsync({
      theme, display_name: name.trim() || null, life_packs: packs, onboarded: true,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  return (
    <div className="full" style={{ justifyContent: 'flex-start', paddingTop: 48 }}><div className="inner" style={{ textAlign: 'left' }}>
      <div className="meta">Step {step} of 3</div>
      {step === 1 && (
        <>
          <h1 style={{ fontSize: 30, marginTop: 6, lineHeight: 1.12 }}>How should your OS feel?</h1>
          <ThemeCards value={theme} onPick={pick} />
          <div className="field"><label htmlFor="nm">What should I call you? (optional)</label>
            <input id="nm" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
          <button className="btn primary" style={{ marginTop: 20 }} onClick={() => setStep(2)}>Continue</button>
          <div className="meta" style={{ marginTop: 10, textAlign: 'center' }}>You can change this anytime.</div>
        </>
      )}
      {step === 2 && (
        <>
          <h1 style={{ fontSize: 30, marginTop: 6, lineHeight: 1.12 }}>What's part of your life?</h1>
          <div className="meta" style={{ marginTop: 6 }}>This shapes what I watch for. Change it anytime.</div>
          <div className="chips" style={{ marginTop: 16 }}>
            {LIFE_PACKS.map((p) => (
              <button key={p} className={packs.includes(p) ? 'on' : ''} aria-pressed={packs.includes(p)}
                onClick={() => setPacks(packs.includes(p) ? packs.filter((x) => x !== p) : [...packs, p])}>
                {packs.includes(p) ? '✓ ' : ''}{p}
              </button>
            ))}
          </div>
          <button className="btn primary" style={{ marginTop: 22 }} onClick={() => setStep(3)}>Continue</button>
          <button className="btn line" style={{ marginTop: 10 }} onClick={() => setStep(1)}>Back</button>
        </>
      )}
      {step === 3 && (
        <>
          <h1 style={{ fontSize: 30, marginTop: 6, lineHeight: 1.12 }}>What feels rewarding to you?</h1>
          <div className="meta" style={{ marginTop: 6 }}>Your milestones unlock these. Rest, food and self-care never have to be earned.</div>
          <div style={{ marginTop: 14 }}><RewardIdeasPicker selected={rewards} onChange={setRewards} /></div>
          <button className="btn primary" style={{ marginTop: 22 }} disabled={busy} onClick={finish}>{rewards.length ? 'Start using it' : 'Skip for now'}</button>
          <button className="btn line" style={{ marginTop: 10 }} onClick={() => setStep(2)}>Back</button>
        </>
      )}
    </div></div>
  );
}
