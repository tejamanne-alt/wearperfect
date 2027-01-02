"""Browser walk-through of every screen: python3 tests/ui.py (needs Playwright, Chrome and three@0.128.0, e.g. npm i three@0.128.0).
The parts do not depend on each other. Name some to run only those, for example: python3 tests/ui.py web 390"""
import asyncio, json, pathlib, re, struct, sys, zlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from shots import async_playwright, open_page, ARGS, CHROME, OUT
fails = []
def check(name, ok, extra=''):
    print(('ok   ' if ok else 'FAIL ') + name + (f'  [{extra}]' if extra else ''))
    if not ok: fails.append(name)

async def walk(b):
    errors = []
    pg = await open_page(b, 1440, 1000, errors)
    T = lambda s: pg.inner_text(s)
    async def wait(ms=500): await pg.wait_for_timeout(ms)
    async def click(s, ms=600): await pg.click(s); await wait(ms)
    count = lambda s: pg.locator(s).count()
    picture = "document.querySelector('#view').toDataURL()"
    async def worn(): return await pg.eval_on_selector_all('#wearing [data-worn]', 'x => x.map(e => e.dataset.worn)')
    async def sizes(): return await pg.eval_on_selector_all('#wearing [data-chosen]', 'x => x.map(e => e.dataset.chosen + (e.classList.contains("best") ? "*" : ""))')

    # first look
    check('opens on the Body tab', await pg.get_attribute('[data-step="1"]', 'aria-pressed') == 'true')
    check('starts dressed, and the list says so', await worn() == ['tee', 'jeans', 'shoes'] and await T('.count') == '3', str(await worn()))
    check('two tabs, pinned at the top of the left column', await pg.eval_on_selector_all('#tabbar .tabs button', 'x => x.map(e => e.textContent)') == ['Body', 'Clothes'])
    check('fit tools sit in the middle', await count('#middle #fitViews [data-fit]') == 3 and await count('#fitmore .seg [data-v]') == 3 and await count('#fitmore #compareBtn') == 1 and await count('#answerbar #verdict') == 1)
    check('no best-size button when sizes are best', not await pg.locator('#bestSize').is_visible())
    check('answer is in plain words', await T('#verdict b') == 'Jeans: a bit tight', await T('#verdict b'))
    check('the answer says what to do about it', await T('#verdict small') == 'L is your best size.', await T('#verdict small'))
    check('no template codes on screen', 'HUM_' not in await T('body'))
    check('phone save button hidden on a computer', not await pg.locator('#quickSave').is_visible())
    # step 1: bodies
    check('six body pictures', await count('.cards.bodies .pickcard img') == 6)
    await click('.pickcard[data-code=HUM_M_04]', 1200)
    check('tapping a picture picks that body', await pg.get_attribute('.pickcard[data-code=HUM_M_04]', 'aria-pressed') == 'true')
    check('sizes follow the body', all(s.endswith('*') for s in await sizes()), str(await sizes()))
    await click('.seg [data-v=female]', 1500)
    check('woman keeps the outfit', await worn() == ['tee', 'jeans', 'shoes'] and 'Curvy' in await T('#panel'))
    await click('.seg [data-v=male]', 1500)
    # step 1: own size, in feet and inches
    await click('#own summary')
    dressed = await pg.evaluate(picture)
    await pg.fill('#g-ft', '6'); await pg.fill('#g-in', '0'); await pg.fill('#g-chest', '42'); await pg.fill('#g-waist', '36'); await pg.fill('#g-hip', '41')
    await pg.focus('#g-waist'); await wait(900)
    await pg.screenshot(path=str(OUT / 'measure.png'))
    check('size box shows where to measure', await T('#markers') == 'Measure here: waist' and not await pg.locator('#verdict').is_visible(), await T('#markers'))
    check('clothes come off while measuring', await pg.evaluate(picture) != dressed)
    await click('#ownForm button[type=submit]', 1200)
    check('own size is used', await pg.locator('#mine').is_visible() and await count('.cards.bodies [aria-pressed=true]') == 0 and await count('#markers .dot') == 0)
    await click('#ownForm .seg [data-v=cm]')
    check('same size in centimetres', await pg.input_value('#g-height') == '183' and await pg.input_value('#g-waist') == '91.5', await pg.input_value('#g-height') + ' ' + await pg.input_value('#g-waist'))
    await pg.fill('#g-waist', '900'); await click('#ownForm button[type=submit]')
    check('a wrong number is questioned', 'check your waist' in await T('#toast'), await T('#toast'))
    await pg.fill('#g-waist', '91.5'); await click('#ownForm .seg [data-v=in]')
    check('inches again', await pg.input_value('#g-ft') == '6' and await pg.input_value('#g-waist') == '36')
    # step 1: height and weight are enough, and what is guessed is called a guess
    for k in ['chest', 'waist', 'hip']: await pg.fill('#g-' + k, '')
    await pg.fill('#g-ft', '5'); await pg.fill('#g-in', '9'); await pg.fill('#g-weight', '250'); await click('#ownForm button[type=submit]', 1200)
    check('height and weight alone give a body, called a guess', 'a guess' in await T('#mine') and 'a guess' in await T('#toast'), await T('#mine'))
    heavy = await sizes()
    await pg.fill('#g-weight', '130'); await click('#ownForm button[type=submit]', 1200)
    check('a lighter person gets smaller sizes', heavy != await sizes() and all(s.endswith('*') for s in await sizes()), f'{heavy} {await sizes()}')
    await pg.fill('#g-weight', '900'); await click('#ownForm button[type=submit]')
    check('a wrong weight is questioned', 'check your weight' in await T('#toast'), await T('#toast'))
    await pg.fill('#g-ft', '6'); await pg.fill('#g-in', '0'); await pg.fill('#g-weight', '')
    for k, v in [('chest', '42'), ('waist', '36'), ('hip', '41')]: await pg.fill('#g-' + k, v)
    await click('#ownForm button[type=submit]', 1200)
    check('typed sizes are not called a guess', await T('#mine') == 'The figure is using your own size.', await T('#mine'))
    # step 1: fine settings for staff
    await click('#expert > summary')
    before = await pg.input_value('#n-waist'); said = await T('#wearing')
    check('fine settings use the chosen unit', before == '36' and ' in' in await pg.locator('.meter', has=pg.locator('#n-waist')).inner_text(), before)
    await pg.fill('#n-waist', '140'); await pg.press('#n-waist', 'Tab'); await wait(900)
    check('out of range warns', 'cannot show all your numbers' in await T('#warnings'))
    check('the list follows the slider', await T('#wearing') != said and 'Too small' in await T('#wearing'))
    await click('#undo', 900)
    check('undo', await pg.input_value('#n-waist') == before, before)
    await click('#estimate'); await click('#resetBody', 900)
    await click('#cal summary')
    check('accuracy table', await count('#cal tbody tr') > 6)
    # step 2: tap on, tap off
    await click('.next', 900)
    check('Next goes to clothes', await pg.get_attribute('[data-step="2"]', 'aria-pressed') == 'true')
    check('every item has its own picture', await count('.cards.items .pickcard img') == 7, str(await count('.cards.items img')))
    await click('.pickcard[data-code=HUM_M_02]') if await count('.pickcard[data-code=HUM_M_02]') else None
    plain = await pg.evaluate(picture)
    for i in ['cap', 'glasses', 'watch']: await click(f'[data-item={i}]', 700)
    check('extras go on and are listed', await worn() == ['tee', 'jeans', 'cap', 'glasses', 'shoes', 'watch'] and await T('.count') == '6', str(await worn()))
    check('extras are drawn on the figure', await pg.evaluate(picture) != plain)
    check('tile says it is on, and its button says what it does', await pg.get_attribute('[data-item=cap]', 'aria-pressed') == 'true' and 'Wearing' in await T('[data-tile=cap]') and await T('[data-wear=cap]') == 'Take off')
    check('sizes and fit are inside each clothing tile', await pg.eval_on_selector_all('.tile[data-tile=tee], .tile[data-tile=jeans]', 'x => x.every(t => t.querySelectorAll(".sizes [data-size]").length > 1 && !!t.querySelector(".badge"))'))
    check('the app says that its sizes are samples', 'Sample sizes' in await pg.inner_text('.samples'))
    check('no size buttons left in the wearing list', await count('#wearing [data-size]') == 0)
    check('every item picture box is the same size', len(set(await pg.eval_on_selector_all('.tile .pic', 'x => x.map(e => Math.round(e.offsetWidth) + "x" + Math.round(e.offsetHeight))'))) == 1)
    check('focus stays on the tapped card', await pg.evaluate('document.activeElement.dataset.item') == 'watch')
    await click('[data-item=cap]'); await click('[data-off=glasses]')
    check('tap again or press the cross to take off', await worn() == ['tee', 'jeans', 'shoes', 'watch'], str(await worn()))
    await click('[data-item=oxford]', 900)
    check('a new top replaces the old one', (await worn())[0] == 'oxford' and 'tee' not in await worn())
    await click('[data-tile=oxford] [data-size=S]', 900)
    check('small size is said plainly, with the better size', 'at chest' in await T('[data-tile=oxford]') and 'is better' in await T('[data-tile=oxford]') and await T('#verdict b') != 'Everything fits', await T('[data-tile=oxford]'))
    await click('[data-wear=oxford]', 900); await click('[data-tile=oxford] [data-size=S]', 900)
    check('choosing a size of something off puts it on in that size', 'oxford' in await worn() and await pg.get_attribute('[data-tile=oxford] [data-size=S]', 'aria-pressed') == 'true')
    await pg.screenshot(path=str(OUT / 'small.png'))
    # does it fit: all in the middle, on either tab
    check('the answer is on the picture', 'Shirt:' in await T('#verdict'), await T('#verdict'))
    await click('#bestSize', 900)
    check('one tap on the picture gives the best size', all(s.endswith('*') for s in await sizes()) and not await pg.locator('#bestSize').is_visible(), str(await sizes()))
    await click('[data-fit=fitmap]', 900)
    key = (await T('#legend')).split('\n')
    check('tight spots names only the colours in use', await pg.locator('#legend').is_visible() and 0 < len(key) < 5 and 'Too small' not in key, str(key))
    await click('[data-step="1"]', 900)
    check('the view stays when changing tabs', await pg.get_attribute('[data-fit=fitmap]', 'aria-pressed') == 'true' and await pg.locator('#legend').is_visible())
    await click('[data-step="2"]', 900)
    await pg.screenshot(path=str(OUT / 'fitmap.png'))
    await click('[data-fit=tape]', 900)
    check('measuring tape names each place', await count('#markers .dot') == 6 and ' in' in await T('#markers'), (await T('#markers')).replace('\n', ', '))
    feet = await pg.evaluate(picture)
    await click('#units [data-v=cm]', 900)
    check('inch or centimetre can be chosen on the picture, and the ruler follows', ' cm' in await T('#markers') and ' in' not in await T('#markers') and await pg.evaluate(picture) != feet, (await T('#markers')).replace('\n', ', '))
    await click('#units [data-v=in]', 900)
    await pg.screenshot(path=str(OUT / 'tape.png'))
    await click('[data-fit=dressed]')
    await click('#fitmore .seg [data-v=relaxed]')
    check('how you like it sticks', await pg.get_attribute('#fitmore .seg [data-v=relaxed]', 'aria-pressed') == 'true')
    await click('#fitmore .seg [data-v=regular]')
    await click('#compareBtn', 1300)
    check('two sizes side by side in one tap', await count('#stageNames span') == 2 and await count('#cmpTable table') == 1 and await count('#sides .side .badge') == 2 and not await pg.locator('#verdict').is_visible())
    await pg.screenshot(path=str(OUT / 'compare-sizes.png'))
    await pg.select_option('#cmp1', '3XL'); await wait(900)
    check('second size can change', 'Size 3XL' in await T('#stageNames'))
    await click('#fitmore .comparebox .seg [data-v=bodies]', 1200)
    check('two bodies side by side', await count('#stageNames span') == 2 and 'Height' in await T('#cmpTable'))
    await click('[data-step="1"]')
    if await pg.get_attribute('#own', 'open') is None: await click('#own summary')
    await pg.focus('#g-waist'); await wait(900)
    check('measuring while comparing shows one figure', await count('#stageNames span') == 0 and await T('#markers') == 'Measure here: waist')
    await pg.evaluate('document.activeElement.blur()'); await wait(400); await click('[data-step="2"]')
    await click('#compareBtn', 900)
    check('stop comparing', await count('#stageNames span') == 0 and await count('.comparebox') == 0 and await pg.locator('#verdict').is_visible())
    # picture buttons
    for tool in ['turn', 'in', 'in', 'out', 'reset']: await click(f'[data-tool={tool}]', 150)
    await click('[data-tool=shot]', 1000)
    dl = await pg.evaluate('window.__dl')
    check('photo download', len(dl) == 1 and dl[0]['filename'].endswith('.png'), json.dumps(dl))
    # save with one tap
    await click('#saveLook', 900)
    rows = await pg.evaluate("[...window.__db].filter(([k]) => k.startsWith('data/users/u1/')).map(([k, v]) => v)")
    keys = {'humanoid_template_id','template_version','avatar_name','measurements','morph_values','skeleton_adjustments','appearance_configuration','fit_preferences','is_default','created_at','updated_at'}
    check('look saved with the same columns', len(rows) == 1 and set(rows[0]) == keys and rows[0]['avatar_name'] == 'Look 1')
    kept = await worn(), await sizes()
    check('outfit is part of the record', [w['id'] for w in rows[0]['appearance_configuration']['outfit']] == ['oxford', 'jeans'] and rows[0]['appearance_configuration']['extras'] == ['shoes', 'watch'], json.dumps(rows[0]['appearance_configuration']))
    await click('#removeAll'); await click('#toast button', 900)
    check('everything off can be put back', (await worn(), await sizes()) == kept, str(await worn()))
    await click('#removeAll')
    check('take everything off', await worn() == [] and await T('.count') == '0' and await T('#verdict') == 'No clothes on yet')
    await pg.screenshot(path=str(OUT / 'empty.png'))
    await click('nav a[data-view=saved]', 900)
    check('no fit tools on My looks', not await pg.locator('#fitViews').is_visible() and not await pg.locator('#fitmore').is_visible() and await count('.tabs') == 0)
    check('saved list names the clothes', 'Shirt' in await T('#panel') and 'Watch' in await T('#panel'), (await T('#panel')).replace('\n', ' | '))
    await pg.screenshot(path=str(OUT / 'saved.png'))
    await pg.get_by_role('button', name='Wear this').click(); await wait(1200)
    check('wear this brings the outfit back', (await worn(), await sizes()) == kept and await pg.get_attribute('[data-step="2"]', 'aria-pressed') == 'true', str(await worn()))
    # a record written by the first version of the app still opens
    await pg.evaluate("""async () => { const db = await window.claude.use('db'); await db.doc('data/users/u1/av_old').set({humanoid_template_id:'HUM_F_04', template_version:'v1', avatar_name:'From before', measurements:{height:166, waist:80, hip:108, bust:100}, appearance_configuration:{}, fit_preferences:{ease:'close'}, is_default:false, created_at:'2026-12-01', updated_at:'2026-12-01'}); }""")
    await click('nav a[data-view=saved]', 900)
    await pg.locator('.look', has_text='From before').get_by_role('button', name='Wear this').click(); await wait(1500)
    check('old record opens', await pg.get_attribute('#fitmore .seg [data-v=close]', 'aria-pressed') == 'true' and 'oxford' in await worn(), str(await worn()))
    await click('nav a[data-view=saved]', 900)
    item = pg.locator('.look', has_text='Look 1')
    await item.get_by_role('button', name='Delete').click(); await wait(300)
    await item.get_by_role('button', name='Tap again to delete').click(); await wait(600)
    check('delete needs two taps', 'Look 1' not in await T('#panel'))
    await click('#removeAll'); await pg.get_by_role('button', name='Pick clothes').click(); await wait(900)
    check('empty list leads to the clothes', await pg.get_attribute('[data-step="2"]', 'aria-pressed') == 'true')
    # dress
    await click('[data-step="1"]'); await click('.seg [data-v=female]', 1200); await click('[data-step="2"]', 900)
    await click('[data-item=tee]'); await click('[data-item=jeans]')
    await click('[data-item=dress]', 900)
    check('dress replaces top and trousers', (await worn())[0] == 'dress' and 'tee' not in await worn() and 'jeans' not in await worn(), str(await worn()))
    await pg.screenshot(path=str(OUT / 'dress.png'))
    await click('[data-step="1"]'); await click('.seg [data-v=male]', 1200)
    check('a man gets clothes in place of the dress', (await worn())[:2] == ['tee', 'jeans'], str(await worn()))
    check('no page errors', not [e for e in errors if 'ERR_TUNNEL' not in e], str(errors[:5]))
    await pg.close()

