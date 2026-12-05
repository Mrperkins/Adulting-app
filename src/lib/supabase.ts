import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { fakeSupabase } from '../demo/fakeSupabase';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Demo builds (VITE_DEMO=1) run entirely in the browser on sample data. */
export const DEMO = import.meta.env.VITE_DEMO === '1';
export const configured = DEMO || Boolean(url && anon);

export const supabase: SupabaseClient = DEMO
  ? (fakeSupabase as unknown as SupabaseClient)
  : configured
    ? createClient(url!, anon!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
    : (null as unknown as SupabaseClient);

/** Throw a readable error from a Supabase response. */
export function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(friendly(res.error.message));
  return res.data;
}

export function friendly(message: string): string {
  if (message.includes('PROJECT_SLOTS_FULL')) return 'All 3 slots are full. Rest one first, so nothing gets dropped.';
  if (message.includes('TASK_NOT_OPEN')) return 'That task was already completed.';
  if (message.includes('COMMITMENT_NOT_OPEN')) return 'That commitment is already closed.';
  if (message.includes('MILESTONE_NOT_REACHED')) return 'You haven\'t reached that milestone yet.';
  if (message.includes('reward_claims') && message.includes('duplicate')) return 'You already claimed this milestone.';
  if (message.includes('REWARD_NOT_FOUND')) return 'That reward isn\'t on your menu anymore.';
  if (message.includes('duplicate key') && message.includes('commitments')) return 'You already have a commitment for today.';
  if (message.includes('Failed to fetch')) return 'You seem to be offline. Try again when you have signal.';
  return message;
}
