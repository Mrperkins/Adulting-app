import { describe, expect, it } from 'vitest';
import { addMonthsAnchored, effectiveRenewal, monthlyCost, subscriptionTotals, vaultStatus, sortVault } from '../src/domain/admin';
import { PROTOCOLS, planProtocol } from '../src/domain/protocols';
import type { Subscription } from '../src/domain/types';

const sub = (o: Partial<Subscription>): Subscription => ({ id: 'x', name: 'S', amount: 10, cycle: 'monthly', next_renewal: '2026-12-10',
  remind_days_before: 3, category: null, status: 'active', cancel_url: null, notes: null, cancelled_on: null, ...o });

describe('Sub Slayer math', () => {
  it('normalizes every cycle to a monthly cost', () => {
    expect(monthlyCost({ amount: 120, cycle: 'yearly' })).toBe(10);
    expect(monthlyCost({ amount: 30, cycle: 'quarterly' })).toBe(10);
    expect(monthlyCost({ amount: 12, cycle: 'weekly' })).toBeCloseTo(52);
  });
  it('totals live subscriptions and what cancelling saved', () => {
    const t = subscriptionTotals([sub({ amount: 15.99 }), sub({ amount: 120, cycle: 'yearly' }), sub({ amount: 9.99, status: 'cancelled' })]);
    expect(t).toEqual({ monthly: 25.99, yearly: 311.88, savedYearly: 119.88, count: 2 });
  });
  it('rolls renewals forward like the database does', () => {
    expect(effectiveRenewal('2026-01-31', 'monthly', '2026-03-15')).toBe('2026-03-31');
    expect(effectiveRenewal('2026-12-01', 'weekly', '2026-12-16')).toBe('2026-12-22');
    expect(effectiveRenewal('2027-01-01', 'monthly', '2026-12-05')).toBe('2027-01-01');
    expect(addMonthsAnchored('2026-01-31', 1)).toBe('2026-02-28');
  });
});

describe('Life Vault', () => {
  it('labels expiry status', () => {
    expect(vaultStatus({ expires_on: '2026-12-01' }, '2026-12-05')).toEqual({ status: 'expired', label: 'Expired 4 days ago' });
    expect(vaultStatus({ expires_on: '2026-12-05' }, '2026-12-05').label).toBe('Expires today');
    expect(vaultStatus({ expires_on: '2027-01-10' }, '2026-12-05').status).toBe('soon');
    expect(vaultStatus({ expires_on: null }, '2026-12-05').status).toBe('none');
  });
  it('sorts soonest expiry first, undated last', () => {
    expect(sortVault([{ title: 'b', expires_on: null }, { title: 'a', expires_on: '2027-01-01' }, { title: 'c', expires_on: '2026-12-20' }]).map((d) => d.title))
      .toEqual(['c', 'a', 'b']);
  });
});

describe('Life Protocols', () => {
  it('dates every step from the target and never schedules in the past', () => {
    const moving = PROTOCOLS.find((p) => p.key === 'moving')!;
    const plan = planProtocol(moving, '2026-12-20', '2026-12-05');
    expect(plan).toHaveLength(moving.steps.length);
    expect(plan[0]!.due_on).toBe('2026-12-05'); // -30 days would be in the past
    expect(plan.find((t) => t.title.startsWith('Photograph'))!.due_on).toBe('2026-12-20');
    expect(plan.at(-1)!.due_on).toBe('2027-01-03');
    expect(plan.every((t) => t.area === 'Home')).toBe(true);
  });
  it('has unique keys and non-empty steps', () => {
    expect(new Set(PROTOCOLS.map((p) => p.key)).size).toBe(PROTOCOLS.length);
    expect(PROTOCOLS.every((p) => p.steps.length >= 3)).toBe(true);
  });
});
