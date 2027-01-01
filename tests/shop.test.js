/* Clothes from a product link: node tests/shop.test.js
   The rules of robots.txt, which addresses may be opened, what a page says, and the public function as a whole.
   Nothing here goes on the internet: names, answers and pages are made up. */
const assert = require('assert'), http = require('http'), https = require('https'), dns = require('dns'), zlib = require('zlib');
const { rulesFor, allows } = require('../api/_lib/robots.js'), web = require('../api/_lib/web.js'), { read, isProduct } = require('../api/_lib/page.js'), { makeShop, pictureType } = require('../api/_lib/shop.js');
const fails = async (what, code, why) => { try { await what; } catch (e) { return assert.strictEqual(e.code, code, why + ': ' + e.code); } assert.fail(why + ': it went through'); };

/* ---------- robots.txt ---------- */
const may = (text, path) => allows(rulesFor(text, 'ProductLinkReader'), path);
assert(may('', '/a')); assert(may('User-agent: *\nDisallow:', '/a'), 'an empty rule forbids nothing');
assert(!may('User-agent: *\nDisallow: /', '/a')); assert(!may('USER-AGENT:*\r\nDISALLOW:/shop # no', '/shop/1')); assert(may('User-agent: *\nDisallow: /shop', '/help'));
assert(may('User-agent: BadBot\nDisallow: /', '/a'), 'rules for another reader'); assert(!may('User-agent: BadBot\nUser-agent: *\nDisallow: /', '/a'), 'two names over one group');
assert(!may('User-agent: *\nAllow: /\n\nUser-agent: productlinkreader\nDisallow: /', '/a'), 'its own name comes before everyone');
assert(may('User-agent: *\nDisallow: /\nAllow: /products/', '/products/x'), 'the longest rule wins'); assert(may('User-agent: *\nDisallow: /a\nAllow: /a', '/a'), 'of two equal ones the kind one');
assert(!may('User-agent: *\nDisallow: /*?sort=', '/c/tees?sort=1')); assert(!may('User-agent: *\nDisallow: /*.pdf$', '/x/y.pdf')); assert(may('User-agent: *\nDisallow: /*.pdf$', '/x/y.pdf?a')); assert(may('User-agent: *\nDisallow: /buy$', '/buy/now'));
assert(!may('User-agent: *\nDisallow: /%e0%a4', '/%E0%A4%95')); assert(!may('User-agent: *\nSitemap: https://a.b/c\nDisallow: /', '/a'), 'a sitemap line does not end a group');
{ const t = Date.now(); may('User-agent: *\nDisallow: /' + '*a'.repeat(900) + '$', '/' + 'a'.repeat(1900) + 'b'); assert(Date.now() - t < 200, 'no pattern takes long'); }

/* ---------- Which addresses may be opened ---------- */
assert.strictEqual(web.address('http://shop.com/a?b=1#c').href, 'https://shop.com/a?b=1'); assert.strictEqual(web.address('/b', 'https://shop.com/a').href, 'https://shop.com/b');
for (const bad of ['', 'shirt', 'ftp://shop.com/', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'https://shop.com:8443/', 'http://shop.com:8080/', 'https://me:pw@shop.com/', 'https://localhost/', 'https://app.localhost/', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://017700000001/',
  'https://[::1]/', 'https://[::ffff:127.0.0.1]/', 'https://169.254.169.254/latest/meta-data', 'https://metadata.google.internal/', 'https://printer.local/', 'https://router.lan/', 'https://intranet/', 'https://db.internal./', 'https://shop.com/' + 'a'.repeat(2100)]) assert.throws(() => web.address(bad), e => e.code === 'address', 'must be refused: ' + bad.slice(0, 50));