# Themes, the page for shop staff, and links from earlier versions.
async def staff(b):
    errors = []
    pg = await open_page(b, 1440, 1000, errors)
    T = lambda s: pg.inner_text(s)
    async def wait(ms=500): await pg.wait_for_timeout(ms)
    async def click(s, ms=600): await pg.click(s); await wait(ms)
    count = lambda s: pg.locator(s).count()
    look = "[document.documentElement.dataset.skin || 'light', localStorage.getItem('wearperfect.theme'), getComputedStyle(document.body).backgroundColor]"
    thumb = "document.querySelector('.cards.bodies img').src"
    first, light_thumb = await pg.evaluate(look), await pg.evaluate(thumb)
    check('opens in the light theme', first[0] == 'light' and first[2] == 'rgb(244, 244, 245)', str(first))
    await click('#theme', 2000)
    dark = await pg.evaluate(look)
    check('switches to dark and remembers it', dark == ['dark', 'dark', 'rgb(9, 9, 11)'], str(dark))
    check('pictures are redrawn for the theme', await pg.evaluate(thumb) != light_thumb)
    await pg.screenshot(path=str(OUT / 'dark-studio.png'))
    await click('#theme', 1500)
    check('switches back to light', await pg.evaluate(look) == ['light', 'light', 'rgb(244, 244, 245)'])
    colours = await pg.evaluate("(() => { const c = document.querySelector('#view'), o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d'); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, o.width, o.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.max(d[i], d[i+1], d[i+2]) - Math.min(d[i], d[i+1], d[i+2]) > 30) n++; return n; })()")
    check('the figure is in colour', colours > 2000, str(colours))
    check('the app uses its own typeface', await pg.evaluate("(async () => { await document.fonts.ready; return ['WP Inter'].every(n => [...document.fonts].some(f => f.family.replace(/[\"']/g, '') === n && f.status === 'loaded')) })()"))
    # shop staff
    await click('a.staff', 1200)
    await click('#glbBtn', 0); await pg.wait_for_function('(window.__dl || []).length > 0', timeout=30000)   # packing takes longer on a busy computer
    dl = await pg.evaluate('window.__dl')
    check('3D figure download', dl[-1]['filename'].endswith('.zip') and dl[-1]['size'] > 10000, json.dumps(dl[-1]))
    await click('#lookBtn', 500)
    dl = await pg.evaluate('window.__dl')
    check('staff can download a look and its sizes', dl[-1]['filename'] == 'wearperfect-look.json' and dl[-1]['size'] > 500, json.dumps(dl[-1]))
    glb = pathlib.Path('/tmp/wp-test.glb')
    data = await pg.evaluate("""() => new Promise(res => { const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(.4,1.7,.3), new THREE.MeshStandardMaterial())); new THREE.GLTFExporter().parse(scene, buf => res(Array.from(new Uint8Array(buf))), {binary:true}); })""")
    glb.write_bytes(bytes(data))
    await pg.set_input_files('#glb', str(glb)); await wait(1500)
    check('GLB report', 'Fail' in await T('#panel') or 'Pass' in await T('#panel'))
    await click('#preview', 1800)
    check('GLB preview', await T('#stageNames') == 'Your 3D file' and not await pg.locator('#verdict').is_visible())
    await pg.screenshot(path=str(OUT / 'assets.png'))
    await click('#preview', 700)
    await pg.get_by_role('button', name=re.compile('measurements.json')).click(); await wait(300)
    await pg.get_by_role('button', name=re.compile('morph-targets.json')).click(); await wait(300)
    await pg.get_by_role('button', name=re.compile('New version of HUM_M_01')).click(); await wait(600)
    check('library version bump', 'v2' in await T('#wearing'))
    await pg.get_by_role('button', name='Retire HUM_M_01').click(); await wait(600)
    check('retire', await pg.get_by_role('button', name='Publish HUM_M_01').count() == 1)
    await pg.fill('#newType', 'Tall'); await pg.get_by_role('button', name='Add draft').click(); await wait(700)
    check('add draft', 'Tall' in await T('#wearing'))
    await click('nav a[data-view=studio]', 900); await click('[data-step="1"]', 900)
    check('retired and draft stay out of the choices', 'Tall' not in await T('#panel') and await count('.pickcard[data-code=HUM_M_01]') == 0)
    # links from earlier versions
    for h, step, opened in [('adjust', '1', '#expert'), ('find', '1', '#own'), ('try-on', '2', None), ('gallery', '2', None)]:
        await pg.evaluate(f"location.hash = '{h}'"); await wait(700)
        good = await pg.get_attribute(f'[data-step="{step}"]', 'aria-pressed') == 'true' and (not opened or await pg.get_attribute(opened, 'open') is not None)
        check('old link #' + h, good)
    check('no page errors', not [e for e in errors if 'ERR_TUNNEL' not in e], str(errors[:5]))
    await pg.close()

# The screen of the first person who tried it.
async def yours(b):
    errs = []
    u = await open_page(b, 1630, 754, errs)
    await u.wait_for_timeout(900)
    for tab in ['1', '2']:
        await u.click(f'[data-step="{tab}"]'); await u.wait_for_timeout(700)
        low = await u.evaluate("document.querySelector('#fitmore').getBoundingClientRect().bottom")
        check(f'your screen: tab {tab} shows picture and fit tools without scrolling', low <= 754, str(low))
        await u.screenshot(path=str(OUT / f'yours-{tab}.png'))
        await u.evaluate("document.querySelector('#panel').scrollTop = 9999; window.scrollTo(0, 9999)"); await u.wait_for_timeout(400)
        top = await u.evaluate("document.querySelector('#tabbar').getBoundingClientRect().top")
        check(f'your screen: tab {tab} tabs stay put while scrolling', abs(top - 56) < 3, str(top))
        await u.evaluate("document.querySelector('#panel').scrollTop = 0; window.scrollTo(0, 0)"); await u.wait_for_timeout(300)
    await u.click('[data-tile=jeans] [data-size=S]'); await u.wait_for_timeout(900)
    await u.screenshot(path=str(OUT / 'yours-tight.png'))
    await u.click('#compareBtn'); await u.wait_for_timeout(1200)
    low = await u.evaluate("document.querySelector('.comparebox .pair').getBoundingClientRect().bottom")
    check('your screen: compare choices are in view', low <= 754, str(low))
    await u.screenshot(path=str(OUT / 'yours-compare.png'))
    await u.close()

