/* Reads a shop's robots.txt: the rules it gives to programs that open its pages (RFC 9309). */
'use strict';
const LINES = 20000, LONGEST = 2000;

/* The rules for one reader: those under its own name, or else those for everyone. */
function rulesFor(text, name) {
  const groups = [];
  let group = null, naming = false;
  String(text).split(/\r\n|\r|\n/, LINES).forEach(raw => {
    const line = raw.replace(/#.*/, ''), at = line.indexOf(':');
    if (at < 0) return;
    const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
    if (key === 'user-agent') {
      if (!naming) groups.push(group = { names: [], rules: [] });
      group.names.push(value.toLowerCase()); naming = true;
    } else if (key === 'allow' || key === 'disallow') {
      naming = false;
      if (group && value && value.length <= LONGEST) group.rules.push({ allow: key === 'allow', path: value });
    } else if (key !== 'sitemap') naming = false;
  });
  const mine = name.toLowerCase(), named = groups.filter(g => g.names.some(n => n && n !== '*' && mine.startsWith(n.split('/')[0])));
  return (named.length ? named : groups.filter(g => g.names.includes('*'))).flatMap(g => g.rules);
}
const even = path => path.replace(/%[0-9a-f]{2}/gi, x => x.toUpperCase());
/* `*` stands for anything and `$` for the end. Looks each piece up in turn, so no pattern can take long. */
function matches(pattern, path) {
  const ends = pattern.endsWith('$'), parts = even(ends ? pattern.slice(0, -1) : pattern).split('*'), text = even(path);
  if (!text.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    if (ends && i === parts.length - 1) return text.length - parts[i].length >= at && text.endsWith(parts[i]);
    const found = text.indexOf(parts[i], at);
    if (found < 0) return false;
    at = found + parts[i].length;
  }
  return !ends || at === text.length;
}
/* The longest rule that matches decides; of two equally long ones, the one that allows. */
function allows(rules, path) {
  let best = null;
  rules.forEach(r => { if (matches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; });
  return !best || best.allow;
}
module.exports = { rulesFor, allows };
