/**
 * Local full-stack test environment.
 *
 * Starts a throwaway Postgres with every migration applied, then serves on one port:
 *   /auth/v1/*     email-code sign-in (codes are always 123456; printed and readable at /__test/code)
 *   /rest/v1/*     the subset of the PostgREST protocol supabase-js uses, executed as the signed-in
 *                  user with role `authenticated` so Row Level Security, triggers and RPCs are real
 *   /storage/v1/*  private file storage on disk, scoped to "<user id>/..." like the real policies
 *   /api/*         the actual Vercel function handlers from ./api
 *   everything else: the built app from ./dist (build with VITE_SUPABASE_URL=http://localhost:PORT)
 *
 * Run: npx vite-node tests/stack/gateway.ts   (env PORT, default 54321)
 * Not a Supabase replacement: only for driving the real app end to end in tests.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, extname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const PORT = Number(process.env.PORT ?? 54321);
const PG_PORT = Number(process.env.PG_PORT ?? 55433);
const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '../..');
const ANON = 'anon-test-key';
const SERVICE = 'service-test-key';
const CODE = '123456';

/* ---------------- Postgres ---------------- */

function startPostgres(): { url: string; stop: () => void } {
  const bin = readdirSync('/usr/lib/postgresql').sort().reverse().map((v) => `/usr/lib/postgresql/${v}/bin`)[0]!;
  const data = mkdtempSync(join(tmpdir(), 'aos-pg-'));
  const asPg = process.getuid?.() === 0;
  const run = (cmd: string, args: string[]) => {
    const r = asPg ? spawnSync('su', ['postgres', '-c', [cmd, ...args].map((a) => `'${a}'`).join(' ')]) : spawnSync(cmd, args);
    if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr}`);
  };
  if (asPg) execFileSync('chown', ['-R', 'postgres', data]);
  run(`${bin}/initdb`, ['-D', data, '-A', 'trust', '-U', 'postgres']);
  run(`${bin}/pg_ctl`, ['-D', data, '-o', `-p ${PG_PORT} -k /tmp`, '-l', `${data}/log`, 'start', '-w']);
  return {
    url: `postgres://postgres@localhost:${PG_PORT}/postgres?host=/tmp`,
    stop: () => { try { run(`${bin}/pg_ctl`, ['-D', data, 'stop', '-m', 'fast']); } catch { /* already stopped */ } rmSync(data, { recursive: true, force: true }); },
  };
}

// Match PostgREST's JSON: dates as YYYY-MM-DD, numeric and bigint as numbers.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => parseFloat(v));
pg.types.setTypeParser(20, (v) => parseInt(v, 10));

