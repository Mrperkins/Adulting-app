import { describe, expect, it } from 'vitest';
import {
  addDays, cleanSteps, coachLine, daysBetween, groundedItems, isValidVin, levelFor, levelName, localDate,
  maintenanceStatus, protectedTask, quoteOnPage, screenHazard, starterSteps, tasksForToday, topReasons, weekStart,
} from '../src/domain/logic';
import { mapCpsc, mapNhtsa, mapVinDecode, parseRecallDate } from '../src/domain/recalls';
import type { BarrierLog, MaintenanceItem, Task } from '../src/domain/types';

const task = (o: Partial<Task>): Task => ({
  id: Math.random().toString(36), title: 't', notes: null, area: null, effort_minutes: null, energy: 'ok',
  priority: 'normal', essential: false, due_on: null, due_at: null, recurrence: null, status: 'open',
  completed_at: null, project_id: null, asset_id: null, source: 'manual', created_at: '', ...o,
});

describe('dates', () => {
  it('computes local date in a time zone', () => {
    const at = new Date('2026-12-05T03:30:00Z'); // 9:30pm Dec 4 in Chicago
    expect(localDate('America/Chicago', at)).toBe('2026-12-04');
    expect(localDate('UTC', at)).toBe('2026-12-05');
  });
  it('adds days across months and finds Monday', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-01', '2026-12-04')).toBe(3);
    expect(weekStart('2026-12-04')).toBe('2026-11-30'); // Friday -> Monday
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
  });
});

describe('capacity-aware lists', () => {
  const today = '2026-12-04';
  const tasks = [
    task({ title: 'big', energy: 'high' }),
    task({ title: 'bill', essential: true, energy: 'high', due_on: '2026-12-05' }),
    task({ title: 'next month bill', essential: true, due_on: '2027-01-05' }),
    task({ title: 'overdue', due_on: '2026-12-01' }),
    task({ title: 'later', due_on: '2026-12-20' }),
    task({ title: 'quick', energy: 'low', effort_minutes: 5 }),
    task({ title: 'done', status: 'done' }),
  ];
  it('low energy hides demanding tasks but keeps essentials first', () => {
    expect(tasksForToday(tasks, 'low', today).map((t) => t.title)).toEqual(['bill', 'quick']);
  });
  it('ok energy shows normal tasks, sorted by urgency, hides far-future (even essential) and done', () => {
    expect(tasksForToday(tasks, 'ok', today).map((t) => t.title)).toEqual(['bill', 'overdue', 'quick']);
  });
  it('high energy unlocks big tasks', () => {
    expect(tasksForToday(tasks, 'high', today).map((t) => t.title)).toContain('big');
  });
  it('essential mode protects the essential task', () => {
    expect(protectedTask(tasks, today)?.title).toBe('bill');
  });
});

describe('xp', () => {
  it('derives level from total xp', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, toNext: 750 });
    expect(levelFor(2350)).toMatchObject({ level: 4, into: 100, toNext: 650 });
    expect(levelName('hacker', 4)).toBe('OPERATOR');
    expect(levelName('premium', 99)).toBe('Rare consistency');
  });
});

describe('coach and barriers', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  const log = (o: Partial<BarrierLog>): BarrierLog => ({ id: 'x', occurred_at: '2026-12-03T12:00:00Z', kind: 'missed', barrier: null, reason: null, task_title: null, ...o });
  it('escalates within the chosen tone based on recent misses only', () => {
    expect(coachLine('direct', [], now)).toMatch(/Clear target/);
    expect(coachLine('direct', [log({}), log({ occurred_at: '2026-11-01T00:00:00Z' })], now)).toMatch(/smallest version/);
    expect(coachLine('gentle', [log({}), log({}), log({})], now)).toMatch(/tiny and winnable/);
  });
  it('ranks reasons', () => {
    const r = topReasons([log({ reason: 'Forgot' }), log({ reason: 'Too tired' }), log({ reason: 'Too tired' }), log({ kind: 'stuck', barrier: 'big' })]);
    expect(r[0]).toEqual({ reason: 'Too tired', count: 2 });
    expect(r.map((x) => x.reason)).toContain('It feels too big');
  });
  it('builds starter steps per barrier and validates AI steps', () => {
    expect(starterSteps('File taxes', 'feel')[0]).toMatch(/Name the feeling/);
    expect(starterSteps('File taxes', 'how')[0]).toMatch(/instruction/);
    expect(cleanSteps(['1. Open laptop', 'Make folder', 'Drop W-2 in'])).toEqual(['Open laptop', 'Make folder', 'Drop W-2 in']);
    expect(cleanSteps(['only one'])).toBeNull();
    expect(cleanSteps('nope')).toBeNull();
  });
});

