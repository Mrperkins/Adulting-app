import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { GoogleGenAI } from '@google/genai';
import webpush from 'web-push';

/* ---------------- HTTP helpers ---------------- */

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'error') {
    super(message);
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export async function readJson<T = Record<string, unknown>>(req: Request, maxBytes = 64_000): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, 'Request too large', 'too_large');
  try {
    const v = JSON.parse(text || '{}');
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error();
    return v as T;
  } catch {
    throw new HttpError(400, 'Body must be a JSON object', 'bad_json');
  }
}

export function str(v: unknown, field: string, { min = 1, max = 500 } = {}): string {
  if (typeof v !== 'string') throw new HttpError(400, `${field} is required`, 'invalid');
  const s = v.trim();
  if (s.length < min || s.length > max) throw new HttpError(400, `${field} must be ${min}-${max} characters`, 'invalid');
  return s;
}

export function uuid(v: unknown, field: string): string {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw new HttpError(400, `${field} must be an id`, 'invalid');
  return v;
}

/** Wrap a handler so thrown HttpErrors become JSON responses and nothing leaks stack traces. */
export function route(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
      console.error('[api] unhandled', e);
      return json({ error: 'server_error', message: 'Something went wrong on our side.' }, 500);
    }
  };
}

/* ---------------- Dependencies (swappable in tests) ---------------- */

export interface AiJsonArgs {
  system: string;
  parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[];
  schema: Record<string, unknown>;
  timeoutMs?: number;
}

export interface Deps {
  /** Verifies the caller's Supabase session and returns a client that acts as them (RLS applies). */
  authUser(req: Request): Promise<{ userId: string; db: SupabaseClient }>;
  /** Service-role client. Only for cron jobs and writes users are not allowed to make (recalls). */
  service(): SupabaseClient;
  /** Structured JSON from the model, or throws AiUnavailable. */
  aiJson<T>(args: AiJsonArgs): Promise<T>;
  aiConfigured(): boolean;
  fetch: typeof fetch;
  env(name: string): string | undefined;
  /** Sends one Web Push message. Rejects with { statusCode } when the subscription is gone. */
  sendPush(sub: { endpoint: string; p256dh: string; auth: string }, payload: string): Promise<void>;
}

export class AiUnavailable extends Error {}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new HttpError(503, `Server is missing ${name}. See docs/DEPLOY.md.`, 'not_configured');
  return v;
}

const realDeps: Deps = {
  async authUser(req) {
    const header = req.headers.get('authorization') ?? '';
    const token = /^Bearer (.+)$/.exec(header)?.[1];
    if (!token) throw new HttpError(401, 'Sign in required', 'unauthorized');
    const db = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_ANON_KEY'), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user) throw new HttpError(401, 'Session expired. Sign in again.', 'unauthorized');
    return { userId: data.user.id, db };
  },
  service() {
    return createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  },
  async aiJson<T>({ system, parts, schema, timeoutMs = 45_000 }: AiJsonArgs): Promise<T> {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new AiUnavailable('GEMINI_API_KEY not set');
    const ai = new GoogleGenAI({ apiKey: key });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await ai.models.generateContent({
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: system,
          responseMimeType: 'application/json',
          responseSchema: schema,
          temperature: 0.2,
          abortSignal: controller.signal,
        },
      });
      const text = res.text ?? '';
      return JSON.parse(text) as T;
    } catch (e) {
      throw new AiUnavailable(e instanceof Error ? e.message : 'AI request failed');
    } finally {
      clearTimeout(timer);
    }
  },
  aiConfigured: () => Boolean(process.env.GEMINI_API_KEY),
  fetch: (input, init) => fetch(input, init),
  env: (n) => process.env[n],
  async sendPush(sub, payload) {
    webpush.setVapidDetails(requireEnv('VAPID_SUBJECT'), requireEnv('VAPID_PUBLIC_KEY'), requireEnv('VAPID_PRIVATE_KEY'));
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 3600 });
  },
};

export let deps: Deps = realDeps;
export function setDeps(d: Partial<Deps>): void {
  deps = { ...realDeps, ...d };
}
export function resetDeps(): void {
  deps = realDeps;
}

/** Fetch JSON from a public API with a timeout. */
export async function getJson(url: string, timeoutMs = 12_000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await deps.fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new HttpError(502, `Upstream service returned ${res.status}`, 'upstream');
    return await res.json();
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'Upstream service did not respond', 'upstream');
  } finally {
    clearTimeout(timer);
  }
}

export function requireCron(req: Request): void {
  const secret = deps.env('CRON_SECRET');
  if (!secret) throw new HttpError(503, 'CRON_SECRET not set', 'not_configured');
  if (req.headers.get('authorization') !== `Bearer ${secret}`) throw new HttpError(401, 'Unauthorized', 'unauthorized');
}
