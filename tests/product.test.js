/* From a shop's words and photos to clothes: node tests/product.test.js
   The photos are drawn by this file; no picture of a real person is needed. */
const assert = require('assert'), WP = require('../js/body.js');
['fit', 'clothes', 'product', 'photo'].forEach(n => require('../js/' + n + '.js'));

/* ---------- The link ---------- */
const MESSAGE = 'Gant Men Wine Regular Fit Solid Pure Cotton Shirt https://www.myntra.com/mailers/shirts/gant/gant-men-wine-regular-fit-solid-pure-cotton-shirt/45446582/buy?utm_source=social_share&utm_medium=social_share_pdp&utm_campaign=ABC123&shared=true';
const found = WP.findLink(MESSAGE);
assert.strictEqual(found.link, 'https://www.myntra.com/mailers/shirts/gant/gant-men-wine-regular-fit-solid-pure-cotton-shirt/45446582/buy', 'what follows people around is taken off'); assert.strictEqual(found.site, 'myntra.com'); assert.strictEqual(WP.siteName(found.site), 'Myntra');
assert.strictEqual(WP.siteName('shop.next.co.uk'), 'Next'); assert.strictEqual(WP.findLink('www.shop.com/a?size=m').link, 'https://www.shop.com/a?size=m', 'what belongs to the product stays'); assert.strictEqual(WP.findLink('See (https://shop.com/a).').link, 'https://shop.com/a');
for (const bad of ['', 'a blue shirt', 'https://', 'https://me:pw@shop.com/a', 'https://shop.com:81/a', 'ftp://shop.com/a', 'https://localhost/a']) assert.strictEqual(WP.findLink(bad), null, 'no link: ' + bad);

/* ---------- The words ---------- */
const told = WP.readProduct({ link: found.link, words: found.words });
assert.deepStrictEqual([told.kind, told.cloth, told.said.color, told.person, told.brand, told.child, told.cannot], ['shirt', 'cotton', 'wine', 'male', 'Gant', undefined, undefined], 'the link alone says all this');
const kinds = { 'Dress Shirt': 'shirt', 'Shirt Dress': 'dress', 'Full Sleeve T-Shirt': 'longtee', 'Sleeveless Top': 'vest', 'Hooded Sweatshirt': 'sweater', 'Denim Jacket': 'jacket', 'Denim Shorts': 'shorts', 'Slim Fit Jeans': 'jeans', 'Cotton Kurta with Trousers': 'kurta', 'Track Pants for Men': 'trousers', 'Pleated Skirt': 'skirt', 'Yoga Tights': 'leggings', 'Polo T-Shirt': 'tee', "Levi's 501 Original Jeans": 'jeans' };
Object.entries(kinds).forEach(([t, k]) => assert.strictEqual(WP.readProduct({ title: t }).kind, k, t));
assert.strictEqual(WP.readProduct({ title: 'Running Shoes' }).kind, undefined); assert.strictEqual(WP.readProduct({ title: 'Running Shoes' }).cannot, 'shoes'); assert.strictEqual(WP.readProduct({ title: 'Boys Cotton T-Shirt' }).child, true);
const cloths = [['80% Cotton 20% Polyester', 'shirt', 'cotton'], ['100% Linen', 'shirt', 'linen'], ['98% Cotton, 2% Elastane', 'jeans', 'sdenim'], ['Polyester 92%, Spandex 8%', 'leggings', 'sport'], ['100% Merino Wool', 'sweater', 'knit'], ['Cotton', 'tee', 'jersey'], ['', 'shirt', null], ['Modal Satin', 'dress', 'silk']];
const mixes = { '85% LENZING™ ECOVERO™ Viscose, 15% Recycled Nylon': { viscose: 85, poly: 15 }, 'Made with 50% organic cotton, 30% responsibly-sourced Merino wool, and 20% Tencel™ Lyocell (tree fiber) blend.': { cotton: 50, wool: 30, viscose: 20 }, 'Cotton 60% Polyester 40%': { cotton: 60, poly: 40 }, 'Cotton: 98%, Elastane: 2%': { cotton: 98, elastane: 2 }, '55% linen and 45% cotton': { linen: 55, cotton: 45 }, '60% cotton/40% polyester': { cotton: 60, poly: 40 }, 'Extra 30% off. Pure cotton': {} };
Object.entries(mixes).forEach(([t, m]) => assert.deepStrictEqual(WP.mixOf(t), m, t)); assert.strictEqual(WP.readProduct({ title: 'Dress', material: '85% Ecovero Viscose, 15% Nylon' }).said.cloth, '85% viscose, 15% nylon', 'the words of the shop');
cloths.forEach(([t, k, c]) => assert.strictEqual(WP.clothFrom(t, k, ''), c, t + ' ' + k));
/* the cloth is what shows on the outside: lining, pockets, trims and filling say nothing about it */
const lined = [['Body: 51% Rayon, 49% Lyocell/ Inner: 100% Polyester', { viscose: 51 }], ['Lining: 100% Polyester. Shell: 100% Wool', { wool: 100 }], ['Outer Shell: 100% Nylon; Inner Shell: 100% Cotton', { poly: 100 }], ['Body 60% linen 40% cotton Lining 100% polyester', { linen: 60, cotton: 40 }], ['Main: 97% Cotton, 3% Elastane\nPocket Lining: 65% Polyester, 35% Cotton\nTrim: 100% Leather', { cotton: 97, elastane: 3 }],
  ['Lining: Polyester 100%, Upper: Cotton 55%, Linen 45%', { cotton: 55, linen: 45 }], ['55% Viscose 45% Linen, 100% Polyester lining', { viscose: 55, linen: 45 }], ['Filling: 100% Polyester / Padding: 100% Polyester / Outer: 100% Cotton', { cotton: 100 }], ['Body: 100% Cotton / Underlining: 100% Silk / Liner: 100% Nylon', { cotton: 100 }],
  /* nothing else is said, or the word is no label: then the whole text counts */
  ['Lining: 100% Polyester', { poly: 100 }], ['Shirt with two pockets. 60% Cotton, 40% Linen', { cotton: 60, linen: 40 }], ['Pockets: 5. 98% Cotton, 2% Elastane', { cotton: 98, elastane: 2 }], ['Slim trim fit, chest pocket 100% Cotton', { cotton: 100 }]];