describe('source grounding', () => {
  const pages = ['Safety first.', 'MAINTENANCE\nClean the filter every\nmonth to keep performance.', 'Descale every 6 months.'];
  it('accepts quotes that are really on the cited page', () => {
    expect(quoteOnPage(pages, 2, 'clean the filter every month')).toBe(true);
    expect(quoteOnPage(pages, 1, 'clean the filter every month')).toBe(false);
    expect(quoteOnPage(pages, 9, 'clean the filter every month')).toBe(false);
    expect(quoteOnPage(pages, 2, 'short')).toBe(false);
  });
  it('drops invented or mis-cited items', () => {
    const { kept, dropped } = groundedItems([
      { task: 'Clean filter', interval_value: 1, interval_unit: 'months', page: 2, quote: 'Clean the filter every month' },
      { task: 'Descale', interval_value: 6, interval_unit: 'months', page: 3, quote: 'Descale every 6 months.' },
      { task: 'Replace pump', interval_value: 2, interval_unit: 'years', page: 2, quote: 'Replace the pump every 2 years' },
      { task: 'Descale', interval_value: 6, interval_unit: 'months', page: 2, quote: 'Descale every 6 months.' },
      { task: 'Bad unit', interval_value: 3, interval_unit: 'fortnights', page: 3, quote: 'Descale every 6 months.' },
      { task: 'Clean filter', interval_value: 1, interval_unit: 'months', page: 2, quote: 'Clean the filter every month' },
    ], pages);
    expect(kept.map((k) => k.task)).toEqual(['Clean filter', 'Descale']);
    expect(dropped).toBe(4);
  });
});

describe('safety screen', () => {
  it('flags hazards and passes ordinary problems', () => {
    expect(screenHazard('There is a burning smell from the dryer').hazard).toBe(true);
    expect(screenHazard('I smell gas near the stove').matched).toContain('gas');
    expect(screenHazard('brakes feel spongy').hazard).toBe(true);
    expect(screenHazard('Dishwasher shows error E24 and will not drain').hazard).toBe(false);
    // Phrasings found in testing that the first version missed
    expect(screenHazard('Smells like something is burning near the engine').hazard).toBe(true);
    expect(screenHazard('it smells of gas in the kitchen').matched).toContain('gas');
    expect(screenHazard('the plug looks melted').hazard).toBe(true);
    expect(screenHazard('outlet is hot to the touch').hazard).toBe(true);
    // Ordinary words that must not trigger a stop
    expect(screenHazard('The stove burner will not light').hazard).toBe(false);
    expect(screenHazard('Gas mileage dropped after the oil change').hazard).toBe(false);
    expect(screenHazard('Dryer takes two cycles to dry towels').hazard).toBe(false);
  });
});

describe('maintenance status', () => {
  const item = (o: Partial<MaintenanceItem>): MaintenanceItem => ({
    id: '1', asset_id: 'a', task: 'x', interval_value: 1, interval_unit: 'months', source: 'user', document_id: null,
    source_page: null, source_quote: null, status: 'active', last_done_on: null, last_done_odometer: null,
    next_due_on: null, next_due_odometer: null, ...o,
  });
  it('describes due dates and mileage', () => {
    expect(maintenanceStatus(item({ next_due_on: '2026-12-01' }), '2026-12-04', null)).toEqual({ label: 'Overdue by 3 days', tone: 'bad' });
    expect(maintenanceStatus(item({ next_due_on: '2026-12-04' }), '2026-12-04', null).label).toBe('Due today');
    expect(maintenanceStatus(item({ interval_unit: 'miles', next_due_odometer: 47000 }), '2026-12-04', 46700).tone).toBe('warn');
    expect(maintenanceStatus(item({ status: 'proposed' }), '2026-12-04', null).label).toBe('Needs your review');
  });
  it('validates VIN format', () => {
    expect(isValidVin('1FTFW1E50NFA00001')).toBe(true);
    expect(isValidVin('1FTFW1E50NFA0000I')).toBe(false); // I is never used
  });
});

describe('recall mappers', () => {
  it('maps NHTSA results', () => {
    const rows = mapNhtsa({ Count: 1, results: [{ NHTSACampaignNumber: '22V123000', Component: 'BACK OVER PREVENTION', Summary: 'Camera may fail.', Consequence: 'Reduced visibility.', Remedy: 'Dealers will update software.', ReportReceivedDate: '18/02/2022' }] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ external_id: '22V123000', recall_date: '2022-02-18', match_confidence: 'exact_vehicle' });
    expect(rows[0]!.summary).toContain('Risk: Reduced visibility.');
    expect(mapNhtsa({})).toEqual([]);
  });
  it('maps CPSC results only when the manufacturer matches', () => {
    const json = [
      { RecallNumber: '21151', RecallDate: '2021-06-16T00:00:00', Title: 'Cove Appliance Recalls Dishwashers Due to Fire Hazard', URL: 'https://www.cpsc.gov/x', Manufacturers: [{ Name: 'Cove' }], Products: [{ Name: 'Cove 24-inch dishwashers', Model: 'DDW2' }], Hazards: [{ Name: 'Fire' }], Remedies: [{ Name: 'Repair' }] },
      { RecallNumber: '99', Title: 'Other brand', Manufacturers: [{ Name: 'Acme' }], Products: [] },
    ];
    const rows = mapCpsc(json, 'Cove', 'DDW2');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ external_id: '21151', recall_date: '2021-06-16', match_confidence: 'possible' });
    expect(rows[0]!.summary).toContain('Your model number appears');
    expect(mapCpsc(json, '', null)).toEqual([]);
  });
  it('decodes VIN responses', () => {
    expect(mapVinDecode({ Results: [{ Make: 'FORD', Model: 'F-150', ModelYear: '2022', ErrorCode: '0' }] })).toEqual({ make: 'FORD', model: 'F-150', model_year: 2022 });
    expect(mapVinDecode({ Results: [{ Make: '', Model: '', ModelYear: '', ErrorCode: '7' }] })).toBeNull();
    expect(parseRecallDate('2021-06-16T00:00:00')).toBe('2021-06-16');
  });
});
