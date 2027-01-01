/* Opens one public page or picture, carefully. Anyone can call this function with any address, so it only talks to
   ordinary https sites, never to a private or internal address, stops early when something is too big or too slow,
   and does what each site's robots.txt says. */
'use strict';
const https = require('node:https'), dns = require('node:dns'), net = require('node:net'), zlib = require('node:zlib');
const { rulesFor, allows } = require('./robots.js');

const NAME = 'ProductLinkReader', AGENT = NAME + '/1.0', HOPS = 4, KEEP_RULES = 10 * 60e3;
class Problem extends Error { constructor(code) { super(code); this.code = code; } }

/* ---------- Which addresses may be opened ---------- */
const closed = new net.BlockList(), open6 = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]].forEach(([a, n]) => closed.addSubnet(a, n, 'ipv4'));
[['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]].forEach(([a, n]) => closed.addSubnet(a, n, 'ipv6'));   /* written out for tests and for reaching other networks */
open6.addSubnet('2000::', 3, 'ipv6');   /* the only part of IPv6 that is public */
const isPublic = ip => net.isIPv4(ip) ? !closed.check(ip, 'ipv4') : net.isIPv6(ip) ? open6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6') : false;
const INSIDE = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|private|test|example|invalid|onion|arpa)$/;

/* Turns what was pasted into an address that may be opened, or refuses it. */
function address(text, from) {
  let url;
  try { url = new URL(String(text).slice(0, 2001), from); } catch (e) { throw new Problem('address'); }
  if (String(text).length > 2000) throw new Problem('address');
  if (url.protocol === 'http:' && !url.port) url.protocol = 'https:';
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.port || url.username || url.password || host[0] === '[' || net.isIP(host) || !host.includes('.') || INSIDE.test(host)) throw new Problem('address');
  url.hash = '';
  return url;
}
/* The name is looked up once, every answer is checked, and the connection goes to exactly those numbers.
   So a name cannot answer with a public address first and a private one later. */
function lookup(host, options, done) {
  dns.lookup(host, { all: true, family: options.family || 0 }, (error, list) => {
    if (error) return done(new Problem(error.code === 'ENOTFOUND' ? 'address' : 'gone'));   /* there is no such site, or it cannot be found just now */
    if (!list.length || !list.every(a => isPublic(a.address))) return done(new Problem('address'));
    if (options.all) done(null, list); else done(null, list[0].address, list[0].family);
  });
}

/* ---------- One answer ---------- */
const UNPACK = { gzip: () => zlib.createGunzip(), 'x-gzip': () => zlib.createGunzip(), br: () => zlib.createBrotliDecompress(), deflate: () => zlib.createInflate() };
/* No cookies, no name of a person, and nothing that pretends to be a browser. */
function ask(url, { accept, max, until, types }) {
  return new Promise((resolve, reject) => {
    let over = false;
    const stop = problem => { if (over) return; over = true; clearTimeout(timer); req.destroy(); reject(problem); };
    const timer = setTimeout(() => stop(new Problem('slow')), Math.max(1, until - Date.now()));
    const req = https.request(url, { method: 'GET', lookup, agent: false, headers: { 'user-agent': AGENT, accept, 'accept-encoding': 'gzip, br, deflate', 'accept-language': 'en' } }, res => {
      const head = { status: res.statusCode, type: String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), to: res.headers.location };
      const done = body => { if (over) return; over = true; clearTimeout(timer); req.destroy(); resolve(Object.assign(head, { body })); };
      if (head.status !== 200 || (types && !types.includes(head.type))) return done(null);
      if (+res.headers['content-length'] > max) return stop(new Problem('big'));
      const way = String(res.headers['content-encoding'] || 'identity').toLowerCase(), parts = [];
      let size = 0, body = res;
      if (way !== 'identity') { if (!UNPACK[way]) return stop(new Problem('nothing')); body = res.pipe(UNPACK[way]()); }
      body.on('data', d => { size += d.length; if (size > max) stop(new Problem('big')); else parts.push(d); });   /* counted after unpacking */
      body.on('end', () => done(Buffer.concat(parts)));
      res.on('aborted', () => stop(new Problem('gone'))); res.on('error', () => stop(new Problem('gone'))); body.on('error', () => stop(new Problem('gone')));
    });
    req.on('error', e => stop(e instanceof Problem ? e : new Problem('gone')));
    req.end();
  });
}

/* ---------- Following the rules ---------- */
function makeReader(ask_) {
  const known = new Map(), go = ask_ || ask;
  async function rulesOf(url, until) {
    const had = known.get(url.host);
    if (had && had.till > Date.now()) return had.rules;
    let at = new URL('/robots.txt', url), rules = null;
    try {
      for (let hop = 0; hop <= HOPS; hop++) {
        const got = await go(at, { accept: 'text/plain,*/*;q=0.5', max: 512 * 1024, until });
        if (got.status >= 300 && got.status < 400 && got.to) { at = address(got.to, at); continue; }
        /* No such file means no rules. Anything else that is not a clear answer counts as a no. */
        if (got.status === 200 && got.body) rules = /^\s*<(!doctype|html)/i.test(got.body.toString('latin1', 0, 300)) ? null : rulesFor(got.body.toString('utf8'), NAME);
        else if (got.status === 404 || got.status === 410) rules = [];
        else if (got.status >= 500) throw new Problem('busy');
        break;
      }
    } catch (e) { if (['slow', 'address', 'busy', 'gone'].includes(e.code)) throw e; }   /* then the page is not opened either */
    if (known.size > 300) known.clear();
    known.set(url.host, { rules, till: Date.now() + (rules ? KEEP_RULES : 60e3) });
    return rules;
  }
  /* what: { accept, types, max, ms }. Every step of a redirect is checked like the first. */
  async function read(text, what) {
    const until = Date.now() + what.ms;
    let url = address(text);
    for (let hop = 0; hop <= HOPS; hop++) {
      const rules = await rulesOf(url, until);
      if (!rules || !allows(rules, url.pathname + url.search)) throw new Problem('refused');
      const got = await go(url, Object.assign({}, what, { until }));
      if (got.status >= 300 && got.status < 400 && got.to) { url = address(got.to, url); continue; }
      if (got.status === 429 || got.status === 503) throw new Problem('busy');
      if (got.status === 401 || got.status === 403) throw new Problem('refused');
      if (got.status === 404 || got.status === 410) throw new Problem('missing');
      if (got.status !== 200) throw new Problem('gone');
      if (!got.body) throw new Problem('nothing');
      return { url, type: got.type, body: got.body };
    }
    throw new Problem('gone');
  }
  return { read };
}
module.exports = { Problem, address, isPublic, lookup, makeReader, ask, AGENT };