const db = startPostgres();
const pool = new pg.Pool({ host: '/tmp', port: PG_PORT, user: 'postgres', database: 'postgres', max: 8 });
await pool.query(readFileSync(join(ROOT, 'supabase/tests/stub_auth.sql'), 'utf8'));
await pool.query(`
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role service_role nologin bypassrls; grant all on schema public to service_role;`);
for (const f of readdirSync(join(ROOT, 'supabase/migrations')).sort()) {
  if (f.includes('storage')) continue;
  await pool.query(readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8'));
}
await pool.query('grant select, insert, update, delete on all tables in schema public to service_role; grant usage, select on all sequences in schema public to service_role; grant execute on all functions in schema public to service_role;');

/* ---------------- helpers ---------------- */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function makeJwt(sub: string, email: string) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600 })}.test-signature`;
}
function subFrom(req: IncomingMessage): { role: 'anon' | 'authenticated' | 'service'; sub: string | null } {
  const auth = req.headers.authorization ?? '';
  const token = auth.replace(/^Bearer /, '');
  if (token === SERVICE) return { role: 'service', sub: null };
  if (!token || token === ANON) return { role: 'anon', sub: null };
  try {
    const p = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString());
    if (p.exp * 1000 < Date.now()) return { role: 'anon', sub: null };
    return { role: 'authenticated', sub: p.sub };
  } catch { return { role: 'anon', sub: null }; }
}
async function body(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}
function send(res: ServerResponse, status: number, data: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(data === undefined ? '' : JSON.stringify(data));
}
const ident = (s: string) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error(`bad identifier ${s}`), { status: 400 }); return `"${s}"`; };

/** Run SQL as the caller: RLS applies for users; the service key bypasses it like Supabase's service_role. */
async function asCaller(who: ReturnType<typeof subFrom>, fn: (c: pg.PoolClient) => Promise<unknown>) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    if (who.role === 'service') await c.query('set local role service_role');
    else {
      await c.query(`set local role ${who.role}`);
      await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who.sub ?? '']);
    }
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) {
    await c.query('rollback').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

const colTypes = new Map<string, Map<string, string>>();
async function types(table: string) {
  if (!colTypes.has(table)) {
    const r = await pool.query(`select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1`, [table]);
    colTypes.set(table, new Map(r.rows.map((x) => [x.column_name, x.data_type])));
  }
  return colTypes.get(table)!;
}
const encode = (t: Map<string, string>, col: string, v: unknown) =>
  v !== null && typeof v === 'object' && t.get(col) !== 'ARRAY' ? JSON.stringify(v) : v;

/* ---------------- PostgREST subset ---------------- */

function splitTop(s: string): string[] {
  const out: string[] = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

function condition(col: string, expr: string, params: unknown[]): string {
  const neg = expr.startsWith('not.');
  if (neg) expr = expr.slice(4);
  const dot = expr.indexOf('.');
  const op = expr.slice(0, dot), val = expr.slice(dot + 1);
  const c = ident(col);
  let sql: string;
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  switch (op) {
    case 'eq': sql = `${c} = ${p(val)}`; break;
    case 'neq': sql = `${c} <> ${p(val)}`; break;
    case 'gt': sql = `${c} > ${p(val)}`; break;
    case 'gte': sql = `${c} >= ${p(val)}`; break;
    case 'lt': sql = `${c} < ${p(val)}`; break;
    case 'lte': sql = `${c} <= ${p(val)}`; break;
    case 'is': sql = `${c} is ${({ null: 'null', true: 'true', false: 'false' } as Record<string, string>)[val] ?? 'null'}`; break;
    case 'in': sql = `${c}::text = any(${p(val.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')))})`; break;
    default: throw Object.assign(new Error(`unsupported operator ${op}`), { status: 400 });
  }
  return neg ? `not (${sql})` : sql;
}

function where(q: URLSearchParams, params: unknown[]): string {
  const parts: string[] = [];
  for (const [k, v] of q) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    if (k === 'or') {
      parts.push('(' + splitTop(v.replace(/^\(|\)$/g, '')).map((term) => {
        const i = term.indexOf('.');
        return condition(term.slice(0, i), term.slice(i + 1), params);
      }).join(' or ') + ')');
    } else parts.push(condition(k, v, params));
  }
  return parts.length ? ` where ${parts.join(' and ')}` : '';
}

const selectList = (s: string | null) => !s || s === '*' ? '*' : s.split(',').map((c) => ident(c.trim())).join(', ');

