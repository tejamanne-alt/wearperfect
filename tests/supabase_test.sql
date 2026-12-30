\set ON_ERROR_STOP on
\set QUIET on
create schema t;
grant usage on schema t to anon, authenticated;
create function t.ok(cond boolean, label text) returns text language plpgsql as
  $$ begin if cond is not true then raise exception 'FAIL: %', label; end if; return 'ok  ' || label; end $$;
create function t.fails(cmd text, label text) returns text language plpgsql as $$
  begin
    begin execute cmd; exception when others then return 'ok  ' || label || '  (' || left(sqlerrm, 70) || ')'; end;
    raise exception 'FAIL, it succeeded: %', label;
  end $$;
create function t.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', case who
    when 'admin'    then '{"sub":"00000000-0000-0000-0000-00000000000a","app_metadata":{"wearperfect_role":"admin"}}'
    when 'alice'    then '{"sub":"00000000-0000-0000-0000-0000000000a1"}'
    when 'bob'      then '{"sub":"00000000-0000-0000-0000-0000000000b2"}'
    when 'merchant' then '{"sub":"00000000-0000-0000-0000-0000000000c3","app_metadata":{"merchant_id":"m1"}}'
    else '' end, false) $$;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2'), ('00000000-0000-0000-0000-0000000000c3');
\pset tuples_only on

select t.ok(count(*) = 12, 'seed inserted 12 drafts') from avatars.humanoid_templates where status = 'draft';

set role anon; select t.login('');
select t.ok(count(*) = 0, 'anonymous sees no drafts') from avatars.humanoid_templates;

reset role; set role authenticated; select t.login('admin');
select t.ok(count(*) = 12, 'admin sees drafts') from avatars.humanoid_templates;
select t.fails($$select avatars.publish_template(id) from avatars.humanoid_templates where code='HUM_M_02'$$, 'cannot publish without a model');
update avatars.humanoid_templates set model_storage_path = 'male/HUM_M_02/v1/model.glb' where code = 'HUM_M_02';
select avatars.publish_template(id) from avatars.humanoid_templates where code = 'HUM_M_02';
\ir morph_rows.sql
select t.ok(count(*) > 10, 'Blender morph-targets.json rows accepted') from avatars.humanoid_morph_targets;
insert into storage.objects (bucket_id, name) values ('humanoids', 'male/HUM_M_02/v1/model.glb'), ('humanoids', 'male/HUM_M_01/v1/model.glb');
select t.fails($$update avatars.humanoid_templates set model_storage_path='x' where code='HUM_M_02'$$, 'published asset is frozen');
select t.fails($$update avatars.humanoid_templates set status='draft' where code='HUM_M_02'$$, 'published cannot go back to draft');

select t.login('alice');
select t.ok(count(*) = 1, 'customer sees only released templates') from avatars.humanoid_templates;
select t.ok(count(*) = 1, 'customer sees only released model files') from storage.objects where bucket_id = 'humanoids';
select t.fails($$insert into storage.objects (bucket_id,name) values ('humanoids','male/HUM_M_02/v1/evil.glb')$$, 'customer cannot upload humanoids');
select t.fails($$select avatars.publish_template(id) from avatars.humanoid_templates$$, 'customer cannot publish');
update avatars.humanoid_templates set name = 'hacked';
select t.ok(count(*) = 0, 'customer cannot edit templates') from avatars.humanoid_templates where name = 'hacked';
select avatars.import_avatar('{"humanoid_template_id":"HUM_M_02","template_version":"v1","avatar_name":"First","measurements":{"height":178},"fit_preferences":{"ease":"regular"},"is_default":true}') is not null;
select avatars.import_avatar('{"humanoid_template_id":"HUM_M_02","template_version":"v1","avatar_name":"Second","measurements":{"height":178},"is_default":true}') is not null;
select t.ok(count(*) = 1 and min(avatar_name) = 'Second', 'one default avatar per user') from avatars.user_avatars where is_default;
select t.fails($$insert into avatars.user_avatars (humanoid_template_id,template_version,avatar_name,measurements)
  select id, 2, 'x', '{"height":170}' from avatars.humanoid_templates$$, 'version must match the template');

select t.login('bob');
select t.ok(count(*) = 0, 'another user sees none of them') from avatars.user_avatars;
update avatars.user_avatars set avatar_name = 'mine now';
delete from avatars.user_avatars;
select t.fails($$insert into avatars.user_avatars (user_id,humanoid_template_id,template_version,avatar_name,measurements)
  select '00000000-0000-0000-0000-0000000000a1', id, 1, 'x', '{"height":170}' from avatars.humanoid_templates$$, 'cannot write as another user');
select t.login('admin');
select t.ok(count(*) = 0, 'admin cannot read customer measurements') from avatars.user_avatars;
select t.login('alice');
select t.ok(count(*) = 2, 'owner still has both after another user tried to delete') from avatars.user_avatars where avatar_name in ('First','Second');

select t.login('admin');
insert into avatars.humanoid_templates (code,name,body_type,presentation,model_storage_path,skeleton_version,topology_version,asset_version)
  values ('HUM_M_02','Average','Average','male','male/HUM_M_02/v2/model.glb','wp-19-v1','t2',2);
select avatars.publish_template(id) from avatars.humanoid_templates where code = 'HUM_M_02' and asset_version = 2;
select t.ok(string_agg(status, ',' order by asset_version) = 'retired,published', 'publishing v2 retires v1') from avatars.humanoid_templates where code = 'HUM_M_02';

select t.login('alice');
select t.ok(count(*) = 2, 'saved avatars still resolve their retired version') from avatars.user_avatars a
  join avatars.humanoid_templates h on h.id = a.humanoid_template_id and h.asset_version = a.template_version;
update avatars.user_avatars set avatar_name = 'Renamed' where avatar_name = 'First';
select t.ok(count(*) = 1, 'and can still be edited') from avatars.user_avatars where avatar_name = 'Renamed';
select t.fails($$select avatars.import_avatar('{"humanoid_template_id":"HUM_M_02","template_version":"v1","avatar_name":"Late","measurements":{"height":178}}')$$, 'no new avatars on a retired version');

select t.login('merchant');
insert into storage.objects (bucket_id, name) values ('garments', 'm1/tee/blue-m/model.glb');
select t.ok(count(*) = 1, 'merchant uploads to own folder') from storage.objects where bucket_id = 'garments';
select t.fails($$insert into storage.objects (bucket_id,name) values ('garments','m2/tee/blue-m/model.glb')$$, 'merchant cannot upload to another folder');

reset role;
select t.fails($$delete from avatars.humanoid_templates where code='HUM_M_02' and asset_version=1$$, 'a template in use cannot be deleted');
