-- WearPerfect avatars schema for Supabase (Postgres 15+). Run once, on a project or branch
-- that has no "avatars" schema yet. After running it, add "avatars" under
-- Project Settings > Data API > Exposed schemas so the client libraries can reach it.
--
-- Admins are users whose app_metadata contains {"wearperfect_role": "admin"}.
-- Merchants upload garments under garments/{merchant_id}/..., matched to app_metadata.merchant_id.
-- Users cannot edit app_metadata themselves.

begin;

create schema avatars;

create function avatars.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'wearperfect_role' = 'admin', false)
$$;

create function avatars.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- templates
-- One row per template version, so a saved avatar keeps the exact asset it was built on.
create table avatars.humanoid_templates (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^HUM_[MF]_[0-9]{2,}$'),
  name text not null,
  description text,
  body_type text not null,
  presentation text not null check (presentation in ('male', 'female')),
  model_storage_path text,           -- object name in the "humanoids" bucket
  thumbnail_storage_path text,
  skeleton_version text not null,
  topology_version text not null,
  asset_version integer not null default 1 check (asset_version > 0),
  default_measurements jsonb not null default '{}' check (jsonb_typeof(default_measurements) = 'object'),
  supported_measurements jsonb not null default '{}' check (jsonb_typeof(supported_measurements) = 'object'),
  triangle_count integer check (triangle_count > 0),
  file_size bigint check (file_size > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (code, asset_version),
  unique (id, asset_version),
  check (status <> 'published' or model_storage_path is not null)
);
create unique index one_published_version on avatars.humanoid_templates (code) where status = 'published';

-- Once published, the asset itself is frozen. Ship changes as a new asset_version.
create function avatars.freeze_published() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'draft' and (
       new.status = 'draft'
       or (new.code, new.presentation, new.asset_version, new.skeleton_version, new.topology_version,
           new.model_storage_path, new.default_measurements, new.supported_measurements)
          is distinct from
          (old.code, old.presentation, old.asset_version, old.skeleton_version, old.topology_version,
           old.model_storage_path, old.default_measurements, old.supported_measurements)) then
    raise exception 'Template % v% has been published; create a new asset_version instead', old.code, old.asset_version;
  end if;
  return new;
end $$;
create trigger freeze_published before update on avatars.humanoid_templates
  for each row execute function avatars.freeze_published();
create trigger touch before update on avatars.humanoid_templates
  for each row execute function avatars.touch();

-- Publish one version and retire whichever version of the same code was live.
create function avatars.publish_template(template_id uuid) returns void
language plpgsql set search_path = '' as $$
declare target_code text;
begin
  select code into target_code from avatars.humanoid_templates where id = template_id;
  if target_code is null then
    raise exception 'No such template';
  end if;
  update avatars.humanoid_templates set status = 'retired'
   where code = target_code and status = 'published' and id <> template_id;
  update avatars.humanoid_templates set status = 'published' where id = template_id;
  if not found then
    raise exception 'Not allowed to publish this template';   -- row policies hid it from the update
  end if;
end $$;

create table avatars.humanoid_morph_targets (
  id uuid primary key default gen_random_uuid(),
  humanoid_template_id uuid not null references avatars.humanoid_templates (id) on delete cascade,
  morph_target_name text not null,
  measurement_type text not null,
  minimum_value numeric not null,
  maximum_value numeric not null,
  default_value numeric not null,
  calibration_data jsonb not null default '{}',
  unit text not null default 'cm',
  unique (humanoid_template_id, morph_target_name),
  check (minimum_value <= default_value and default_value <= maximum_value)
);

-- ---------------------------------------------------------------- customer avatars
create table avatars.user_avatars (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  humanoid_template_id uuid not null,
  template_version integer not null,
  avatar_name text not null check (char_length(btrim(avatar_name)) between 1 and 60),
  measurements jsonb not null check (jsonb_typeof(measurements) = 'object' and measurements ? 'height'),
  morph_values jsonb not null default '{}',
  skeleton_adjustments jsonb not null default '{}',
  appearance_configuration jsonb not null default '{}',
  fit_preferences jsonb not null default '{}',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (humanoid_template_id, template_version)
    references avatars.humanoid_templates (id, asset_version) on delete restrict
);
create index user_avatars_owner on avatars.user_avatars (user_id);
create index user_avatars_template on avatars.user_avatars (humanoid_template_id);
create unique index one_default_avatar on avatars.user_avatars (user_id) where is_default;

create function avatars.check_avatar() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or new.humanoid_template_id <> old.humanoid_template_id)
     and not exists (select 1 from avatars.humanoid_templates t
                     where t.id = new.humanoid_template_id and t.status = 'published') then
    raise exception 'New avatars need a published template';
  end if;
  if new.is_default then
    update avatars.user_avatars set is_default = false
     where user_id = new.user_id and is_default and id <> new.id;
  end if;
  return new;
end $$;
create trigger check_avatar before insert or update on avatars.user_avatars
  for each row execute function avatars.check_avatar();