async def width(b, w, h):
    errs = []
    m = await open_page(b, w, h, errs)
    async def narrow(name):
        sw = await m.evaluate('document.documentElement.scrollWidth')
        check(f'{w}px {name} has no sideways scroll', sw <= w, str(sw))
    for step in ['1', '2']:
        await m.click(f'[data-step="{step}"]'); await m.wait_for_timeout(700); await narrow('tab ' + step)
    if 700 < w <= 1180:
        await m.evaluate('window.scrollTo(0, 500)'); await m.wait_for_timeout(400)
        top = await m.evaluate("document.querySelector('#tabbar').getBoundingClientRect().top")
        check(f'{w}px tabs stay pinned under the header', abs(top - 56) < 3, str(top))
        await m.evaluate('window.scrollTo(0, 0)')
    await m.click('[data-fit=fitmap]'); await m.wait_for_timeout(700)
    await m.screenshot(path=str(OUT / f'fitmap-{w}.png'))
    await m.click('[data-fit=dressed]'); await m.click('[data-step="2"]'); await m.click('[data-tile=tee] [data-size=S]'); await m.wait_for_timeout(900)
    await m.evaluate('window.scrollTo(0, 0)'); await m.wait_for_timeout(500)
    await m.screenshot(path=str(OUT / f'small-{w}.png'))
    a, c = await m.locator('#verdict').bounding_box(), await m.locator('#bestSize').bounding_box()
    apart = a['x'] + a['width'] <= c['x'] or a['y'] + a['height'] <= c['y']
    check(f'{w}px answer and best-size button do not overlap', apart, json.dumps([a, c]))
    if w <= 700:
        j = await m.locator('#quickSave').bounding_box()
        check(f'{w}px answer stays clear of the save button', all(r['x'] + r['width'] <= j['x'] or r['y'] >= j['y'] + j['height'] for r in (a, c)))
        st = await m.locator('#stage').bounding_box()
        check(f'{w}px best-size button does not cover the figure', c['x'] + c['width'] <= st['x'] + st['width'] / 2 - 20 or c['y'] + c['height'] <= st['y'] + 48, json.dumps([c, st]))
    await m.click('#bestSize'); await m.click('#compareBtn'); await m.wait_for_timeout(900); await narrow('comparison')
    await m.screenshot(path=str(OUT / f'compare-{w}.png'))
    await m.click('#compareBtn'); await m.wait_for_timeout(500)
    await m.click('[data-step="1"]'); await m.click('#own summary'); await m.wait_for_timeout(500); await narrow('size form')
    await m.screenshot(path=str(OUT / f'own-{w}.png'))
    await m.focus('#g-waist'); await m.wait_for_timeout(900)
    await m.screenshot(path=str(OUT / f'measure-{w}.png'))
    await m.evaluate('document.activeElement.blur()'); await m.wait_for_timeout(300)
    if w <= 700:
        await m.click('#own summary'); await m.click('[data-step="2"]'); await m.wait_for_timeout(900)
        await m.screenshot(path=str(OUT / f'clothes-{w}.png'))
        await m.click('[data-item=cap]'); await m.wait_for_timeout(600)
        await m.evaluate('window.scrollTo(0, 600)'); await m.wait_for_timeout(400)
        top = await m.evaluate("document.querySelector('#viewer').getBoundingClientRect().top")
        check(f'{w}px picture stays in view', abs(top) < 3, str(top))
        under = await m.evaluate("document.querySelector('#tabbar').getBoundingClientRect().top - document.querySelector('#viewer').getBoundingClientRect().bottom")
        check(f'{w}px tabs stay pinned under the picture', abs(under) < 3, str(under))
        at = await m.evaluate('window.scrollY'); await m.click('[data-tool=full]'); await m.wait_for_timeout(700)
        await m.screenshot(path=str(OUT / f'big-{w}.png'))
        full = await m.evaluate("(() => { const r = document.querySelector('#view').getBoundingClientRect(); return [r.top, r.left, r.width, r.height]; })()")
        check(f'{w}px the picture can fill the screen', full == [0, 0, w, h], str(full))
        await m.click('[data-tool=full]'); await m.wait_for_timeout(500)
        small = await m.evaluate("[document.querySelector('#stage').offsetHeight, scrollY]")
        check(f'{w}px closing it goes back to the same place', small[0] < h / 2 and abs(small[1] - at) < 3, f'{small} {at}')
        await m.click('[data-tool=full]'); await m.wait_for_timeout(400); await m.go_back(); await m.wait_for_timeout(500)
        check(f'{w}px the Back button closes the big picture', await m.evaluate("document.querySelector('#stage').offsetHeight") < h / 2 and await m.locator('#tabbar').is_visible())
        await m.click('[data-step="1"]'); await m.wait_for_timeout(400)
        check(f'{w}px the Body tab is only about the body', not await m.locator('#fitmore').is_visible() and not await m.locator('#wearing').is_visible() and await m.locator('.next').is_visible())
        await m.click('[data-step="2"]'); await m.wait_for_timeout(700)
        await m.evaluate('window.scrollTo(0, 0)'); await m.wait_for_timeout(300)
        await m.click('#quickSave'); await m.wait_for_timeout(700)
        check(f'{w}px save button on the picture saves the look', 'Saved as' in await m.inner_text('#toast'), await m.inner_text('#toast'))
        await m.evaluate('window.scrollTo(0, 600)'); await m.wait_for_timeout(400)
        await m.screenshot(path=str(OUT / f'scrolled-{w}.png'))
        check(f'{w}px all sizes of an item sit in one row', await m.eval_on_selector_all('.tile .sizes', 'x => x.every(r => new Set([...r.children].map(c => c.offsetTop)).size === 1)'))
        check(f'{w}px size buttons are big enough to tap', await m.eval_on_selector_all('.sizes button', 'x => x.every(c => c.offsetWidth >= 34 && c.offsetHeight >= 44)'))
    for view in ['saved', 'assets']:
        await m.evaluate(f"location.hash = '{view}'"); await m.wait_for_timeout(700); await narrow(view)
    await m.close()

# The app as an ordinary web page on a phone and on a computer, outside Claude.
CROWDED = """() => {
  const names = [...document.querySelectorAll('.dot span')].map(e => [e.textContent, e.getBoundingClientRect()]), out = [];
  const others = ['#quickSave', '.tools', '#fitViews', '#answerbar'].map(s => [s, document.querySelector(s).getBoundingClientRect()]);
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  names.forEach(([n, r], i) => {
    others.forEach(([s, o]) => o.width && hit(r, o) && out.push(n + ' / ' + s));
    names.slice(i + 1).forEach(([m, q]) => hit(r, q) && out.push(n + ' / ' + m));
    if (r.left < 0 || r.right > innerWidth) out.push(n + ' is cut off');
  });
  return names.length ? out : ['no names at all']; }"""
SHARE = """window.__shared = [];
Object.defineProperty(navigator, 'canShare', { configurable: true, value: d => !!(d.files && d.files.length) });
Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { if (window.__refuse) throw new DOMException('no', window.__refuse); window.__shared.push(d.files[0].name + ' ' + d.files[0].type); } });"""
async def web(b):
    errs = []
    phone = dict(is_mobile=True, has_touch=True, device_scale_factor=2)
    m = await open_page(b, 390, 664, errs, claude=False, **phone)
    async def wait(ms): await m.wait_for_timeout(ms)
    check('web phone: boxes have letters big enough that the page does not zoom', await m.evaluate("[...document.querySelectorAll('input,select')].every(e => parseFloat(getComputedStyle(e).fontSize) >= 16)"))
    for who in ['male', 'female']:
        await m.click(f'.seg [data-v={who}]'); await wait(1200)
        await m.click('[data-fit=tape]'); await wait(700)
        for turned in range(8):
            crowded = await m.evaluate(CROWDED)
            if crowded or not turned: check(f'web phone: names in Measure stay apart, {who}, turned {turned * 45} degrees', not crowded, str(crowded))
            if not turned:
                await m.screenshot(path=str(OUT / f'web-measure-{who}.png'))
                face = await m.evaluate("(() => { const s = document.querySelector('#stage').getBoundingClientRect(), mid = s.left + s.width / 2; return [...document.querySelectorAll('.dot span')].every(e => { const r = e.getBoundingClientRect(); return r.right < mid || r.left > mid; }); })()")
                check(f'web phone: no name lies across the middle of the figure, {who}', face)
            await m.click('[data-tool=turn]'); await wait(200)
        await m.click('[data-fit=dressed]'); await wait(300)
    await m.set_viewport_size({'width': 320, 'height': 508}); await m.click('.seg [data-v=male]'); await wait(900)
    await m.click('[data-fit=tape]'); await wait(700)
    crowded = await m.evaluate(CROWDED)
    check('web phone: names in Measure stay apart on the smallest phone', not crowded, str(crowded))
    await m.screenshot(path=str(OUT / 'web-measure-320.png'))
    await m.click('[data-fit=dressed]'); await m.set_viewport_size({'width': 390, 'height': 664}); await wait(500)
    await m.click('#own > summary'); await m.fill('#g-ft', '5'); await m.fill('#g-in', '6'); await m.fill('#g-weight', '190')
    await m.click('#ownForm button[type=submit]'); await wait(1300)
    check('web phone: after "Use my size" the form closes and the figure is shown', not await m.locator('#ownForm').is_visible() and await m.locator('#fitViews').is_visible() and await m.evaluate('scrollY') == 0 and 'a guess' in await m.inner_text('#mine'))
    lines = await m.evaluate("(() => { const b = document.querySelector('#verdict b'), r = document.createRange(); r.selectNodeContents(b); return [b.textContent, new Set([...r.getClientRects()].map(x => Math.round(x.top))).size]; })()")
    check('web phone: the answer fits on one line', lines == ['Everything fits', 1], str(lines))
    await m.screenshot(path=str(OUT / 'web-mysize.png'))
    await m.evaluate(SHARE); await m.click('[data-tool=shot]'); await wait(900)
    check('web phone: Photo opens the share sheet', await m.evaluate('window.__shared') == ['wearperfect-photo.png image/png'], str(await m.evaluate('window.__shared')))
    got = []; m.on('download', lambda d: got.append(d.suggested_filename))
    await m.evaluate("window.__refuse = 'AbortError'"); await m.click('[data-tool=shot]'); await wait(900)
    check('web phone: closing the share sheet does nothing more', got == [] and await m.inner_text('#toast') != 'The file was not saved.', str(got))
    await m.evaluate("window.__refuse = 'NotAllowedError'"); await m.click('[data-tool=shot]'); await wait(900)
    check('web phone: a refused share becomes a download', got == ['wearperfect-photo.png'], str(got))
    await m.click('.seg [data-v=female]'); await wait(900)
    await m.click('[data-step="2"]'); await wait(500); await m.click('[data-wear=dress]'); await wait(700); await m.click('[data-tile=dress] [data-size=XL]'); await wait(900)
    await m.click('#quickSave'); await wait(600); await m.reload(); await wait(2800)
    on = await m.eval_on_selector_all('.tile.on', 'x => x.map(e => e.dataset.tile + " " + ((e.querySelector("[data-size][aria-pressed=true]") || {}).textContent || ""))')
    check('web phone: body, clothes and sizes are still there after opening the page again', on == ['dress XL', 'shoes '] and await m.get_attribute('[data-step="2"]', 'aria-pressed') == 'true', str(on))
    await m.click('nav a[data-view=saved]'); await wait(1800)
    check('web phone: a saved look is still there too', 'Look 1' in await m.inner_text('#panel'))
    pinks = await m.evaluate("""async () => { const i = document.querySelector('.look img'); if (!i) return -1; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200 && d[k] > 90 && d[k + 2] > d[k + 1] + 25) n++; return n; }""")
    check('web phone: a saved look is pictured in its clothes', pinks > 1500, str(pinks))
    await m.screenshot(path=str(OUT / 'web-looks.png'))
    for bad in ['{"code":"HUM_M_02","meas":{}}', 'not json', '{"code":"HUM_F_01","meas":null,"worn":{"top":{"id":"tee","size":"99"}}}']:
        await m.evaluate("v => { location.hash = 'studio'; }", bad); await wait(500)
        await m.evaluate("v => localStorage.setItem('wearperfect.visit', v)", bad); await m.reload(); await wait(1500)
        check('web phone: a damaged memory of the last visit is ignored', await m.locator('.pickcard[data-code=HUM_M_02][aria-pressed=true]').count() == 1, bad)
    await m.close()
    s = await open_page(b, 750, 340, errs, claude=False, **phone)
    low = await s.evaluate("document.querySelector('#stage').getBoundingClientRect().bottom")
    check('web phone: held sideways, the whole picture fits', low <= 340, str(low))
    await s.screenshot(path=str(OUT / 'web-sideways.png')); await s.close()
    c = await open_page(b, 1440, 900, errs, claude=False)
    async with c.expect_download() as d: await c.click('[data-tool=shot]')
    photo = OUT / 'web-photo.png'; await (await d.value).save_as(str(photo))
    check('web computer: Photo downloads a picture', photo.read_bytes()[:4] == b'\x89PNG' and photo.stat().st_size > 20000, str(photo.stat().st_size))
    await c.click('#expert > summary'); await c.fill('#n-waist', '37'); await c.press('#n-waist', 'Tab'); await c.wait_for_timeout(700)
    await c.reload(); await c.wait_for_timeout(1500); await c.click('#expert > summary')
    check('web computer: a slider change is still there after opening the page again', await c.input_value('#n-waist') == '37', await c.input_value('#n-waist'))
    check('web: no page errors', not errs, str(errs[:5]))
    await c.close()

