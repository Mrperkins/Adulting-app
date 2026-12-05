import { describe, expect, it } from 'vitest';
import { MILESTONES, XP_RULES, milestoneState, rewardOptions, taskXp } from '../src/domain/growth';

describe('Growth Engine rules', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  it('sizes task XP like the database', () => {
    expect(taskXp({ effort_minutes: 5, energy: 'ok', created_at: '2026-12-05T00:00:00Z' }, now)).toEqual({ event: 'task_quick', xp: 10 });
    expect(taskXp({ effort_minutes: null, energy: 'ok', created_at: '2026-12-05T00:00:00Z' }, now)).toEqual({ event: 'task', xp: 25 });
    expect(taskXp({ effort_minutes: 90, energy: 'ok', created_at: '2026-12-05T00:00:00Z' }, now)).toEqual({ event: 'task_big', xp: 50 });
    expect(taskXp({ effort_minutes: 5, energy: 'low', created_at: '2026-10-01T00:00:00Z' }, now)).toEqual({ event: 'long_standing', xp: 100 });
  });
  it('lists each rule once, cheapest first', () => {
    expect(new Set(XP_RULES.map((r) => r.event)).size).toBe(XP_RULES.length);
    expect(XP_RULES.map((r) => r.xp)).toEqual([...XP_RULES.map((r) => r.xp)].sort((a, b) => a - b));
  });
  it('tracks milestones and unclaimed rewards', () => {
    expect(milestoneState(0, [])).toMatchObject({ reached: [], next: 100, toNext: 100, pct: 0 });
    expect(milestoneState(300, [100])).toMatchObject({ reached: [100, 250], unclaimed: [250], next: 500, toNext: 200 });
    expect(milestoneState(300, [100]).pct).toBeCloseTo(0.2);
    expect(milestoneState(30000, MILESTONES)).toMatchObject({ next: null, unclaimed: [], pct: 1 });
  });
  it('offers paid rewards only inside a budget the user set', () => {
    const menu = [
      { id: '1', title: 'Movie night', kind: 'free' as const, est_cost: null },
      { id: '2', title: 'Meal out', kind: 'paid' as const, est_cost: 30 },
      { id: '3', title: 'Gear', kind: 'paid' as const, est_cost: 100 },
    ];
    expect(rewardOptions(menu, null, 0)).toMatchObject({ left: 0 });
    expect(rewardOptions(menu, null, 0).affordable).toEqual([]);
    const opts = rewardOptions(menu, 60, 20);
    expect(opts.free.map((r) => r.title)).toEqual(['Movie night']);
    expect(opts.affordable.map((r) => r.title)).toEqual(['Meal out']);
    expect(opts.overBudget.map((r) => r.title)).toEqual(['Gear']);
    expect(opts.left).toBe(40);
  });
});
