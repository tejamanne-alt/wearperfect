/* Writes the 12 spec templates as draft rows. Usage: node tools/make_seed.js > supabase/002_seed_templates.sql */
const WP = require('../js/body.js');
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const rows = WP.TEMPLATES.map(t => {
  const ranges = {};
  WP.MEASURES.filter(m => WP.appliesTo(m, t.presentation)).forEach(m => {
    const r = WP.range(t, m.key);
    ranges[m.key] = { min: r.min, max: r.max, def: t.defaults[m.key] };
  });
  const gender = t.presentation === 'male' ? "men's" : "women's";
  return '  (' + [q(t.code), q(t.name), q(t.bodyType + ' ' + gender + ' template'), q(t.bodyType), q(t.presentation),
    q('wp-19-v1'), q('unassigned'), 1, q(JSON.stringify(t.defaults)) + '::jsonb', q(JSON.stringify(ranges)) + '::jsonb', q('draft')].join(', ') + ')';
});
console.log(`-- The 12 starting templates, as drafts: each needs a model in storage before it can be published.
insert into avatars.humanoid_templates
  (code, name, description, body_type, presentation, skeleton_version, topology_version, asset_version,
   default_measurements, supported_measurements, status)
values
${rows.join(',\n')}
on conflict (code, asset_version) do nothing;`);
