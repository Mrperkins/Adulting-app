import { DEMO, supabase } from './supabase';
import { fakeApi } from '../demo/fakeApi';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** Call a server function as the signed-in user. */
export async function api<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  if (DEMO) {
    try {
      return (await fakeApi(path, body as Record<string, unknown>)) as T;
    } catch (e) {
      throw new ApiError(503, 'demo', e instanceof Error ? e.message : 'Not available in the demo');
    }
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', 'You seem to be offline. Try again when you have signal.');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? 'error', json.message ?? 'Something went wrong.');
  return json as T;
}

export interface Health { ok: boolean; ai: boolean; push: boolean }

export async function health(): Promise<Health> {
  if (DEMO) return (await fakeApi('health')) as Health;
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error();
    return (await res.json()) as Health;
  } catch {
    return { ok: false, ai: false, push: false };
  }
}