async function rest(req: IncomingMessage, res: ServerResponse, url: URL) {
  const who = subFrom(req);
  const name = url.pathname.split('/')[3]!;
  const prefer = String(req.headers.prefer ?? '');
  const single = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
  const q = url.searchParams;

  if (name === 'rpc') {
    const fn = url.pathname.split('/')[4]!;
    const args = JSON.parse((await body(req)).toString() || '{}') as Record<string, unknown>;
    const params: unknown[] = [];
    const named = Object.entries(args).map(([k, v]) => { params.push(v); return `${ident(k)} := $${params.length}`; }).join(', ');
    const r = await asCaller(who, (c) => c.query(`select to_jsonb(${ident(fn)}(${named})) as r`, params)) as pg.QueryResult;
    return send(res, 200, r.rows[0]?.r ?? null);
  }

  const table = ident(name);
  const t = await types(name);
  const params: unknown[] = [];
  const ret = prefer.includes('return=representation') || req.method === 'GET' || req.method === 'HEAD';
  let sql: string;

  if (req.method === 'GET' || req.method === 'HEAD') {
    sql = `select ${selectList(q.get('select'))} from public.${table}${where(q, params)}`;
    const order = q.get('order');
    if (order) {
      sql += ' order by ' + order.split(',').map((o) => {
        const [col, ...mods] = o.split('.');
        return `${ident(col!)} ${mods.includes('desc') ? 'desc' : 'asc'}${mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : ''}`;
      }).join(', ');
    }
    if (q.get('limit')) sql += ` limit ${Number(q.get('limit'))}`;
    if (q.get('offset')) sql += ` offset ${Number(q.get('offset'))}`;
  } else if (req.method === 'POST') {
    const raw = JSON.parse((await body(req)).toString() || '{}');
    const rows: Record<string, unknown>[] = Array.isArray(raw) ? raw : [raw];
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    if (!cols.length) throw Object.assign(new Error('empty insert'), { status: 400 });
    const values = rows.map((r) => '(' + cols.map((c) => {
      if (!(c in r)) return 'default';
      params.push(encode(t, c, r[c])); return `$${params.length}`;
    }).join(', ') + ')').join(', ');
    sql = `insert into public.${table} (${cols.map(ident).join(', ')}) values ${values}`;
    const conflict = q.get('on_conflict');
    if (prefer.includes('resolution=ignore-duplicates')) sql += conflict ? ` on conflict (${conflict.split(',').map(ident).join(', ')}) do nothing` : ' on conflict do nothing';
    else if (prefer.includes('resolution=merge-duplicates') && conflict) {
      sql += ` on conflict (${conflict.split(',').map(ident).join(', ')}) do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(', ')}`;
    }
    sql += ` returning ${selectList(q.get('select'))}`;
  } else if (req.method === 'PATCH') {
    const patch = JSON.parse((await body(req)).toString() || '{}') as Record<string, unknown>;
    const sets = Object.entries(patch).map(([k, v]) => { params.push(encode(t, k, v)); return `${ident(k)} = $${params.length}`; }).join(', ');
    sql = `update public.${table} set ${sets}${where(q, params)} returning ${selectList(q.get('select'))}`;
  } else if (req.method === 'DELETE') {
    sql = `delete from public.${table}${where(q, params)} returning ${selectList(q.get('select'))}`;
  } else return send(res, 405, { message: 'method not allowed' });

  const r = await asCaller(who, (c) => c.query(sql, params)) as pg.QueryResult;
  const headers: Record<string, string> = {};
  if (prefer.includes('count=exact')) headers['content-range'] = `0-${Math.max(0, r.rowCount! - 1)}/${r.rowCount}`;
  if (req.method === 'HEAD') { res.writeHead(200, headers); return res.end(); }
  if (!ret) { res.writeHead(req.method === 'POST' ? 201 : 204, headers); return res.end(); }
  if (single) {
    if (r.rows.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${r.rows.length} rows` });
    return send(res, req.method === 'POST' ? 201 : 200, r.rows[0], headers);
  }
  return send(res, req.method === 'POST' ? 201 : 200, r.rows, headers);
}

function pgError(res: ServerResponse, e: unknown) {
  const err = e as { code?: string; message?: string; detail?: string; hint?: string; status?: number };
  const status = err.status ?? (err.code === '42501' ? 403 : err.code === '23505' ? 409 : err.code?.startsWith('23') || err.code === 'P0001' || err.code === '22P02' ? 400 : 500);
  if (status === 500) console.error('[gateway] error', e);
  send(res, status, { code: err.code ?? 'error', message: err.message ?? 'error', details: err.detail ?? null, hint: err.hint ?? null });
}

/* ---------------- Auth (email code) ---------------- */

async function session(email: string) {
  let u = (await pool.query('select id, email from auth.users where email = $1', [email])).rows[0];
  if (!u) u = (await pool.query('insert into auth.users (id, email) values ($1, $2) returning id, email', [randomUUID(), email])).rows[0];
  const now = Math.floor(Date.now() / 1000);
  const user = { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  return { access_token: makeJwt(u.id, u.email), refresh_token: `r-${u.id}`, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user };
}

async function auth(req: IncomingMessage, res: ServerResponse, url: URL) {
  const path = url.pathname.replace('/auth/v1', '');
  if (path === '/otp' && req.method === 'POST') {
    const { email } = JSON.parse((await body(req)).toString());
    console.log(`[gateway] sign-in code for ${email}: ${CODE}`);
    return send(res, 200, {});
  }
  if (path === '/verify' && req.method === 'POST') {
    const { email, token } = JSON.parse((await body(req)).toString());
    if (token !== CODE) return send(res, 403, { error: 'invalid_grant', error_description: 'Token has expired or is invalid', msg: 'Token has expired or is invalid' });
    return send(res, 200, await session(email));
  }
  if (path === '/token' && url.searchParams.get('grant_type') === 'refresh_token') {
    const { refresh_token } = JSON.parse((await body(req)).toString());
    const u = (await pool.query('select email from auth.users where id = $1', [String(refresh_token).replace(/^r-/, '')])).rows[0];
    return u ? send(res, 200, await session(u.email)) : send(res, 400, { error: 'invalid_grant' });
  }
  if (path === '/user') {
    const who = subFrom(req);
    if (who.role !== 'authenticated') return send(res, 401, { msg: 'invalid JWT' });
    const u = (await pool.query('select id, email from auth.users where id = $1', [who.sub])).rows[0];
    return u ? send(res, 200, { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }) : send(res, 401, { msg: 'user not found' });
  }
  if (path === '/logout') { res.writeHead(204); return res.end(); }
  return send(res, 404, { msg: `auth: ${path} not implemented in test gateway` });
}

/* ---------------- Storage ---------------- */

const STORE = mkdtempSync(join(tmpdir(), 'aos-storage-'));
function storagePath(bucket: string, key: string) {
  const p = resolve(STORE, bucket, key);
  if (!p.startsWith(STORE + '/')) throw Object.assign(new Error('bad path'), { status: 400 });
  return p;
}
const owns = (who: ReturnType<typeof subFrom>, key: string) => who.role === 'service' || (who.sub && key.split('/')[0] === who.sub);

async function storage(req: IncomingMessage, res: ServerResponse, url: URL) {
  const who = subFrom(req);
  const parts = url.pathname.replace('/storage/v1/object/', '').split('/').map(decodeURIComponent);
  if (parts[0] === 'sign') {
    const bucket = parts[1]!, key = parts.slice(2).join('/');
    if (req.method === 'POST') {
      if (!owns(who, key)) return send(res, 403, { message: 'not allowed' });
      return send(res, 200, { signedURL: `/object/sign/${bucket}/${key}?token=${Buffer.from(key).toString('base64url')}` });
    }
    if (Buffer.from(url.searchParams.get('token') ?? '', 'base64url').toString() !== key) return send(res, 403, { message: 'bad token' });
    const file = storagePath(bucket, key);
    if (!existsSync(file)) return send(res, 404, { message: 'not found' });
    res.writeHead(200, { 'content-type': readFileSync(file + '.type', 'utf8') });
    return res.end(readFileSync(file));
  }
  if (req.method === 'DELETE' && parts.length === 1) {
    const { prefixes } = JSON.parse((await body(req)).toString());
    for (const key of prefixes as string[]) if (owns(who, key)) rmSync(storagePath(parts[0]!, key), { force: true });
    return send(res, 200, []);
  }
  const auth = parts[0] === 'authenticated' ? parts.shift() : null; void auth;
  const bucket = parts[0]!, key = parts.slice(1).join('/');
  if (!owns(who, key)) return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
  const file = storagePath(bucket, key);
  if (req.method === 'POST' || req.method === 'PUT') {
    const raw = await body(req);
    let bytes = raw, type = String(req.headers['content-type'] ?? 'application/octet-stream');
    if (type.startsWith('multipart/form-data')) {
      const form = await new Request('http://x', { method: 'POST', headers: { 'content-type': type }, body: new Uint8Array(raw) }).formData();
      const blob = [...form.values()].find((v) => typeof v !== 'string') as Blob;
      bytes = Buffer.from(await blob.arrayBuffer()); type = blob.type || 'application/octet-stream';
    }
    if (bytes.length > 50 * 1024 * 1024) return send(res, 413, { message: 'too large' });
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes); writeFileSync(file + '.type', type);
    return send(res, 200, { Key: `${bucket}/${key}`, Id: randomUUID() });
  }
  if (req.method === 'GET') {
    if (!existsSync(file)) return send(res, 404, { message: 'Object not found' });
    res.writeHead(200, { 'content-type': readFileSync(file + '.type', 'utf8') });
    return res.end(readFileSync(file));
  }
  return send(res, 405, { message: 'method not allowed' });
}

/* ---------------- /api: the real serverless handlers ---------------- */

process.env.SUPABASE_URL = `http://localhost:${PORT}`;
process.env.SUPABASE_ANON_KEY = ANON;
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE;
process.env.CRON_SECRET = 'test-cron-secret';
const apiRoutes: Record<string, string> = {
  '/api/health': 'api/health.ts', '/api/ai/breakdown': 'api/ai/breakdown.ts', '/api/assets/identify': 'api/assets/identify.ts',
  '/api/assets/vin': 'api/assets/vin.ts', '/api/assets/recalls': 'api/assets/recalls.ts', '/api/assets/manual': 'api/assets/manual.ts',
  '/api/assets/troubleshoot': 'api/assets/troubleshoot.ts', '/api/cron/notify': 'api/cron/notify.ts', '/api/cron/recalls': 'api/cron/recalls.ts',
};
async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const file = apiRoutes[url.pathname];
  if (!file) return send(res, 404, { error: 'not_found' });
  const mod = await import(join(ROOT, file)) as Record<string, (r: Request) => Promise<Response>>;
  const handler = mod[req.method ?? 'GET'];
  if (!handler) return send(res, 405, { error: 'method' });
  const raw = req.method === 'GET' || req.method === 'HEAD' ? undefined : await body(req);
  const headers = new Headers(Object.entries(req.headers).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : [])) as [string, string][]);
  const r = await handler(new Request(`http://localhost:${PORT}${url.pathname}${url.search}`, { method: req.method, headers, body: raw ? new Uint8Array(raw) : undefined }));
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}

/* ---------------- static app ---------------- */

const DIST = join(ROOT, 'dist');
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function serveStatic(res: ServerResponse, url: URL) {
  let file = join(DIST, decodeURIComponent(url.pathname));
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}

/* ---------------- server ---------------- */

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS');
  res.setHeader('access-control-expose-headers', 'content-range');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  try {
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url);
    if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url);
    if (url.pathname.startsWith('/storage/v1/object/')) return await storage(req, res, url);
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (url.pathname === '/__test/sql' && req.method === 'POST') {
      const r = await pool.query((await body(req)).toString());
      return send(res, 200, r.rows);
    }
    return serveStatic(res, url);
  } catch (e) {
    return pgError(res, e);
  }
});
server.listen(PORT, () => console.log(`[gateway] ready on http://localhost:${PORT}`));
const shutdown = () => { server.close(); void pool.end().finally(() => { db.stop(); rmSync(STORE, { recursive: true, force: true }); process.exit(0); }); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
