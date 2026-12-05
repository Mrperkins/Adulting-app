"""Clicks through Vault, Sub Slayer and Protocols in the demo build. Run: npm run build:demo && python3 tests/e2e/demo_admin.py"""
import asyncio, pathlib
DEMO = pathlib.Path(__file__).resolve().parents[2].joinpath('dist-demo/adulting-os-demo.html').as_uri()
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':400,'height':860})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
        await pg.goto(DEMO)
        await pg.get_by_role('button',name='Continue').click(); await pg.get_by_role('button',name='Continue').click()
        await pg.get_by_role('button',name='Movie night').click(); await pg.get_by_role('button',name='Start using it').click()
        await pg.get_by_text("Today's one thing").wait_for()
        await pg.get_by_role('button',name='heads-up').click(); await pg.get_by_text('renews').first.wait_for(); await pg.wait_for_timeout(400)
        await pg.screenshot(path='/tmp/demo-a0.png'); await pg.keyboard.press('Escape')
        await pg.locator('nav').get_by_role('link',name='My life').click(); await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/demo-a1.png')
        # Vault
        await pg.get_by_role('link',name='Life Vault').click()
        await pg.get_by_role('button',name='Add a document').click()
        await pg.get_by_label('Name').fill('Passport'); await pg.get_by_label('Expires or renews').fill('2031-05-01')
        await pg.get_by_role('button',name='Save',exact=True).click(); await pg.get_by_text('Passport').wait_for()
        await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/demo-a2.png')
        # Subs
        await pg.locator('nav').get_by_role('link',name='My life').click(); await pg.get_by_role('link',name='Sub Slayer').click()
        await pg.get_by_role('button',name='Add a subscription').click()
        await pg.get_by_label('Name').fill('Gym'); await pg.get_by_label('Amount ($)').fill('30')
        await pg.get_by_role('button',name='Save',exact=True).click(); await pg.get_by_text('Gym').wait_for()
        await pg.get_by_role('button',name='Streaming').click(); await pg.get_by_role('button',name="I'm cancelling it").click()
        await pg.get_by_role('button',name='Cancellation confirmed').click(); await pg.get_by_text('Slain',exact=True).wait_for()
        await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/demo-a3.png')
        # Protocols
        await pg.locator('nav').get_by_role('link',name='My life').click(); await pg.get_by_role('link',name='Life Protocols').click()
        await pg.get_by_role('button',name='Use').first.click(); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/demo-a4.png')
        await pg.get_by_role('button',name='Add all').click(); await pg.get_by_text('In progress').wait_for()
        await pg.get_by_text('0/10 done').wait_for(); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/demo-a5.png')
        await pg.get_by_role('button',name='Cancel plan').click(); await pg.wait_for_timeout(400)
        assert await pg.get_by_text('In progress').count()==0
        # Growth Engine: finish the commitment, claim the 100 XP milestone with a free reward
        await pg.locator('nav').get_by_role('link',name='Now').click()
        await pg.get_by_label("Today's one thing").fill('Call the insurer'); await pg.get_by_role('button',name='Lock it in').click()
        await pg.get_by_role('button',name="I'm stuck").click(); await pg.get_by_role('button',name='It feels too big').click()
        await pg.get_by_text('Step 1 of').wait_for()
        while await pg.get_by_text('You started. That was the hardest part.').count() == 0:
            await pg.locator('.full').get_by_role('button',name='Done',exact=True).click(); await pg.wait_for_timeout(100)
        await pg.get_by_text('+30 XP for getting unstuck').wait_for()
        await pg.get_by_role('button',name='Back to today').click()
        await pg.get_by_role('button',name='Done',exact=True).click(); await pg.get_by_text('Today is already a win').wait_for()
        await pg.locator('nav').get_by_role('link',name='My life').click(); await pg.get_by_role('link',name='Rewards').click()
        await pg.get_by_text('Milestone reached').first.wait_for(); await pg.wait_for_timeout(400); await pg.screenshot(path='/tmp/demo-a6.png')
        await pg.get_by_role('button',name='Choose my reward').first.click()
        await pg.get_by_role('button',name='Movie night').click(); await pg.get_by_text("Rewards you've claimed").wait_for()
        await pg.get_by_role('button',name='How you earn XP').click(); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/demo-a7.png')
        print('errors',errs); await b.close()
asyncio.run(main())
