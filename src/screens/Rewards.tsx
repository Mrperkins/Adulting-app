import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../domain/types';
import { DAILY_TASK_XP_CAP, MILESTONES, REWARD_IDEAS, XP_RULES, milestoneState, rewardOptions } from '../domain/growth';
import { rewardActions, useAction, useClaims, useLifetimeXp, useRewards, useUpdateProfile } from '../data/hooks';
import { ErrorCard, Header, Icon, Loading, Sheet, Toggle, useFeedback } from '../ui/kit';

const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export function Rewards({ profile }: { profile: Profile }) {
  const lifetime = useLifetimeXp();
  const rewards = useRewards();
  const claims = useClaims();
  const update = useUpdateProfile();
  const [claiming, setClaiming] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const archive = useAction(rewardActions.archive, [['rewards']]);

  const xp = lifetime.data ?? 0;
  const claimedMilestones = (claims.data ?? []).map((c) => c.milestone);
  const ms = milestoneState(xp, claimedMilestones);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const spent = (claims.data ?? []).filter((c) => Date.parse(c.claimed_at) >= monthStart.getTime()).reduce((t, c) => t + Number(c.est_cost ?? 0), 0);

  if (!profile.gamification) {
    return (
      <div className="enter">
        <Header sub="My life" title="Rewards" />
        <Link className="btn line small" to="/life"><Icon name="back" size={16} />My life</Link>
        <div className="card"><div className="list-empty">XP and rewards are turned off. You can turn them on in settings anytime.</div>
          <Toggle title="XP and rewards" on={false} onChange={(v) => update.mutate({ gamification: v })} /></div>
      </div>
    );
  }

  return (
    <div className="enter">
      <Header sub="My life" title="Rewards" />
      <Link className="btn line small" to="/life"><Icon name="back" size={16} />My life</Link>
      {lifetime.isLoading || claims.isLoading ? <Loading /> : lifetime.error ? <ErrorCard error={lifetime.error} retry={() => lifetime.refetch()} /> : <>
        <div className="card hero">
          <div className="label">Lifetime XP</div>
          <h2>{xp.toLocaleString()}</h2>
          {ms.next
            ? <><div className="bar" style={{ margin: '12px 0 6px' }}><i style={{ width: `${ms.pct * 100}%` }} /></div>
              <div className="meta">{ms.toNext.toLocaleString()} XP to your {ms.next.toLocaleString()} milestone</div></>
            : <div className="meta">Every milestone reached. Remarkable.</div>}
          <div className="meta" style={{ marginTop: 6 }}>Earned XP never goes away, even if you take a break.</div>
        </div>

        {ms.unclaimed.map((m) => (
          <div key={m} className="card" style={{ borderColor: 'var(--accent)' }}>
            <div className="label">Milestone reached · {m.toLocaleString()} XP</div>
            <div className="display" style={{ fontSize: 20, marginTop: 6 }}>You earned a reward. Pick one from your menu.</div>
            <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setClaiming(m)}>Choose my reward</button>
          </div>
        ))}

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="label">Your Dopamine Menu</div>
            <button className="btn line small" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add</button>
          </div>
          <div className="meta" style={{ marginTop: 6 }}>Things that genuinely feel good to you. Rest, food and self-care never have to be earned.</div>
          {rewards.isLoading ? <Loading /> : (rewards.data ?? []).length ? (rewards.data ?? []).map((r) => (
            <div key={r.id} className="row">
              <div className="grow">{r.title}<div className="meta">{r.kind === 'free' ? 'Free' : `About ${money(Number(r.est_cost))}`}</div></div>
              <button className="btn line small" disabled={archive.isPending} onClick={() => archive.mutate(r.id)}>Remove</button>
            </div>
          )) : <div className="list-empty">Add a few. Free ones first.</div>}
          <div className="field">
            <label htmlFor="rb">Monthly budget for paid rewards (optional)</label>
            <div className="inline-row">
              <input id="rb" inputMode="decimal" defaultValue={profile.reward_budget_monthly ?? ''} placeholder="Leave blank to only suggest free rewards"
                onBlur={(e) => { const v = e.target.value.trim(); update.mutate({ reward_budget_monthly: v === '' ? null : Math.max(0, Number(v) || 0) }); }} />
            </div>
            <div className="meta" style={{ marginTop: 6 }}>Paid rewards are only suggested when they fit what's left this month{profile.reward_budget_monthly != null ? ` (${money(Math.max(0, profile.reward_budget_monthly - spent))} left)` : ''}.</div>
          </div>
        </div>

        {(claims.data ?? []).length > 0 && (
          <div className="card">
            <div className="label">Rewards you've claimed</div>
            {(claims.data ?? []).map((c) => (
              <div key={c.id} className="row"><div className="grow">{c.reward_title}<div className="meta">{c.milestone.toLocaleString()} XP milestone · {new Date(c.claimed_at).toLocaleDateString()}</div></div></div>
            ))}
          </div>
        )}

        <div className="card">
          <button className="linkbtn" onClick={() => setShowRules(!showRules)}>{showRules ? 'Hide' : 'How you earn XP'}</button>
          {showRules && <>
            {XP_RULES.map((r) => <div key={r.event} className="row"><div className="grow">{r.label}</div><span className="meta">+{r.xp}</span></div>)}
            <div className="meta" style={{ marginTop: 8 }}>Each thing counts once. Task XP is capped at {DAILY_TASK_XP_CAP} a day so it stays about real effort, not volume. Milestones: {MILESTONES.map((m) => m.toLocaleString()).join(', ')}.</div>
          </>}
        </div>
      </>}
      {claiming != null && <ClaimSheet milestone={claiming} profile={profile} spent={spent} onClose={() => setClaiming(null)} />}
      {adding && <AddRewardSheet onClose={() => setAdding(false)} />}
    </div>
  );
}