async def own(b):
    """Adding clothes from their own sizes and cloth, one item or a whole chart."""
    errors = []
    pg = await open_page(b, 1440, 1000, errors, claude=False)
    T = lambda s: pg.inner_text(s)
    async def wait(ms=500): await pg.wait_for_timeout(ms)
    async def click(s, ms=500): await pg.click(s); await wait(ms)
    count = lambda s: pg.locator(s).count()
    picture = "document.querySelector('#view').toDataURL()"
    stored = lambda: pg.evaluate("JSON.parse(localStorage.getItem('wearperfect.own') || '[]')")
    async def worn(): return await pg.eval_on_selector_all('#wearing [data-worn]', 'x => x.map(e => e.dataset.worn.replace(/^own_.*/, "own"))')
    async def add(kind, cloth, sizes, **more):
        await click('#addOwn', 300); await click(f'[data-kind={kind}]', 200); await pg.select_option('#clothPick', cloth)
        if not await pg.evaluate("document.querySelector('#moreSizes').open"): await click('#moreSizes summary', 200)
        for k, v in sizes.items(): await pg.fill('#c-' + k, str(v))
        for k, v in more.items(): await pg.fill('#c-' + k, v)
        await click('#addSave', 1300)

    await click('[data-step="2"]', 900)
    check('own clothes can be added from the Clothes tab', await count('#addOwn') == 1 and await count('.tile [data-change]') == 0)
    await click('#addOwn')
    check('the form offers every kind and every cloth', await count('[data-kind]') == 13 and await count('#clothPick option') == 14, f"{await count('[data-kind]')} {await count('#clothPick option')}")
    check('the cloth is told in plain words', 'tretch' in await T('#clothWords'), await T('#clothWords'))
    await click('#addSave')
    check('the first size is asked for', 'First type the chest' in await T('#toast'), await T('#toast'))
    # a skirt, measured flat in centimetres
    await click('[data-kind=skirt]'); await click('#addForm .seg [data-v=cm]')
    check('the boxes and the drawing follow the kind', await count('#c-waist') == 1 and await count('#c-chest') == 0 and await count('.sketch [data-line=waist].on') == 1)
    await pg.fill('#c-waist', '43'); await pg.fill('#c-length', '62'); await click('#moreSizes summary'); await pg.fill('#c-hip', '56'); await pg.fill('#c-hem', '80')
    await pg.select_option('#clothPick', 'silk'); await pg.fill('#c-name', 'Party skirt'); await click('[data-look="dye#8c3b5e"]')
    check('choosing a colour keeps what was typed', await pg.input_value('#c-waist') == '43' and await pg.input_value('#c-name') == 'Party skirt')
    await pg.screenshot(path=str(OUT / 'own-form.png'))
    await click('#addSave', 1300)
    s = (await stored())[0]
    check('it is put on in place of the jeans', await worn() == ['tee', 'own', 'shoes'] and 'Party skirt' in await T('#wearing'), str(await worn()))
    check('flat sizes are doubled, and lengths are not', s['sizes'] == [{'size': 'One size', 'waist': 86, 'length': 62, 'hip': 112, 'hem': 160}] and s['cloth'] == 'silk', str(s))
    check('a single item has no size buttons', await count('.tile[data-tile^=own_] [data-size]') == 0 and 'Silk' in await T('.tile[data-tile^=own_]'), await T('.tile[data-tile^=own_]'))
    await pg.screenshot(path=str(OUT / 'own-skirt.png'))
    # the same skirt in leather hangs in another way
    silk = await pg.evaluate(picture)
    await click('.tile[data-tile^=own_] [data-change]')
    check('changing it opens the form as it was', await pg.input_value('#c-waist') == '43' and await pg.input_value('#c-hem') == '80' and await pg.input_value('#clothPick') == 'silk')
    await pg.select_option('#clothPick', 'leather'); await click('#addSave', 1300)
    check('another cloth gives another picture of the same sizes', await pg.evaluate(picture) != silk and len(await stored()) == 1 and (await stored())[0]['id'] == s['id'])
    # stretch decides whether a small top goes on
    said = {}
    for cloth in ['cotton', 'sport']:
        await add('longtee', cloth, dict(chest=47, length=70, waist=43, hip=50))
        said[cloth] = await T('.tile.on[data-tile^=own_]:has-text("Long-sleeve top")')
    check('stretch decides whether a small size goes on', 'Too small' in said['cotton'] and 'Too small' not in said['sport'], str(said))
    # an item that covers everything above and below, and a coat over it
    await add('dress', 'viscose', dict(chest=53, waist=48, length=118, hip=58, hem=90))
    check('a dress takes the place of top and skirt', await worn() == ['own', 'shoes'], str(await worn()))
    await add('jacket', 'wool', dict(chest=61, length=95, waist=60, hip=62), label='L')
    check('a coat goes over it', await worn() == ['own', 'own', 'shoes'] and 'size L' in await T('.tile.on:has-text("Jacket or coat")'), str(await worn()))
    await pg.screenshot(path=str(OUT / 'own-coat.png'))
    await click('#fitViews [data-fit=fitmap]', 700)
    key = await T('#legend')
    for v in ['tape', 'dressed']: await click(f'#fitViews [data-fit={v}]', 700)
    check('places without a size are named in the colour key', 'Not checked' in key, key)
    # numbers that cannot be right
    await click('#addOwn'); await pg.fill('#c-chest', '104'); await pg.fill('#c-length', '70'); await click('#addSave')
    check('a number that was measured all round is noticed', 'too big' in await T('#toast') and 'all the way round' in await T('#toast'), await T('#toast'))
    await click('#toast button')
    check('one tap reads it the other way', await pg.input_value('#c-chest') == '104' and await pg.get_attribute('#addForm .seg [data-v=round]', 'aria-pressed') == 'true')
    await click('#addForm .seg [data-v=in]')
    check('the boxes turn into inches', await pg.input_value('#c-chest') == '40.94', await pg.input_value('#c-chest'))
    await click('#addBack')
    check('going back adds nothing', len(await stored()) == 5 and await count('#addOwn') == 1, str(len(await stored())))
    check('no errors while adding clothes', not errors, str(errors[:3]))
    await pg.close()

async def memory(b):
    """A phone takes the graphics memory back while another app is open, and gives it back later."""
    errors = []
    pg = await open_page(b, 390, 800, errors, claude=False)
    async def wait(ms=500): await pg.wait_for_timeout(ms)
    picture = "document.querySelector('#view').toDataURL()"
    await pg.click('[data-step="2"]'); await wait(1200)
    before = await pg.evaluate(picture)
    await pg.evaluate("() => { const c = document.querySelector('#view'); window.card = (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context'); window.card.loseContext(); }"); await wait(600)
    gone = await pg.evaluate(picture)
    await pg.click('[data-step="1"]'); await wait(500); await pg.click('#theme'); await wait(700)   # pictures asked for in the meantime
    empty = await pg.locator('.cards.bodies img').count()
    await pg.click('#theme'); await wait(300); await pg.click('[data-step="2"]'); await wait(300)
    await pg.evaluate('window.card.restoreContext()'); await wait(1500)
    back = await pg.evaluate(picture)
    check('the figure goes when the graphics memory does', gone != before)
    check('and comes back by itself, just as it was', back == before, f'{len(before)} {len(gone)} {len(back)}')
    await pg.click('#theme'); await wait(900)
    sizes = await pg.eval_on_selector_all('.tile .pic img', 'x => x.map(e => e.src.length)')
    await pg.click('[data-step="1"]'); await wait(900)
    check('no empty pictures were kept', empty == 0 and len(sizes) >= 3 and min(sizes) > 4000 and await pg.locator('.cards.bodies img').count() == 6, f'{empty} {sizes}')
    await pg.evaluate("window.card.loseContext()"); await wait(4600)
    check('if it stays away, one tap starts the picture again', 'Show it again' in await pg.inner_text('#toast'), await pg.inner_text('#toast'))
    await pg.click('#toast button'); await wait(3500)
    check('with the clothes still on', await pg.locator('#wearing [data-worn]').count() == 3 and len(await pg.evaluate(picture)) > 20000)
    check('no errors when the graphics memory comes and goes', not [e for e in errors if 'context' not in e.lower()], str(errors[:3]))
    await pg.close()