for (const ip of ['0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '127.9.9.9', '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.168.1.1', '192.0.2.1', '198.18.0.1', '203.0.113.9', '224.0.0.1', '255.255.255.255', '::', '::1', '::ffff:10.0.0.1', '::ffff:8.8.8.8', '64:ff9b::a00:1', 'fc00::1', 'fd12::1', 'fe80::1', 'ff02::1', '2001:db8::1', '2002:7f00:1::', '100::1', '', 'x']) assert(!web.isPublic(ip), 'not public: ' + ip);
for (const ip of ['8.8.8.8', '172.32.0.1', '172.15.0.1', '192.167.1.1', '100.128.0.1', '11.0.0.1', '2606:4700::1', '2a00:1450:4001::1']) assert(web.isPublic(ip), 'public: ' + ip);

/* ---------- Following a link, with made-up answers ---------- */
/* site: { 'https://host/path': { status, type, to, body } }; what is missing is 404 */
function pretend(site) {
  const asked = [], ask = async url => { asked.push(url.href); const a = site[url.href] || { status: 404 }; if (a.fail) throw new web.Problem(a.fail); return { status: a.status || 200, type: a.type || 'text/html', to: a.to, body: a.body === undefined ? null : Buffer.from(a.body) }; };
  return { asked, ask, get: url => web.makeReader(ask).read(url, { ms: 5000, max: 1e6, types: ['text/html'] }) };
}
const OPEN = { body: 'User-agent: *\nAllow: /', type: 'text/plain' }, SHUT = { body: 'User-agent: *\nDisallow: /', type: 'text/plain' };
async function following() {
  let s = pretend({ 'https://a.com/robots.txt': OPEN, 'https://a.com/p': { body: 'hi' } });
  assert.strictEqual((await s.get('http://a.com/p')).body.toString(), 'hi'); assert.deepStrictEqual(s.asked, ['https://a.com/robots.txt', 'https://a.com/p']);
  assert.strictEqual((await pretend({ 'https://a.com/p': { body: 'hi' } }).get('https://a.com/p')).body.toString(), 'hi', 'no robots.txt, no rules');
  s = pretend({ 'https://a.com/robots.txt': SHUT, 'https://a.com/p': { body: 'hi' } });
  await fails(s.get('https://a.com/p'), 'refused', 'a shop that says no'); assert.deepStrictEqual(s.asked, ['https://a.com/robots.txt'], 'then its page is never opened');
  for (const [answer, code] of [[{ status: 403 }, 'refused'], [{ status: 429 }, 'refused'], [{ body: '<!DOCTYPE html><p>Are you human?' }, 'refused'], [{ status: 500 }, 'busy'], [{ fail: 'gone' }, 'gone'], [{ fail: 'slow' }, 'slow'], [{ fail: 'address' }, 'address']]) {
    s = pretend({ 'https://a.com/robots.txt': answer, 'https://a.com/p': { body: 'hi' } }); await fails(s.get('https://a.com/p'), code, 'robots.txt ' + JSON.stringify(answer)); assert(!s.asked.includes('https://a.com/p'), 'without clear rules nothing is opened');
  }
  for (const [answer, code] of [[{ status: 404 }, 'missing'], [{ status: 410 }, 'missing'], [{ status: 403 }, 'refused'], [{ status: 401 }, 'refused'], [{ status: 429 }, 'busy'], [{ status: 503 }, 'busy'], [{ status: 500 }, 'gone'], [{ status: 200 }, 'nothing']])
    await fails(pretend({ 'https://a.com/robots.txt': OPEN, 'https://a.com/p': answer }).get('https://a.com/p'), code, 'page ' + JSON.stringify(answer));
  /* every step of a redirect is checked like the first */
  for (const to of ['https://127.0.0.1/', 'http://169.254.169.254/latest', 'https://localhost/x', 'https://b.com:444/', 'file:///etc/passwd', 'https://x.internal/']) {
    s = pretend({ 'https://a.com/robots.txt': OPEN, 'https://a.com/p': { status: 302, to } }); await fails(s.get('https://a.com/p'), 'address', 'sent on to ' + to); assert.strictEqual(s.asked.length, 2);
  }
  await fails(pretend({ 'https://a.com/robots.txt': { status: 301, to: 'https://10.0.0.1/robots.txt' } }).get('https://a.com/p'), 'address', 'robots.txt that sends on to an inside address');
  s = pretend({ 'https://a.com/robots.txt': OPEN, 'https://a.com/p': { status: 301, to: 'https://b.com/q' }, 'https://b.com/robots.txt': SHUT, 'https://b.com/q': { body: 'hi' } });
  await fails(s.get('https://a.com/p'), 'refused', 'the next shop has its own rules'); assert(!s.asked.includes('https://b.com/q'));
  s = pretend({ 'https://a.com/robots.txt': { body: 'User-agent: *\nDisallow: /hidden', type: 'text/plain' }, 'https://a.com/p': { status: 301, to: '/hidden/1' } }); await fails(s.get('https://a.com/p'), 'refused', 'a page behind a redirect');
  s = pretend({ 'https://a.com/robots.txt': OPEN, 'https://a.com/p': { status: 302, to: '/p' } }); await fails(s.get('https://a.com/p'), 'gone', 'a circle'); assert(s.asked.length < 8);
  s = pretend({ 'https://a.com/robots.txt': OPEN, 'https://a.com/p': { body: 'hi' } }); const r = web.makeReader(s.ask); for (let i = 0; i < 3; i++) await r.read('https://a.com/p', { ms: 5000 });
  assert.strictEqual(s.asked.filter(u => u.endsWith('robots.txt')).length, 1, 'the rules are kept for a while');
}

/* ---------- The real connection: names, size and time ---------- */
async function connecting() {
  const realLookup = dns.lookup, realRequest = https.request, look = (list, options) => new Promise(ok => { dns.lookup = (h, o, cb) => Array.isArray(list) ? cb(null, list) : cb(list); web.lookup('shop.com', options || { all: true }, (e, a) => ok(e ? e.code : a)); });
  const v4 = a => ({ address: a, family: 4 });
  try {
    assert.strictEqual(await look([v4('127.0.0.1')]), 'address'); assert.strictEqual(await look([v4('8.8.8.8'), v4('10.0.0.5')]), 'address', 'one inside address among good ones'); assert.strictEqual(await look([]), 'address');
    assert.strictEqual(await look([{ address: '::ffff:169.254.169.254', family: 6 }]), 'address'); assert.deepStrictEqual(await look([v4('8.8.8.8')]), [v4('8.8.8.8')]); assert.strictEqual(await look([v4('8.8.8.8')], {}), '8.8.8.8');
    assert.strictEqual(await look(Object.assign(new Error(), { code: 'ENOTFOUND' })), 'address'); assert.strictEqual(await look(Object.assign(new Error(), { code: 'EAI_AGAIN' })), 'gone');
    /* a name that leads inside is refused before anything is sent */
    dns.lookup = realLookup; let hits = 0; const inside = http.createServer((q, s) => { hits++; s.end('secret'); }); await new Promise(ok => inside.listen(0, '127.0.0.1', ok));
    dns.lookup = (h, o, cb) => cb(null, [v4('127.0.0.1')]);
    await fails(web.ask(new URL('https://looks-fine.com/'), { accept: '*/*', max: 1e6, until: Date.now() + 3000 }), 'address', 'a name that leads inside'); assert.strictEqual(hits, 0); inside.close();

    /* from here on "https" is a small server in this program */
    let sent = null;
    const bomb = zlib.gzipSync(Buffer.alloc(30e6, 97)), server = http.createServer((q, s) => {
      sent = q.headers;
      if (q.url === '/ok') { s.setHeader('content-type', 'text/html; charset=utf-8'); s.setHeader('content-encoding', 'br'); return s.end(zlib.brotliCompressSync('<p>hello')); }
      if (q.url === '/bomb') { s.setHeader('content-encoding', 'gzip'); return s.end(bomb); }
      if (q.url === '/long') { s.setHeader('content-length', 9e9); return s.write('a'); }
      if (q.url === '/drip') { const t = setInterval(() => s.write('a'), 20); return q.socket.on('close', () => clearInterval(t)); }
      if (q.url === '/cut') { s.setHeader('content-length', 100); s.write('abc'); return setTimeout(() => q.socket.destroy(), 20); }
      if (q.url === '/odd') { s.setHeader('content-encoding', 'zstd'); return s.end('x'); }
      if (q.url === '/broken') { s.setHeader('content-encoding', 'gzip'); return s.end('not gzip'); }
      s.setHeader('content-type', 'application/pdf'); s.end('%PDF');
    });
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    https.request = (url, o, cb) => http.request({ host: '127.0.0.1', port: server.address().port, path: url.pathname, method: o.method, headers: o.headers, agent: false }, cb);
    const get = (path, more) => web.ask(new URL('https://a.com' + path), Object.assign({ accept: 'text/html', max: 1e6, until: Date.now() + 3000 }, more));
    const ok = await get('/ok'); assert.strictEqual(ok.body.toString(), '<p>hello'); assert.strictEqual(ok.type, 'text/html');
    assert.strictEqual(sent['user-agent'], 'ProductLinkReader/1.0'); assert(!sent.cookie && !sent.referer && !sent.authorization, 'nothing about the person is sent');
    await fails(get('/bomb'), 'big', 'small on the way, huge when unpacked'); await fails(get('/long'), 'big', 'says itself that it is huge'); await fails(get('/drip', { until: Date.now() + 300 }), 'slow', 'never ends'); await fails(get('/drip', { max: 5 }), 'big', 'goes on past the limit');
    await fails(get('/cut'), 'gone', 'breaks off'); await fails(get('/odd'), 'nothing', 'packed in an unknown way'); await fails(get('/broken'), 'gone', 'badly packed');
    assert.strictEqual((await get('/file', { types: ['text/html'] })).body, null, 'another kind of file is not read');
    server.closeAllConnections(); server.close();
  } finally { dns.lookup = realLookup; https.request = realRequest; }
}

/* ---------- What a page says ---------- */
const at = new URL('https://shop.example.com/products/river-shirt'), ld = x => '<script type="application/ld+json">' + JSON.stringify(x).replace(/<\//g, '<\\/') + '</script>';
const full = read('<html><head><title>x</title></head><body>' + ld({ '@context': 'https://schema.org', '@graph': [{ '@type': 'BreadcrumbList' }, { '@type': 'Product', name: 'River &amp; Sea Shirt', brand: { '@type': 'Brand', name: 'Lumo' }, color: 'Wine', material: '100% Cotton', category: 'Men &gt; Shirts', description: '<p>A <b>soft</b> shirt.</p><script>bad()</script>',
  image: ['https://cdn.example.com/a_600x.jpg?width=600', { '@type': 'ImageObject', url: '//cdn.example.com/b.jpg', caption: 'Back' }, 'javascript:alert(1)', 'https://cdn.example.com/a.jpg', 'https://cdn.example.com/logo.png'], offers: { '@type': 'Offer', price: '1,299.00', priceCurrency: 'INR' }, additionalProperty: [{ name: 'Fit', value: 'Slim' }] }] })
  + '<table><tr><th>Size</th><th>Chest (in)</th><th>Length (in)</th></tr><tr><td>S</td><td>40</td><td>28</td></tr><tr><td>M</td><td>42</td><td>29</td></tr></table><dl><dt>Sleeve<dd>Long <i>sleeves</i></dl><p>Fabric: Poplin</p></body></html>', at);
assert.strictEqual(full.title, 'River & Sea Shirt'); assert.strictEqual(full.brand, 'Lumo'); assert.deepStrictEqual(full.price, { amount: 1299, coin: 'INR' }); assert.strictEqual(full.colour, 'Wine'); assert.strictEqual(full.material, '100% Cotton'); assert(isProduct(full));
assert.deepStrictEqual(full.photos.map(p => p.url), ['https://cdn.example.com/a_600x.jpg', 'https://cdn.example.com/b.jpg'], 'the same photo once, no logo, nothing but https'); assert.strictEqual(full.photos[1].alt, 'Back');
assert.deepStrictEqual(full.charts, ['Size\tChest (in)\tLength (in)\nS\t40\t28\nM\t42\t29']); assert.deepStrictEqual(full.details, [['Fit', 'Slim'], ['Sleeve', 'Long sleeves'], ['Fabric', 'Poplin']]);
assert(!/[<>]/.test(JSON.stringify(full).replace('Men > Shirts', '')), 'never HTML');

/* built the way real shops do it: sizes only in the names of the variants, the other photos in a script, tags over several lines, a long menu first */
const lumo = read(`<title>Resort Shirt &ndash; Lumo</title><meta property="og:title" content="Buy Resort Shirt for Men online"><meta property="og:image" content="http://shop.example.com/cdn/a1f3_front.jpg?v=1">` + ld({ '@graph': [{ '@type': 'Organization', '@id': 'https://x/#org', name: 'Lumo' }] }) + ld({ '@type': 'ProductGroup', name: 'Resort Shirt', brand: { '@id': 'https://x/#org' }, hasVariant: ['XS', 'M', '3XL'].map(z => ({ '@type': 'Product', name: 'Resort Shirt - Blue / ' + z, offers: { price: 26, priceCurrency: 'USD' } })) }) +
  `<nav>${'<a\n href="/collections/denim?fq=Fabric"\n id="menu-cotton-denim"\n>Denim fabric</a>'.repeat(40)}</nav><h1>Resort Shirt</h1><p\n class="fabric-cotton"\n>100% organic\n cotton gauze</p><script>var x = {"images":["\\/\\/shop.example.com\\/cdn\\/other.jpg"]}; var p = {"images":["\\/\\/shop.example.com\\/cdn\\/a1f3_front.jpg?v=1","\\/\\/shop.example.com\\/cdn\\/b2_back.jpg?v=1"]};</script>`, at);
assert.deepStrictEqual([lumo.brand, lumo.sizes, lumo.person, lumo.title], ['Lumo', ['XS', 'M', '3XL'], 'for Men', 'Resort Shirt']); assert.deepStrictEqual(lumo.lines, ['100% organic cotton gauze'], 'no menu and no pieces of tags');
assert.deepStrictEqual(lumo.photos.map(p => p.url), ['https://shop.example.com/cdn/a1f3_front.jpg?v=1', 'https://shop.example.com/cdn/b2_back.jpg?v=1'], 'only the list that holds the known photo');
const pair = read(ld({ '@type': 'Product', name: 'Dabu Kurta', url: at.href, image: ['https://c.example.com/1.jpg'], material: 'Cotton' }) + ld({ '@type': 'ProductGroup', name: 'Dabu Kurta', hasVariant: [{ name: 'Dabu Kurta - S', size: 'S' }, { name: 'Dabu Kurta - M', size: 'M' }] }) + ld({ '@type': 'ProductGroup', name: 'Another', hasVariant: [{ size: '44' }] }), at); assert.deepStrictEqual([pair.sizes, pair.material, pair.photos.length], [['S', 'M'], 'Cotton', 1], 'one product described twice');
const extra = read('<title>River Shirt</title><h1>River Shirt</h1>' + ['river-1.jpg', 'Chart-mens-top.jpg', 'x_2.jpg', 'flowchart_shirt.jpg'].map((f, i) => `<img src="/cdn/${f}" alt="${i === 2 ? 'Size chart - River Shirt' : 'River Shirt'}">`).join('') + `<button @click='go' :disabled='fabric.length > 1' class="cotton fit">x</button><p>With your arm bent, hold the tape at the collar.</p><table><tr><th>Category</th><th>Examples of personal information</th></tr><tr><td>Identifiers</td><td>Name, email</td></tr></table><table><tr><td>Fabric</td><td>Cotton</td></tr><tr><td>Made in</td><td>India</td></tr></table>`, at);
assert.deepStrictEqual(extra.photos.map(p => p.url.split('/').pop()), ['river-1.jpg', 'flowchart_shirt.jpg'], 'pictures of size tables are left out'); assert.deepStrictEqual(extra.details, [['Fabric', 'Cotton'], ['Made in', 'India']], 'no privacy table'); assert.deepStrictEqual(extra.lines, ['Fabric Cotton']);
const odd = read(ld({ '@type': 'ProductGroup', name: 'Mug', hasVariant: [{ name: 'Mug - Blue' }, { name: 'Mug - M' }, { name: 7 }] }) + '<script>"images":[' + '"images":['.repeat(5000) + '</script>', at); assert.deepStrictEqual(odd.sizes, [], 'colours are no sizes');
const group = read(ld({ '@type': 'ProductGroup', name: 'Linen Dress', hasVariant: [{ '@type': 'Product', size: 'S', color: 'Red', url: '?variant=1', image: 'https://c.example.com/r.jpg', offers: { price: 10, priceCurrency: 'eur' } }, { '@type': 'Product', size: 'M', color: 'Blue', url: '?variant=22', offers: { price: 12, priceCurrency: 'EUR' } }] }), new URL('https://shop.example.com/p?variant=22'));
assert.strictEqual(group.colour, 'Blue', 'the kind that was chosen in the link'); assert.strictEqual(group.price.amount, 12); assert.deepStrictEqual(group.sizes, ['S', 'M']);
const graph = read('<meta property="og:title" content="Denim Jacket"><meta content="https://i.example.com/1.jpg" property="og:image"><meta property="og:image" content="http://i.example.com/2.jpg"><meta property="product:price:amount" content="55.5"><meta property="product:price:currency" content="USD">', at);
assert.strictEqual(graph.title, 'Denim Jacket'); assert.deepStrictEqual(graph.photos.map(p => p.url), ['https://i.example.com/1.jpg', 'https://i.example.com/2.jpg']); assert.deepStrictEqual(graph.price, { amount: 55.5, coin: 'USD' }); assert(isProduct(graph));
const hidden = read('<h1>Tee</h1><script>var x = {"chart":"\\u003ctable\\u003e\\u003ctr\\u003e\\u003cth\\u003eSize\\u003c\\/th\\u003e\\u003cth\\u003eChest\\u003c\\/th\\u003e\\u003c\\/tr\\u003e\\u003ctr\\u003e\\u003ctd\\u003eM\\u003c\\/td\\u003e\\u003ctd\\u003e102\\u003c\\/td\\u003e\\u003c\\/tr\\u003e\\u003c\\/table\\u003e"}</script>', at);
assert.deepStrictEqual(hidden.charts, ['Size\tChest\nM\t102'], 'a chart that waits inside a script');
assert.deepStrictEqual(read('<p>' + 'İ'.repeat(50) + '</p><table><tr><th>Size<th>Bust<tr><td>M<td>90</table>', at).charts, ['Size\tBust\nM\t90'], 'a letter that changes length');
assert.deepStrictEqual(read('<h1>Tee</h1><table><tr><td>Delivery</td><td>3 days</td></tr><tr><td>Returns</td><td>Free</td></tr></table>', at).charts, [], 'another table is no size chart');
for (const junk of ['', '<html>', 'Please enable JavaScript', '<title>Home</title>', ld('x'), ld({ '@type': 'Product' }), '<script type="application/ld+json">{broken', '<table>', '<table><tr><td>', '<'.repeat(5000), '<script'.repeat(3000)]) assert(!isProduct(read(junk, at)), 'not a product: ' + junk.slice(0, 30));
for (const slow of ['<div '.repeat(9e5), '<table>'.repeat(6e5), '<p>'.repeat(1.5e6), '<tr><td>'.repeat(5e5), 'a'.repeat(5e6), '<script>' + '<table>'.repeat(5e5), '<img alt="x" '.repeat(3e5), '<dl><dt>'.repeat(5e5), '&'.repeat(5e6)]) { const t = Date.now(); read(slow, at); assert(Date.now() - t < 4000, 'a large odd page took ' + (Date.now() - t) + ' ms: ' + slow.slice(0, 20)); }

/* ---------- The function as the website calls it ---------- */
assert.strictEqual(pictureType(Buffer.from([0xff, 0xd8, 0xff, 0])), 'image/jpeg'); assert.strictEqual(pictureType(Buffer.from('<svg onload=1>..')), null); assert.strictEqual(pictureType(Buffer.from('RIFF....WEBPVP8 ')), 'image/webp'); assert.strictEqual(pictureType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0])), 'image/png'); assert.strictEqual(pictureType(Buffer.alloc(0)), null);
async function calling() {
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), site = { 'https://a.com/robots.txt': OPEN, 'https://a.com/p': { body: ld({ '@type': 'Product', name: 'Tee', brand: 'B', image: 'https://a.com/1.jpg' }) }, 'https://a.com/list': { body: '<title>All tees</title>' }, 'https://a.com/1.jpg': { body: JPG, type: 'image/jpeg' }, 'https://a.com/x.jpg': { body: '<html><script>alert(1)</script>', type: 'image/jpeg' } };
  const fresh = () => makeShop(pretend(site).ask), call = async (shop, query, headers, method) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
    await shop({ method: method || 'GET', url: '/api/shop' + query, headers: Object.assign({ host: 'app.test', 'sec-fetch-site': 'same-origin', 'x-real-ip': '8.8.4.4' }, headers) }, res);
    return Object.assign(res, /json/.test(res.headers['content-type']) ? { data: JSON.parse(res.body) } : null);
  };
  const q = (k, u) => '?' + k + '=' + encodeURIComponent(u), shop = fresh();
  let r = await call(shop, q('page', 'https://a.com/p')); assert.strictEqual(r.statusCode, 200); assert.strictEqual(r.data.title, 'Tee'); assert.strictEqual(r.data.link, 'https://a.com/p'); assert.strictEqual(r.data.site, 'a.com');
  assert.strictEqual(r.headers['x-content-type-options'], 'nosniff'); assert(/default-src 'none'/.test(r.headers['content-security-policy'])); assert.strictEqual(r.headers['access-control-allow-origin'], undefined);
  r = await call(shop, q('photo', 'https://a.com/1.jpg')); assert.strictEqual(r.headers['content-type'], 'image/jpeg'); assert(r.body.equals(JPG));
  for (const [query, headers, method, status, code] of [[q('photo', 'https://a.com/x.jpg'), {}, 'GET', 422, 'nothing'], [q('page', 'https://a.com/list'), {}, 'GET', 422, 'nothing'], [q('page', 'https://a.com/none'), {}, 'GET', 404, 'missing'], [q('page', 'https://10.0.0.1/'), {}, 'GET', 400, 'address'], ['', {}, 'GET', 400, 'address'], [q('page', 'https://a.com/p') + '&photo=x', {}, 'GET', 400, 'address'],
    [q('page', 'https://a.com/p'), {}, 'POST', 405, 'method'], [q('page', 'https://a.com/p'), { 'sec-fetch-site': 'cross-site' }, 'GET', 403, 'closed'], [q('page', 'https://a.com/p'), { 'sec-fetch-site': 'none' }, 'GET', 403, 'closed'], [q('page', 'https://a.com/p'), { 'sec-fetch-site': undefined, referer: 'https://other.com/' }, 'GET', 403, 'closed'], [q('page', 'https://a.com/p'), { 'sec-fetch-site': undefined }, 'GET', 403, 'closed']]) {
    r = await call(shop, query, headers, method); assert.strictEqual(r.statusCode, status, query + ' ' + JSON.stringify(headers)); assert.deepStrictEqual(r.data, { problem: code });
  }
  assert.strictEqual((await call(shop, q('page', 'https://a.com/p'), { 'sec-fetch-site': undefined, referer: 'https://app.test/' })).statusCode, 200, 'an older browser');
  const busy = fresh(), count = []; for (let i = 0; i < 14; i++) count.push((await call(busy, q('page', 'https://a.com/p'))).statusCode);
  if (new Set(count.slice(0, 12)).size === 1 && Math.floor(Date.now() / 60e3) === Math.floor((Date.now() - 500) / 60e3)) assert.deepStrictEqual(count.slice(12), [429, 429], 'not more than twelve a minute for one person');
  assert.strictEqual((await call(busy, q('page', 'https://a.com/p'), { 'x-real-ip': '8.8.4.5' })).statusCode, 200, 'somebody else can go on');
}
(async () => { await following(); await connecting(); await calling(); console.log('shop: all passed'); })().catch(e => { console.error(e); process.exit(1); });
