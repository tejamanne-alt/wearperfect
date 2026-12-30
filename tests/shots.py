"""Shared browser setup for tests/ui.py. THREE_DIR, CHROME and SHOTS_DIR override the defaults."""
import asyncio, os, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
V = pathlib.Path(os.environ.get('THREE_DIR', ROOT / 'node_modules/three'))
OUT = pathlib.Path(os.environ.get('SHOTS_DIR', '/tmp/wearperfect-shots')); OUT.mkdir(parents=True, exist_ok=True)
# Use an installed Chrome if there is one, else the Chromium that Playwright downloads.
CHROME = os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
MOCK = """
window.__db = new Map(); window.__dl = []; const subs = [];
const emit = () => subs.forEach(([p, cb]) => cb({docs:[...window.__db].filter(([k]) => k.startsWith(p+'/') && k.slice(p.length+1).indexOf('/')<0).map(([k,v]) => ({id:k.split('/').pop(), data:()=>structuredClone(v)}))}));
const db = { collection: p => ({ onSnapshot: cb => { subs.push([p, cb]); setTimeout(emit, 20); } }), doc: p => ({ set: async d => { window.__db.set(p, structuredClone(d)); emit(); }, delete: async () => { window.__db.delete(p); emit(); } }) };
window.claude = { use: async n => n === 'db' ? db : n === 'user' ? { id: async () => 'u1', canEdit: async () => true } : { save: async (o) => { window.__dl.push({ filename: o.filename, size: o.data.size ?? o.data.length }); } } };
"""
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
async def open_page(b, w, h, errors, hash='', claude=True, **device):
    """claude=False opens the app as an ordinary web page, without the stand-in for the Claude host."""
    pg = await b.new_page(**{'viewport': {'width': w, 'height': h}, **device})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    async def route(r):
        u = r.request.url
        if u.startswith('http://app.test/'):
            f = ROOT / (u.split('app.test/')[1].split('#')[0].split('?')[0] or 'index.html')
            if not f.exists(): return await r.fulfill(status=204, body='')
            return await r.fulfill(path=str(f))
        if 'three@0.128.0/' in u: return await r.fulfill(path=str(V / u.split('three@0.128.0/')[1]), content_type='application/javascript')
        if 'fonts.g' in u: return await r.fulfill(status=200, content_type='text/css', body='')
        return await r.fulfill(status=204, body='')
    await pg.route('**/*', route)
    if claude: await pg.add_init_script(MOCK)
    await pg.goto('http://app.test/index.html' + hash); await pg.wait_for_timeout(3000)
    return pg
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=ARGS)
        errors = []
        for name, w, h in [('desktop', 1440, 1000), ('panel', 900, 1000), ('phone', 390, 800)]:
            pg = await open_page(b, w, h, errors)
            await pg.screenshot(path=str(OUT / f'{name}.png'))
            await pg.screenshot(path=str(OUT / f'{name}-full.png'), full_page=True)
            print(name, 'scrollWidth', await pg.evaluate('document.documentElement.scrollWidth'))
            await pg.close()
        print('errors:', errors[:8])
        await b.close()
if __name__ == '__main__':
    asyncio.run(main())
