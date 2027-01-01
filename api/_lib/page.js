/* Finds what a shop's page says about one product. Shops describe their products for search engines in a standard way
   (schema.org, Open Graph); that comes first, then tables and lists. Nothing here runs the page or follows its links.
   The result is plain text, numbers and https addresses only: never HTML. */
'use strict';
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', prime: '′', Prime: '″', frac12: '½', frac14: '¼', frac34: '¾', times: '×', deg: '°', reg: '®', trade: '™', hellip: '…', bull: '•', eacute: 'é', rupee: '₹', pound: '£', euro: '€' };
const plain = text => String(text).replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z0-9]{2,8}));/gi, (all, n, x, name) => {
  if (name) return NAMED[name] || NAMED[name.toLowerCase()] || all;
  const c = n ? +n : parseInt(x, 16); return c > 31 && c < 0x110000 && !(c >= 0xd800 && c < 0xe000) ? String.fromCodePoint(c) : ' ';
});
const tidy = (text, most) => plain(String(text === undefined || text === null ? '' : text)).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\ufeff\s]+/g, ' ').trim().slice(0, most);

/* ---------- Taking a page apart ---------- */
/* Everything between an opening and a closing tag, found by looking forward, so a broken page cannot make it slow. */
function pieces(html, low, name, most) {
  const out = [];
  for (let at = 0; out.length < most;) {
    const open = low.indexOf('<' + name, at);
    if (open < 0) break;
    const after = low[open + name.length + 1], start = low.indexOf('>', open), end = start < 0 ? -1 : low.indexOf('</' + name, start);
    if (end < 0) break;
    if (/[\s>/]/.test(after || '')) { out.push({ tag: html.slice(open, start + 1), inside: html.slice(start + 1, end), from: open, to: end }); at = end + name.length + 2; } else at = open + name.length + 1;
  }
  return out;
}
/* Every tag of one kind, without what is inside it. */
function tags(html, low, name, most) {
  const out = [];
  for (let at = 0; out.length < most;) {
    const open = low.indexOf('<' + name, at);
    if (open < 0) break;
    const end = low.indexOf('>', open);
    if (end < 0) break;
    if (/[\s/]/.test(low[open + name.length + 1] || '') && end - open < 6000) out.push(html.slice(open, end + 1));
    at = end + 1;
  }
  return out;
}
function attributes(tag) {
  const out = {}, find = /([a-z_:][-a-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
  for (let m, n = 0; n < 40 && (m = find.exec(tag)); n++) { const k = m[1].toLowerCase(); if (!(k in out)) out[k] = plain(m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4]); }
  return out;
}
const without = (html, cuts) => { let out = '', at = 0; cuts.sort((a, b) => a.from - b.from).forEach(c => { if (c.from >= at) { out += html.slice(at, c.from) + ' '; at = c.to; } }); return out + html.slice(at); };
const BLOCK = /<\/?(?:p|div|li|ul|ol|br|h[1-6]|tr|section|article|dd|dt|dl|details|summary|button|label|option)\b[^<>]{0,2000}>/gi;
const words = (html, most) => tidy(html.replace(/<[^<>]{0,4000}>/g, ' '), most);

/* ---------- Tables ---------- */
/* A table as lines of cells with tabs between them, the way it arrives when someone copies it. */
function tableText(html) {
  const low = html.toLowerCase(), rows = [];
  low.split(/<tr\b/).slice(1, 41).reduce((at, part) => {
    const from = low.indexOf('<tr', at), row = html.slice(from, from + 3 + part.length), cells = [];
    row.split(/<t[dh]\b/i).slice(1, 25).forEach(cell => {
      const span = /^[^>]{0,400}?colspan\s*=\s*["']?(\d{1,2})/i.exec(cell), text = words(cell.slice(cell.indexOf('>') + 1), 60);
      cells.push(text); for (let i = 1; span && i < Math.min(12, +span[1]); i++) cells.push(text);
    });
    if (cells.some(Boolean)) rows.push(cells);
    return from + 3 + part.length;
  }, 0);
  return rows;
}
/* Size charts often wait inside a script, as HTML written with escapes, until someone taps "Size chart". */
function hiddenTables(script) {
  const out = [], find = /(?:<|\\u003c|\\x3c|&lt;)(\\{0,4}\/|)table\b/gi; let open = -1;
  for (let m, n = 0; n < 60 && (m = find.exec(script)); n++) {
    if (!m[1]) { if (open < 0) open = m.index; } else if (open >= 0) {
      if (m.index - open < 60000) out.push(script.slice(open, m.index).replace(/\\+u([0-9a-f]{4})/gi, (a, x) => String.fromCharCode(parseInt(x, 16))).replace(/\\+x3c/gi, '<').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\\+[nrt]/g, ' ').replace(/\\+"/g, '"').replace(/\\+\//g, '/'));
      open = -1;
    }
  }
  return out;
}
/* a page also holds tables about privacy and delivery */
const ABOUT_CLOTHES = /^(fabric|material|composition|cloth|fit|care|wash|sleeves?|collar|neck|pattern|print|length|colou?r|occasion|style|weave|weight|closure|pockets?|brand|type|size|country|gsm|stretch|lining)\b/i;
const isChart = rows => rows.length > 1 && rows.slice(1).filter(r => r.slice(1).some(c => /^\D{0,3}\d{1,3}(\D|$)/.test(c))).length >= 1 && rows.some(r => r.length > 1 && /chest|bust|waist|hip|length|shoulder|sleeve|inseam|thigh|size|armpit|pit to pit/i.test(r.join(' ')));

/* ---------- What the page says for search engines ---------- */
const list = v => Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
const named = v => list(v).map(x => typeof x === 'object' && x ? x.name || x.value || '' : x).filter(x => typeof x === 'string' || typeof x === 'number').join(', ');
function products(blocks) {
  const found = [], known = {}; let seen = 0;
  const walk = (x, deep) => {
    if (!x || typeof x !== 'object' || deep > 6 || ++seen > 5000) return;
    if (Array.isArray(x)) return x.forEach(y => walk(y, deep + 1));
    if (typeof x['@id'] === 'string' && typeof x.name === 'string') known[' ' + x['@id']] = x.name;
    const kind = list(x['@type']).map(t => String(t).replace(/^.*[/#]/, ''));
    if (kind.includes('Product') || kind.includes('ProductGroup')) return void found.push(Object.assign({ group: kind.includes('ProductGroup') }, x));
    ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item'].forEach(k => walk(x[k], deep + 1));
  };
  blocks.forEach(text => { let d; try { d = JSON.parse(text.trim().replace(/^<!--|-->$/g, '').replace(/[\u0000-\u001f]+/g, ' ')); } catch (e) { return; } walk(d, 0); });
  /* a brand may be only a pointer to where its name is */
  found.forEach(p => { const b = p.brand; if (b && typeof b === 'object' && !named(b) && known[' ' + b['@id']]) p.brand = known[' ' + b['@id']]; });
  return found;
}
/* Shops often name each size only in the variant: "River Tee - XS", "River Tee - Blue / M". */
const A_SIZE = /^(?:\d{0,2}x{0,5}[sl]|m|\d{1,2}x|x{0,3}-?(?:small|large)|medium|(?:one|free)[ -]?size|(?:(?:us|uk|eu|w)\s?)?\d{1,3}(?:\s?[x/]\s?\d{2})?)$/i;
function sizesInNames(kinds, title) {
  const ends = kinds.map(v => typeof v.name === 'string' ? tidy(v.name, 300) : '').map(n => (title && n.startsWith(title) ? n.slice(title.length) : n.slice(Math.max(n.lastIndexOf(' - '), n.lastIndexOf(' | ')) + 2)).replace(/^[\s|:-]+/, ''));
  const found = ends.map(e => e.split(/\s+\/\s+|,\s*/).find(x => A_SIZE.test(x.trim())));
  return found.length && found.every(Boolean) ? found : [];
}
/* The shop's own list of photos, in a script: taken only when it also holds the photo we already know. */
function photoList(script, known) {
  const out = []; let at = 0;
  for (let n = 0; n < 40; n++) {
    const m = /\\{0,3}"(?:images|media)\\{0,3}"\s*:\s*\[/g; m.lastIndex = at; const hit = m.exec(script); if (!hit) break;
    at = hit.index + hit[0].length; const end = script.indexOf(']', at); if (end < 0 || end - at > 30000) continue;
    const urls = (script.slice(at, end).replace(/\\+u0026/gi, '&').replace(/\\+\//g, '/').match(/"(?:https?:)?\/\/[^"\\\s]{5,900}/g) || []).map(u => u.slice(1));
    if (urls.some(u => known.some(k => u.includes(k)))) { urls.forEach(u => out.push({ url: u })); break; }
  }
  return out;
}
const pictureOf = v => list(v).flatMap(x => typeof x === 'string' ? [{ url: x }] : x && typeof x === 'object' ? list(x.url || x.contentUrl).filter(u => typeof u === 'string').map(u => ({ url: u, alt: x.caption || x.name })) : []);

function read(text, url) {
  const html = text.replace(/\u0130/g, 'I');   /* the one letter that gets longer in lower case, which would move everything after it */
  const low = html.toLowerCase(), scripts = pieces(html, low, 'script', 400), styles = pieces(html, low, 'style', 200);
  const body = without(html, scripts.concat(styles, pieces(html, low, 'noscript', 100), pieces(html, low, 'svg', 800))), bodyLow = body.toLowerCase();
  const found = products(scripts.filter(s => /ld\+json/i.test(s.tag)).map(s => s.inside));
  /* A page may also describe other things people looked at: the one with this page's own address wins, or else the first. */
  const here = u => { try { return new URL(u, url).pathname === url.pathname; } catch (e) { return false; } };
  const first = found.find(p => typeof p.url === 'string' && here(p.url)) || found.find(p => p.group) || found[0] || {};
  /* it may be described twice, once alone and once with all its sizes */
  const main = Object.assign({}, ...found.filter(p => p !== first && p.name && p.name === first.name), first); if (!list(main.hasVariant).length) delete main.hasVariant;
  const kinds = list(main.hasVariant).filter(v => v && typeof v === 'object'), wanted = url.searchParams.get('variant');
  const one = (wanted && kinds.find(v => JSON.stringify([v.url, v['@id'], v.offers]).slice(0, 4000).includes(wanted))) || kinds[0] || {}, say = key => main[key] !== undefined ? main[key] : one[key];
  const meta = {}, many = [];
  tags(html, low, 'meta', 300).forEach(t => { const a = attributes(t), k = (a.property || a.name || a.itemprop || '').toLowerCase(); if (!k || a.content === undefined) return; if (!(k in meta)) meta[k] = a.content; if (/^og:image(:secure_url|:url)?$/.test(k)) many.push({ url: a.content }); });

  const offer = list(say('offers')).flatMap(o => o && typeof o === 'object' && o.offers ? [o].concat(list(o.offers)) : [o]).filter(o => o && typeof o === 'object');
  const priced = offer.find(o => o.price !== undefined || o.lowPrice !== undefined) || {}, spec = list(priced.priceSpecification)[0] || {};
  const cost = priced.price !== undefined ? priced.price : priced.lowPrice !== undefined ? priced.lowPrice : spec.price !== undefined ? spec.price : meta['product:price:amount'] || meta['og:price:amount'];
  const amount = parseFloat(String(cost === undefined ? '' : cost).replace(/,/g, '')), coin = String(priced.priceCurrency || spec.priceCurrency || meta['product:price:currency'] || meta['og:price:currency'] || '').toUpperCase();

  const details = [], add = (k, v) => { k = tidy(k, 40).replace(/\s*:$/, ''); v = tidy(v, 160); if (k && v && k !== v && !/^\d+$/.test(k) && details.length < 40 && !details.some(d => d[0].toLowerCase() === k.toLowerCase())) details.push([k, v]); };
  list(say('additionalProperty')).forEach(p => p && typeof p === 'object' && add(p.name, named(p.value)));
  [['Fit', 'size_fit'], ['Pattern', 'pattern']].forEach(([k, key]) => { if (say(key)) add(k, named(say(key))); });

  const charts = [], tables = pieces(body, bodyLow, 'table', 30).map(t => t.inside).concat(scripts.filter(s => !/ld\+json/i.test(s.tag)).flatMap(s => hiddenTables(s.inside)).slice(0, 30)), had = new Set();
  tables.forEach(t => {
    const rows = tableText(t), text = rows.map(r => r.join('\t')).join('\n').slice(0, 5000);
    if (!rows.length || had.has(text)) return;
    had.add(text);
    if (isChart(rows)) { if (charts.length < 8) charts.push(text); } else if (rows.every(r => r.length === 2) && rows.some(r => ABOUT_CLOTHES.test(r[0]))) rows.forEach(r => add(r[0], r[1]));
  });
  pieces(body, bodyLow, 'dl', 20).forEach(d => d.inside.split(/<dt\b/i).slice(1, 30).forEach(x => { const [k, v] = ('<dt' + x).split(/<dd\b/i); if (v) add(words(k, 60), words('<dd' + v, 200)); }));

  /* Lines of the page that speak about the cloth, the fit or the person in the photo */
  const about = tidy(words(plain(String(say('description') || meta['og:description'] || meta.description || '')), 3000), 1500), lines = [], from = Math.max(0, bodyLow.indexOf('<h1'));   /* above the product's name is only the menu */
  body.slice(from).replace(/[\r\n]+/g, ' ').replace(BLOCK, '\n').split('\n').some(l => {
    if (l.length > 3000) return false;
    const text = words(l, 400);
    if (text.length > 7 && text.length < 200 && /cotton|linen|polyester|viscose|rayon|wool|silk|denim|elastane|spandex|lycra|nylon|fabric|material|\bfit\b|model|wearing|sleeve|collar|neck|\bgsm\b|machine wash|length/i.test(text) && !/cookie|sign in|log in|javascript|size (chart|guide)|deliver|return|shipping|chat now|\btape\b|^measure |your arm|<[a-z/!]|[a-z]=["']/i.test(text) && !lines.includes(text) && !about.includes(text)) lines.push(text);
    return lines.length > 24;
  });
  lines.forEach(l => { const m = /^([A-Za-z][A-Za-z /&-]{1,28}?)\s*:\s*(.{1,150})$/.exec(l); if (m) add(m[1], m[2]); });

  /* Photos: the product's own, then those in the page that carry its name */
  const title = tidy(main.name || meta['og:title'] || one.name || (pieces(html, low, 'h1', 1)[0] || {}).inside || (pieces(html, low, 'title', 1)[0] || {}).inside || '', 400).replace(/<[^<>]*>/g, '').slice(0, 140).trim();
  const photos = [], names = new Set(), short = title.toLowerCase().slice(0, 24), take = p => {
    let u; try { u = new URL(plain(p.url), url); } catch (e) { return; }
    if (u.protocol === 'http:') u.protocol = 'https:';
    if (/size[\s_-]*(chart|guide)/i.test(p.alt || '') || /(^|[-_/])(size-?_?)?(chart|guide)s?\b/i.test(u.pathname)) return;   /* a picture of a table is no photo of the clothes */
    if (u.protocol !== 'https:' || u.username || u.port || u.href.length > 1000 || /\.(svg|gif|mp4|webm|js|css)$/i.test(u.pathname) || /\b(logo|icon|sprite|placeholder|badge)\b/i.test(u.pathname)) return;
    ['width', 'w', 'h', 'height', 'wid', 'hei'].forEach(k => u.searchParams.delete(k));
    const name = u.pathname.replace(/_(?:\d+x\d*|x\d+|small|medium|large|grande|master)(?=\.[a-z]+$)/i, '');
    if (names.has(name) || photos.length >= 12) return;
    names.add(name); photos.push({ url: u.href, alt: tidy(p.alt, 120) });
  };
  pictureOf(main.image).concat(pictureOf(one.image)).forEach(take);
  many.forEach(take);
  if (photos.length && photos.length < 4) { const known = photos.map(p => p.url.split(/[?#]/)[0].split('/').pop()).filter(n => n.length > 5); scripts.some(s => { const more = photoList(s.inside, known); more.forEach(take); return more.length; }); }
  if (short.length > 7) tags(body, bodyLow, 'img', 400).forEach(t => { const a = attributes(t), alt = (a.alt || a.title || '').toLowerCase(); if (alt.includes(short)) { const src = a['data-src'] || a.src || (a.srcset || '').split(/[\s,]/)[0]; if (src) take({ url: src, alt: a.alt }); } });

  const sized = kinds.map(v => named(v.size)).some(Boolean) ? kinds.map(v => named(v.size)) : sizesInNames(kinds, tidy(main.name, 300));
  const sizes = [...new Set(sized.concat(named(say('size')).split(/\s*[,|]\s*/)).map(s => tidy(s, 16)).filter(Boolean))].slice(0, 30);
  const audience = main.audience && typeof main.audience === 'object' ? list(main.audience)[0] : {};
  return {
    title, brand: tidy(named(say('brand')) || meta['product:brand'] || meta['og:brand'] || '', 60), shop: tidy(meta['og:site_name'] || '', 60),
    price: isFinite(amount) && amount > 0 ? { amount, coin: /^[A-Z]{3}$/.test(coin) ? coin : '' } : null,
    colour: tidy(named(say('color')) || meta['product:color'] || '', 60), material: tidy(named(say('material')) || meta['product:material'] || '', 160),
    category: tidy(named(say('category')) || meta['product:category'] || '', 120), person: tidy(named((audience || {}).suggestedGender || (audience || {}).audienceType) || meta['product:gender'] || (/\bfor (?:men|women|boys|girls|kids)\b|\b(?:wo)?men['’]?s\b/i.exec(tidy(meta['og:title'], 300) + ' ' + tidy((pieces(html, low, 'title', 1)[0] || {}).inside, 300)) || [''])[0], 40),
    sizes, about, details, lines: lines.slice(0, 20), photos, charts
  };
}
/* Enough to be one product, and not a start page, a list or "please enable JavaScript". */
const isProduct = p => !!p.title && (p.photos.length > 0 && (!!p.price || !!p.brand || p.details.length > 0 || !!p.about) || p.charts.length > 0);
module.exports = { read, isProduct, tableText };