async def charts(b):
    """Adding a whole size chart, and keeping own clothes from one visit to the next."""
    errors = []
    pg = await open_page(b, 1440, 1000, errors, claude=False)
    T = lambda s: pg.inner_text(s)
    async def wait(ms=500): await pg.wait_for_timeout(ms)
    async def click(s, ms=500): await pg.click(s); await wait(ms)
    count = lambda s: pg.locator(s).count()
    picture = "document.querySelector('#view').toDataURL()"
    stored = lambda: pg.evaluate("JSON.parse(localStorage.getItem('wearperfect.own') || '[]')")
    async def worn(): return await pg.eval_on_selector_all('#wearing [data-worn]', 'x => x.map(e => e.dataset.worn.replace(/^own_.*/, "own"))')
    await click('[data-step="2"]', 900)
    await click('#addOwn'); await click('[data-kind=jacket]'); await click('#addForm .seg [data-v=cm]'); await pg.fill('#c-chest', '62'); await pg.fill('#c-length', '72'); await click('#addSave', 1300)
    # a whole chart, pasted as a shop shows it
    await click('#addOwn'); await click('[data-kind=jeans]'); await click('#addForm .seg [data-v=many]')
    chart = 'Size\tWaist\tHip\tThigh\tInseam\nS\t33"\t40\t24\t31\nM\t35"\t42 1/2\t25.5\t31.5\nL\t37"\t45\t27\t32'
    await pg.evaluate("""text => { const a = document.querySelector('#chartText'); a.focus(); a.value = text; a.dispatchEvent(new Event('input')); a.dispatchEvent(new Event('paste')); }""", chart); await wait(500)
    check('a pasted chart is read back in a table', await pg.eval_on_selector_all('#chartSeen tbody tr', 'x => x.map(r => [...r.children].map(c => c.textContent).join(" "))') == ['S 33 40 24 31', 'M 35 42.5 25.5 31.5', 'L 37 45 27 32'], await T('#chartSeen'))
    check('inches and all-round sizes are recognised', await pg.get_attribute('#addForm .seg [data-v=in]', 'aria-pressed') == 'true' and await pg.get_attribute('#addForm .seg [data-v=round]', 'aria-pressed') == 'true')
    await pg.screenshot(path=str(OUT / 'own-chart.png'))
    await click('#addSave', 1300)
    jeans = (await stored())[-1] if (await stored())[-1]['kind'] == 'jeans' else (await stored())[0]
    check('the chart gives a size to choose, the best one first', len(jeans['sizes']) == 3 and abs(jeans['sizes'][1]['hip'] - 107.95) < 0.01 and await count('.tile.on[data-tile^=own_] [data-size]') == 3 and await count('.tile.on[data-tile^=own_] [data-size][aria-pressed=true].best') == 1, str(jeans))
    # a chart with both units: the chosen one is taken, and choosing the other one changes the numbers
    async def paste(kind, text):
        if await count('#addOwn'): await click('#addOwn')
        await click(f'[data-kind={kind}]', 200)
        if await count('#chartText') == 0: await click('#addForm .seg [data-v=many]')
        await pg.evaluate("text => { const a = document.querySelector('#chartText'); a.value = text; a.dispatchEvent(new Event('input')); a.dispatchEvent(new Event('paste')); }", text); await wait(400)
    rows = lambda: pg.eval_on_selector_all('#chartSeen tbody tr', 'x => x.map(r => [...r.children].map(c => c.textContent).join(" "))')
    await paste('tee', 'Size\tChest\tLength\nS\t20.5" (52.0 cm)\t26 3/8" (67.0 cm)\nM\t21.5" (54.5 cm)\t27⅛" (69.0 cm)')
    inches = await rows(); await click('#addForm .seg [data-v=cm]')
    check('a chart with both units follows the chosen one', inches == ['S 20.5 26.38', 'M 21.5 27.13'] and await rows() == ['S 52 67', 'M 54.5 69'], f'{inches} {await rows()}')
    await click('#addForm .seg [data-v=in]')
    # a chart of people, pasted as if it were about the clothes, and in inches without saying so
    await click('#addForm .seg [data-v=cm]')
    await paste('tee', 'Size\tChest\tWaist\tHips\nS\t36\t30\t36\nM\t39\t33\t39\nL\t42\t36\t42')
    check('sizes that look like a person are asked about', 'size of the person' in await T('#chartAsk'), await T('#chartSeen'))
    check('inches are recognised by their size', await pg.get_attribute('#addForm .seg [data-v=in]', 'aria-pressed') == 'true')
    had = len(await stored()); await click('#addSave')
    check('nothing is added before the answer', len(await stored()) == had and 'First answer' in await T('#toast'), await T('#toast'))
    await pg.screenshot(path=str(OUT / 'own-ask.png'))
    await click('#chartAsk button >> nth=0')
    check('one tap says it is the person', await pg.get_attribute('#addForm .seg [data-v=body]', 'aria-pressed') == 'true' and await count('#chartAsk') == 0)
    await click('#addForm .seg [data-v=cloth]'); await click('#chartAsk button >> nth=1')
    check('or the clothes', await pg.get_attribute('#addForm .seg [data-v=cloth]', 'aria-pressed') == 'true' and await count('#chartAsk') == 0)
    # a size that is smaller than the one before, and a skirt that mixes flat and round
    await paste('skirt', 'Size\tWaist\tHip\tSweep\tLength\nXXS\t12.5\t36\t60\t36\nXS\t11.5\t37\t61\t36\nS\t14\t38\t62\t37\nM\t15\t40\t64\t37')
    check('a size smaller than the one before is asked about', 'Size XS is smaller than size XXS (waist)' in await T('#chartAsk'), await T('#chartSeen'))
    check('flat and round in one chart is noticed and said', 'Hips and bottom edge were read as all the way round' in await T('#chartNotes'), await T('#chartNotes'))
    await click('#chartAsk button'); await click('#addBack')
    # a phone keyboard puts copied text in by itself, and the browser calls that typing: there is no paste event
    async def keyboard(kind, unit, text):
        if await count('#addOwn'): await click('#addOwn')
        await click(f'[data-kind={kind}]', 200)
        if await count('#chartText') == 0: await click('#addForm .seg [data-v=many]')
        await click(f'#addForm .seg [data-v={unit}]', 200); await pg.click('#chartText'); await pg.keyboard.press('Control+a'); await pg.keyboard.insert_text(text); await wait(500)
    read = lambda: pg.evaluate("['in', 'flat'].map(v => document.querySelector(`#addForm .seg [data-v=${v}]`).getAttribute('aria-pressed') === 'true')")
    await keyboard('dress', 'cm', 'Size\tBust\tLength\nS\t36\t45\nM\t38\t45.5\nL\t41\t46')
    check('a chart put in by the keyboard is read like a pasted one', await read() == [True, False] and await rows() == ['S 36 45', 'M 38 45.5', 'L 41 46'], f'{await read()} {await rows()}')
    check('and the person can go on typing there', await pg.evaluate("document.activeElement.id + document.activeElement.selectionStart") == 'chartText42', await pg.evaluate("document.activeElement.id + document.activeElement.selectionStart"))
    await keyboard('dress', 'cm', 'Size\tBust\tLength\nS\t37\t45\nM\t39\t45.5\nL\t42\t46')
    check('also when it takes the place of another as long', await read() == [True, False] and (await rows())[0] == 'S 37 45', f'{await read()} {await rows()}')
    await keyboard('dress', 'cm', 'Size\tBust\tLength\nM\t38\t45.5')
    check('also the line of one size', await read() == [True, False] and await rows() == ['M 38 45.5'], f'{await read()} {await rows()}')
    await keyboard('dress', 'cm', ''); await pg.keyboard.type('Size Bust Length'); await pg.keyboard.press('Enter'); await pg.keyboard.type('S 40 99'); await pg.keyboard.press('Enter'); await pg.keyboard.type('M 42 100'); await wait(1000)
    await click('#addForm .seg [data-v=flat]', 200)
    check('what is typed keeps the unit the person chose', await read() == [False, True] and await rows() == ['S 40 99', 'M 42 100'], f'{await read()} {await rows()}')
    had = len(await stored()); await click('#addSave', 1300); check('and is saved as it was typed', len(await stored()) == had + 1 and any(r.get('chest') == 80 for s in await stored() for r in s['sizes']), str(await stored())[:300])
    await click('.tile.on[data-tile^=own_]:has-text("Dress") [data-change]', 900); before = [await read(), await rows()]
    await pg.click('#chartText'); await pg.keyboard.press('Control+a'); await pg.keyboard.press('Delete'); await wait(200); await pg.keyboard.press('Control+z'); await wait(1000)
    check('undoing a slip does not read a settled chart again', [await read(), await rows()] == before, f'{before} {await read()} {await rows()}')
    await click('#addDelete', 900)
    # the same letters for two sizes, and a short sleeve that may have been measured from the neck
    us = ['0', '2', '4', '6', '8', '10', '12', '14', '16', '18', '20']; abc = ['XS', 'XS', 'S', 'S', 'M', 'L', 'XL', 'XL', '1X', '1X', '2X']; bust = [32, 33, 34, 35, 36, 38, 40, 42, 44, 46, 48]
    await paste('longtee', '\n'.join('\t'.join(map(str, r)) for r in [['Size'] + us, ['Alpha'] + abc, ['Bust'] + [b + 4 for b in bust], ['Length'] + [24 + i / 4 for i in range(11)]]))
    check('two sizes with the same letters both stay', [r.rsplit(' ', 2)[0] for r in await rows()] == [f'{a} {n}' for a, n in zip(abc, us)], str(await rows()))
    await click('#addSave', 1300)
    shown = await pg.eval_on_selector_all('.tile.on[data-tile^=own_]:has-text("Long-sleeve") [data-size]', 'x => x.map(e => e.dataset.size)')
    check('and both can be chosen', shown == [f'{a} {n}' for a, n in zip(abc, us)], str(shown))
    await pg.screenshot(path=str(OUT / 'own-both.png'))
    await click('.tile.on[data-tile^=own_]:has-text("Long-sleeve") [data-wear]', 900)
    await paste('dress', 'Size\tBust\tWaist\tLength\tSleeve\nS\t42\t40\t45\t18.5\nM\t44\t42\t45.5\t19\nL\t47\t45\t46\t19.5')
    check('a sleeve that could be short or long is asked about', 'Is this a short sleeve?' in await T('#chartAsk'), await T('#chartSeen'))
    await pg.screenshot(path=str(OUT / 'own-short.png'))
    had = len(await stored()); await click('#addSave'); check('and nothing is added before the answer', len(await stored()) == had)
    await click('#chartAsk button >> nth=0')
    check('a short sleeve loses half of the shoulders', 'half of the shoulders' in await T('#chartNotes') and await count('#chartAsk') == 0, await T('#chartSeen'))
    await click('#addSave', 1500)
    short = [s['sleeve'] for s in (await stored())[-1]['sizes']]; check('and is drawn short', all(22 < v < 31 for v in short), str(short))
    await pg.screenshot(path=str(OUT / 'own-linen.png'))
    await click('.tile.on[data-tile^=own_]:has-text("Dress") .change', 900) if await count('.tile.on[data-tile^=own_]:has-text("Dress") .change') else await click('.tile.on[data-tile^=own_]:has-text("Dress") >> text=Change', 900)
    check('changing it does not ask again', await count('#chartAsk') == 0 and await count('#chartSeen tbody tr') == 3, await T('#chartSeen'))
    await click('#addBack', 600); await click('.tile.on[data-tile^=own_]:has-text("Dress") [data-wear]', 900)
    # many sizes with long names, in the order of the chart, and a sleeve measured from the neck
    sizes = ['00', '0', '2', '4', '6', '8', '10', '12', '14', '16 Tall', '18 Tall Petite', '20']
    await paste('sweater', 'Size\tBust\tLength\tSleeve (center back)\n' + '\n'.join(f'{s}\t{33 + i * 1.5}\t{24 + i / 4}\t{30 + i / 4}' for i, s in enumerate(sizes)))
    check('a sleeve measured from the neck does not stop the chart', 'left out' in await T('#chartNotes'), await T('#chartSeen'))
    await click('#addSave', 1300)
    shown = await pg.eval_on_selector_all('.tile.on[data-tile^=own_]:has-text("Sweater") [data-size]', 'x => x.map(e => e.dataset.size)')
    check('sizes keep the order of the chart and their whole names', shown == [s.upper() for s in sizes], str(shown))
    check('every size button can be read', await pg.evaluate("[...document.querySelectorAll('.tile .sizes button')].every(b => (b.querySelector('i') || b.scrollWidth <= b.clientWidth + 1) && b.getBoundingClientRect().right <= b.closest('.tile').getBoundingClientRect().right)"))
    await pg.screenshot(path=str(OUT / 'own-many.png'))
    await click('.tile.on[data-tile^=own_]:has-text("Sweater") [data-wear]', 900)
    # a chart of the people the sizes are for
    await click('#addOwn'); await click('[data-kind=shirt]'); await click('#addForm .seg [data-v=many]'); await click('#addForm .seg [data-v=cm]'); await click('#addForm .seg [data-v=body]')
    await pg.fill('#chartText', 'Size S M L XL\nChest 88-95 96-101 102-107 108-114\nWaist 76-81 82-87 88-94 95-101'); await wait(300)
    check('a chart with the sizes across is read too', await count('#chartSeen tbody tr') == 4 and 'M 98.5 84.5' in ' '.join((await T('#chartSeen')).split()), await T('#chartSeen'))
    await click('#addSave', 1300)
    mine = await T('.tile.on:has-text("Shirt or blouse")')
    check('a chart of people leaves room in the clothes', 'Fits' in mine or 'fits' in mine, mine)
    # taking it off the list
    n = len(await stored())
    await click('.tile.on:has-text("Shirt or blouse") [data-change]'); await click('#addDelete', 900)
    check('it can be deleted', len(await stored()) == n - 1 and 'Deleted' in await T('#toast') and await count('.tile:has-text("Shirt or blouse")[data-tile^=own_]') == 0)
    await click('#toast button', 900)
    check('and put back', len(await stored()) == n and await count('.tile.on:has-text("Shirt or blouse")[data-tile^=own_]') == 1)
    # a saved look keeps the garment, even when it is deleted later
    await click('#saveLook', 1500)
    await click('.tile.on:has-text("Shirt or blouse") [data-change]'); await click('#addDelete', 900)
    await click('nav a[data-view=saved]', 1500); await pg.click('#panel button:has-text("Wear this")'); await wait(1800)
    check('a saved look brings back a deleted garment', 'Shirt or blouse' in await T('#wearing') and len(await stored()) == n, await T('#wearing'))
    # still there after closing the app
    before = await worn()
    await pg.reload(); await wait(3500)
    check('own clothes are kept for the next visit', await worn() == before and await count('#wearing [data-worn^=own_]') == before.count('own'), str(await worn()))
    # what is stored may be old or damaged
    await pg.evaluate("""() => { const a = JSON.parse(localStorage.getItem('wearperfect.own')); a.push(null, 7, { id: 'own_x', kind: 'hat', sizes: [] }, { id: '<b>', kind: 'tee', sizes: [{ size: 'M', chest: 100 }] }, { id: 'own_ok', kind: 'tee', cloth: 'gold', color: 'url(x)', name: '<img src=x onerror=alert(1)>', sizes: [{ size: 'M', chest: 104, waist: 'x' }] }); localStorage.setItem('wearperfect.own', JSON.stringify(a)); }""")
    await pg.reload(); await wait(3500); await click('[data-step="2"]', 900)
    check('damaged records are left out and the rest is made safe', await count('.tile[data-tile^=own_]') == n + 1 and await count('.tile img[src="x"]') == 0, str(await count('.tile[data-tile^=own_]')))
    await pg.evaluate("localStorage.setItem('wearperfect.own', '{broken')"); await pg.reload(); await wait(3000)
    check('a broken list does not stop the app', await count('#wearing') == 1 and await count('.tabs button') == 2)
    check('no errors with size charts', not errors, str(errors[:3]))
    await pg.close()

