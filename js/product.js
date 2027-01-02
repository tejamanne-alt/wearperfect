/* From a shop's words to a garment: what it is, what it is made of, its colour and its name. Works on what the shop's
   page says, on words someone pasted, and on the words in the link itself. Whatever is not said is left open. */
(function (root) {
  'use strict';
  const WP = root.WP = root.WP || (typeof require !== 'undefined' ? require('./clothes.js') : {});

  /* ---------- The link ---------- */
  const TRACKING = /^(utm_.*|fbclid|gclid|gbraid|wbraid|msclkid|igsh|igshid|mc_[ce]id|shared|share|ref|ref_|referrer|source|affid|affExtParam\d|_ga|_gl|srsltid|si)$/i;
  /* People paste a whole message from an app: "Look at this shirt https://…". Takes the link out, and keeps the words. */
  WP.findLink = function (text) {
    const all = String(text || '').slice(0, 4000), m = /(?:https?:\/\/|www\.)[^\s<>"']+/i.exec(all) || /^\s*[a-z0-9-]+(?:\.[a-z0-9-]+)+\/[^\s<>"']+/i.exec(all);
    if (!m) return null;
    let url; try { url = new URL(/^https?:/i.test(m[0].trim()) ? m[0].trim().replace(/[).,;!\]]+$/, '') : 'https://' + m[0].trim()); } catch (e) { return null; }
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.username || url.password || url.port || !url.hostname.includes('.')) return null;
    [...url.searchParams.keys()].forEach(k => { if (TRACKING.test(k)) url.searchParams.delete(k); });
    url.hash = '';
    return { link: url.href, words: (all.slice(0, m.index) + ' ' + all.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim().slice(0, 300), site: url.hostname.replace(/^www\./, '') };
  };
  /* The longest readable part of the address is nearly always the name of the product. */
  WP.linkWords = function (link) {
    let parts; try { parts = new URL(link).pathname.split('/').map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } }); } catch (e) { return { title: '', brand: '' }; }
    const split = p => p.replace(/\.(html?|php|aspx)$/i, '').split(/[-_+ ]+/).filter(w => /[a-z]/i.test(w) && !/\d{4,}/.test(w) && !/^(?=.*\d)[a-z0-9]{6,}$/i.test(w));
    const best = parts.map(split).sort((a, b) => b.length - a.length)[0] || [], title = best.length > 1 ? best.join(' ') : '';
    const brand = parts.map(p => split(p).join(' ')).find(p => p && p !== title && title.toLowerCase().startsWith(p.toLowerCase() + ' ') && !kindIn(p)) || '';
    const rest = parts.map(p => split(p).join(' ')).filter(p => p && p !== title).join(' ');
    return { title: title.replace(/\b[a-z]/g, c => c.toUpperCase()), brand: brand.replace(/\b[a-z]/g, c => c.toUpperCase()), rest };
  };
  /* "myntra.com" to "Myntra" */
  WP.siteName = site => { const p = String(site || '').split('.'), n = p.length > 2 && /^(co|com|net|org)$/.test(p[p.length - 2]) ? p[p.length - 3] : p[p.length - 2] || ''; return n.charAt(0).toUpperCase() + n.slice(1); };

  /* ---------- What it is ---------- */
  const KIND = [
    ['kurta', /\b(kurtas?|kurtis?|tunics?|kaftans?|sherwanis?|achkans?)\b/g],
    ['tee', /\b(t[\s-]?shirts?|tees?|tshirts?|polos?|henleys?)\b/g],
    ['sweater', /\b(sweaters?|sweatshirts?|hoodies?|hooded|pullovers?|jumpers?|cardigans?|knitwear|turtlenecks?)\b/g],
    ['jacket', /\b(jackets?|coats?|blazers?|parkas?|overcoats?|windcheaters?|shackets?|overshirts?|waistcoats?|gilets?|trench|puffers?|nehru)\b/g],
    ['dress', /\b(dress|dresses|gowns?|frocks?|sundress|bodycon)\b/g],
    ['skirt', /\b(skirts?|skorts?)\b/g],
    ['leggings', /\b(leggings?|tights|jeggings?|yoga\s*pants?|churidars?)\b/g],
    ['shorts', /\b(shorts|bermudas?|boxers?|(?:jeans?|denim|cargo|chino)\s+short)\b/g],
    ['jeans', /\b(jeans?)\b/g],
    ['trousers', /\b(trousers?|pants?|chinos?|joggers?|track\s*pants?|trackpants?|cargos?|slacks|pyjamas?|pajamas?|palazzos?|culottes)\b/g],
    ['vest', /\b(vests?|tank\s*tops?|tanks?|camisoles?|camis?|singlets?|sleeveless\s*(?:t[\s-]?shirt|top|tee))\b/g],
    ['shirt', /\b(shirts?|blouses?|button[\s-]?downs?|bush\s*shirts?)\b/g],
    ['tee', /\b(tops?|crop\s*tops?)\b/g]
  ];
  const OTHER = /\b(shoes?|sneakers?|sandals?|boots?|slippers?|loafers?|sarees?|saris?|lehengas?|dupattas?|bras?|briefs?|panty|panties|socks?|bags?|backpacks?|wallets?|belts?|watch|watches|caps?|hats?|sunglasses|perfumes?|jewell?ery|necklaces?|earrings?|rings?|ties?|scarf|scarves|gloves?|swimsuits?|bikinis?|jumpsuits?|dungarees|rompers?)\b/;
  /* In English the last word names the thing: a shirt dress is a dress, a dress shirt is a shirt. */
  function kindIn(text) {
    const low = ' ' + String(text || '').toLowerCase().replace(/[’']/g, '').replace(/\bdress\s+(shirts?|pants?|trousers?)/g, '$1') + ' ';
    for (const part of low.split(/\s(?:with|for|by|from|and|in)\s|[,|–—(]| - /)) {
      let best = null;
      KIND.forEach(([id, find]) => { find.lastIndex = 0; for (let m; (m = find.exec(part));) { const end = m.index + m[0].length; if (!best || end > best.end || (end === best.end && m[0].length > best.size)) best = { id, end, size: m[0].length, word: m[0].trim() }; } });
      if (best) return best;
    }
    return null;
  }

  /* ---------- What it is made of ---------- */
  const FIBRE = [['cotton', /cotton|khadi|cambric|poplin|chambray|corduroy|oxford|muslin|flannel/], ['linen', /linen|flax/], ['silk', /\bsilk|satin|charmeuse/], ['viscose', /viscose|rayon|modal|lyocell|tencel|bamboo|georgette|chiffon|crepe|liva\b/],
    ['leather', /leather|suede/], ['wool', /wool|cashmere|merino|mohair|alpaca|acrylic/], ['poly', /poly(?:ester|amide)?\b|nylon|microfib/], ['fleece', /fleece|sherpa/], ['denim', /denim/], ['elastane', /elastane|elasthan|spandex|lycra|stretch/]];
  const fibresIn = text => FIBRE.filter(f => f[1].test(text)).map(f => f[0]);
  /* What shows on the outside. "Body: 51% Rayon / Inner: 100% Polyester": the lining, trims, pockets and filling are left out, up to
     the next word for the main cloth. A word counts as a label only right before a number in per cent. Nothing left: the whole text. */
  const WITHIN = 'inner|lining|liner|underlining|trims?|pockets?|filling|padding', MAIN = 'body|outer|shell|main|upper', BESIDE = 'fabric|material|layer|part|composition';
  const LABEL = new RegExp('\\b(?:(?:' + [WITHIN, MAIN, BESIDE].join('|') + ')\\b[ /&]{0,3}){1,4}(?=\\s{0,3}(?:[:(–-]\\s{0,3}(?:[^\\s%:;,./]{1,20}\\s{1,3}){0,3}|(?:[a-z]{1,20}\\s{1,3})?)\\d{1,3}(?:\\.\\d+)?\\s?%)', 'g'), INSIDE = new RegExp('\\b(?:' + WITHIN + ')\\b');
  const AFTER = /\d{1,3}(?:\.\d+)?\s?%\s?(?:[a-z]{1,20}[ -]){1,3}(?:lining|liner|underlining|filling|padding)\b(?!\s*(?::|\d|[a-z]+\s*\d))/g;   /* "100% Polyester lining" */
  const outside = text => {
    const low = String(text || '').toLowerCase(), labels = [...low.matchAll(LABEL)]; let rest = labels.length ? low.slice(0, labels[0].index) : low;
    labels.forEach((m, i) => { if (!INSIDE.test(m[0])) rest += ' ' + low.slice(m.index, labels[i + 1] ? labels[i + 1].index : low.length); });
    rest = rest.replace(AFTER, ' ');
    return /\d\s?%/.test(rest) ? rest : low;
  };
  /* "80% Cotton 15% Poly 5% Lycra", or "Cotton 80%, Polyester 20%" */
  WP.mixOf = function (text) {
    const low = outside(text), out = {}, take = (n, word) => { const f = fibresIn(word)[0]; if (f && n > 0 && n <= 100 && out[f] === undefined) out[f] = n; };
    /* "85% Brand Viscose, 15% recycled nylon": brand words may stand in between, so the whole piece up to the next number counts */
    const after = () => [...low.matchAll(/(\d{1,3}(?:\.\d+)?)\s*%\s*([^%,;/&+\n.:()\d]{2,70})/g)].forEach(m => take(+m[1], m[2].split(/\s(?:and|with)\s/)[0])), before = () => [...low.matchAll(/\b([a-z]+)\s*[:(-]?\s*(\d{1,3}(?:\.\d+)?)\s*%/g)].forEach(m => take(+m[2], m[1]));
    /* "Cotton 60% Polyester 40%" has the name first */
    const first = /\b([a-z]+)\s*[:(-]?\s*\d{1,3}(?:\.\d+)?\s*%/.exec(low), ends = /%[\s).]*$/.test(low.trim());
    if (first && ends && fibresIn(first[1]).length) { before(); after(); } else { after(); if (!Object.keys(out).length) before(); }
    return out;
  };
  /* The cloth from the list in clothes.js that hangs and stretches most like it, or null when nothing is said. */
  WP.clothFrom = function (text, kind, title) {
    const low = outside(text), all = (low + ' ' + String(title || '').toLowerCase()), mix = WP.mixOf(low), parts = Object.keys(mix).filter(f => f !== 'elastane').sort((a, b) => mix[b] - mix[a]), said = parts.length ? parts : fibresIn(low).filter(f => f !== 'elastane');
    const give = mix.elastane !== undefined ? mix.elastane : /elastane|spandex|lycra|stretch/.test(all) ? 2 : 0, top = ['tee', 'longtee', 'vest'].includes(kind), main = said[0];
    if (/\bdenim\b/.test(all) || kind === 'jeans') return !main && !/denim/.test(all) && !give ? null : give > 0 ? 'sdenim' : 'denim';
    if (!main) return /\b(dri|dry)[\s-]?fit|activewear|sportswear/.test(all) ? 'sport' : null;
    if (said.includes('leather')) return 'leather';
    if (said.includes('fleece') || (kind === 'sweater' && /sweat\s*shirt|hoodie|hooded/.test(all))) return 'fleece';
    if (main === 'silk') return 'silk';
    if (main === 'wool') return kind === 'sweater' ? 'knit' : top ? 'jersey' : 'wool';
    if (kind === 'sweater') return 'knit';
    if (main === 'linen' || (!parts.length && said.includes('linen'))) return 'linen';
    if (main === 'viscose') return 'viscose';
    if (main === 'poly') return kind === 'leggings' || give >= 8 || /\b(dri|dry)[\s-]?fit|active|sport|training|running|gym/.test(all) ? 'sport' : kind === 'dress' && give ? 'ponte' : 'polyester';
    if (kind === 'leggings') return give ? 'sport' : 'jersey';
    if (top) return 'jersey';
    return kind === 'dress' && (give || /jersey|knit/.test(all)) ? 'ponte' : 'cotton';
  };

  /* ---------- Colour ---------- */
  const COLOUR = { 'off white': '#efeae0', 'navy blue': '#26324d', 'sky blue': '#9cc4e4', 'light blue': '#a9c6e6', 'dark blue': '#2b3f66', 'royal blue': '#2c4fa8', 'ice blue': '#c9dfea', 'bottle green': '#1f4534', 'dark green': '#21483a', 'olive green': '#6b6b3f', 'light green': '#a6cba0', 'sea green': '#3f8f7c', 'mint green': '#b4dfc9', 'light grey': '#c4c8cc', 'dark grey': '#55595f', 'light pink': '#f0c3cd', 'hot pink': '#e0458f', 'coffee brown': '#4d3527', 'rose gold': '#d9a59a', 'brick red': '#9c3d31',
    black: '#26282c', white: '#f4f4f1', cream: '#efe6d2', ivory: '#f1ebdc', ecru: '#e5dcc7', beige: '#d8c7a8', nude: '#dcb99c', khaki: '#b3a077', tan: '#b98a5a', camel: '#b98d5c', stone: '#cbbfb0', sand: '#d5c3a1', oat: '#d9ccb4', taupe: '#8f8275', grey: '#8d939b', gray: '#8d939b', charcoal: '#42464c', silver: '#c3c7cb', navy: '#26324d', indigo: '#36456f', blue: '#3f6fb5', teal: '#1f7077', turquoise: '#3fb3b0', aqua: '#7cc9cf', cobalt: '#2a51ad',
    green: '#4b8658', olive: '#6b6b3f', mint: '#b4dfc9', sage: '#9dab8d', emerald: '#1f7a56', lime: '#a9cc45', yellow: '#ecc94b', mustard: '#c9972c', lemon: '#f2e27a', orange: '#df7a35', rust: '#a9502f', peach: '#f2b9a0', coral: '#ec7f6d', apricot: '#eeb083', red: '#bf3a34', maroon: '#6d2530', burgundy: '#682434', wine: '#642837', cherry: '#8f2033', pink: '#e3a2b4', rose: '#d08695', magenta: '#b93a80', fuchsia: '#c23a86', purple: '#70508f', lavender: '#b9a8d8', lilac: '#c4afd9', mauve: '#a98598', violet: '#6b529e', plum: '#6d3856',
    brown: '#6f4f3c', chocolate: '#4f3426', coffee: '#4d3527', bronze: '#8a6a43', copper: '#a8643f', gold: '#c4a052' };
  const COLOURS = Object.keys(COLOUR).sort((a, b) => b.length - a.length), COLOUR_WORD = new RegExp('\\b(' + COLOURS.map(c => c.replace(' ', '[\\s-]?')).join('|') + ')\\b', 'g');
  /* One colour word, or null: a list of every colour a shop sells it in does not say which one this is. */
  WP.colourIn = function (text) {
    const all = [...new Set([...String(text || '').toLowerCase().matchAll(COLOUR_WORD)].map(m => COLOURS.find(c => c.replace(' ', '') === m[1].replace(/[\s-]/g, ''))))];
    return all.length === 1 ? { name: all[0], hex: COLOUR[all[0]] } : null;
  };

  /* ---------- Name ---------- */
  const FILLER = /\b(mens?|womens?|unisex|regular|slim|relaxed|loose|straight|comfort|tailored|oversized?|boxy?|fit(?:ted)?|solid|pure|premium|100%?|casual|formal|printed?|cotton|linen|polyester|viscose|blend|stretch(?:able)?|full|half|long|short|sleeves?d?|collared?|spread|neck|round|crew|buy|online|for|and|the|in|with|plus|size|textured|striped?|checked|checkered|classic|pack of \d)\b|[|,()]/gi;
  function shortName(title, brand, kindWord) {
    const fit = words => { let out = ''; for (const w of words) { if ((out + ' ' + w).trim().length > 24) break; out = (out + ' ' + w).trim(); } return out; };
    let words = String(title || '').replace(/\b((?:wo)?men|boy|girl|kid)s?[’']s?(?=\s|$)/gi, '').replace(FILLER, ' ').split(/\s+/).filter(w => /[a-z0-9]/i.test(w));
    if (words.join(' ').length > 24 && kindWord) { const at = words.map(w => w.toLowerCase()).lastIndexOf(kindWord.toLowerCase().split(' ').pop()); if (at > 0) { const last = words[at]; words = words.slice(0, at); while (words.length && (words.join(' ') + ' ' + last).length > 24) words.pop(); words.push(last); } }
    return fit(words) || fit(String(brand || '').split(/\s+/));
  }

  /* Pasted words hold details as "Colour: Pink", or with the name on one line and the value on the next. */
  const ALONE = /^(colou?r|fabric(?: type| composition)?|material(?: & care| and care| composition)?|composition|sleeves?(?: length| type| style)?|pattern|print or pattern type|fit|size & fit|neck(?: type|line)?|collar(?: type)?|hemline|length|closure|occasion|wash care|care(?: instructions)?|transparency|weave(?: type| pattern)?|stretch|features?|country of origin)$/i;
  function detailsIn(lines) {
    const out = [], add = (k, v) => { v = v.trim().slice(0, 160); if (v && out.length < 30 && !out.some(d => d[0].toLowerCase() === k.toLowerCase())) out.push([k, v]); };
    lines.forEach((l, i) => {
      const m = /^([A-Za-z][A-Za-z /&-]{1,28}?)\s*:\s*(\S.{0,159})$/.exec(l), next = lines[i + 1] || '';
      if (m) { if (!/^https?$/i.test(m[1])) add(m[1], m[2]); } else if (ALONE.test(l.replace(/\s*:$/, '')) && next && next.length < 90 && !ALONE.test(next)) add(l.replace(/\s*:$/, ''), next);
    });
    return out;
  }

  /* facts: what api/shop.js found, or { text } with words someone pasted; all of it optional.
     Gives back what could be told, and `said`: the shop's own words it was told from. Everything else stays unset. */
  WP.readProduct = function (facts) {
    const f = facts || {}, link = f.link ? WP.linkWords(f.link) : { title: '', brand: '', rest: '' }, text = String(f.text || ''), lines = text.split('\n').map(l => l.trim()).filter(Boolean), details = (Array.isArray(f.details) ? f.details : []).concat(detailsIn(lines));
    const find = re => String((details.find(d => re.test(d[0])) || [])[1] || '');
    const title = String(f.title || '').trim() || String(f.words || '').trim() || (lines.find(l => l.length < 120 && kindIn(l)) || '') || link.title;
    const all = [title, f.category, link.title, link.rest, f.about, text, details.map(d => d.join(': ')).join('\n'), (f.lines || []).join('\n')].filter(Boolean).join('\n').slice(0, 20000), low = all.toLowerCase();
    const out = { title, brand: String(f.brand || '').trim() || link.brand, said: {} };

    const k = [title, f.category, link.title, link.rest, text, f.about].map(kindIn).find(Boolean);
    const sleeve = find(/sleeve/i) + ' ' + title + ' ' + link.title + ' ' + ((/\b(sleeveless|(?:full|long|half|short|three[\s-]quarter)[\s-]sleeved?s?)\b/i.exec(low) || [''])[0]);
    const bare = /sleeveless|no sleeve/i.test(sleeve), short = /\b(half|short)\b/i.test(sleeve) && /sleeve|half|short/i.test(find(/sleeve/i) || sleeve.match(/\b(half|short)[\s-]*sleeve/i) || ''), full = /\b(full|long)\b[\s-]*sleeve/i.test(sleeve) || /\b(full|long)\b/i.test(find(/sleeve/i));
    if (k) {
      out.kind = k.id === 'tee' ? bare ? 'vest' : full ? 'longtee' : 'tee' : k.id; out.said.kind = k.word;
      if (out.kind === 'shirt' && bare) out.kind = 'vest';
      const beach = out.kind === 'shirt' && !full && !bare && /\b(camp|resort|bowling|hawaiian|aloha|cuban)\b/i.test(title);   /* these have short sleeves */
      if ((short || beach) && ['shirt', 'kurta', 'dress', 'sweater'].includes(out.kind)) out.short = true; else if (full) out.full = true;
    } else if (OTHER.test(title.toLowerCase())) out.cannot = OTHER.exec(title.toLowerCase())[0];
    const made = [f.material, find(/fabric|material|composition|content|cloth/i)].filter(Boolean).join(', '), mixed = [made].concat([f.about, text, (f.lines || []).join('. ')].filter(t => t && Object.keys(WP.mixOf(t)).length)).filter(Boolean);
    /* a mix in per cent says more than one word such as "Cotton blend" */
    const say = mixed.find(t => Object.keys(WP.mixOf(t)).length) || made || [title, link.title, text, f.about].find(t => t && fibresIn(String(t).toLowerCase()).length) || '';
    const cloth = out.kind && WP.clothFrom(say, out.kind, title + ' ' + link.title);
    if (cloth) {
      out.cloth = cloth; const mix = WP.mixOf(say), parts = Object.keys(mix).sort((a, b) => mix[b] - mix[a]), NAME = f => f === 'elastane' ? 'stretch' : (FIBRE.find(x => x[0] === f)[1].exec(say.toLowerCase()) || [f])[0];   /* the shop's own word: nylon, lyocell */
      out.said.cloth = parts.length ? parts.map(p => mix[p] + '% ' + NAME(p)).join(', ') : (made || fibresIn(say.toLowerCase())[0] || '').slice(0, 60);
    }
    const colour = [f.colour, find(/^colou?r/i), title, link.title, f.about].map(WP.colourIn).find(Boolean);
    if (colour) { out.color = colour.hex; out.said.color = colour.name; }
    const who = String(f.person || '') + ' ' + title + ' ' + link.title + ' ' + link.rest + ' ' + (f.category || '') + ' ' + text.slice(0, 400), woman = /\b(wom[ae]n'?s?|ladies|female|girls?)\b/i.test(who), man = /\b(m[ae]n'?s?|male|gents|boys?)\b/i.test(who);
    if (woman !== man) out.person = woman ? 'female' : 'male';
    if (/\b(kids?|boys?|girls?|baby|infants?|toddlers?|children)\b/i.test(title + ' ' + link.title + ' ' + link.rest + ' ' + (f.category || ''))) out.child = true;
    out.details = details;
    out.name = shortName(title, out.brand, k && k.word);
    return out;
  };
  /* "₹1,199" */
  WP.priceWords = function (price) {
    if (!price || !(price.amount > 0)) return '';
    const whole = price.amount % 1 === 0, n = { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 };
    try { return new Intl.NumberFormat(price.coin === 'INR' ? 'en-IN' : 'en', price.coin ? Object.assign({ style: 'currency', currency: price.coin }, n) : n).format(price.amount); } catch (e) { return String(price.amount); }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = WP;
})(typeof window !== 'undefined' ? window : globalThis);
