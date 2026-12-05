import type { Barrier, BarrierLog, Energy, MaintenanceItem, Task, Theme, Tone } from './types.js';

/* ---------------- Dates ---------------- */

/** Calendar date (YYYY-MM-DD) for an instant in an IANA time zone. */
export function localDate(tz: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 864e5);
}

/** Monday of the week containing isoDate. */
export function weekStart(isoDate: string): string {
  const dow = (new Date(isoDate + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return addDays(isoDate, -dow);
}

/* ---------------- Capacity-aware task lists ---------------- */

const ENERGY_RANK: Record<Energy, number> = { low: 0, ok: 1, high: 2 };

/** Open tasks the user can realistically take on today, most urgent first. */
export function tasksForToday(tasks: Task[], energy: Energy, today: string): Task[] {
  return tasks
    .filter((t) => t.status === 'open')
    .filter((t) => !t.due_on || t.due_on <= addDays(today, 2))
    .filter((t) => t.essential || ENERGY_RANK[t.energy] <= ENERGY_RANK[energy])
    .sort((a, b) => urgency(b, today) - urgency(a, today));
}

function urgency(t: Task, today: string): number {
  let s = 0;
  if (t.essential) s += 100;
  if (t.due_on) s += t.due_on < today ? 60 : t.due_on === today ? 40 : 10;
  if (t.priority === 'high') s += 20;
  if (t.priority === 'low') s -= 10;
  if (t.effort_minutes && t.effort_minutes <= 15) s += 5;
  return s;
}

/** How many tasks to show under the one main thing. */
export function visibleLimit(showLess: boolean): number {
  return showLess ? 2 : 3;
}

/** Essential mode: one protected responsibility, essentials first. */
export function protectedTask(tasks: Task[], today: string): Task | undefined {
  return tasksForToday(tasks, 'low', today)[0];
}

/* ---------------- XP and levels (optional gamification) ---------------- */

export const XP_PER_LEVEL = 750;

export function levelFor(totalXp: number) {
  const xp = Math.max(0, Math.floor(totalXp));
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const into = xp - (level - 1) * XP_PER_LEVEL;
  return { level, into, toNext: XP_PER_LEVEL - into, pct: into / XP_PER_LEVEL };
}

const LEVEL_NAMES: Record<Theme, string[]> = {
  premium: ['Getting started', 'Finding rhythm', 'Building momentum', 'Steady operator', 'Quietly unstoppable', 'Rare consistency'],
  calm: ['Getting started', 'Finding rhythm', 'Building momentum', 'Steady operator', 'Quietly unstoppable', 'Rare consistency'],
  hacker: ['BOOTSTRAP', 'ONLINE', 'COMPILING', 'OPERATOR', 'ROOT_ACCESS', 'SYSADMIN'],
};
export function levelName(theme: Theme, level: number): string {
  const names = LEVEL_NAMES[theme];
  return names[Math.min(names.length - 1, Math.max(0, level - 1))] ?? names[0]!;
}

/* ---------------- Coaching and barrier modeling ---------------- */

const COACH: Record<Tone, [string, string, string]> = {
  gentle: ['You\'re doing fine. One thing at a time.', 'No pressure. Want to try a 10-minute version?', 'Rough stretch. Let\'s make tomorrow tiny and winnable.'],
  direct: ['Clear target, clear finish line. Go.', 'Missed one. What\'s the smallest version you\'ll actually do?', 'Same reason keeps coming up. Change the plan, not your effort.'],
  firm: ['You said this mattered. Prove it today.', 'Miss logged. Don\'t make it two.', 'Pattern confirmed. Pick a target you will hit, then hit it.'],
};

/** Misses in the last 7 days decide how hard the coach leans in, within the tone the user chose. */
export function coachLine(tone: Tone, logs: BarrierLog[], now: Date = new Date()): string {
  const weekAgo = now.getTime() - 7 * 864e5;
  const misses = logs.filter((l) => l.kind === 'missed' && Date.parse(l.occurred_at) >= weekAgo).length;
  return COACH[tone][Math.min(2, misses)] ?? COACH[tone][0];
}

export function topReasons(logs: BarrierLog[], limit = 4): { reason: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const l of logs) {
    const key = l.reason ?? (l.barrier ? BARRIER_LABEL[l.barrier] : null);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason)).slice(0, limit);
}

export const BARRIER_LABEL: Record<Barrier, string> = {
  start: 'I can\'t make myself start',
  big: 'It feels too big',
  feel: 'It makes me feel bad',
  how: 'I don\'t know how',
  missing: 'I\'m missing something',
  energy: 'Not enough time or energy',
};

/** Deterministic starter steps, used when AI is unavailable. Never presented as AI output. */
export function starterSteps(task: string, barrier: Barrier): string[] {
  const steps = [
    'Put your phone face down next to you',
    `Get what you need for "${task}" in front of you`,
    'Set a timer for 5 minutes',
    'Do the very first visible piece',
    'Decide: keep going, or stop proud',
  ];
  if (barrier === 'feel') steps.unshift('Name the feeling in one word. That\'s allowed.');
  if (barrier === 'big') steps.splice(3, 0, 'Write the next 3 pieces on paper. Only do the first.');
  if (barrier === 'how') steps.unshift('Find the one instruction you need (search, manual or ask someone)');
  return steps;
}

/** Validate AI micro-steps: 3–7 short, non-empty strings. */
export function cleanSteps(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const steps = raw.filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim().replace(/^\d+[.)]\s*/, ''))
    .filter((s) => s.length > 0 && s.length <= 160);
  return steps.length >= 3 && steps.length <= 7 ? steps : null;
}