create trigger touch before update on avatars.user_avatars
  for each row execute function avatars.touch();

-- Accepts the JSON the prototype's "Download" button writes (template code + "v1").
create function avatars.import_avatar(payload jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  template avatars.humanoid_templates;
  new_id uuid;
begin
  select * into template from avatars.humanoid_templates
   where code = payload ->> 'humanoid_template_id'
     and asset_version = ltrim(payload ->> 'template_version', 'v')::integer;
  if template.id is null then
    raise exception 'Template % % is not available', payload ->> 'humanoid_template_id', payload ->> 'template_version';
  end if;
  insert into avatars.user_avatars (humanoid_template_id, template_version, avatar_name, measurements,
    morph_values, skeleton_adjustments, appearance_configuration, fit_preferences, is_default)
  values (template.id, template.asset_version, payload ->> 'avatar_name', payload -> 'measurements',
    coalesce(payload -> 'morph_values', '{}'), coalesce(payload -> 'skeleton_adjustments', '{}'),
    coalesce(payload -> 'appearance_configuration', '{}'), coalesce(payload -> 'fit_preferences', '{}'),
    coalesce((payload ->> 'is_default')::boolean, false))
  returning id into new_id;
  return new_id;
end $$;

-- ---------------------------------------------------------------- garment compatibility
create table avatars.garment_compatibility (
  id uuid primary key default gen_random_uuid(),
  garment_asset_id uuid not null,     -- the merchant catalogue lives outside this schema
  humanoid_template_id uuid not null references avatars.humanoid_templates (id) on delete cascade,
  skeleton_version text not null,
  supported_size_variants jsonb not null default '[]' check (jsonb_typeof(supported_size_variants) = 'array'),
  compatibility_status text not null default 'unvalidated'
    check (compatibility_status in ('unvalidated', 'passed', 'failed')),
  validation_results jsonb not null default '{}',
  unique (garment_asset_id, humanoid_template_id)
);
create index garment_compatibility_template on avatars.garment_compatibility (humanoid_template_id);

-- ---------------------------------------------------------------- access
grant usage on schema avatars to anon, authenticated, service_role;
grant select on avatars.humanoid_templates, avatars.humanoid_morph_targets, avatars.garment_compatibility
  to anon, authenticated;
grant insert, update, delete on avatars.humanoid_templates, avatars.humanoid_morph_targets,
  avatars.garment_compatibility to authenticated;            -- row policies limit this to admins
grant select, insert, update, delete on avatars.user_avatars to authenticated;
grant all on all tables in schema avatars to service_role;

alter table avatars.humanoid_templates enable row level security;
alter table avatars.humanoid_morph_targets enable row level security;
alter table avatars.user_avatars enable row level security;
alter table avatars.garment_compatibility enable row level security;

-- Retired versions stay readable so that avatars saved on them still load.
create policy read_released on avatars.humanoid_templates for select
  using (status <> 'draft' or avatars.is_admin());
create policy admin_write on avatars.humanoid_templates for all to authenticated
  using (avatars.is_admin()) with check (avatars.is_admin());

create policy read_released on avatars.humanoid_morph_targets for select
  using (exists (select 1 from avatars.humanoid_templates t where t.id = humanoid_template_id));
create policy admin_write on avatars.humanoid_morph_targets for all to authenticated
  using (avatars.is_admin()) with check (avatars.is_admin());

create policy read_all on avatars.garment_compatibility for select using (true);
create policy admin_write on avatars.garment_compatibility for all to authenticated
  using (avatars.is_admin()) with check (avatars.is_admin());

-- Body measurements are personal: owner only, and admins get no exception.
create policy own_rows on avatars.user_avatars for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- storage
-- humanoids/{male|female}/{code}/v{n}/...   garments/{merchant_id}/{product_id}/{variant_id}/...
insert into storage.buckets (id, name, public)
values ('humanoids', 'humanoids', false), ('garments', 'garments', false)
on conflict (id) do nothing;

create policy wp_read_humanoids on storage.objects for select
  using (bucket_id = 'humanoids' and (avatars.is_admin() or exists (
    select 1 from avatars.humanoid_templates t
     where t.code = (storage.foldername(objects.name))[2]
       and 'v' || t.asset_version = (storage.foldername(objects.name))[3])));
create policy wp_write_humanoids on storage.objects for all to authenticated
  using (bucket_id = 'humanoids' and avatars.is_admin())
  with check (bucket_id = 'humanoids' and avatars.is_admin());

create policy wp_read_garments on storage.objects for select
  using (bucket_id = 'garments');
create policy wp_write_garments on storage.objects for all to authenticated
  using (bucket_id = 'garments' and (avatars.is_admin()
         or (storage.foldername(name))[1] = auth.jwt() -> 'app_metadata' ->> 'merchant_id'))
  with check (bucket_id = 'garments' and (avatars.is_admin()
         or (storage.foldername(name))[1] = auth.jwt() -> 'app_metadata' ->> 'merchant_id'));

commit;