lined.forEach(([t, m]) => assert.deepStrictEqual(WP.mixOf(t), m, t));
const lyocell = WP.readProduct({ title: 'Wrap Dress', material: lined[0][0] }); assert.strictEqual(lyocell.cloth, 'viscose', 'not the polyester inside'); assert(!/polyester/i.test(lyocell.said.cloth), lyocell.said.cloth);
assert.strictEqual(WP.clothFrom('Body: 100% Cotton. Lining: 95% Polyester, 5% Elastane', 'jeans', ''), 'denim', 'a lining that stretches is no stretch denim'); WP.mixOf('lining inner pocket '.repeat(3000) + '100%');
assert.strictEqual(WP.readProduct({ title: 'Shirt' }).cloth, undefined, 'what nobody says is left open'); assert.strictEqual(WP.readProduct({ title: 'Shirt' }).color, undefined); assert.strictEqual(WP.colourIn('Available in red, blue and green'), null, 'a list of colours is no answer'); assert.strictEqual(WP.colourIn('Navy Blue').name, 'navy blue');
assert.strictEqual(WP.readProduct({ title: 'Linen Shirt', details: [['Sleeve', 'Half Sleeve']] }).short, true); assert.strictEqual(WP.readProduct({ title: 'Linen Shirt', details: [['Sleeve', 'Full Sleeve']] }).short, undefined);
assert.strictEqual(WP.readProduct({ title: 'The Resort Shirt' }).short, true); assert.strictEqual(WP.readProduct({ title: 'Resort Shirt with Full Sleeves' }).short, undefined);
const pasted = WP.readProduct({ text: 'LUMO\nWomen Floral Wrap Dress\n₹1,299\nMaterial & Care\n100% Viscose\nMachine wash\nColour: Pink' }); assert.deepStrictEqual([pasted.kind, pasted.cloth, pasted.said.color, pasted.person], ['dress', 'viscose', 'pink', 'female']);
assert(pasted.name.length <= 24); for (const junk of [null, {}, { title: 5 }, { details: 'x', lines: null }, { text: '<b>'.repeat(9000) }]) WP.readProduct(junk);
assert.strictEqual(WP.priceWords({ amount: 1199, coin: 'INR' }), '₹1,199'); assert.strictEqual(WP.priceWords(null), ''); assert.strictEqual(WP.priceWords({ amount: 20, coin: 'XX' }), '20');

