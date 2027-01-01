/* /api/shop?page=<address>   what a shop's page says about one product, as JSON
   /api/shop?photo=<address>  one of its pictures, so that the browser may draw with it
   Keeps nothing and writes nothing down. */
'use strict';
const { Problem, makeReader } = require('./web.js'), { read, isProduct } = require('./page.js');

const PAGE = { accept: 'text/html,application/xhtml+xml', types: ['text/html', 'application/xhtml+xml'], max: 5 * 1024 * 1024, ms: 12000 };
const PHOTO = { accept: 'image/jpeg,image/png,image/webp', types: ['image/jpeg', 'image/png', 'image/webp'], max: 4 * 1024 * 1024, ms: 12000 };   /* the host sends at most 4.5 MB */
const STATUS = { address: 400, many: 429, refused: 403, busy: 503, missing: 404, slow: 504, big: 413, nothing: 422, gone: 502, closed: 403, method: 405 };
/* Calls in one minute: from one person, and from everybody. Each running copy of this function counts for itself,
   so this slows misuse down; it is not a hard limit. */
const LIMITS = { page: [12, 120], photo: [40, 400] };

/* What the first bytes say a picture is. The name a site gives it is not enough. */
function pictureType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47) return 'image/png';
  return b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null;
}
/* Only this site's own pages may ask: other sites must not use it as their picture server. */
function fromHere(req) {
  const site = req.headers['sec-fetch-site'], host = req.headers['x-forwarded-host'] || req.headers.host;
  if (site) return site === 'same-origin';
  try { return !!host && new URL(req.headers.origin || req.headers.referer).host === host; } catch (e) { return false; }
}
function makeShop(ask) {
  const reader = makeReader(ask), calls = new Map(); let minute = 0;
  function count(kind, who) {
    const now = Math.floor(Date.now() / 60e3);
    if (now !== minute) { minute = now; calls.clear(); }
    [who, 'all'].forEach((w, i) => { const k = kind + ' ' + w, n = (calls.get(k) || 0) + 1; calls.set(k, n); if (n > LIMITS[kind][i]) throw new Problem('many'); });
  }
  return async function (req, res) {
    const send = (status, type, body) => {
      res.statusCode = status;
      Object.entries({ 'content-type': type, 'content-length': body.length, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin',
        'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'cache-control': status === 200 ? 'private, max-age=600' : 'no-store' }).forEach(([k, v]) => res.setHeader(k, v));
      res.end(body);
    };
    const json = (status, data) => send(status, 'application/json; charset=utf-8', Buffer.from(JSON.stringify(data)));
    try {
      if (req.method !== 'GET') throw new Problem('method');
      if (!fromHere(req)) throw new Problem('closed');
      const asked = new URL(req.url, 'https://here.invalid').searchParams, page = asked.get('page'), photo = asked.get('photo');
      if (!!page === !!photo) throw new Problem('address');
      count(page ? 'page' : 'photo', String(req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || ''));
      if (photo) {
        const got = await reader.read(photo, PHOTO), type = pictureType(got.body);
        if (!type) throw new Problem('nothing');
        return send(200, type, got.body);
      }
      const got = await reader.read(page, PAGE), product = read(got.body.toString('utf8'), got.url);
      if (!isProduct(product)) throw new Problem('nothing');
      json(200, Object.assign({ link: got.url.href, site: got.url.hostname.replace(/^www\./, '') }, product));
    } catch (e) {
      const code = e instanceof Problem ? e.code : 'gone';
      json(STATUS[code] || 502, { problem: code });
    }
  };
}
module.exports = { makeShop, pictureType };
