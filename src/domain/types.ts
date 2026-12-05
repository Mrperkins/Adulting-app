export type Theme = 'premium' | 'calm' | 'hacker';
export type Energy = 'low' | 'ok' | 'high';
export type Tone = 'gentle' | 'direct' | 'firm';
export type Barrier = 'start' | 'big' | 'feel' | 'how' | 'missing' | 'energy';

export interface Profile {
  id: string;
  display_name: string | null;
  theme: Theme;
  timezone: string;
  energy: Energy;
  energy_on: string | null;
  coach_tone: Tone;
  gamification: boolean;
  calm_motion: boolean;
  show_less: boolean;
  essential_mode: boolean;
  life_packs: string[];
  checkin_midday: string;
  checkin_evening: string;
  onboarded: boolean;
  reward_budget_monthly: number | null;
}

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval?: number;
}

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  area: string | null;
  effort_minutes: number | null;
  energy: Energy;
  priority: 'low' | 'normal' | 'high';
  essential: boolean;
  due_on: string | null;
  due_at: string | null;
  recurrence: Recurrence | null;
  status: 'open' | 'done' | 'dropped';
  completed_at: string | null;
  project_id: string | null;
  asset_id: string | null;
  source: string;
  created_at: string;
}

export interface Commitment {
  id: string;
  for_date: string;
  title: string;
  status: 'locked' | 'started' | 'done' | 'missed';
  shrunk: boolean;
  routine_id: string | null;
  task_id: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface Project {
  id: string;
  name: string;
  purpose: string | null;
  status: 'active' | 'hangar' | 'done';
  progress: number;
  resume_note: string | null;
  updated_at: string;
}

export interface Routine {
  id: string;
  name: string;
  cadence: 'daily' | 'weekly' | 'monthly';
  steps: string[];
  streak: number;
  last_done_on: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  starts_at: string;
  duration_minutes: number;
  notes: string | null;
  remind_minutes_before: number | null;
}

export interface Capture {
  id: string;
  body: string;
  processed_at: string | null;
  created_at: string;
}

export interface BarrierLog {
  id: string;
  occurred_at: string;
  kind: 'missed' | 'stuck' | 'overwhelmed';
  barrier: Barrier | null;
  reason: string | null;
  task_title: string | null;
}

export type AssetCategory = 'appliance' | 'vehicle' | 'home_system' | 'electronics' | 'other';

export interface Asset {
  id: string;
  name: string;
  category: AssetCategory;
  manufacturer: string | null;
  model: string | null;
  serial: string | null;
  model_year: number | null;
  vin: string | null;
  location: string | null;
  purchased_on: string | null;
  odometer: number | null;
  odometer_on: string | null;
  identified_by: 'user' | 'photo_confirmed' | 'vin_decode';
  notes: string | null;
  recalls_checked_at: string | null;
}

export interface AssetDocument {
  id: string;
  asset_id: string | null;
  kind: 'manual' | 'receipt' | 'warranty' | 'record' | 'other';
  title: string;
  storage_path: string;
  page_count: number | null;
  extracted_at: string | null;
  expires_on: string | null;
}

export type IntervalUnit = 'days' | 'weeks' | 'months' | 'years' | 'miles' | 'hours';

export interface MaintenanceItem {
  id: string;
  asset_id: string;
  task: string;
  interval_value: number | null;
  interval_unit: IntervalUnit | null;
  source: 'manual' | 'user';
  document_id: string | null;
  source_page: number | null;
  source_quote: string | null;
  status: 'proposed' | 'active' | 'dismissed';
  last_done_on: string | null;
  last_done_odometer: number | null;
  next_due_on: string | null;
  next_due_odometer: number | null;
}

export interface ServiceRecord {
  id: string;
  asset_id: string;
  maintenance_item_id: string | null;
  performed_on: string;
  odometer: number | null;
  description: string;
  vendor: string | null;
  cost: number | null;
}

export interface Recall {
  id: string;
  asset_id: string;
  source: 'nhtsa' | 'cpsc';
  external_id: string;
  title: string;
  summary: string | null;
  remedy: string | null;
  recall_date: string | null;
  url: string | null;
  match_confidence: 'exact_vehicle' | 'possible';
  status: 'new' | 'acknowledged' | 'resolved' | 'not_applicable';
}

export type VaultKind = 'id' | 'insurance' | 'medical' | 'vehicle' | 'home' | 'legal' | 'finance' | 'warranty' | 'other';

export interface VaultDocument {
  id: string;
  kind: VaultKind | AssetDocument['kind'];
  title: string;
  storage_path: string | null;
  expires_on: string | null;
  remind_days_before: number;
  notes: string | null;
  created_at: string;
}

export type Cycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  cycle: Cycle;
  next_renewal: string;
  remind_days_before: number;
  category: string | null;
  status: 'active' | 'cancelling' | 'cancelled';
  cancel_url: string | null;
  notes: string | null;
  cancelled_on: string | null;
}

export interface ProtocolRun {
  id: string;
  protocol_key: string;
  name: string;
  target_date: string;
  status: 'active' | 'done' | 'cancelled';
  created_at: string;
}

export interface Reward {
  id: string;
  title: string;
  kind: 'free' | 'paid';
  est_cost: number | null;
  archived: boolean;
}

export interface RewardClaim {
  id: string;
  milestone: number;
  reward_id: string | null;
  reward_title: string;
  est_cost: number | null;
  claimed_at: string;
}
