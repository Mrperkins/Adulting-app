import { addDays, daysBetween } from './logic.js';
import type { Cycle, Subscription, VaultDocument } from './types.js';

/* ---------------- Sub Slayer ---------------- */

const PER_MONTH: Record<Cycle, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

export function monthlyCost(s: Pick<Subscription, 'amount' | 'cycle'>): number {
  return Number(s.amount) * PER_MONTH[s.cycle];
}

export function subscriptionTotals(subs: Subscription[]) {
  const live = subs.filter((s) => s.status !== 'cancelled');
  const monthly = live.reduce((t, s) => t + monthlyCost(s), 0);
  const savedMonthly = subs.filter((s) => s.status === 'cancelled').reduce((t, s) => t + monthlyCost(s), 0);
  return { monthly: round2(monthly), yearly: round2(monthly * 12), savedYearly: round2(savedMonthly * 12), count: live.length };
}

/** The upcoming renewal on or after today (same rule as the database's next_renewal_after). */
export function effectiveRenewal(next: string, cycle: Cycle, today: string): string {
  let n = next;
  for (let i = 0; n < today && i < 1000; i++) {
    n = cycle === 'weekly' ? addDays(n, 7) : addMonthsAnchored(next, (cycle === 'monthly' ? 1 : cycle === 'quarterly' ? 3 : 12) * (i + 1));
  }
  return n;
}

export function addMonthsAnchored(iso: string, months: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/* ---------------- Life Vault ---------------- */

export type VaultStatus = 'expired' | 'soon' | 'ok' | 'none';

export function vaultStatus(d: Pick<VaultDocument, 'expires_on'>, today: string): { status: VaultStatus; label: string } {
  if (!d.expires_on) return { status: 'none', label: 'No expiry' };
  const days = daysBetween(today, d.expires_on);
  if (days < 0) return { status: 'expired', label: `Expired ${-days} day${days === -1 ? '' : 's'} ago` };
  if (days <= 60) return { status: 'soon', label: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}` };
  return { status: 'ok', label: `Valid until ${d.expires_on}` };
}

export function sortVault<T extends Pick<VaultDocument, 'expires_on' | 'title'>>(docs: T[]): T[] {
  return [...docs].sort((a, b) => (a.expires_on ?? '9999') .localeCompare(b.expires_on ?? '9999') || a.title.localeCompare(b.title));
}
