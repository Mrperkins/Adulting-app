import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiUnavailable, resetDeps, setDeps, type Deps } from '../api/_lib/core';
import { POST as breakdown } from '../api/ai/breakdown';
import { POST as troubleshoot } from '../api/assets/troubleshoot';
import { POST as manual } from '../api/assets/manual';
import { POST as recalls } from '../api/assets/recalls';
import { POST as identify } from '../api/assets/identify';
import { GET as notify } from '../api/cron/notify';
import { fakeDb, makePdf } from './fakeDb';

const USER = '11111111-1111-1111-1111-111111111111';
const ASSET = '22222222-2222-2222-2222-222222222222';
const DOC = '33333333-3333-3333-3333-333333333333';

const post = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer t' }) =>
  new Request('http://x/api', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

function withUser(db: ReturnType<typeof fakeDb>, extra: Partial<Deps> = {}, svc = db) {
  setDeps({ authUser: async () => ({ userId: USER, db: db.client }), service: () => svc.client, ...extra });
}

afterEach(() => resetDeps());

describe('auth', () => {
  it('rejects requests without a session', async () => {
    const res = await breakdown(post({ task: 'x', barrier: 'start' }, {}));
    expect(res.status).toBe(401);
  });
});

describe('Unstuck breakdown', () => {
  it('returns AI micro-steps and logs the stuck moment', async () => {
    const db = fakeDb({});
    withUser(db, { aiJson: (async () => ({ steps: ['Open laptop', 'Make folder Q1', 'Drag receipts in'] })) as Deps['aiJson'] });
    const res = await breakdown(post({ task: 'Expense report', barrier: 'big' }));
    expect(await res.json()).toMatchObject({ steps: ['Open laptop', 'Make folder Q1', 'Drag receipts in'], source: 'ai', log_id: expect.any(String) });
    expect(db.tables.barrier_logs).toHaveLength(1);
    expect(db.tables.barrier_logs![0]).toMatchObject({ kind: 'stuck', barrier: 'big', task_title: 'Expense report' });
  });
  it('falls back to labeled starter steps when AI is unavailable', async () => {
    withUser(fakeDb({}), { aiJson: (async () => { throw new AiUnavailable('down'); }) as Deps['aiJson'] });
    const body = await (await breakdown(post({ task: 'Taxes', barrier: 'how' }))).json();
    expect(body.source).toBe('starter');
    expect(body.steps[0]).toMatch(/instruction/);
  });
  it('validates input', async () => {
    withUser(fakeDb({}));
    expect((await breakdown(post({ task: '', barrier: 'start' }))).status).toBe(400);
    expect((await breakdown(post({ task: 'x', barrier: 'nope' }))).status).toBe(400);
  });
});

describe('troubleshooting safety and grounding', () => {
  const pages = ['Intro', 'TROUBLESHOOTING\nError E24: Drain is blocked. Clean the filter and check the drain hose for kinks.', 'Warranty'];
  const tables = () => ({
    assets: [{ id: ASSET, name: 'Dishwasher' }],
    asset_documents: [{ id: DOC, asset_id: ASSET, kind: 'manual', title: 'Bosch manual', pages }],
  });

  it('stops on hazard keywords without calling AI', async () => {
    const ai = vi.fn();
    withUser(fakeDb(tables()), { aiJson: ai as unknown as Deps['aiJson'] });
    const body = await (await troubleshoot(post({ asset_id: ASSET, description: 'smells like burning plastic', safety: 'no' }))).json();
    expect(body.mode).toBe('stop');
    expect(ai).not.toHaveBeenCalled();
  });
  it('stops when the user is unsure about safety', async () => {
    withUser(fakeDb(tables()));
    const body = await (await troubleshoot(post({ asset_id: ASSET, description: 'Error E24', safety: 'yes' }))).json();
    expect(body.mode).toBe('stop');
  });
  it('refuses to guess without a manual', async () => {
    withUser(fakeDb({ assets: [{ id: ASSET, name: 'Dishwasher' }], asset_documents: [] }));
    const body = await (await troubleshoot(post({ asset_id: ASSET, description: 'Error E24 not draining', safety: 'no' }))).json();
    expect(body.mode).toBe('no_source');
  });
  it('keeps only steps whose quotes are on the cited page', async () => {
    withUser(fakeDb(tables()), {
      aiJson: (async () => ({
        covered: true,
        steps: [
          { text: 'Clean the filter', page: 2, quote: 'Clean the filter and check the drain hose for kinks.' },
          { text: 'Replace the pump', page: 2, quote: 'Replace the drain pump assembly.' },
          { text: 'Check for gas leak near the motor', page: 2, quote: 'Error E24: Drain is blocked.' },
        ],
      })) as Deps['aiJson'],
    });
    const body = await (await troubleshoot(post({ asset_id: ASSET, description: 'Error E24 not draining', safety: 'no' }))).json();
    expect(body.mode).toBe('grounded');
    expect(body.steps).toEqual([{ text: 'Clean the filter', page: 2, quote: 'Clean the filter and check the drain hose for kinks.' }]);
  });
});

describe('manual reading', () => {
  it('extracts PDF text and stores only cited proposals', async () => {
    const pdf = makePdf([
      'Bosch Dishwasher Owner Manual\nModel SHX878WD5N\nRead all safety instructions before use and keep this manual.',
      'CARE AND MAINTENANCE\nClean the filter once a month to keep washing results good.\nDescale the appliance every 6 months in hard water areas.',
    ]);
    const db = fakeDb({ asset_documents: [{ id: DOC, asset_id: ASSET, storage_path: `${USER}/m.pdf`, kind: 'manual' }], maintenance_items: [] },
      { [`${USER}/m.pdf`]: pdf });
    withUser(db, {
      aiJson: (async () => ({
        items: [
          { task: 'Clean the filter', interval_value: 1, interval_unit: 'months', page: 2, quote: 'Clean the filter once a month' },
          { task: 'Replace door seal', interval_value: 2, interval_unit: 'years', page: 2, quote: 'Replace the door seal every 2 years' },
        ],
      })) as Deps['aiJson'],
    });
    const body = await (await manual(post({ document_id: DOC }))).json();
    expect(body).toMatchObject({ proposed: 1, dropped: 1, pages: 2 });
    expect(db.tables.maintenance_items).toHaveLength(1);
    expect(db.tables.maintenance_items![0]).toMatchObject({ source: 'manual', status: 'proposed', source_page: 2, interval_unit: 'months' });
    expect((db.tables.asset_documents![0]!.pages as string[])[1]).toContain('Clean the filter once a month');
  });
});

describe('recalls', () => {
  it('asks for missing vehicle details instead of guessing', async () => {
    const db = fakeDb({ assets: [{ id: ASSET, user_id: USER, category: 'vehicle', manufacturer: 'Ford', model: 'F-150', model_year: null }] });
    withUser(db);
    const body = await (await recalls(post({ asset_id: ASSET }))).json();
    expect(body.checked).toBe(false);
  });
  it('stores NHTSA recalls through the service client', async () => {
    const db = fakeDb({ assets: [{ id: ASSET, user_id: USER, category: 'vehicle', manufacturer: 'Ford', model: 'F-150', model_year: 2022 }], recalls: [] });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ Count: 1, results: [{ NHTSACampaignNumber: '22V100000', Component: 'BRAKES', Summary: 's', ReportReceivedDate: '01/03/2022' }] })));
    withUser(db, { fetch: fetchMock as unknown as typeof fetch });
    const body = await (await recalls(post({ asset_id: ASSET }))).json();
    expect(body).toMatchObject({ checked: true, source: 'NHTSA', found: 1 });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('api.nhtsa.gov/recalls/recallsByVehicle?make=Ford&model=F-150&modelYear=2022');
    expect(db.tables.recalls![0]).toMatchObject({ external_id: '22V100000', user_id: USER, asset_id: ASSET, recall_date: '2022-03-01' });
  });
  it('404s for assets the user does not own', async () => {
    withUser(fakeDb({ assets: [] }));
    expect((await recalls(post({ asset_id: ASSET }))).status).toBe(404);
  });
});