function ClaimSheet({ milestone, profile, spent, onClose }: { milestone: number; profile: Profile; spent: number; onClose: () => void }) {
  const rewards = useRewards();
  const claim = useAction(rewardActions.claim, [['reward-claims']]);
  const { toast } = useFeedback();
  const opts = useMemo(() => rewardOptions((rewards.data ?? []).map((r) => ({ ...r, est_cost: r.est_cost == null ? null : Number(r.est_cost) })),
    profile.reward_budget_monthly == null ? null : Number(profile.reward_budget_monthly), spent), [rewards.data, profile.reward_budget_monthly, spent]);
  const pick = (id: string, title: string) => claim.mutate({ milestone, reward_id: id }, {
    onSuccess: () => { toast(`Enjoy it: ${title}`); onClose(); }, onError: (e) => toast(e.message),
  });
  return (
    <Sheet title={`${milestone.toLocaleString()} XP milestone`} sub="You earned this. Pick something from your own menu." onClose={onClose}>
      {opts.free.length === 0 && opts.affordable.length === 0 && <div className="list-empty">Your menu has no free rewards yet. Add one, then come back.</div>}
      {opts.free.map((r) => <button key={r.id} className="btn ghost" style={{ marginTop: 8 }} disabled={claim.isPending} onClick={() => pick(r.id, r.title)}>{r.title}</button>)}
      {opts.affordable.map((r) => <button key={r.id} className="btn ghost" style={{ marginTop: 8 }} disabled={claim.isPending} onClick={() => pick(r.id, r.title)}>{r.title} · about {money(Number(r.est_cost))}</button>)}
      {opts.overBudget.length > 0 && <div className="meta" style={{ marginTop: 12 }}>
        {profile.reward_budget_monthly == null ? 'Paid rewards are hidden until you set a monthly reward budget.' : `Not shown (over this month's budget): ${opts.overBudget.map((r) => r.title).join(', ')}.`}
      </div>}
    </Sheet>
  );
}

export function RewardIdeasPicker({ selected, onChange }: { selected: string[]; onChange: (v: string[]) => void }) {
  const [custom, setCustom] = useState('');
  return (
    <>
      <div className="chips">
        {REWARD_IDEAS.map((r) => {
          const on = selected.includes(r.title);
          return <button key={r.title} className={on ? 'on' : ''} aria-pressed={on} onClick={() => onChange(on ? selected.filter((x) => x !== r.title) : [...selected, r.title])}>{on ? '✓ ' : ''}{r.title}</button>;
        })}
        {selected.filter((t) => !REWARD_IDEAS.some((r) => r.title === t)).map((t) => <button key={t} className="on" onClick={() => onChange(selected.filter((x) => x !== t))}>✓ {t}</button>)}
      </div>
      <div className="inline-row" style={{ marginTop: 10 }}>
        <input aria-label="Add your own reward" placeholder="Add your own" value={custom} maxLength={80} onChange={(e) => setCustom(e.target.value)} />
        <button className="btn line small" onClick={() => { const v = custom.trim(); if (v && !selected.includes(v)) onChange([...selected, v]); setCustom(''); }}>Add</button>
      </div>
    </>
  );
}

function AddRewardSheet({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'free' | 'paid'>('free');
  const [cost, setCost] = useState('');
  const add = useAction(rewardActions.add, [['rewards']]);
  const { toast } = useFeedback();
  return (
    <Sheet title="Add a reward" sub="Something that genuinely feels good to you." onClose={onClose}>
      <div className="field"><label htmlFor="rw-t">Reward</label><input id="rw-t" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></div>
      <div className="seg">
        <button className={kind === 'free' ? 'on' : ''} onClick={() => setKind('free')}>Free</button>
        <button className={kind === 'paid' ? 'on' : ''} onClick={() => setKind('paid')}>Costs money</button>
      </div>
      {kind === 'paid' && <div className="field"><label htmlFor="rw-c">About how much? ($)</label><input id="rw-c" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ''))} /></div>}
      <button className="btn primary" style={{ marginTop: 14 }} disabled={add.isPending} onClick={() => {
        if (!title.trim()) { toast('Name the reward'); return; }
        if (kind === 'paid' && !(Number(cost) >= 0 && cost !== '')) { toast('Add a rough cost'); return; }
        add.mutate({ title: title.trim(), kind, est_cost: kind === 'paid' ? Number(cost) : null }, { onSuccess: () => { toast('Added to your menu'); onClose(); }, onError: (e) => toast(e.message) });
      }}>Save</button>
    </Sheet>
  );
}
