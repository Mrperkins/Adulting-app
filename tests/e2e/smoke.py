"""
UI smoke test: drives the production build in a phone-sized browser against an in-memory
stand-in for Supabase (REST + auth) and the /api functions. Verifies that every screen renders
and the core flows call the backend correctly. Database rules are covered by supabase/tests,
server logic by vitest.

Run:  VITE_SUPABASE_URL=http://mock.supabase.test VITE_SUPABASE_ANON_KEY=anon npm run build
      npx vite preview --port 4173 &
      python3 tests/e2e/smoke.py [screenshot_dir]
"""
import asyncio, json, sys, time, uuid
from urllib.parse import urlparse, parse_qs, unquote
from playwright.async_api import async_playwright

BASE = 'http://localhost:4173'
USER = '00000000-0000-0000-0000-0000000000aa'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
now_iso = lambda: time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())

db = {
    'profiles': [{'id': USER, 'display_name': None, 'theme': 'premium', 'timezone': 'America/Chicago', 'energy': 'ok', 'energy_on': None,
                  'coach_tone': 'direct', 'gamification': True, 'calm_motion': False, 'show_less': False, 'essential_mode': False,
                  'life_packs': [], 'checkin_midday': '12:30:00', 'checkin_evening': '20:00:00', 'onboarded': False}],
    'tasks': [], 'commitments': [], 'projects': [], 'routines': [], 'events': [], 'captures': [], 'xp_events': [],
    'barrier_logs': [], 'assets': [], 'maintenance_items': [], 'service_records': [], 'recalls': [], 'asset_documents': [],
    'push_subscriptions': [], 'rewards': [], 'reward_claims': [], 'subscriptions': [], 'protocol_runs': [],
}
calls = []

def match(row, params):
    for k, vals in params.items():
        if k in ('select', 'order', 'limit', 'offset', 'on_conflict', 'columns'):
            continue
        for v in vals:
            op, _, val = v.partition('.')
            cell = row.get(k)
            sval = None if val == 'null' else val
            if op == 'eq' and str(cell).lower() != str(val).lower() and not (isinstance(cell, bool) and str(cell).lower() == val): return False
            if op == 'neq' and str(cell) == val: return False
            if op == 'is' and cell is not None and sval is None: return False
            if op == 'lte' and (cell is None or str(cell) > val): return False
            if op == 'gte' and (cell is None or str(cell) < val): return False
            if op == 'lt' and (cell is None or str(cell) >= val): return False
    return True

def rpc(fn, body):
    if fn == 'lifetime_xp':
        return sum(e['amount'] for e in db['xp_events'])
    if fn == 'commitment_streak':
        return len([c for c in db['commitments'] if c['status'] == 'done'])
    if fn == 'complete_task':
        t = next(t for t in db['tasks'] if t['id'] == body['p_id'])
        t['status'] = 'done'; t['completed_at'] = now_iso()
        db['xp_events'].append({'amount': 25}); return t
    if fn == 'complete_commitment':
        c = next(c for c in db['commitments'] if c['id'] == body['p_id'])
        c['status'] = 'done'; db['xp_events'].append({'amount': 100}); return c
    if fn == 'miss_commitment':
        c = next(c for c in db['commitments'] if c['id'] == body['p_id'])
        c['status'] = 'missed'
        db['barrier_logs'].append({'id': str(uuid.uuid4()), 'occurred_at': now_iso(), 'kind': 'missed', 'barrier': None, 'reason': body['p_reason'], 'task_title': c['title']})
        return c
    raise Exception('unknown rpc ' + fn)

DEFAULTS = {
    'tasks': {'status': 'open', 'energy': 'ok', 'priority': 'normal', 'essential': False, 'notes': None, 'area': None, 'effort_minutes': None,
              'due_on': None, 'due_at': None, 'recurrence': None, 'completed_at': None, 'project_id': None, 'asset_id': None, 'source': 'manual'},
    'commitments': {'status': 'locked', 'shrunk': False, 'routine_id': None, 'task_id': None, 'started_at': None, 'completed_at': None},
    'projects': {'status': 'active', 'progress': 0, 'resume_note': None, 'purpose': None},
    'routines': {'streak': 0, 'last_done_on': None, 'cadence': 'weekly', 'steps': []},
    'assets': {'manufacturer': None, 'model': None, 'serial': None, 'model_year': None, 'vin': None, 'location': None, 'purchased_on': None,
               'odometer': None, 'odometer_on': None, 'identified_by': 'user', 'notes': None, 'recalls_checked_at': None},
    'maintenance_items': {'status': 'proposed', 'document_id': None, 'source_page': None, 'source_quote': None, 'last_done_on': None,
                          'last_done_odometer': None, 'next_due_on': None, 'next_due_odometer': None},
}

