import { addDays } from './logic.js';
import type { Energy } from './types.js';

export interface ProtocolStep {
  title: string;
  /** Days relative to the target date (negative = before). */
  offset: number;
  effort?: number;
  energy?: Energy;
  essential?: boolean;
}

export interface Protocol {
  key: string;
  name: string;
  description: string;
  targetLabel: string;
  area: string;
  steps: ProtocolStep[];
}

/** Built-in checklists. Plain planning steps only: no legal, medical or safety advice. */
export const PROTOCOLS: Protocol[] = [
  {
    key: 'moving', name: 'Moving home', description: 'From booking movers to the first week in the new place.', targetLabel: 'Move date', area: 'Home',
    steps: [
      { title: 'Get 3 mover quotes or reserve a truck', offset: -30, effort: 30 },
      { title: 'Give notice to your landlord (check your lease terms)', offset: -30, effort: 15, essential: true },
      { title: 'Start packing rooms you use least', offset: -21, effort: 60, energy: 'high' },
      { title: 'Schedule utilities to start at the new place', offset: -14, effort: 20, essential: true },
      { title: 'Submit a USPS change of address', offset: -10, effort: 10, energy: 'low', essential: true },
      { title: 'Update address with bank, employer and insurance', offset: -7, effort: 20 },
      { title: 'Pack a first-night box (chargers, meds, sheets, toiletries)', offset: -2, effort: 20 },
      { title: 'Schedule utilities to stop at the old place', offset: -1, effort: 15, essential: true },
      { title: 'Photograph the old place for your deposit', offset: 0, effort: 10, energy: 'low' },
      { title: 'Update your driver\'s license and vehicle registration address', offset: 14, effort: 20, essential: true },
    ],
  },
  {
    key: 'new_job', name: 'Starting a new job', description: 'Paperwork, benefits deadlines and first-week setup.', targetLabel: 'Start date', area: 'Career',
    steps: [
      { title: 'Gather ID documents for your I-9 form', offset: -5, effort: 15, essential: true },
      { title: 'Plan your commute and a test run', offset: -3, effort: 20 },
      { title: 'Set up direct deposit', offset: 1, effort: 10, energy: 'low', essential: true },
      { title: 'Save HR, manager and IT contacts', offset: 1, effort: 5, energy: 'low' },
      { title: 'Find your benefits enrollment deadline and put it on the calendar', offset: 2, effort: 10, essential: true },
      { title: 'Choose benefits before the deadline', offset: 20, effort: 45, essential: true },
      { title: 'Check your first paycheck for errors', offset: 21, effort: 10 },
    ],
  },
  {
    key: 'work_travel', name: 'Work trip', description: 'Before you leave and the day after you\'re back.', targetLabel: 'Departure date', area: 'Career',
    steps: [
      { title: 'Confirm flights, hotel and ground transport', offset: -7, effort: 15 },
      { title: 'Arrange pet care or child care if needed', offset: -5, effort: 15 },
      { title: 'Pack: ID, chargers, medications, work gear', offset: -1, effort: 30 },
      { title: 'Set an out-of-office reply', offset: -1, effort: 5, energy: 'low' },
      { title: 'Submit receipts for reimbursement', offset: 3, effort: 20, essential: true },
    ],
  },
  {
    key: 'sunday_reset', name: 'Sunday reset', description: 'A one-time reset for the week ahead.', targetLabel: 'Reset date', area: 'Home',
    steps: [
      { title: 'Start a load of laundry', offset: 0, effort: 5, energy: 'low' },
      { title: 'Clear out the fridge', offset: 0, effort: 10, energy: 'low' },
      { title: 'Look at next week\'s calendar', offset: 0, effort: 10, energy: 'low' },
      { title: 'Pay or schedule anything due this week', offset: 0, effort: 15, essential: true },
      { title: 'Pick next week\'s one big thing', offset: 0, effort: 5, energy: 'low' },
    ],
  },
  {
    key: 'new_vehicle', name: 'New (to you) vehicle', description: 'Registration, insurance and setting up maintenance.', targetLabel: 'Purchase date', area: 'Finance',
    steps: [
      { title: 'Add the vehicle to your insurance before driving it', offset: 0, effort: 15, essential: true },
      { title: 'Add it under Assets with the VIN (checks recalls)', offset: 0, effort: 5, energy: 'low' },
      { title: 'Title and register it (check your state\'s deadline)', offset: 7, effort: 60, essential: true },
      { title: 'Upload the owner\'s manual to set up maintenance', offset: 7, effort: 10, energy: 'low' },
      { title: 'Store the title and bill of sale in the Vault', offset: 10, effort: 10, energy: 'low' },
    ],
  },
];

export interface PlannedTask {
  title: string;
  due_on: string;
  effort_minutes: number | null;
  energy: Energy;
  essential: boolean;
  area: string;
}

/** Turn a protocol into dated tasks. Steps that would land in the past are due today instead. */
export function planProtocol(p: Protocol, targetDate: string, today: string): PlannedTask[] {
  return p.steps.map((s) => {
    const due = addDays(targetDate, s.offset);
    return {
      title: s.title,
      due_on: due < today ? today : due,
      effort_minutes: s.effort ?? null,
      energy: s.energy ?? 'ok',
      essential: Boolean(s.essential),
      area: p.area,
    };
  });
}