/* ---------- The record ---------- */
const spec = more => WP.cleanSpec(Object.assign({ id: 'own_a', kind: 'shirt', cloth: 'cotton', color: '#112233', sizes: [] }, more));
assert.strictEqual(spec(), null, 'no sizes, and not said to be unknown'); const free = spec({ unsized: true, short: true, photo: 'ph_1', shop: { link: 'https://a.com/x', brand: ' B ', price: '5', title: 'T', facts: [['Fit', 'Slim'], 'x', ['', 'y'], [1, 2]], evil: 1 } });
assert.deepStrictEqual(free.shop, { link: 'https://a.com/x', brand: 'B', price: '5', title: 'T', facts: [['Fit', 'Slim']] }); assert.strictEqual(free.photo, 'ph_1'); assert.strictEqual(free.short, true); assert.deepStrictEqual(WP.cleanSpec(JSON.parse(JSON.stringify(free))), free, 'the same after storing it');
for (const link of ['javascript:alert(1)', 'http://a.com', 'data:text/html,x', 'https://a:b@c.com', 7]) assert.strictEqual(spec({ unsized: true, shop: { link } }).shop, undefined, 'no such link is kept: ' + link);
for (const photo of ['../x', 'ph_', 'ph_<b>', 5, 'x'.repeat(99)]) assert.strictEqual(spec({ unsized: true, photo }).photo, undefined);
const g = WP.makeGarment(free), big = WP.template('HUM_M_06').defaults, slim = WP.template('HUM_M_01').defaults, best = m => WP.recommendSize(g, m, 'male', 'regular').best.size;
assert(g.unsized); WP.sizesOf(g, 'male').forEach(s => { const r = WP.evaluate(g, s, big, 'male', 'regular'); assert.strictEqual(r.worst, 'unknown'); assert.deepStrictEqual([r.zones, r.plain], [[], []], 'nothing is said about the fit'); });
assert(g.sizes.male[best(big)].chest > g.sizes.male[best(slim)].chest + 10, 'it is drawn larger on a larger body'); assert.strictEqual(g.sizes.male[best(big)].sleeve, 24, 'a short sleeve is drawn short');
WP.TEMPLATES.forEach(t => WP.KINDS.forEach(k => { const x = WP.makeGarment({ id: 'own_b', kind: k.id, unsized: true, sizes: [], person: t.presentation }); assert(WP.recommendSize(x, t.defaults, t.presentation, 'regular').best, t.code + ' finds a drawing size for ' + k.id); }));