async def handle(route):
    req = route.request
    u = urlparse(req.url)
    path, params = u.path, parse_qs(u.query)
    body = json.loads(req.post_data) if req.post_data else None
    calls.append((req.method, path, body))
    single = 'vnd.pgrst.object' in (req.headers.get('accept') or '')
    if path == '/auth/v1/user':
        return await route.fulfill(json={'id': USER, 'email': 'me@example.com', 'aud': 'authenticated', 'role': 'authenticated'})
    if path.startswith('/rest/v1/rpc/'):
        return await route.fulfill(json=rpc(path.rsplit('/', 1)[1], body or {}))
    if path.startswith('/rest/v1/'):
        table = unquote(path.split('/')[3])
        rows = db.setdefault(table, [])
        if req.method == 'GET' or req.method == 'HEAD':
            hit = [r for r in rows if match(r, params)]
            if 'count=exact' in (req.headers.get('prefer') or ''):
                return await route.fulfill(status=200, headers={'content-range': f'0-0/{len(hit)}'}, body='')
            if single:
                return await route.fulfill(json=hit[0] if hit else None, status=200 if hit else 406)
            return await route.fulfill(json=hit)
        if req.method == 'POST':
            items = body if isinstance(body, list) else [body]
            if table == 'projects':
                for it in items:
                    if it.get('status', 'active') == 'active' and len([p for p in rows if p['status'] == 'active']) >= 3:
                        return await route.fulfill(status=400, json={'message': 'PROJECT_SLOTS_FULL', 'code': 'P0001'})
            made = []
            for it in items:
                r = {'id': str(uuid.uuid4()), 'created_at': now_iso(), 'updated_at': now_iso(), **DEFAULTS.get(table, {}), **it}
                rows.append(r); made.append(r)
            return await route.fulfill(status=201, json=made[0] if single else made)
        if req.method == 'PATCH':
            hit = [r for r in rows if match(r, params)]
            if table == 'projects' and body.get('status') == 'active' and len([p for p in rows if p['status'] == 'active']) >= 3:
                return await route.fulfill(status=400, json={'message': 'PROJECT_SLOTS_FULL', 'code': 'P0001'})
            for r in hit: r.update(body)
            return await route.fulfill(json=hit[0] if single else hit)
        if req.method == 'DELETE':
            db[table] = [r for r in rows if not match(r, params)]
            return await route.fulfill(status=204, body='')
    return await route.fulfill(status=404, json={'message': 'mock: unhandled ' + path})

async def api(route):
    req = route.request
    path = urlparse(req.url).path
    body = json.loads(req.post_data) if req.post_data else None
    calls.append((req.method, path, body))
    if path == '/api/health':
        return await route.fulfill(json={'ok': True, 'ai': True, 'push': False})
    if path == '/api/ai/breakdown':
        return await route.fulfill(json={'steps': ['Open your laptop', 'Make a folder called Taxes', 'Drag in your W-2'], 'source': 'ai'})
    if path == '/api/assets/recalls':
        return await route.fulfill(json={'checked': False, 'reason': 'Add make, model and year (or a VIN) to check NHTSA recalls.'})
    return await route.fulfill(status=404, json={'error': 'not_found', 'message': 'mock'})