describe('label identification', () => {
  it('rejects unsupported images and cleans AI output', async () => {
    withUser(fakeDb({}), {
      aiJson: (async () => ({ manufacturer: ' Bosch ', model: 'SHX878WD5N', serial: null, vin: 'not-a-vin', category: 'appliance', confidence: 'high', visible_text: 'BOSCH SHX878WD5N' })) as Deps['aiJson'],
    });
    expect((await identify(post({ image: 'x'.repeat(200), mime: 'image/gif' }))).status).toBe(400);
    const body = await (await identify(post({ image: 'x'.repeat(200), mime: 'image/jpeg' }))).json();
    expect(body).toMatchObject({ manufacturer: 'Bosch', model: 'SHX878WD5N', vin: null, confidence: 'high' });
  });
});

describe('notification cron', () => {
  const req = (secret?: string) => new Request('http://x/api/cron/notify', { headers: secret ? { authorization: `Bearer ${secret}` } : {} });

  it('requires the cron secret', async () => {
    setDeps({ env: (n) => (n === 'CRON_SECRET' ? 's3cret' : undefined) });
    expect((await notify(req())).status).toBe(401);
    expect((await notify(req('wrong'))).status).toBe(401);
  });
  it('sends due reminders, prunes dead subscriptions and skips stale ones', async () => {
    const now = Date.now();
    const db = fakeDb({
      reminders: [
        { id: 'r1', user_id: USER, kind: 'task', title: 'Pay bill', body: 'Due now', url: '/', fire_at: new Date(now - 60_000).toISOString(), sent_at: null },
        { id: 'r2', user_id: USER, kind: 'task', title: 'Old', body: '', url: '/', fire_at: new Date(now - 10 * 3600_000).toISOString(), sent_at: null },
        { id: 'r3', user_id: USER, kind: 'task', title: 'Future', body: '', url: '/', fire_at: new Date(now + 3600_000).toISOString(), sent_at: null },
      ],
      push_subscriptions: [
        { id: 's1', user_id: USER, endpoint: 'https://push/1', p256dh: 'k', auth: 'a' },
        { id: 's2', user_id: USER, endpoint: 'https://push/2', p256dh: 'k', auth: 'a' },
      ],
    });
    const sendPush = vi.fn(async (sub: { endpoint: string }) => {
      if (sub.endpoint.endsWith('/2')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    });
    setDeps({ service: () => db.client, env: (n) => (n === 'CRON_SECRET' ? 's3cret' : undefined), sendPush: sendPush as unknown as Deps['sendPush'] });
    const body = await (await notify(req('s3cret'))).json();
    expect(body).toEqual({ reminders: 2, delivered: 1, removed_subscriptions: 1 });
    expect(sendPush).toHaveBeenCalledTimes(2);
    const byId = Object.fromEntries(db.tables.reminders!.map((r) => [r.id, r]));
    expect(byId.r1!.sent_at).toBeTruthy();
    expect(byId.r1!.delivered).toBe(1);
    expect(byId.r2!.delivered).toBe(0);
    expect(byId.r3!.sent_at).toBeNull();
    expect(db.tables.push_subscriptions!.map((s) => s.id)).toEqual(['s1']);
    expect(db.log.some((l) => l.op === 'rpc' && l.table === 'roll_subscription_renewals')).toBe(true);
  });
});