def drawn(top='#1f4d8a', dot=None, back=False, kind='png'):
    """A photo made by this file: someone in front of a wall, with a square printed on the clothes."""
    w, h = 300, 400; rgb = lambda c: bytes(int(c[i:i + 2], 16) for i in (1, 3, 5))
    WALL, SKIN, HAIR, LEG, TOP = map(rgb, ('#e6e6e6', '#b5805f', '#2a211c', '#2e4468', top)); DOT = rgb(dot) if dot else None; rows = []
    for y in range(h):
        row = bytearray(b'\0')
        for x in range(w):
            dx = abs(x - 150); body = 90 <= y < 290 and dx < 62; sleeve = 95 <= y < 190 and 62 <= dx < 62 + 34 * min(1, (y - 90) / 40)
            if body or sleeve: c = DOT if DOT and 165 < x < 200 and 130 < y < 165 else TOP
            elif y >= 285 and dx < 58: c = LEG
            elif 190 <= y < 300 and 74 < dx < 92: c = SKIN
            elif (dx * dx + (y - 50) ** 2) < 729: c = HAIR if back or y < 34 else SKIN
            elif 70 < y < 92 and dx < 15: c = SKIN
            else: c = WALL
            row += c
        rows.append(bytes(row))
    part = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(b''.join(rows))) + part(b'IEND', b'')