async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 400, 'height': 860})
        session = {'access_token': 'tok', 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 3600,
                   'expires_at': int(time.time()) + 3600, 'user': {'id': USER, 'email': 'me@example.com', 'aud': 'authenticated'}}
        await ctx.add_init_script(f"localStorage.setItem('sb-mock-auth-token', JSON.stringify({json.dumps(session)}))")
        await ctx.route('http://mock.supabase.test/**', handle)
        await ctx.route(f'{BASE}/api/**', api)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append(m.text))
        shot = lambda n: pg.screenshot(path=f'{SHOTS}/{n}.png') if SHOTS else asyncio.sleep(0)

        await pg.goto(BASE)
        await pg.get_by_text('How should your OS feel?').wait_for()
        await shot('01-onboarding')
        await pg.get_by_role('button', name='Continue').click()
        await pg.get_by_role('button', name='Shift work').click()
        await pg.get_by_role('button', name='Continue').click()
        await pg.get_by_role('button', name='Movie night').click()
        await pg.get_by_role('button', name='Start using it').click()
        await pg.get_by_text('Today\'s one thing').wait_for()
        assert db['profiles'][0]['onboarded'] and 'Shift work' in db['profiles'][0]['life_packs'], 'onboarding saved'
        assert len(db['routines']) == 3, 'starter routines created'
        assert [r['title'] for r in db['rewards']] == ['Movie night'], 'dopamine menu saved'

        # Capture a thought, then a task via Plan
        await pg.get_by_role('button', name='Capture').click()
        await pg.get_by_role('textbox', name='What\'s on your mind?').fill('Buy cat food')
        await pg.get_by_role('button', name='Save to inbox').click()
        await pg.get_by_text('1 waiting').wait_for()
        await pg.get_by_role('button', name='Sort').click()
        await pg.get_by_role('button', name='Task', exact=True).click()
        await pg.get_by_text('Buy cat food').first.wait_for()
        assert any(t['title'] == 'Buy cat food' for t in db['tasks']), 'capture became a task'

        # Energy + lock commitment + stuck -> AI steps
        await pg.locator('.chip', has_text='Okay').click()
        await pg.get_by_label('Today\'s one thing').fill('File my taxes')
        await pg.get_by_role('button', name='Lock it in').click()
        await pg.get_by_role('heading', name='File my taxes').wait_for()
        await shot('02-now-locked')
        await pg.get_by_role('button', name='I\'m stuck').click()
        await pg.get_by_role('button', name='It feels too big').click()
        await pg.get_by_text('Open your laptop').wait_for()
        await pg.get_by_role('button', name='Exit').click()

        # Complete a task, then the commitment
        await pg.get_by_role('button', name='Complete Buy cat food').click()
        await pg.wait_for_timeout(300)
        assert any(t['title'] == 'Buy cat food' and t['status'] == 'done' for t in db['tasks']), 'task completed via RPC'
        await pg.get_by_role('button', name='Done', exact=True).click()
        await pg.get_by_text('Today is already a win').wait_for()
        await shot('03-now-done')

        # Plan: event + projects slot limit + routines
        await pg.get_by_role('link', name='Plan').click()
        await pg.get_by_role('button', name='Event').click()
        await pg.get_by_label('Event or appointment').fill('Dentist')
        await pg.get_by_role('button', name='Save event').click()
        await pg.wait_for_timeout(300)
        assert db['events'] and db['events'][0]['remind_minutes_before'] == 30, 'event saved with reminder'
        await pg.get_by_role('tab', name='Projects').click()
        for n in ['Side business', 'Debt-free', 'Spanish', 'Woodworking']:
            await pg.get_by_label('New project').fill(n)
            await pg.get_by_role('button', name='Add', exact=True).click()
            await pg.wait_for_timeout(250)
        assert [p['status'] for p in db['projects']] == ['active', 'active', 'active', 'hangar'], 'fourth project parked automatically'
        await shot('04-projects')
        await pg.get_by_role('tab', name='Routines').click()
        await pg.get_by_text('Sunday reset').wait_for()

        # Assets: add, review a cited manual proposal
        await pg.get_by_role('link', name='My life').click()
        await pg.get_by_text('Life balance · last 30 days').wait_for()
        await pg.wait_for_timeout(500)
        await shot('05-life')
        await pg.get_by_role('link', name='Assets').first.click()
        await pg.get_by_role('link', name='Add an asset').click()
        await pg.get_by_label('Name').fill('Dishwasher')
        await pg.get_by_label('Manufacturer').fill('Bosch')
        await pg.get_by_label('Model').fill('SHX878WD5N')
        await pg.get_by_role('button', name='Save asset').click()
        await pg.get_by_text('Maintenance schedule').wait_for()
        aid = db['assets'][0]['id']
        db['maintenance_items'].append({'id': str(uuid.uuid4()), 'asset_id': aid, 'task': 'Clean the filter', 'interval_value': 1, 'interval_unit': 'months',
            'source': 'manual', 'document_id': None, 'source_page': 2, 'source_quote': 'Clean the filter once a month', 'status': 'proposed',
            'last_done_on': None, 'last_done_odometer': None, 'next_due_on': None, 'next_due_odometer': None, 'created_at': now_iso()})
        await pg.reload()
        await pg.get_by_text('Clean the filter once a month').wait_for()
        await pg.wait_for_timeout(500)
        await shot('06-asset-proposal')
        await pg.get_by_role('button', name='Add to schedule').click()
        await pg.wait_for_timeout(300)
        assert db['maintenance_items'][0]['status'] == 'active', 'proposal confirmed'
        await pg.get_by_role('button', name='Check now').click()
        await pg.get_by_text('Add make, model and year').wait_for()
        await pg.get_by_role('button', name='Something isn\'t working').click()
        await pg.get_by_label('What\'s happening? Include any error code or sound.').fill('It smells like burning')
        await pg.get_by_role('button', name='Continue').click()
        await pg.get_by_role('button', name='No obvious hazard').click()
        await pg.get_by_text('Stop using it.', exact=True).wait_for()
        assert not any(c[1] == '/api/assets/troubleshoot' for c in calls), 'hazard stopped locally before any AI call'
        await pg.keyboard.press('Escape')

        # Coach + settings theme switching
        await pg.get_by_role('link', name='Coach').click()
        await pg.get_by_text('What usually gets in the way').wait_for()
        await pg.locator('.chip', has_text='Firm').click()
        await pg.wait_for_timeout(200)
        assert db['profiles'][0]['coach_tone'] == 'firm'
        await shot('07-coach')
        for theme in ['hacker', 'calm']:
            await pg.get_by_role('button', name='Settings').click()
            await pg.locator(f'.tc-{theme}').click()
            await pg.get_by_role('button', name='Done', exact=True).click()
            await pg.get_by_role('link', name='Now').click()
            await pg.wait_for_timeout(300)
            await shot(f'08-now-{theme}')
        assert db['profiles'][0]['theme'] == 'calm'
        await b.close()
    real_errors = [e for e in errors if 'mock' not in e]
    assert not real_errors, real_errors
    print(f'UI smoke passed ({len(calls)} backend calls)')

asyncio.run(main())
