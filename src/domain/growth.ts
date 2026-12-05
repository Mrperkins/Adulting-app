/** Growth Engine rules shown to the user. The database (award_xp, task_xp) is the source of truth; keep in sync. */

export const XP_RULES: { event: string; label: string; xp: number }[] = [
  { event: 'task_quick', label: 'Quick responsibility (15 min or less, or low energy)', xp: 10 },
  { event: 'task', label: 'Regular task', xp: 25 },
  { event: 'commitment_start', label: 'Starting your one thing for the day', xp: 25 },
  { event: 'unstuck', label: 'Finishing an Unstuck session', xp: 30 },
  { event: 'maintenance', label: 'Logging scheduled maintenance', xp: 40 },
  { event: 'task_big', label: 'Significant task (an hour or more, or high energy)', xp: 50 },
  { event: 'welcome_back', label: 'Coming back after a week or more away', xp: 50 },
  { event: 'commitment', label: 'Finishing your one thing for the day', xp: 100 },
  { event: 'long_standing', label: 'Resolving something open 30+ days', xp: 100 },
  { event: 'protocol_done', label: 'Finishing a Life Protocol', xp: 200 },
  { event: 'project_done', label: 'Finishing a project', xp: 500 },
];

export const DAILY_TASK_XP_CAP = 400;
export const MILESTONES = [100, 250, 500, 1000, 2500, 5000, 10000, 25000];

export function taskXp(t: { effort_minutes: number | null; energy: string; created_at: string }, now = Date.now()) {
  if (Date.parse(t.created_at) < now - 30 * 864e5) return { event: 'long_standing', xp: 100 };
  if ((t.effort_minutes ?? 0) >= 60 || t.energy === 'high') return { event: 'task_big', xp: 50 };
  if ((t.effort_minutes != null && t.effort_minutes <= 15) || t.energy === 'low') return { event: 'task_quick', xp: 10 };
  return { event: 'task', xp: 25 };
}

export interface MilestoneState {
  reached: number[];
  unclaimed: number[];
  next: number | null;
  toNext: number;
  pct: number;
}

export function milestoneState(lifetime: number, claimed: number[]): MilestoneState {
  const reached = MILESTONES.filter((m) => lifetime >= m);
  const next = MILESTONES.find((m) => lifetime < m) ?? null;
  const prev = reached.at(-1) ?? 0;
  return {
    reached,
    unclaimed: reached.filter((m) => !claimed.includes(m)),
    next,
    toNext: next ? next - lifetime : 0,
    pct: next ? (lifetime - prev) / (next - prev) : 1,
  };
}

export interface MenuItem { id: string; title: string; kind: 'free' | 'paid'; est_cost: number | null }

/**
 * What to offer for a milestone: every free reward, plus paid ones only when the user set a
 * monthly reward budget and the item fits what's left of it this month.
 */
export function rewardOptions(menu: MenuItem[], budget: number | null, spentThisMonth: number) {
  const free = menu.filter((r) => r.kind === 'free');
  const left = budget == null ? 0 : Math.max(0, budget - spentThisMonth);
  const paid = menu.filter((r) => r.kind === 'paid');
  return {
    free,
    affordable: paid.filter((r) => budget != null && (r.est_cost ?? Infinity) <= left),
    overBudget: paid.filter((r) => budget == null || (r.est_cost ?? Infinity) > left),
    left,
  };
}

/** Starter ideas for the Dopamine Menu. Free first; rest and food are never gated. */
export const REWARD_IDEAS: { title: string; kind: 'free' | 'paid'; est_cost?: number }[] = [
  { title: 'Uninterrupted hobby time', kind: 'free' },
  { title: 'Movie night', kind: 'free' },
  { title: 'Gaming session', kind: 'free' },
  { title: 'A long walk or drive with music', kind: 'free' },
  { title: 'Sleep in, guilt-free', kind: 'free' },
  { title: 'Favorite meal out', kind: 'paid', est_cost: 30 },
  { title: 'Massage or spa day', kind: 'paid', est_cost: 90 },
  { title: 'New clothes', kind: 'paid', est_cost: 60 },
  { title: 'New tech or gear', kind: 'paid', est_cost: 100 },
];