async def shop(b, photos=False, links=False):
    """Clothes from a product link, or only what the photos say and the same on a phone, or only one link after another. The shop, its answers and its photos are made up."""
    errors = []; asked = []
    front, back = drawn(dot='#f0d22c'), drawn(dot='#3fc05a', back=True)
    CDN = 'https://cdn.lumo-shop.com/'; CHART = 'Size\tChest (in)\tLength (in)\nS\t40\t27\nM\t42\t28\nL\t44\t29'
    full = {'link': 'https://www.lumo-shop.com/p/river-tee', 'site': 'lumo-shop.com', 'title': 'River <img src=x onerror="window.bad=1"> Tee', 'brand': 'Lumo', 'shop': 'Lumo', 'price': {'amount': 1299, 'coin': 'INR'}, 'colour': 'Blue', 'material': '100% Cotton', 'category': 'T-Shirts', 'person': 'male',
            'sizes': ['L', 'S', 'M'], 'about': '', 'details': [['Fit', 'Regular'], ['Wash', '<b>Cold</b>']], 'lines': [], 'photos': [{'url': CDN + 'front.png', 'alt': 'Front'}, {'url': CDN + 'back.png', 'alt': 'Back'}, {'url': CDN + 'gone.png', 'alt': ''}], 'charts': [CHART]}
    answer = {'now': full, 'status': 200, 'type': 'application/json'}; may_answer = asyncio.Event(); may_answer.set(); slow = asyncio.Event()
    other = drawn(top='#642837', dot='#3fc05a') if links else None   # the next item: a green square on its front
    async def start(w=1440, h=1000, **more):
        pg = await open_page(b, w, h, errors, claude=False, **more)
        async def api(r):
            asked.append(r.request.url)
            if 'photo=' in r.request.url: return await r.fulfill(status=502, content_type='application/json', body='{"problem":"gone"}')
            await may_answer.wait()
            await r.fulfill(status=answer['status'], content_type=answer['type'], body=json.dumps(answer['now']))
        async def cdn(r):
            asked.append(r.request.url + ' ' + str(r.request.headers.get('referer')))
            if 'gone' in r.request.url: return await r.fulfill(status=404, body='')
            if 'slow' in r.request.url: await slow.wait()
            await r.fulfill(body=back if 'back' in r.request.url else other if 'other' in r.request.url else front, content_type='image/png', headers={'access-control-allow-origin': '*'})
        await pg.route('**/api/shop?**', api); await pg.route(CDN + '**', cdn)
        await pg.click('[data-step="2"]'); await pg.wait_for_timeout(700)
        return pg
    pg = await start()
    T = lambda s: pg.inner_text(s)
    async def wait(ms=500): await pg.wait_for_timeout(ms)
    async def click(s, ms=500): await pg.click(s); await wait(ms)
    count = lambda s: pg.locator(s).count()
    stored = lambda: pg.evaluate("JSON.parse(localStorage.getItem('wearperfect.own') || '[]')")
    kept = lambda: pg.evaluate("new Promise(ok => { const r = indexedDB.open('wearperfect', 1); r.onsuccess = () => { const q = r.result.transaction('photos').objectStore('photos').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; })")
    # how many points of the picture have about this colour: yellow is only on the front, green only on the back
    PAINT = {'yellow': 'r > 150 && g > 120 && b < g * 0.55', 'green': 'g > 90 && g > r * 1.5 && g > b * 1.4'}
    async def seen(c): return await pg.evaluate("async test => { const i = new Image(); i.src = document.querySelector('#view').toDataURL(); await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, is = new Function('r', 'g', 'b', 'return ' + test); let n = 0; for (let k = 0; k < d.length; k += 4) if (is(d[k], d[k + 1], d[k + 2])) n++; return n; }", PAINT[c])
    marks = lambda: pg.eval_on_selector_all('[data-mark]', 'x => Object.fromEntries(x.map(e => [e.dataset.mark, e.textContent]))')
    LINK = 'Look at this https://www.lumo-shop.com/p/river-tee?utm_source=share&size=m'
    if photos:
        # sleeves: a photo with bare arms says short, the person can say long, and a number says more than both
        await click('#addOwn'); await click('[data-kind=shirt]'); await pg.set_input_files('#addPhotos', [{'name': 'a.png', 'mimeType': 'image/png', 'buffer': front}]); await pg.wait_for_selector('.dots', timeout=30000); await wait(1500)
        check('the figure waits for the sizes', await count('#trialName') == 0 and await count('#photoPeek img') == 1); await click('.seg [data-v=cm] >> nth=-1', 800); await pg.fill('#c-chest', '53'); await pg.wait_for_selector('#trialName', timeout=30000); await wait(900)
        arms = lambda: pg.evaluate("WP.garment('own_trial').sizes.male[WP.garment('own_trial').order[0]].sleeve"); pressed = lambda: pg.get_attribute('#sleeveAsk [data-v=short]', 'aria-pressed')
        check('bare arms in the photo: short sleeves, called a guess', await pressed() == 'true' and 'A guess' in await T('#sleeveAsk') and await arms() == 24, str(await arms()))
        await pg.locator('#sleeveAsk').scroll_into_view_if_needed(); await pg.screenshot(path=str(OUT / 'shop-sleeves.png'))
        await click('#sleeveAsk [data-v=long]', 1500); check('long, when the person says so', await pressed() == 'false' and 'A guess' not in await T('#sleeveAsk') and await arms() > 50, str(await arms()))
        await click('[data-pic="0"]', 900); check('a photo that is taken off leaves the figure too', await count('#trialName') == 0 and await seen('yellow') < 20); await click('[data-pic="0"]', 2000); check('another look at the photo does not change that', await pressed() == 'false' and await arms() > 50, str(await arms()))
        await pg.fill('#c-chest', '55'); await wait(1800); check('the figure follows the sizes while they are typed', await pg.evaluate("WP.garment('own_trial').own.sizes[0].chest") == 110); await click('#sleeveAsk [data-v=short]', 1200)
        await click('#addSave', 1800); mine = (await stored())[-1]; check('it is kept with the clothes', mine.get('short') is True and mine['sizes'][0]['chest'] == 110, json.dumps(mine)[:300])

        # a shirt kept by an earlier version, with its dots on a small piece, is cut again by itself
        old = await pg.evaluate('''async () => { const list = JSON.parse(localStorage.getItem('wearperfect.own')), s = list[list.length - 1], db = await new Promise(ok => { const r = indexedDB.open('wearperfect', 1); r.onsuccess = () => ok(r.result); }), ask = r => new Promise(ok => { r.onsuccess = () => ok(r.result); }), box = () => db.transaction('photos', 'readwrite').objectStore('photos');
          const row = await ask(box().get(s.photo)), was = JSON.stringify(row.frontPhoto.dots); delete row.made; delete row.trim; row.colour = '#aabbcc'; row.frontPhoto = { photo: row.frontPhoto.photo, dots: [[0.5, 0.5], [0.66, 0.5], [0.66, 0.7], [0.5, 0.7], [0.5, 0.4]] }; await ask(box().put(row, s.photo)); delete s.short; s.color = '#aabbcc'; localStorage.setItem('wearperfect.own', JSON.stringify(list)); return was; }''')
        await pg.reload(); again = {}
        for _ in range(40):
            await wait(500); again = (await stored())[-1]
            if again['color'] != '#aabbcc': break
        row = await pg.evaluate('''async id => { const db = await new Promise(ok => { const r = indexedDB.open('wearperfect', 1); r.onsuccess = () => ok(r.result); }), r = db.transaction('photos').objectStore('photos').get(id); return new Promise(ok => { r.onsuccess = () => ok([r.result.made, JSON.stringify(r.result.frontPhoto.dots)]); }); }''', again['photo'])
        check('clothes from an earlier version repair themselves', again['color'] != '#aabbcc' and again.get('short') is True and row[0] == 4 and abs(json.loads(row[1])[0][0] - json.loads(old)[0][0]) < 0.06, str([again['color'], again.get('short'), row, old]))
        await pg.close()

        # on a phone
        answer.update(now=full, status=200)
        pg = await start(390, 800, has_touch=True, is_mobile=True, device_scale_factor=2); await click('#addOwn'); await pg.fill('#shopLink', LINK); await pg.tap('#readLink'); await pg.wait_for_selector('.dots', timeout=30000); await wait(2500)
        check('phone: nothing sticks out at the side', await pg.evaluate('document.documentElement.scrollWidth') <= 390, str(await pg.evaluate('document.documentElement.scrollWidth')))
        size = await pg.evaluate("[...document.querySelectorAll('.grip, .shot, #readLink, .addshots')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()).filter(r => r.width < 40 || r.height < 40).length"); check('phone: everything is large enough for a finger', size == 0, str(size))
        await pg.locator('.dots').scroll_into_view_if_needed(); await wait(300); top = await pg.evaluate('scrollY'); box = await pg.locator('.grip').nth(0).bounding_box(); cdp = await pg.context.new_cdp_session(pg)
        touch = lambda t, x=0, y=0: cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if t == 'touchEnd' else [{'x': x, 'y': y}]})
        x, y = box['x'] + 22, box['y'] + 22; await touch('touchStart', x, y)
        for i in range(1, 6): await touch('touchMove', x + 4 * i, y + 8 * i); await wait(40)
        await pg.screenshot(path=str(OUT / 'shop-phone.png')); await touch('touchEnd'); await wait(800); now = await pg.locator('.grip').nth(0).bounding_box()
        check('phone: a finger moves the dot, not the page', abs(now['y'] - box['y'] - 40) < 4 and await pg.evaluate('scrollY') == top, str([box['y'], now['y'], top, await pg.evaluate('scrollY')]))
        await pg.tap('#addSave'); await wait(2000); check('phone: it is on', await count('.tile.on[data-tile^=own_]') == 1); await pg.screenshot(path=str(OUT / 'shop-phone-on.png')); await pg.close()
        odd = [e for e in errors if 'Failed to load resource' not in e]; check('no errors with photos', not odd, str(odd[:3]))
        return

    if links:
        # one link after another: nothing of the item before may stay on the figure
        pic = lambda name: {'url': CDN + name + '.png', 'alt': name}
        item = lambda title, photos, **more: dict(full, link='https://www.lumo-shop.com/p/' + title.lower().replace(' ', '-'), title=title, photos=[pic(x) for x in photos], **more)
        async def read(it, ready='.dots', ms=2500):
            answer.update(now=it, status=200); await pg.fill('#shopLink', it['link']); await pg.click('#readLink'); await pg.wait_for_function('t => (document.querySelector("#found b") || {}).textContent === t', arg=it['title'])
            if ready: await pg.wait_for_selector(ready, timeout=30000)
            await wait(ms)
        worn = lambda: pg.evaluate("[...document.querySelectorAll('.shot[aria-pressed=true] img')].map(i => i.closest('button').getAttribute('aria-label').split(': ').pop())")
        river, hill = item('River Tee', ['front', 'back']), item('Hill Tee', ['other'])
        await click('#addOwn'); await read(river); a = (await seen('yellow'), await seen('green')); await click('#photos .seg [data-v=back]', 900)
        await read(hill); c = (await seen('yellow'), await seen('green'))
        check('a second link brings its own photo', a[0] > 60 and c[0] < 20 and c[1] > 60 and await worn() == ['other'] and await count('.shot[data-pic]') == 1, str([a, c, await worn()]))
        await pg.screenshot(path=str(OUT / 'shop-second.png'))
        await read(item('Lake Tee', []), None); c = (await seen('yellow'), await seen('green')); check('without photos, nothing of the item before stays', c[0] < 20 and c[1] < 20 and await count('.dots') == 0 and await count('#trialName') == 0, str(c))
        await click('#addBack', 600); await click('#addOwn'); await read(item('Slow Tee', ['slow']), None, 600); await read(hill, None, 600); slow.set()
        await pg.wait_for_selector('.dots', timeout=30000); await wait(3000); c = (await seen('yellow'), await seen('green'))
        check('also when its photos were still on their way', c[0] < 20 and c[1] > 60 and await worn() == ['other'] and 'Looking' not in await T('#photos'), str([c, await worn()]))
        # a photo the person added stays
        await click('#addBack', 600); await click('#addOwn'); await pg.set_input_files('#addPhotos', [{'name': 'a.png', 'mimeType': 'image/png', 'buffer': front}]); await pg.wait_for_selector('.dots', timeout=30000); await wait(1500)
        await read(hill); c = (await seen('yellow'), await seen('green')); check('a photo from the phone stays when a link is read', c[0] > 60 and c[1] < 20 and await count('.shot[data-pic]') == 2 and 'guess' in (await T('#photos')).lower(), str(c))
        # a page with two size tables: the sizes of people, and the sizes of the clothes
        BODY = 'Size\tTo fit chest (cm)\nS\t81-86\nM\t91-97\nL\t102-107'
        for charts in ([BODY, CHART], [CHART, BODY]):
            await click('#addBack', 600); await click('#addOwn'); await read(item('Two Tables Tee', [], charts=charts), '#chartSeen', 500)
            check('the table of the clothes is taken, not that of people' + (', also when it comes first' if charts[0] is CHART else ''), 'M 42 28' in ' '.join((await T('#chartSeen')).split()), ' '.join((await T('#chartSeen')).split())[:120])
        await click('#addBack', 600); await click('#addOwn'); await read(item('One Table Tee', [], charts=[BODY]), '#chartSeen', 500); check('a table of people alone is still used', 'M 94' in ' '.join((await T('#chartSeen')).split()), ' '.join((await T('#chartSeen')).split())[:120])
        await pg.close(); odd = [e for e in errors if 'Failed to load resource' not in e]; check('no errors with one link after another', not odd, str(odd[:3]))
        return

    # a shop that can be read, with a size table and photos
    await click('#addOwn'); may_answer.clear()   # the shop answers only when the test has looked at the waiting form
    await click('#readLink', 200); check('an empty link is asked for', 'paste the link' in await T('#toast'), await T('#toast'))
    await pg.fill('#shopLink', 'a nice shirt'); await click('#readLink', 200); check('words without a link are not sent', 'No link' in await T('#toast') and not asked, await T('#toast'))
    await pg.fill('#shopLink', LINK); await click('#readLink', 150)
    check('it says that it is reading', 'Reading' in await T('#shopSaid') and await pg.is_disabled('#readLink'), await T('#shopSaid'))
    await click('#addSave', 200); check('nothing is added while it reads', 'still being read' in await T('#toast') and await count('#addForm') == 1); may_answer.set()
    await pg.wait_for_selector('.dots', timeout=30000); await wait(2500)
    check('only the link is sent, without what follows people around', asked[0].endswith('page=https%3A%2F%2Fwww.lumo-shop.com%2Fp%2Friver-tee%3Fsize%3Dm') and sum('page=' in a for a in asked) == 1, asked[0])
    check('the shop does not learn where its photos are used', all(a.endswith(' None') for a in asked if a.startswith(CDN)), str(asked[1:3]))
    check('the shop is shown with brand, price and link', 'Lumo, ₹1,299' in await T('#found') and await pg.get_attribute('#found a', 'rel') == 'noopener noreferrer', await T('#found'))
    check('text from a shop stays text', '<img src=x' in await T('#found') and await pg.evaluate('window.bad === undefined'))
    await click('#shopFacts summary', 200); said = ' '.join((await T('#shopFacts')).split()); check('everything the shop says can be read', 'Made of 100% Cotton' in said and 'Fit Regular' in said and 'Wash <b>Cold</b>' in said, said)
    check('each answer says where it came from', await marks() == {'kind': 'From the shop: tee', 'cloth': 'From the shop: 100% cotton', 'sizes': 'From the shop'}, str(await marks()))
    check('the size table is filled in', 'M 42 28' in ' '.join((await T('#chartSeen')).split()), await T('#chartSeen'))
    check('a front and a back were picked, and called a guess', await pg.get_attribute('[data-pic="0"]', 'aria-pressed') == 'true' and 'guess' in (await T('#photos')).lower())
    shown = await seen('yellow'); check('the big figure shows it before it is saved, and says so', shown > 60 and await T('#trialName') == 'Not saved yet' and not await pg.locator('#verdict').is_visible() and await count('#sleeveAsk') == 0, str(shown))
    help_ = ' '.join((await T('#dotHelp')).split()); check('the dots are explained, each colour with its place', all(x in help_ for x in ('What are the dots for?', 'Blue dot: the middle of the neck', 'Two red dots at the top: just under the arms', 'Two red dots at the bottom: the bottom corners')) and await count('#dotHelp i.blue') == 1 and await count('#dotHelp i.red') == 2, help_)
    await pg.screenshot(path=str(OUT / 'shop-form.png'))
    await click('#photos .seg [data-v=back]', 1500); check('the photo with only hair is the back', await pg.get_attribute('[data-pic="1"]', 'aria-pressed') == 'true')
    check('a photo that cannot be opened is left out', await pg.locator('[data-pic="2"]').is_hidden())
    await click('#photos .seg [data-v=front]', 1500)
    # the dots
    peek = lambda: pg.get_attribute('#photoPeek img', 'src'); before = await peek()
    box = await pg.locator('.grip').nth(2).bounding_box(); await pg.locator('.grip').nth(2).scroll_into_view_if_needed(); box = await pg.locator('.grip').nth(2).bounding_box(); x, y = box['x'] + 22, box['y'] + 22
    await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x - 30, y - 40, steps=4); await wait(100)
    check('the place under the finger is shown larger while dragging', await pg.locator('.glass').is_visible()); await pg.mouse.up(); await wait(1200)
    moved = await pg.locator('.grip').nth(2).bounding_box(); check('a dot can be dragged', abs(moved['x'] - box['x'] + 30) < 2 and abs(moved['y'] - box['y'] + 40) < 2 and not await pg.locator('.glass').is_visible(), str(moved))
    after = await peek(); check('and the small picture follows', after != before)
    await pg.focus('.grip >> nth=2'); [await pg.keyboard.press(k) for k in ('ArrowRight', 'ArrowDown')]; await wait(1000); nudged = await pg.locator('.grip').nth(2).bounding_box()
    check('the arrow keys move it too', nudged['x'] > moved['x'] + 1 and nudged['y'] > moved['y'] + 1 and await pg.evaluate("document.activeElement.classList.contains('grip')") and await peek() != after)
    await click('#addSave', 1800)
    tile = '.tile.on[data-tile^=own_]'; words = await T(tile)
    check('it is put on, with its best size', 'Lumo, ₹1,299' in words and await count(tile + ' [data-size]') == 3 and await count(tile + ' [data-size].best') == 1, words)
    link = pg.locator(tile + ' [data-shop]'); check('the way back to the shop is safe', await link.get_attribute('href') == full['link'] and await link.get_attribute('target') == '_blank' and await link.get_attribute('rel') == 'noopener noreferrer')
    f = (await seen('yellow'), await seen('green')); check('the print of the front photo is on the front', f[0] > 60 and f[1] < 20, str(f))
    for _ in range(4): await click('[data-tool=turn]', 250)
    await wait(1200); r = (await seen('yellow'), await seen('green')); check('and the print of the back photo is on the back', r[1] > 60 and r[0] < 20, str(r))
    await pg.screenshot(path=str(OUT / 'shop-back.png'))
    spec = (await stored())[0]; check('the photo is not in the list of sizes', len(json.dumps(spec)) < 2000 and await kept() == [spec['photo']], json.dumps(spec)[:200])
    # the next visit, and a change
    await pg.reload(); await wait(2000); again = 0
    for _ in range(40):   # a slow computer needs longer to draw it
        again = await seen('yellow')
        if again > 60: break
        await wait(500)
    check('the photo is still there on the next visit', again > 60, str(again))
    await click('[data-step="2"]', 800); await click(tile + ' [data-change]', 2500)
    check('its photos and dots come back to be changed', await count('.shot[data-pic]') == 2 and await count('.grip') == 5 and 'Lumo' in await T('#found') and await count('#shopLink') == 0)
    await click('#addSave', 1500); check('saving without a change keeps the photo', (await stored())[0] == spec)
    await click(tile + ' [data-change]', 2000); await click('.shot[aria-pressed=true]', 400); await click('#photos .seg [data-v=back]', 800); await click('.shot[aria-pressed=true]', 400)
    check('without photos there are colours again', await count('.swatches') == 1 and await count('.dots') == 0); await click('#addSave', 1500); check('and the photo is off', 'photo' not in (await stored())[0] and await seen('yellow') < 20)
    await pg.reload(); await wait(3500); check('a photo that nothing uses is thrown away', await kept() == [], str(await kept()))

    # the same without a size chart: it is not accepted
    answer.update(now=dict(full, charts=[], title='River Tee'), wait=0); await click('[data-step="2"]', 800); await click('#addOwn'); await pg.fill('#shopLink', LINK); await pg.press('#shopLink', 'Enter'); await pg.wait_for_selector('.dots', timeout=30000); await wait(1500)
    note = await T('#noChart'); check('a missing size chart is said at once', all(x in note for x in ('No size chart was found', 'cannot be put on', 'S, M and L')) and 'Needed' in await T('#chartHead'), note)
    check('nothing goes on the figure without it', await count('#trialName') == 0 and await seen('yellow') < 20 and await count('#photoPeek img') == 1, str(await seen('yellow')))
    check('and there is no way round it', await count('#addForm [data-v=none]') == 0 and await count('#addForm [data-v=one]') == 0)
    had = len(await stored()); await click('#addSave', 600)
    check('it is not put on', 'needs its size chart' in await T('#toast') and await count('#toast button') == 0 and await count('#addForm') == 1 and len(await stored()) == had and await pg.evaluate("document.activeElement.id") == 'chartText', await T('#toast'))
    await pg.evaluate("window.scrollTo(0, 0); document.activeElement.blur()"); await click('#toChart', 400); check('the button leads to the place for it', await pg.evaluate("document.activeElement.id") == 'chartText')
    await pg.fill('#chartText', CHART); await wait(1200); check('a chart that is typed is read in the right way, and typing can go on', await count('#addForm [data-v=round][aria-pressed=true]') == 1 and await pg.evaluate("document.activeElement.id") == 'chartText', await T('#chartSeen')); await wait(1500)
    check('with it, the figure shows it and the note is gone', await count('#trialName') == 1 and await seen('yellow') > 60 and await count('#noChart') == 0, str(await seen('yellow')))
    await click('#addSave', 1800); words = await T(tile); check('and then it is put on, with its best size', 'River Tee' in words and await count(tile + ' [data-size].best') == 1, words)
    # a saved look keeps the photo, also when the clothes are deleted
    await click('#saveLook', 1500); await click('[data-step="2"]', 700); await click(tile + ' [data-change]', 1500); check('something from a shop is changed by its chart', await count('#addForm [data-v=one]') == 0 and 'M' in await pg.input_value('#chartText')); await click('#addDelete', 900); await pg.reload(); await wait(3500)
    await click('nav a[data-view=saved]', 2500); check('a saved look names it', 'River Tee' in await T('#panel .look'), await T('#panel .look'))
    await pg.click('#panel button:has-text("Wear this")'); await wait(2500); check('and brings its photo back', await seen('yellow') > 60, str(await seen('yellow')))
    # clothes kept from when a size chart was not needed: still there, but only worn when it is added
    await pg.evaluate("""() => { const own = JSON.parse(localStorage.getItem('wearperfect.own')), s = own[own.length - 1]; s.sizes = []; s.unsized = true; s.name = 'Old Tee'; localStorage.setItem('wearperfect.own', JSON.stringify(own));
        const v = JSON.parse(localStorage.getItem('wearperfect.visit')); v.worn.top = { id: s.id, size: '~4' }; localStorage.setItem('wearperfect.visit', JSON.stringify(v)); }"""); await pg.reload(); await wait(3000); await click('[data-step="2"]', 700)
    old = '.tile[data-tile^=own_]:has-text("Old Tee")'; words = await T(old)
    check('old clothes without sizes are kept, but not worn', 'Size not known' in words and 'size chart' in words and await count(tile) == 0 and 'Old Tee' not in await T('#wearing'), words)
    await click(old + ' [data-wear]', 2500); check('their button asks for the chart', await count('#addForm') == 1 and await count('#noChart') == 1 and await count('#trialName') == 0)
    await pg.fill('#chartText', CHART); await wait(1200); await click('#addSave', 1800); check('and then they are worn', 'Old Tee' in await T(tile) and await count(tile + ' [data-size]') == 3 and await seen('yellow') > 60, await T('#wearing'))

    # shops that cannot be read, and the other way to add it
    M = 'Gant Men Wine Regular Fit Solid Pure Cotton Shirt https://www.myntra.com/mailers/shirts/gant/gant-men-wine-regular-fit-solid-pure-cotton-shirt/45446582/buy?utm_source=social_share&shared=true'
    await click('[data-step="2"]', 700); await click('#addOwn')
    for code, status, words in [('refused', 403, 'Myntra does not let other apps read its pages.'), ('busy', 503, 'did not let the app in just now'), ('missing', 404, 'no page at this link'), ('slow', 504, 'took too long'), ('nothing', 422, 'No clothes were found'), ('gone', 502, 'did not answer'), ('many', 429, 'Wait a minute')]:
        answer.update(now={'problem': code}, status=status); await pg.fill('#shopLink', M); await click('#readLink', 500)
        check('a plain message when a shop says: ' + code, words in await T('#shopProblem') and (await count('#shopProblem button:has-text("Try again")') == 1) == (code in ['busy', 'slow', 'gone', 'many']), await T('#shopProblem b'))
    answer.update(now='x', status=404, type='text/html'); await click('#readLink', 500); check('a copy of the app without the reader says so', 'cannot read links' in await T('#shopProblem'), await T('#shopProblem b'))
    answer.update(now={'problem': 'refused'}, status=403, type='application/json'); await click('#readLink', 500)
    check('the words in the link are used all the same', await marks() == {'kind': 'From the link: shirt', 'cloth': 'From the link: cotton', 'color': 'From the link: wine'} and await pg.input_value('#c-name') == 'Gant Wine Shirt', str(await marks()) + await pg.input_value('#c-name'))
    await pg.screenshot(path=str(OUT / 'shop-refused.png'))
    await click('#useWords', 200); check('empty words are asked for', 'paste the words' in await T('#toast'))
    await pg.fill('#shopWords', 'GANT\nMen Wine Regular Fit Solid Pure Cotton Shirt\nMaterial & Care\n60% Linen 40% Cotton\nSleeve Length\nLong Sleeves\n' + CHART); await click('#useWords', 400)
    check('pasted words fill in the cloth and the sizes', await pg.input_value('#clothPick') == 'linen' and 'L 44 29' in ' '.join((await T('#chartSeen')).split()) and 'sizes were found' in await T('#toast'), await T('#toast'))
    await pg.set_input_files('#addPhotos', [{'name': 'notes.jpg', 'mimeType': 'image/jpeg', 'buffer': b'not a photo'}]); await wait(600); check('a file that is no photo is refused', 'could not be opened' in await T('#toast') and await count('.shot[data-pic]') == 0)
    await pg.set_input_files('#addPhotos', [{'name': 'a.png', 'mimeType': 'image/png', 'buffer': drawn(top='#642837', dot='#f0d22c')}]); await pg.wait_for_selector('.dots', timeout=30000); await wait(1500)
    n = len(asked); await click('#addSave', 1800); own_ = (await stored())[-1]
    check('a photo from the phone is put on', await seen('yellow') > 60 and own_['shop']['link'].startswith('https://www.myntra.com/') and own_['cloth'] == 'linen' and len(own_['sizes']) == 3, json.dumps(own_)[:300])
    check('and it never leaves the device', len(asked) == n)
    # trousers take the cloth only; changing the kind asks for other places
    await click('#addOwn'); await click('[data-kind=jeans]'); await pg.set_input_files('#addPhotos', [{'name': 'a.png', 'mimeType': 'image/png', 'buffer': front}]); await pg.wait_for_selector('.dots', timeout=30000); await wait(1200)
    check('trousers ask for a piece of the cloth', await count('.grip') == 4 and 'put it on one leg' in await T('#dotHelp') and await count('#dotHelp i.blue') == 0 and await count('#photos .seg') == 0); await click('[data-kind=dress]', 1500); check('a dress asks for its own dots', await count('.grip') == 5)
    n = len(await stored()); await click('#addBack', 800); check('going back adds nothing', len(await stored()) == n and await count('#addForm') == 0, str(len(await stored())))
    check('and the figure wears its own clothes again', await count('#trialName') == 0 and await pg.locator('#verdict').is_visible() and await pg.evaluate("WP.OWN.every(g => g.id !== 'own_trial')"))
    await pg.close()
    odd = [e for e in errors if 'Failed to load resource' not in e]; check('no errors with clothes from a shop', not odd, str(odd[:3]))

PARTS = {'walk': walk, 'shop': shop, 'photos': lambda b: shop(b, True), 'links': lambda b: shop(b, links=True), 'staff': staff, 'yours': yours, 'web': web, 'own': own, 'charts': charts, 'memory': memory}
PARTS.update({str(w): (lambda b, w=w, h=h: width(b, w, h)) for w, h in [(360, 640), (390, 800), (700, 900), (760, 900), (1100, 800)]})
async def main():
    chosen = sys.argv[1:] or list(PARTS)
    async with async_playwright() as p:
        for name in chosen:
            b = await p.chromium.launch(executable_path=CHROME, args=ARGS)
            await PARTS[name](b)
            await b.close()
    print('\nFAILED:' if fails else '\nall UI checks passed', fails if fails else '')
    sys.exit(1 if fails else 0)
asyncio.run(main())