/* ---------- Photos ---------- */
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), SKIN = '#b5805f', HAIR = '#2a211c', WALL = '#e6e6e6';
/* a person in front of a wall, 300 by 400 points: head, top, trousers; `paint(x, y)` may colour the top itself */
function person(o) {
  const w = 300, h = 400, data = new Uint8ClampedArray(w * h * 4), put = (x, y, c) => { const p = (y * w + x) * 4; data.set(c, p); data[p + 3] = 255; }, top = hex(o.top);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.abs(x - 150), body = y >= 90 && y < 290 && dx < 62, sleeve = y >= 95 && y < 190 && dx < 62 + 34 * Math.min(1, (y - 90) / 40) && dx >= 62, arm = y >= 190 && y < 300 && dx > 74 && dx < 92, leg = y >= 285 && dx < 58;
    let c = hex(o.wall || WALL);
    if (Math.hypot(dx, y - 50) < 27) c = hex(o.back || y < 34 ? o.hair || HAIR : o.skin || SKIN); else if (y > 70 && y < 92 && dx < 15) c = hex(o.skin || SKIN);
    if (arm) c = hex(o.skin || SKIN); if (leg) c = hex('#2e4468'); if (body || sleeve) c = (body && o.paint && o.paint(x, y)) || top.map(v => v * (o.shade ? 0.75 + 0.25 * Math.cos((x - 150) / 62) : 1));
    if (o.across && y > 178 && y < 196 && x > 80 && x < 196) c = hex(o.skin || SKIN);   /* an arm in front */
    put(x, y, c);
  }
  return { data, w, h };
}
const colourNear = (a, b, by, what) => hex(a).forEach((v, i) => assert(Math.abs(v - hex(b)[i]) <= by, `${what}: ${a} is not ${b}`)), px = (img, x, y) => { const p = (Math.floor(y * img.h) * img.w + Math.floor(x * img.w)) * 4; return [...img.data.slice(p, p + 3)]; };
for (const [top, hint] of [['#b5322e', null], ['#1f4d8a', '#3f6fb5'], ['#2f7d4f', null], ['#3a3a3e', '#26282c'], ['#f4f1ea', '#f4f4f1']]) {
  const img = person({ top }), dots = WP.guessDots(img, 'tee', hint), xs = [0, 1, 2, 3].map(i => dots[i][0] * 300), ys = [0, 1, 2, 3].map(i => dots[i][1] * 400);
  assert(WP.goodDots(dots) && dots.length === 5, 'five dots'); assert(Math.abs(xs[3] - 88) < 16 && Math.abs(xs[2] - 212) < 16, 'the bottom corners of ' + top + ': ' + xs); assert(ys[2] > 270 && ys[2] < 300, 'the hem of ' + top + ': ' + ys[2]); assert(ys[0] > 120 && ys[0] < 185, 'under the arms: ' + ys[0]); assert(Math.abs(dots[4][0] * 300 - 150) < 10 && dots[4][1] * 400 < 115, 'the neck');
  assert.strictEqual(dots.back, false, 'a face: the front'); assert.strictEqual(WP.guessDots(person({ top, back: true }), 'tee', hint).back, true, 'only hair: the back');
  const cut = WP.cutPhoto(img, dots, 'tee'); colourNear(cut.colour, top, 14, 'its colour'); for (const [x, y] of [[0.5, 0.5], [0.05, 0.5], [0.95, 0.9], [0.3, 0.2]]) px(cut.side, x, y).forEach((v, i) => assert(Math.abs(v - hex(cut.colour)[i]) < 22, 'no wall, arm or leg on the clothes of ' + top + ' at ' + x + ', ' + y));
}
/* every colour of skin, with the clothes that are hardest next to it: many small flowers, no large colour, and then a face is the largest plain part */
const flowers = (x, y) => { const c = (Math.floor(x / 5) * 7 + Math.floor(y / 5) * 13) % 4; return [[226, 120, 70], [240, 236, 228], [70, 92, 150], [205, 150, 120]][c]; };
for (const tone of ['#f0cdb4', '#c98f6c', '#8a5a40', '#573e3a', '#4a3029']) {
  const all = person({ top: '#e27846', paint: flowers, skin: tone, hair: '#15110f' }), d = WP.guessDots(all, 'shirt', '#2a51ad');
  assert(d[0][1] * 400 > 110 && d[2][1] * 400 > 250 && d[1][0] * 300 > 190 && d[0][0] * 300 < 110, 'the clothes, not the face, for skin ' + tone + ': ' + JSON.stringify(d)); assert.strictEqual(d.back, false, 'a front, for skin ' + tone);
  const plain = { top: '#2f7d4f', skin: tone, hair: '#15110f' }; assert.strictEqual(WP.guessDots(person(plain), 'tee', null).back, false, 'front ' + tone); assert.strictEqual(WP.guessDots(person(Object.assign({ back: true }, plain)), 'tee', null).back, true, 'back ' + tone);
  const armed = person(Object.assign({ across: true }, plain)), da = WP.guessDots(armed, 'tee', '#2f7d4f'), ca = WP.cutPhoto(armed, da, 'tee'); assert(da.like < WP.guessDots(person(plain), 'tee', '#2f7d4f').like, 'a photo without an arm in front is better'); for (const x of [0.15, 0.4, 0.6]) assert(px(ca.side, x, 0.53)[1] > px(ca.side, x, 0.53)[0], 'no arm on the clothes, skin ' + tone);
}
assert.strictEqual(WP.guessDots(person({ top: '#2f7d4f', hair: '#5a4030', back: true }), 'tee', null).back, true, 'brown hair is no face');
/* a print keeps its place and its side, and stays off the sleeves */
/* A long kurta: whole, cut in two by crossed arms in a cropped photo, and as a piece of cloth on a card. The whole one must win, large or small. */
const scene = at => { const data = new Uint8ClampedArray(300 * 400 * 4); for (let y = 0; y < 400; y++) for (let x = 0; x < 300; x++) data.set([...(at(x, y) || [232, 226, 208]), 255], (y * 300 + x) * 4); return { data, w: 300, h: 400 }; };
const inBox = (x, y, x0, x1, y0, y1) => x >= x0 && x < x1 && y >= y0 && y < y1, navy = [54, 69, 111], bare = [201, 143, 108], hairs = [28, 20, 16], headAt = (x, y, cx, cy, r) => Math.hypot(x - cx, (y - cy) * 0.8) < r ? (y < cy - r * 0.5 ? hairs : bare) : null;
const standing = scene((x, y) => inBox(x, y, 122, 178, 78, 210) ? navy : inBox(x, y, 130, 170, 210, 360) ? [245, 245, 245] : headAt(x, y, 150, 55, 18) || (inBox(x, y, 143, 157, 65, 80) ? bare : null));
const crossed = scene((x, y) => inBox(x, y, 50, 250, 215, 250) ? bare : inBox(x, y, 70, 230, 110, 400) ? navy : headAt(x, y, 150, 60, 40) || (inBox(x, y, 132, 168, 80, 112) ? bare : null));
const card = scene((x, y) => inBox(x, y, 30, 270, 30, 140) ? navy : inBox(x, y, 60, 240, 200, 206) ? [40, 40, 40] : null);
const likes = [standing, crossed, card].map(i => WP.guessDots(i, 'kurta', '#36456f'));
assert(likes[0].like > likes[1].like && likes[0].like > likes[2].like, 'the whole kurta is the best photo: ' + likes.map(d => d.like)); assert(!likes[0].back && !likes[1].back && !likes[2].back, 'none of them is a back');
const print = (x, y) => x > 170 && x < 200 && y > 130 && y < 160 ? [250, 220, 40] : null, shirt = person({ top: '#1f4d8a', paint: print }), side = WP.cutPhoto(shirt, WP.guessDots(shirt, 'tee', null), 'tee');
const yellow = []; for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) { const c = px(side.side, (x + 0.5) / 50, (y + 0.5) / 50); if (c[0] > 180 && c[2] < 120) yellow.push([x / 50, y / 50]); }
assert(yellow.length > 15, 'the print is there'); assert(yellow.every(p => p[0] > 0.55 && p[0] < 0.95 && p[1] < 0.6), 'on its own side, high up'); for (let i = 0; i < side.tile.data.length; i += 4) assert(!(side.tile.data[i] > 150 && side.tile.data[i + 2] < 110), 'the plain patch has no piece of it');
/* stripes stay stripes */
const striped = person({ top: '#f0f0f0', paint: x => x % 12 < 5 ? [40, 60, 130] : [240, 240, 240] }), st = WP.cutPhoto(striped, WP.guessDots(striped, 'shirt', null), 'shirt'); let change = 0, dark = false; for (let x = 0; x < 448; x++) { const d = px(st.side || st.tile, st.side ? (x + 0.5) / 448 : x / 448 * 54 / st.size[0] % 1, 0.6)[0] < 140; if (d !== dark) { change++; dark = d; } } assert(change > 12, 'stripes: ' + change);
/* light from one side is evened out, and the back takes the cloth of the front */
const lit = person({ top: '#8a5a3c', shade: true }), flat = WP.cutPhoto(lit, WP.guessDots(lit, 'tee', null), 'tee'); assert(Math.abs(px(flat.side, 0.5, 0.6)[0] - px(flat.side, 0.2, 0.6)[0]) < 22, 'shadow at the sides');
const darker = person({ top: '#7a4c30', back: true }), other = WP.cutPhoto(darker, WP.guessDots(darker, 'tee', null), 'tee', flat); assert.strictEqual(other.colour, flat.colour); px(other.side, 0.5, 0.6).forEach((v, i) => assert(Math.abs(v - px(flat.side, 0.5, 0.6)[i]) < 20, 'both sides look like one garment'));
/* A green shirt with white lines all over, a plain collar and a plain strip of buttons, above white trousers, before a wall almost as pale as the lines. */
const green = [36, 54, 41], pale = [226, 222, 212], wallNow = [214, 208, 197], pants = [224, 219, 208];
const printed = ({ long = false, back = false, k = 1, tone = bare } = {}) => scene((X, Y) => {
  const x = (X - 150) / k + 150, y = (Y - (k < 1 ? 12 : 0)) / k, off = Math.abs(x - 150), cloth = () => ((x + y) % 34 + 34) % 34 < 8 || ((x - y) % 34 + 34) % 34 < 3 ? pale : green;
  if (Math.hypot(x - 150, (y - 52) * 0.8) < 24) return y < 40 || back ? hairs : tone;
  if (inBox(x, y, 138, 162, 74, 92) && !(back && y > 82)) return back && y < 82 ? tone : y > 86 && off > 6 ? green : tone;
  if (y > 86 && y < 106 && off < 26 && (back || off > (106 - y) * 0.5)) return green;
  if (inBox(x, y, 88, 212, 100, 290)) return !back && off < 7 ? green : cloth();
  const arm = 62 + (y - 100) * 0.16, end = long ? 262 : 175; if (y > 100 && y < 286 && off > arm && off < arm + 30) return y < end ? cloth() : tone;
  if (y >= 290 && y < 640 && (off > 4 || y < 340) && off < 52) return pants;
  return y >= 640 && y < 656 && off < 60 && off > 6 ? [70, 50, 40] : wallNow;
});
const near4 = (d, want, by, what) => d.slice(0, 4).forEach(([x, y], i) => assert(Math.abs(x * 300 - want[i][0]) < by && Math.abs(y * 400 - want[i][1]) < by * 1.6, what + ': dot ' + i + ' at ' + Math.round(x * 300) + ', ' + Math.round(y * 400)));
for (const hint of [null, '#4b8658', '#2f7d4f']) for (const back of [false, true]) {
  const img = printed({ back }), d = WP.guessDots(img, 'shirt', hint), what = (back ? 'back' : 'front') + ' with lines, ' + hint; near4(d, [[88, 165], [212, 165], [212, 290], [88, 290]], 18, what); assert.strictEqual(d.back, back, what);
  const cut = WP.cutPhoto(img, d, 'shirt'), [r, g, b] = hex(cut.trim || '#ffffff'); assert(g < 75 && g > r && g > b, 'the collar keeps its plain dark colour: ' + cut.trim);
  let white = 0, top = 0; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { const c = px(cut.side || cut.tile, (i + 0.5) / 60, (j + 0.5) / 60); if (c[1] > 185) { white++; assert(Math.abs(c[0] - c[1]) < 24 && Math.abs(c[1] - c[2]) < 34, 'white stays white: ' + c); } if (j < 6 && (i < 8 || i > 51) && c[1] > 185) top++; }
  assert(white > 500 && white < 1900, 'lines and cloth, ' + what + ': ' + white); if (cut.side) assert(top < 45, 'no wall above the shoulders, ' + what + ': ' + top);
}
/* bare arms say that the sleeves are short, for every skin; the whole person says how long the shirt is */
for (const tone of [[240, 205, 180], bare, [138, 90, 64], [74, 48, 41]]) for (const long of [false, true]) { const cut = WP.cutFrom('shirt', [WP.guessDots(printed({ long, tone }), 'shirt', null)], 'male'); assert.strictEqual(cut.short, !long, 'sleeves, skin ' + tone); assert.strictEqual(cut.length, null, 'no feet, no length'); }
const whole_ = WP.cutFrom('shirt', [WP.guessDots(printed({ k: 0.54 }), 'shirt', null)], 'male'); assert(whole_.length > 62 && whole_.length < 76, 'the length against the person: ' + whole_.length);
assert.deepStrictEqual(WP.cutFrom('shirt', [{ short: null, long: 0.2 }, { long: 0.9 }], 'male'), { short: null, length: null }, 'a shirt tucked in says nothing'); assert.deepStrictEqual(WP.cutFrom('shirt', [], 'male'), { short: null, length: null });
/* a brown print has the colours of skin and of brown hair: the blue dot belongs on the neck, not on the face, also when the shop says brown */
const brownShirt = (tone, touching) => scene((X, Y) => {
  const off = Math.abs(X - 150), cloth = () => [[128, 76, 54], [84, 48, 36], [150, 74, 52], [96, 62, 44]][((X >> 2) + 2 * ((Y / 3) | 0) + ((X / 22) | 0)) % 4], curls = [[74, 50, 38], [44, 30, 24], [60, 40, 31]][((X >> 1) + (Y >> 1)) % 3];
  if (Math.hypot(off, (Y - 52) * 0.8) < 24) return Y < 42 ? curls : tone;
  if (inBox(X, Y, 138, 162, 74, 100)) return tone;
  if (Y >= 96 && Y < 150 && off < (150 - Y) * 0.3) return tone;   /* an open neck */
  if (inBox(X, Y, 88, 212, 98, 262)) return cloth();
  const arm = touching ? 61 : 62 + (Y - 98) * 0.16; if (Y > 98 && Y < 290 && off > arm && off < arm + 28) return Y < 222 ? cloth() : tone;
  return Y >= 262 && off < 56 ? [92, 76, 62] : wallNow;
});
/* A check or a stripe that repeats: one clean repeat is found, in its true size, and it covers the whole garment. */
const check = (w, h) => (x, y) => { const u = ((x % w) + w) % w, v = ((y % h) + h) % h; return u < w * 0.2 ? [58, 36, 28] : v < h * 0.2 ? [84, 52, 40] : u > w * 0.5 && u < w * 0.56 || v > h * 0.55 && v < h * 0.6 ? [226, 200, 170] : [150, 104, 76]; };
const worn = (cloth, more) => scene((X, Y) => {
  const o = more || {}, off = Math.abs(X - 150), at = () => { const c = cloth(X - 150, Y), k = o.folds ? 1 + 0.12 * Math.sin(X / 9 + Y / 60) : 1; return c.map(v => Math.min(255, v * k)); };
  if (Math.hypot(off, (Y - 52) * 0.8) < 24) return Y < 42 ? hairs : bare;
  if (o.hand && inBox(X, Y, 150, 205, 196, 216)) return bare;   /* a hand in front of the cloth */
  if (off < 6 && Y > 100 && Y < 290 && Y % 30 < 5 && o.buttons) return [240, 240, 236];
  if (inBox(X, Y, 138, 162, 74, 92)) return bare; if (Y > 86 && Y < 106 && off < 26) return o.collar || at();
  if (inBox(X, Y, 88, 212, 100, 290)) return at();
  const arm = 62 + (Y - 100) * 0.16; if (Y > 100 && Y < 286 && off > arm && off < arm + 30) return Y < 262 ? at() : bare;
  return Y >= 290 && Y < 392 && off < 52 && off > 3 ? [60, 62, 70] : wallNow;
});
for (const [w, h, more] of [[30, 36, {}], [24, 24, { folds: true, buttons: true }], [34, 28, { hand: true, folds: true }]]) {
  const img = worn(check(w, h), more), d = WP.guessDots(img, 'shirt', null), cut = WP.cutPhoto(img, d, 'shirt'), what = `a check of ${w} by ${h}`, cm = [47 / ((d[1][0] - d[0][0]) * 300), 50 / ((d[3][1] - d[0][1]) * 400)];   /* what the dots say: 47 cm from arm to arm, 50 cm from there to the hem */
  assert(cut.size, what + ' is not found'); [w, h].forEach((v, i) => { const n = cut.size[i] / (v * cm[i]); assert(Math.abs(n - Math.round(n)) < 0.09 && Math.round(n) >= 1 && Math.round(n) <= 2, `${what}: ${cut.size.map(x => x.toFixed(1))} cm, not ${[w, h].map((x, i) => (x * cm[i]).toFixed(1))}`); });
  assert.strictEqual(cut.trim, null, what + ': the collar is made of the same cloth'); assert(!cut.side, what + ' covers the front as well');
  let odd = 0; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const c = px(cut.tile, (i + 0.5) / 40, (j + 0.5) / 40), near = [[58, 36, 28], [84, 52, 40], [226, 200, 170], [150, 104, 76]].some(k => Math.hypot(...k.map((v, n) => v - c[n])) < 75); if (!near || (Math.abs(c[0] - 181) < 8 && Math.abs(c[1] - 128) < 8 && Math.abs(c[2] - 95) < 8)) odd++; }
  assert(odd < 80, `${what}: an arm, a button or the wall is in the cloth, ${odd} of 1600`);
}
/* a plain collar on a checked shirt stays plain; plain cloth and single prints have no repeat */
const collared = worn(check(30, 36), { collar: [44, 30, 26] }); assert(WP.cutPhoto(collared, WP.guessDots(collared, 'shirt', null), 'shirt').trim, 'a collar of other cloth');
for (const [name, cloth] of [['plain cloth', () => [90, 110, 140]], ['one print', (x, y) => Math.hypot(x, y - 180) < 24 ? [240, 220, 60] : [60, 80, 120]], ['spots at random', (x, y) => Math.sin(x * 0.31 + Math.sin(y * 0.17) * 3) + Math.sin(y * 0.23 + Math.sin(x * 0.11) * 4) > 0.9 ? [200, 90, 60] : [60, 80, 120]]]) { const img = worn(cloth); assert(!WP.cutPhoto(img, WP.guessDots(img, 'shirt', null), 'shirt').size, name + ' has no repeat'); }
const cutBefore = new Set();
for (const tone of [[240, 205, 180], bare, [138, 90, 64], [74, 48, 41]]) for (const hint of [null, '#6f4f3c', '#a0522d', '#4f3426']) for (const touching of [false, true]) {
  const img = brownShirt(tone, touching), d = WP.guessDots(img, 'shirt', hint), what = 'brown print, skin ' + tone + ', ' + hint + (touching ? ', sleeves touch the body' : ''); near4(d, [[88, 160], [212, 160], [212, 262], [88, 262]], 22, what);
  assert(d[4][1] * 400 > 84 && d[4][1] * 400 < 130 && Math.abs(d[4][0] * 300 - 150) < 14, 'the blue dot is on the neck, ' + what + ': ' + d[4].map(v => v.toFixed(2)));
  const same = tone + String(touching) + JSON.stringify([...d]); if (cutBefore.has(same)) continue; cutBefore.add(same);   /* the same picture and dots give the same cut */
  const cut = WP.cutPhoto(img, d, 'shirt'); let skinny = 0; if (cut.side) for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { const c = px(cut.side, 0.46 + i * 0.007, 0.02 + j * 0.012); if (tone[0] > 200 && c[0] > 190) skinny++; } assert(skinny < 20, 'no skin in the open neck, ' + what + ': ' + skinny);
}
/* what a photo says is only a guess: a number from the shop always wins, and nothing odd gets in */
const sized_ = more => WP.makeGarment(Object.assign({ id: 'own_s', kind: 'shirt', cloth: 'cotton', color: '#123456', person: 'male', sizes: [{ size: 'M', chest: 110 }, { size: 'XL', chest: 126 }] }, more)), at_ = (g, size) => g.sizes.male[size];
assert.strictEqual(at_(sized_({ seen: 66 }), 'M').length, 66); assert.strictEqual(at_(sized_({ seen: 66 }), 'XL').length, 70); assert(sized_({ seen: 66 }).guessed.includes('length')); assert.strictEqual(at_(sized_({ seen: 66, sizes: [{ size: 'M', chest: 110, length: 78 }] }), 'M').length, 78);
assert.strictEqual(at_(sized_({}), 'M').length, 76); assert.strictEqual(at_(sized_({ short: true }), 'M').length, 72, 'a shirt with short sleeves is cut shorter'); assert.strictEqual(at_(sized_({ short: true }), 'M').sleeve, 24);
for (const seen of ['66', -4, 9999, NaN, null, {}]) assert.strictEqual(sized_({ seen }).own.seen, undefined, 'odd length'); assert.strictEqual(WP.readProduct({ title: 'Linen Shirt', details: [['Sleeve', 'Full Sleeve']] }).full, true);
/* trousers take only the cloth; odd photos and odd dots never break it */
const legs = WP.guessDots(shirt, 'jeans', '#2e4468'), jeans = WP.cutPhoto(shirt, legs, 'jeans'); assert(legs.length === 4 && !jeans.side); colourNear(jeans.colour, '#2e4468', 16, 'the cloth of the trousers'); assert(!WP.photoCovers('jeans') && WP.photoCovers('dress'));
const plainWall = { data: new Uint8ClampedArray(300 * 400 * 4).fill(230), w: 300, h: 400 }, noise = { data: Uint8ClampedArray.from({ length: 300 * 400 * 4 }, (_, i) => i * 7919 % 251), w: 300, h: 400 };
for (const img of [plainWall, noise, { data: new Uint8ClampedArray(50 * 50 * 4), w: 50, h: 50 }]) for (const k of ['tee', 'dress', 'skirt', 'jeans']) { const d = WP.guessDots(img, k, null); assert(WP.goodDots(d), 'dots for anything: ' + k); WP.cutPhoto(img, d, k); }
for (const bad of [null, [], [[0, 0]], [[0, 0], [1, 0], [1, 1], ['x', 1]], [[0, 0], [1, 0], [1, 1], [0, 2]]]) assert.strictEqual(WP.goodDots(bad), null); assert(!WP.cutPhoto(shirt, [[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]], 'tee'), 'dots on one spot');
WP.cutPhoto(shirt, [[0, 0], [1, 0], [0, 1], [1, 1]], 'tee');   /* crossed dots give something odd, but no error */
console.log('product: all passed');