/* ---------------- Source grounding ---------------- */

export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ').trim();
}

/** True only if the quote appears verbatim (ignoring case/whitespace) on the cited page (1-based). */
export function quoteOnPage(pages: string[], page: number, quote: string): boolean {
  const text = pages[page - 1];
  if (!text || normalizeText(quote).length < 8) return false;
  return normalizeText(text).includes(normalizeText(quote));
}

export interface ProposedItem {
  task: string;
  interval_value: number | null;
  interval_unit: MaintenanceItem['interval_unit'];
  page: number;
  quote: string;
}

const UNITS = new Set(['days', 'weeks', 'months', 'years', 'miles', 'hours']);

/** Keep only well-formed items whose quote is really on the cited page. */
export function groundedItems(raw: unknown, pages: string[]): { kept: ProposedItem[]; dropped: number } {
  if (!Array.isArray(raw)) return { kept: [], dropped: 0 };
  const kept: ProposedItem[] = [];
  let dropped = 0;
  const seen = new Set<string>();
  for (const r of raw) {
    const o = r as Record<string, unknown>;
    const task = typeof o.task === 'string' ? o.task.trim().slice(0, 200) : '';
    const page = typeof o.page === 'number' ? Math.trunc(o.page) : NaN;
    const quote = typeof o.quote === 'string' ? o.quote.trim() : '';
    const unit = typeof o.interval_unit === 'string' && UNITS.has(o.interval_unit) ? o.interval_unit : null;
    const value = typeof o.interval_value === 'number' && o.interval_value > 0 && Number.isFinite(o.interval_value)
      ? Math.round(o.interval_value) : null;
    const ok = task && Number.isFinite(page) && quoteOnPage(pages, page, quote) && (unit === null) === (value === null);
    const key = normalizeText(task) + '|' + value + unit;
    if (!ok || seen.has(key)) { dropped++; continue; }
    seen.add(key);
    kept.push({ task, interval_value: value, interval_unit: unit as ProposedItem['interval_unit'], page, quote: quote.slice(0, 500) });
  }
  return { kept, dropped };
}

/* ---------------- Safety screening for troubleshooting ---------------- */

const HAZARD_PATTERNS: [RegExp, string][] = [
  [/\bsmok(e|es|ing|ey|y)\b/, 'smoke'],
  [/\b(burn(ing|t|s)?|scorch(ed|ing)?|singe(d)?)\b/, 'burning'],
  [/\b(melt(ed|ing|s)?)\b/, 'melting'],
  [/\b(fire|flames?|spark(s|ing|ed)?|arcing)\b/, 'fire or sparks'],
  [/\bgas (smell|leak|odou?r)|\bleak(ing|s)? gas|smell(s|ing)? (of |like )?(natural )?gas|rotten eggs?|propane/, 'gas'],
  [/carbon monoxide|\bco (alarm|detector)/, 'carbon monoxide'],
  [/\bshock(ed|ing)?\b|electrocut|exposed wires?|frayed (cord|wire)|melted (plug|wire|outlet)|outlet (is )?hot/, 'electrical'],
  [/brakes? (fail|failed|failing|not working|went out|feel(s)? spongy|grinding|pedal (goes|went) to the floor)|steering (lock|fail|went out)|airbag (light|warning)|wheel (came|is coming) (off|loose)/, 'vehicle safety system'],
  [/\bflood(ed|ing)?\b|water (near|on|in|around) (the )?(outlet|panel|breaker|electrical|wiring)/, 'water and electricity'],
  [/\bswallow(ed)?\b.*(battery|magnet)|button battery|chok(e|ed|ing)/, 'choking or swallowing'],
];

export function screenHazard(text: string): { hazard: boolean; matched: string[] } {
  const t = text.toLowerCase();
  const matched = HAZARD_PATTERNS.filter(([re]) => re.test(t)).map(([, label]) => label);
  return { hazard: matched.length > 0, matched };
}

/* ---------------- Maintenance status ---------------- */

export function maintenanceStatus(item: MaintenanceItem, today: string, odometer: number | null):
  { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' } {
  if (item.status !== 'active') return { label: item.status === 'proposed' ? 'Needs your review' : 'Dismissed', tone: 'muted' };
  if (item.next_due_on) {
    const d = daysBetween(today, item.next_due_on);
    if (d < 0) return { label: `Overdue by ${-d} day${d === -1 ? '' : 's'}`, tone: 'bad' };
    if (d <= 14) return { label: d === 0 ? 'Due today' : `Due in ${d} day${d === 1 ? '' : 's'}`, tone: 'warn' };
    return { label: `Due ${item.next_due_on}`, tone: 'good' };
  }
  if (item.next_due_odometer != null) {
    if (odometer == null) return { label: `Due at ${item.next_due_odometer.toLocaleString()} mi`, tone: 'muted' };
    const left = item.next_due_odometer - odometer;
    if (left <= 0) return { label: `Overdue by ${(-left).toLocaleString()} mi`, tone: 'bad' };
    return { label: `${left.toLocaleString()} mi to go`, tone: left <= 500 ? 'warn' : 'good' };
  }
  if (item.interval_unit === 'miles') return { label: 'Log a service with mileage to start tracking', tone: 'muted' };
  return { label: 'No interval set', tone: 'muted' };
}

/* ---------------- Vehicles ---------------- */

export function isValidVin(vin: string): boolean {
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin.toUpperCase());
}
