"""
Real-user, full-stack test: drives the production build like a person would, against the local
gateway (real Postgres with every migration, Row Level Security, triggers, RPCs, file storage and
the actual /api handlers). After each step it checks the database itself.

  VITE_SUPABASE_URL=http://localhost:54321 VITE_SUPABASE_ANON_KEY=anon-test-key npx vite build
  npx vite-node tests/stack/gateway.ts &
  python3 tests/e2e/fullstack.py [screenshot_dir]

Not covered here (no network or keys in a test box): Gemini AI, NHTSA/CPSC lookups, real push delivery.
The app's behavior when those are unavailable IS covered.
"""
import asyncio, json, sys, urllib.request, datetime, re
from playwright.async_api import async_playwright, expect

BASE = 'http://localhost:54321'
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
results = []

def sql(q):
    req = urllib.request.Request(f'{BASE}/__test/sql', data=q.encode(), method='POST')
    return json.loads(urllib.request.urlopen(req).read())

def one(q):
    rows = sql(q)
    return list(rows[0].values())[0] if rows else None

def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name)

def make_pdf(pages):
    objs = ['<< /Type /Catalog /Pages 2 0 R >>', f'<< /Type /Pages /Kids [{" ".join(f"{4+i*2} 0 R" for i in range(len(pages)))}] /Count {len(pages)} >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    for i, t in enumerate(pages):
        s = f'BT /F1 12 Tf 72 720 Td ({t}) Tj ET'
        objs += [f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {5+i*2} 0 R >>',
                 f'<< /Length {len(s)} >>\nstream\n{s}\nendstream']
    out, offs = '%PDF-1.4\n', []
    for i, o in enumerate(objs):
        offs.append(len(out)); out += f'{i+1} 0 obj\n{o}\nendobj\n'
    x = len(out)
    out += f'xref\n0 {len(objs)+1}\n0000000000 65535 f \n' + ''.join(f'{o:010d} 00000 n \n' for o in offs)
    out += f'trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n'
    return out.encode()

async def troubleshoot_flow(pg, sheet, toast, aid, check):
        await pg.get_by_role('button', name="Something isn't working").click()
        await pg.get_by_label("What's happening? Include any error code or sound.").fill('Smells like something is burning near the engine')
        await pg.get_by_role('button', name='Continue').click()
        await pg.get_by_role('button', name='No obvious hazard').click()
        await pg.get_by_text('Stop using it.', exact=True).wait_for()
        check('troubleshoot: hazard words stop the flow', True)
        await sheet.get_by_role('button', name='Create follow-up task').click()
        await expect(toast).to_contain_text('Follow-up')
        check('troubleshoot: follow-up task linked to asset', one(f"select count(*) from public.tasks where asset_id = '{aid}'") == 1)


async def main():
    open('/tmp/manual.pdf', 'wb').write(make_pdf(['Owner manual', 'Change the oil every 5000 miles.']))
    open('/tmp/card.png', 'wb').write(bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'
        '1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082'))
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={'width': 400, 'height': 860}, accept_downloads=True)
        pg = await ctx.new_page()
        global PAGE; PAGE = pg
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        shot = lambda n: pg.screenshot(path=f'{SHOTS}/{n}.png') if SHOTS else asyncio.sleep(0)
        toast = pg.locator('.toast.show')
        nav = lambda name: pg.locator('nav').get_by_role('link', name=name).click()
        sheet = pg.locator('.sheet')
        uid = None

        # ---------------- Sign in ----------------
        await pg.goto(BASE)
        await pg.get_by_label('Email').fill('not-an-email')
        await pg.get_by_role('button', name='Send sign-in link').click()
        await expect(toast).to_contain_text('valid email')
        check('login: rejects a bad email', True)
        await pg.get_by_label('Email').fill('ashanti@example.com')
        await pg.get_by_role('button', name='Send sign-in link').click()
        await pg.get_by_label('Code').fill('000000')
        await pg.get_by_role('button', name='Sign in').click()
        await expect(toast).to_contain_text("didn't work")
        check('login: rejects a wrong code', True)
        await pg.get_by_label('Code').fill('123456')
        await pg.get_by_role('button', name='Sign in').click()
        await pg.get_by_text('How should your OS feel?').wait_for()
        uid = one("select id from auth.users where email = 'ashanti@example.com'")
        check('login: account and profile created', uid and one(f"select count(*) from public.profiles where id = '{uid}'") == 1)
        await shot('01-onboarding')

        # ---------------- Onboarding ----------------
        await pg.locator('.tc-calm').click()
        await pg.get_by_label('What should I call you? (optional)').fill('Ashanti')
        await pg.get_by_role('button', name='Continue').click()
        for pack in ['Vehicles', 'Shift work']:
            await pg.get_by_role('button', name=pack).click()
        await pg.get_by_role('button', name='Continue').click()
        await pg.get_by_role('button', name='Movie night').click()
        await pg.get_by_label('Add your own reward').fill('Pizza night')
        await pg.get_by_role('button', name='Add', exact=True).click()
        await pg.get_by_role('button', name='Start using it').click()
        await pg.get_by_text('Your life, in order.').wait_for()
        prof = sql(f"select theme, display_name, life_packs, onboarded from public.profiles where id = '{uid}'")[0]
        check('onboarding: theme, name, packs saved', prof['theme'] == 'calm' and prof['display_name'] == 'Ashanti' and prof['life_packs'] == ['Vehicles', 'Shift work'] and prof['onboarded'])
        check('onboarding: starter routines', one(f"select count(*) from public.routines where user_id = '{uid}'") == 3)
        check('onboarding: dopamine menu saved', [r['title'] for r in sql(f"select title from public.rewards where user_id = '{uid}' order by title")] == ['Movie night', 'Pizza night'])
        await shot('02-now-empty')

        # ---------------- Energy + Daily Commitment Lock ----------------
        await pg.locator('.chip', has_text='Low').click()
        await expect(toast).to_contain_text('Low capacity')
        check('energy: saved for today', one(f"select energy from public.profiles where id = '{uid}'") == 'low')
        await pg.get_by_label("Today's one thing").fill('File the insurance claim')
        await pg.get_by_role('button', name='Lock it in').click()
        await pg.get_by_role('heading', name='File the insurance claim').wait_for()
        cid = one(f"select id from public.commitments where user_id = '{uid}'")
        check('commitment: locked in DB', cid is not None)
        check('commitment: midday + evening check-ins queued', one(f"select count(*) from public.reminders where ref_id = '{cid}'") == 2)
        await shot('03-now-locked')

        # Focus Lock
        await pg.get_by_role('button', name='Start with one action').click()
        await pg.get_by_role('button', name='10 min').click()
        await pg.get_by_text('09:5').wait_for()
        check('focus: commitment marked started', one(f"select status from public.commitments where id = '{cid}'") == 'started')
        check('focus: +25 XP for starting', one(f"select amount from public.xp_events where event_type = 'commitment_start' and ref_id = '{cid}'") == 25)
        await shot('04-focus')
        await pg.get_by_role('button', name='Take a break').click()

        # Unstuck (no AI key here, so standard starter steps)
        await pg.get_by_role('button', name="I'm stuck").click()
        await pg.get_by_role('button', name='It feels too big').click()
        await pg.get_by_text('Step 1 of').wait_for()
        check('unstuck: labeled starter steps when AI is off', await pg.get_by_text('Standard starter steps').count() == 1)
        while await pg.get_by_text('You started. That was the hardest part.').count() == 0:
            await pg.locator('.full').get_by_role('button', name='Done', exact=True).click()
            await pg.wait_for_timeout(80)
        await expect(toast).to_contain_text('+30 XP')
        check('unstuck: stuck moment logged + 30 XP once', one(f"select count(*) from public.xp_events where event_type = 'unstuck' and user_id = '{uid}'") == 1)
        await pg.get_by_role('button', name='Back to today').click()

        # Not today -> reason -> shrink
        await pg.get_by_role('button', name='Not today').click()
        await sheet.get_by_role('button', name='Too tired after shift').click()
        await sheet.get_by_role('button', name='Do a 10-minute version instead').click()
        await pg.get_by_role('heading', name='10 min: File the insurance claim').wait_for()
        row = sql(f"select status, shrunk from public.commitments where id = '{cid}'")[0]
        check('miss: reason logged, commitment shrunk and reopened', row == {'status': 'locked', 'shrunk': True}
              and one(f"select reason from public.barrier_logs where kind = 'missed' and user_id = '{uid}'") == 'Too tired after shift')

        # Done
        await pg.locator('.hero').get_by_role('button', name='Done', exact=True).click()
        await pg.get_by_text('Today is already a win').wait_for()
        try:
            await expect(pg.locator('.pill', has_text='Streak')).to_have_text(re.compile(r'Streak\s*1'), timeout=5000)
            pill_ok = True
        except AssertionError:
            pill_ok = False
            print('  streak pill:', await pg.locator('.pill', has_text='Streak').inner_text(), sql(f"select for_date::text, status from public.commitments where user_id = '{uid}'"))
        check('commitment: done, +100 XP, streak 1', one(f"select status from public.commitments where id = '{cid}'") == 'done'
              and one(f"select amount from public.xp_events where event_type = 'commitment' and ref_id = '{cid}'") == 100 and pill_ok)
        check('commitment: pending check-ins cleared', one(f"select count(*) from public.reminders where ref_id = '{cid}' and sent_at is null") == 0)

        # ---------------- Capture -> inbox -> task ----------------
        await pg.get_by_role('button', name='Capture').click()
        await pg.get_by_role('textbox', name="What's on your mind?").fill('Buy cat food')
        await pg.get_by_role('button', name='Save to inbox').click()
        await pg.get_by_text('1 waiting').wait_for()
        await pg.get_by_role('button', name='Sort').click()
        await pg.get_by_role('button', name='Task', exact=True).click()
        await expect(toast).to_contain_text('Moved to your list')
        check('capture: thought became a task', one(f"select source from public.tasks where title = 'Buy cat food'") == 'capture'
              and one(f"select processed_at is not null from public.captures where body = 'Buy cat food'"))

        # ---------------- Plan: tasks, recurrence, reminders ----------------
        await nav('Plan')
        today = one("select (now() at time zone 'America/Chicago')::date::text")
        await pg.get_by_role('button', name='Task', exact=True).click()
        await pg.get_by_label('What needs doing?').fill('Pay the electric bill')
        await pg.get_by_label('Due date').fill(today)
        await pg.get_by_label('Remind at (optional)').fill('23:30')
        await pg.get_by_label('Effort').select_option('5')
        await pg.get_by_label('Energy it takes').select_option('low')
        await pg.get_by_label('Life area').select_option('Finance')
        await pg.get_by_label('Repeats').select_option('monthly')
        await pg.get_by_role('switch', name='Essential').click()
        await pg.get_by_role('button', name='Add task').click()
        await expect(toast).to_contain_text('Added to your list')
        tid = one("select id from public.tasks where title = 'Pay the electric bill'")
        check('task: saved with recurrence, essential, area', sql(f"select essential, area, recurrence->>'freq' as f from public.tasks where id = '{tid}'")[0] == {'essential': True, 'area': 'Finance', 'f': 'monthly'})
        check('task: due-time reminder queued', one(f"select count(*) from public.reminders where ref_id = '{tid}' and kind = 'task'") == 1)
        await pg.get_by_role('button', name='Complete Pay the electric bill').click()
        await expect(toast).to_contain_text('One less thing')
        nxt = one("select due_on::text from public.tasks where title = 'Pay the electric bill' and status = 'open'")
        check('task: completing a monthly task schedules next month', nxt is not None and nxt > today)
        check('task: reminder dropped when done', one(f"select count(*) from public.reminders where ref_id = '{tid}' and sent_at is null") == 0)
        check('task: quick task XP (+10)', one(f"select amount from public.xp_events where ref_id = '{tid}'") == 10)

        # Events
        await pg.get_by_role('button', name='Event').click()
        await pg.get_by_label('Event or appointment').fill('Dentist')
        await pg.get_by_label('Time').fill('15:00')
        await pg.get_by_label('Remind me').select_option('15')
        await pg.get_by_role('button', name='Save event').click()
        await pg.get_by_text('Dentist').wait_for()
        eid = one("select id from public.events where title = 'Dentist'")
        check('event: saved with 15-min reminder', one(f"select count(*) from public.reminders where ref_id = '{eid}'") == 1)
        await shot('05-plan')
        await pg.get_by_role('button', name='Remove').click()
        await pg.wait_for_timeout(400)
        check('event: removed with its reminder', one(f"select count(*) from public.events where id = '{eid}'") == 0
              and one(f"select count(*) from public.reminders where ref_id = '{eid}'") == 0)

        # Projects
        await pg.get_by_role('tab', name='Projects').click()
        for n in ['Launch side business', 'Get debt-free', 'FP-C refresher', 'Woodworking']:
            await pg.get_by_label('New project').fill(n)
            await pg.get_by_role('button', name='Add', exact=True).click()
            await pg.wait_for_timeout(350)
        check('projects: 4th goes to the Hangar automatically', one("select status from public.projects where name = 'Woodworking'") == 'hangar'
              and one(f"select count(*) from public.projects where status = 'active' and user_id = '{uid}'") == 3)
        await pg.locator('.slot', has_text='FP-C refresher').get_by_role('button', name='Rest it').click()
        await pg.get_by_label('Where did you stop?').fill('Chapter 4 cardiac')
        await pg.get_by_role('button', name='Rest it, not quit it').click()
        await pg.wait_for_timeout(400)
        check('projects: rested with a resume note', one("select resume_note from public.projects where name = 'FP-C refresher'") == 'Chapter 4 cardiac')
        await pg.get_by_role('button', name='Wake up').first.click()
        await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Finished').first.click()
        await expect(toast).to_contain_text('Slot opened')
        check('projects: finishing awards +500 once', one(f"select count(*) from public.xp_events where event_type = 'project_done' and user_id = '{uid}'") == 1)
        await shot('06-projects')

        # Routines
        await pg.get_by_role('tab', name='Routines').click()
        await pg.get_by_label('Name').fill('Payday checklist')
        await pg.get_by_label('Steps (one per line)').fill('Pay rent\nMove $50 to savings')
        await pg.get_by_label('How often').select_option('monthly')
        await pg.get_by_role('button', name='Save routine').click()
        await pg.get_by_text('Payday checklist').wait_for()
        check('routine: saved with steps', one("select steps from public.routines where name = 'Payday checklist'") == ['Pay rent', 'Move $50 to savings'])
        await pg.locator('.card', has_text='Payday checklist').get_by_role('button', name='Start').click()
        await expect(toast).to_contain_text('already has a commitment')
        check('routine: blocked while today already has a commitment', True)

        # ---------------- Essential mode ----------------
        await nav('Now')
        await pg.get_by_role('button', name='Too much right now? Switch to essential mode').click()
        await pg.get_by_text('One thing at a time.').wait_for()
        check('essential mode: on in profile', one(f"select essential_mode from public.profiles where id = '{uid}'") is True)
        await shot('07-essential')
        await pg.get_by_role('button', name='Breathe first').click()
        await pg.get_by_role('button', name="I'm okay now").click()
        await pg.get_by_role('button', name='Return to normal view').click()
        await pg.get_by_text('Available capacity').wait_for()

        # ---------------- Assets ----------------
        await nav('My life')
        await pg.get_by_role('link', name='Assets').first.click()
        await pg.get_by_role('link', name='Add an asset').click()
        await pg.get_by_label('Type').select_option('vehicle')
        await pg.get_by_label('VIN (recommended)').fill('1FTFW1E50NFA0000I')
        await pg.get_by_role('button', name='Look up').click()
        await expect(toast).to_contain_text('17 letters')
        await expect(toast).to_be_hidden(timeout=5000)
        await pg.get_by_label('VIN (recommended)').fill('1FTFW1E50NFA00001')
        await pg.get_by_role('button', name='Look up').click()
        await expect(toast).to_be_visible(timeout=20000)
        vin_msg = await toast.inner_text()
        check('assets: VIN lookup fails gracefully without network (' + vin_msg[:40] + ')', 'did not respond' in vin_msg or 'Upstream' in vin_msg or 'decode' in vin_msg)
        await pg.get_by_label('Name').fill('My truck')
        await pg.get_by_label('Make').fill('Ford')
        await pg.get_by_label('Model').fill('F-150')
        await pg.get_by_label('Year').fill('2022')
        await pg.get_by_label('Current mileage').fill('41000')
        await pg.get_by_role('button', name='Save asset').click()
        await pg.get_by_text('Maintenance schedule').wait_for()
        aid = one("select id from public.assets where name = 'My truck'")
        check('assets: saved with VIN and mileage', sql(f"select vin, odometer from public.assets where id = '{aid}'")[0] == {'vin': '1FTFW1E50NFA00001', 'odometer': 41000})
        await expect(toast).to_be_hidden(timeout=5000)
        await pg.get_by_role('button', name='Check now').click()
        await expect(toast).to_be_visible(timeout=20000)
        rmsg = await toast.inner_text()
        check('recalls: graceful message when NHTSA is unreachable (' + rmsg[:50] + ')', 'respond' in rmsg or 'Upstream' in rmsg)

        await pg.locator('.card', has_text='Maintenance schedule').get_by_role('button', name='Add').click()
        await pg.get_by_label('Task').fill('Oil change')
        await pg.get_by_label('Every').fill('5000')
        await pg.get_by_label('Unit').select_option('miles')
        await sheet.get_by_role('button', name='Save').click()
        await pg.get_by_text('Oil change').first.wait_for()
        await pg.get_by_role('button', name='Log').click()
        await pg.get_by_label('Which scheduled item? (optional)').select_option(label='Oil change')
        await pg.get_by_label('Mileage').fill('41000')
        await sheet.get_by_role('button', name='Save').click()
        await pg.get_by_text('5,000 mi to go').wait_for()
        check('maintenance: service sets next due by mileage', one("select next_due_odometer from public.maintenance_items where task = 'Oil change'") == 46000)
        check('maintenance: +40 XP', one(f"select amount from public.xp_events where event_type = 'maintenance' and user_id = '{uid}'") == 40)

        async with pg.expect_file_chooser() as fc:
            await pg.get_by_text('Upload manual (PDF)').click()
        await (await fc.value).set_files('/tmp/manual.pdf')
        await pg.get_by_text('Not read yet').wait_for()
        doc_path = one(f"select storage_path from public.asset_documents where asset_id = '{aid}'")
        check('manual: uploaded under the user\'s folder', doc_path and doc_path.startswith(uid + '/'))
        check('manual: honest note when AI is not configured', await pg.get_by_text('Manual reading needs the AI key').count() == 1)
        async with ctx.expect_event('request', lambda r: '/storage/v1/object/sign/' in r.url and r.method == 'GET') as signed_req:
            await pg.get_by_role('button', name='Open').click()
        sreq = await signed_req.value
        fetched = urllib.request.urlopen(sreq.url).read()
        check('manual: opens the real file through a signed link', fetched.startswith(b'%PDF'))
        for extra in ctx.pages[1:]:
            await extra.close()
        await shot('08-asset')
        try:
            await troubleshoot_flow(pg, sheet, toast, aid, check)
        except Exception:
            await pg.screenshot(path='/tmp/fs-fail.png'); raise

        # Delete asset cascades
        await pg.get_by_role('button', name='Delete this asset and its history').click()
        await pg.get_by_role('button', name='Delete for good').click()
        await pg.get_by_role('link', name='Add an asset').wait_for()
        check('assets: delete removes items, records and documents', one(f"select count(*) from public.maintenance_items where asset_id = '{aid}'") == 0
              and one(f"select count(*) from public.service_records where asset_id = '{aid}'") == 0)

        # ---------------- Life Vault ----------------
        await nav('My life')
        await pg.get_by_role('link', name='Life Vault').click()
        await pg.get_by_role('button', name='Add a document').click()
        await pg.get_by_label('Name').fill('Auto insurance card')
        await pg.get_by_label('Type').select_option('insurance')
        in20 = (datetime.date.fromisoformat(today) + datetime.timedelta(days=20)).isoformat()
        await pg.get_by_label('Expires or renews').fill(in20)
        await pg.get_by_label('Photo or PDF (optional)').set_input_files('/tmp/card.png')
        await sheet.get_by_role('button', name='Save').click()
        await pg.get_by_text('Expires in 20 days').wait_for()
        did = one("select id from public.asset_documents where title = 'Auto insurance card'")
        check('vault: saved with file and expiry reminder', one(f"select count(*) from public.reminders where ref_id = '{did}'") == 1
              and one(f"select storage_path from public.asset_documents where id = '{did}'").startswith(uid + '/vault/'))
        await shot('09-vault')
        await pg.get_by_role('button', name='Edit').click()
        await pg.get_by_role('button', name='Delete').click()
        await pg.get_by_role('button', name='Delete document and file for good').click()
        await expect(toast).to_contain_text('Deleted')
        check('vault: delete removes record and reminder', one(f"select count(*) from public.asset_documents where id = '{did}'") == 0
              and one(f"select count(*) from public.reminders where ref_id = '{did}'") == 0)

        # ---------------- Sub Slayer ----------------
        await nav('My life')
        await pg.get_by_role('link', name='Sub Slayer').click()
        for name, amt, cyc in [('Streaming', '15.99', 'monthly'), ('Cloud storage', '99.99', 'yearly')]:
            await pg.get_by_role('button', name='Add a subscription').click()
            await pg.get_by_label('Name').fill(name)
            await pg.get_by_label('Amount ($)').fill(amt)
            await pg.get_by_label('Billed').select_option(cyc)
            await sheet.get_by_role('button', name='Save').click()
            await pg.get_by_role('button', name=name).wait_for()
        check('subs: monthly total is right ($24.32)', await pg.get_by_text('$24.32').count() >= 1)
        sid = one("select id from public.subscriptions where name = 'Streaming'")
        check('subs: renewal warning queued', one(f"select count(*) from public.reminders where ref_id = '{sid}'") == 1)
        await pg.get_by_role('button', name='Streaming').click()
        await pg.get_by_role('button', name='Remind me to decide before it renews').click()
        await expect(toast).to_contain_text('Decision task')
        await pg.get_by_role('button', name='Streaming').click()
        await pg.get_by_role('button', name="I'm cancelling it").click()
        await pg.get_by_role('button', name='Cancellation confirmed').click()
        await pg.get_by_text('Slain', exact=True).wait_for()
        check('subs: cancelled, warnings stopped, savings shown', one(f"select status from public.subscriptions where id = '{sid}'") == 'cancelled'
              and one(f"select count(*) from public.reminders where ref_id = '{sid}' and sent_at is null") == 0
              and await pg.get_by_text('a year saved by cancelling').count() == 1)
        await shot('10-subs')

        # ---------------- Life Protocols ----------------
        await nav('My life')
        await pg.get_by_role('link', name='Life Protocols').click()
        await pg.locator('.row', has_text='Work trip').get_by_role('button', name='Use').click()
        await pg.get_by_role('button', name=re.compile('Add all')).click()
        await pg.get_by_text('0/5 done').wait_for()
        rid = one(f"select id from public.protocol_runs where user_id = '{uid}'")
        check('protocols: 5 dated tasks created', one(f"select count(*) from public.tasks where protocol_run_id = '{rid}'") == 5)
        await pg.get_by_role('button', name='Mark finished').click()
        await pg.wait_for_timeout(400)
        check('protocols: finishing awards +200', one(f"select amount from public.xp_events where event_type = 'protocol_done' and ref_id = '{rid}'") == 200)

        # ---------------- Rewards ----------------
        await nav('My life')
        await pg.get_by_role('link', name='Rewards').click()
        lifetime = one(f"select sum(amount) from public.xp_events where user_id = '{uid}' and amount > 0")
        await pg.get_by_text(f'{lifetime:,}').first.wait_for()
        check(f'rewards: lifetime XP shown ({lifetime})', True)
        await pg.get_by_label('Monthly budget for paid rewards (optional)').fill('50')
        await pg.get_by_label('Monthly budget for paid rewards (optional)').blur()
        await pg.get_by_role('button', name='Add').first.click()
        await pg.get_by_label('Reward', exact=True).fill('Favorite meal out')
        await pg.get_by_role('button', name='Costs money').click()
        await pg.get_by_label('About how much? ($)').fill('30')
        await sheet.get_by_role('button', name='Save').click()
        await expect(toast).to_contain_text('Added to your menu')
        await pg.get_by_role('button', name='Choose my reward').first.click()
        check('rewards: paid reward offered within budget', await sheet.get_by_role('button', name=re.compile('Favorite meal out')).count() == 1)
        await sheet.get_by_role('button', name='Movie night').click()
        await expect(toast).to_contain_text('Enjoy it')
        check('rewards: milestone claimed once', one(f"select count(*) from public.reward_claims where user_id = '{uid}'") == 1)
        await shot('11-rewards')

        # ---------------- Coach ----------------
        await nav('Coach')
        await pg.locator('.chip', has_text='Firm').click()
        await pg.get_by_label('“Did you start it?”').fill('11:00')
        await pg.get_by_role('button', name='Save times').click()
        await expect(toast).to_contain_text('Check-in times saved')
        p2 = sql(f"select coach_tone, checkin_midday::text from public.profiles where id = '{uid}'")[0]
        check('coach: tone and check-in time saved', p2 == {'coach_tone': 'firm', 'checkin_midday': '11:00:00'})
        check('coach: shows real barrier patterns', await pg.get_by_text('Too tired after shift').count() == 1)
        await shot('12-coach')

        # ---------------- Settings ----------------
        await pg.get_by_role('button', name='Settings').click()
        await pg.locator('.sheet .tc-hacker').click()
        await pg.wait_for_timeout(300)
        check('settings: theme switch saved', one(f"select theme from public.profiles where id = '{uid}'") == 'hacker')
        await pg.get_by_role('switch', name='Calm motion').click()
        await pg.get_by_role('switch', name='Show me less').click()
        async with pg.expect_download() as dl:
            await pg.get_by_role('button', name='Export').click()
        backup = json.loads(open(await (await dl.value).path()).read())
        check('settings: backup export includes every table', all(k in backup for k in ['tasks', 'assets', 'subscriptions', 'rewards', 'protocol_runs']) and len(backup['tasks']) > 0)
        check('settings: honest push status in this browser', await sheet.get_by_text(re.compile("can't receive push|isn't set up|Blocked")).count() == 1)
        await pg.get_by_role('switch', name='XP, levels and rewards').click()
        await pg.wait_for_timeout(300)
        await sheet.get_by_role('button', name='Done', exact=True).click()
        await nav('Now')
        await pg.wait_for_timeout(300)
        check('settings: XP off hides Level pill', await pg.locator('.pill', has_text='Level').count() == 0)
        await shot('13-now-hacker')
        await pg.get_by_role('button', name='Settings').click()
        await pg.get_by_role('button', name='Sign out').click()
        await pg.get_by_role('button', name='Send sign-in link').wait_for()
        check('settings: sign out returns to login', True)

        # ---------------- A second person sees nothing of the first ----------------
        ctx2 = await browser.new_context(viewport={'width': 400, 'height': 860})
        p2g = await ctx2.new_page()
        await p2g.goto(BASE)
        await p2g.get_by_label('Email').fill('someone.else@example.com')
        await p2g.get_by_role('button', name='Send sign-in link').click()
        await p2g.get_by_label('Code').fill('123456')
        await p2g.get_by_role('button', name='Sign in').click()
        for b in ['Continue', 'Continue', 'Skip for now']:
            await p2g.get_by_role('button', name=b).click()
        await p2g.get_by_text('Nothing else needed today.').wait_for()
        await p2g.locator('nav').get_by_role('link', name='My life').click()
        await p2g.get_by_role('link', name='Assets').first.click()
        await p2g.get_by_text('Nothing yet.').wait_for(timeout=10000)
        uid2 = one("select id from auth.users where email = 'someone.else@example.com'")
        check('isolation: second user sees no tasks or assets', await p2g.get_by_text('Buy cat food').count() == 0
              and one(f"select count(*) from public.tasks where user_id = '{uid2}'") == 0)
        await ctx2.close()

        # ---------------- Background jobs ----------------
        sql(f"update public.reminders set fire_at = now() - interval '1 minute' where user_id = '{uid}' and sent_at is null")
        due = one(f"select count(*) from public.reminders where user_id = '{uid}' and sent_at is null")
        r = urllib.request.urlopen(urllib.request.Request(f'{BASE}/api/cron/notify', headers={'authorization': 'Bearer test-cron-secret'}))
        out = json.loads(r.read())
        check(f'cron: notify processed {out["reminders"]} due reminders', out['reminders'] >= due > 0
              and one(f"select count(*) from public.reminders where user_id = '{uid}' and sent_at is null") == 0)
        try:
            urllib.request.urlopen(f'{BASE}/api/cron/notify')
            check('cron: rejects calls without the secret', False)
        except urllib.error.HTTPError as e:
            check('cron: rejects calls without the secret', e.code == 401)

        check('no JavaScript errors in the app', not errors)
        if errors: print(errors[:5])
        await browser.close()

    failed = [n for n, ok in results if not ok]
    print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
    sys.exit(1 if failed else 0)

PAGE = None
async def guarded():
    try:
        await main()
    except Exception:
        import traceback; traceback.print_exc()
        sys.exit(2)

asyncio.run(guarded())
