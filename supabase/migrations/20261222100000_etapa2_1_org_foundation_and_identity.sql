-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.1 (MIGRAÇÃO 1/2)
-- FUNDAÇÃO ORGANIZACIONAL, IDENTIDADE INDIVIDUAL E CONFIGURAÇÕES VERSIONADAS
-- ============================================================================
-- Escopo estritamente autorizado para ambiente de DESENVOLVIMENTO e HOMOLOGAÇÃO:
--   - Fuso horário por unidade (padrão America/Campo_Grande)
--   - Avatar individual e contexto padrão no user_profiles
--   - Cadastro de setores (public.sectors)
--   - Vínculos entre usuários e lojas (public.user_location_assignments) — múltiplas lojas
--   - Vínculos entre usuários e setores (public.user_sector_assignments)
--   - Estrutura de jornadas e escala 5x2 (public.user_work_schedules)
--   - Folgas, férias e afastamentos (public.user_absences)
--   - Curva de XP versionada (Seção 5.5, 7 patentes) — SEM concessão de XP real nesta etapa
--   - Índice de Qualidade versionado (60/20/10/10, 30 jornadas acumuladas > 95%)
--   - Catálogo comemorativo planejado (PIONEIRO SKALEE, 0 XP, inativo até lançamento)
--   - Políticas RLS e RPCs seguindo estritamente o princípio do menor privilégio
--
-- Reversível via: docs/etapa-2.1/99_rollback_etapa_2_1.sql
-- ============================================================================

-- 1. Evolução aditiva em tabelas existentes (sem alterar registros operacionais)
alter table public.retail_locations
  add column if not exists timezone text not null default 'America/Campo_Grande',
  add column if not exists workday_cutoff_time time not null default '23:59:59';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'retail_locations_timezone_nonempty_chk'
      and conrelid = 'public.retail_locations'::regclass
  ) then
    alter table public.retail_locations
      add constraint retail_locations_timezone_nonempty_chk
      check (btrim(timezone) <> '');
  end if;
end;
$$;

alter table public.user_profiles
  add column if not exists avatar_url text,
  add column if not exists default_organization_id uuid references public.organizations(id) on delete set null,
  add column if not exists operational_title text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_profiles_avatar_url_safe_chk'
      and conrelid = 'public.user_profiles'::regclass
  ) then
    alter table public.user_profiles
      add constraint user_profiles_avatar_url_safe_chk
      check (
        avatar_url is null
        or avatar_url ~* '^https?://[^[:space:]]+$'
      );
  end if;
end;
$$;

-- 2. Cadastro de setores (escopo empresa ou loja específica)
create table if not exists public.sectors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  retail_location_id uuid references public.retail_locations(id) on delete restrict,
  code text not null,
  name text not null,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sectors_code_nonempty_chk check (btrim(code) <> ''),
  constraint sectors_name_nonempty_chk check (btrim(name) <> '')
);

create unique index if not exists sectors_org_loc_code_uidx
  on public.sectors (
    organization_id,
    coalesce(retail_location_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(code))
  );

create index if not exists sectors_org_active_idx
  on public.sectors (organization_id, active, name);

-- 3. Vínculos entre usuários e lojas (suporta múltiplas lojas por usuário)
create table if not exists public.user_location_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  retail_location_id uuid not null references public.retail_locations(id) on delete restrict,
  responsibility_role text not null default 'operator'
    check (responsibility_role in ('operator', 'sector_lead', 'store_manager', 'controller', 'promoter', 'viewer')),
  is_primary boolean not null default false,
  active boolean not null default true,
  starts_at date not null default current_date,
  ends_at date,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_location_assignments_dates_chk check (ends_at is null or ends_at >= starts_at)
);

create unique index if not exists user_location_assignments_user_loc_active_uidx
  on public.user_location_assignments (user_id, retail_location_id)
  where active;

create index if not exists user_location_assignments_org_loc_role_idx
  on public.user_location_assignments (organization_id, retail_location_id, responsibility_role)
  where active;

create index if not exists user_location_assignments_user_org_idx
  on public.user_location_assignments (user_id, organization_id)
  where active;

-- 4. Vínculos entre usuários e setores (suporta nenhum, um ou múltiplos setores)
create table if not exists public.user_sector_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  retail_location_id uuid not null references public.retail_locations(id) on delete restrict,
  sector_id uuid not null references public.sectors(id) on delete restrict,
  is_primary boolean not null default false,
  active boolean not null default true,
  starts_at date not null default current_date,
  ends_at date,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_sector_assignments_dates_chk check (ends_at is null or ends_at >= starts_at)
);

create unique index if not exists user_sector_assignments_active_uidx
  on public.user_sector_assignments (user_id, retail_location_id, sector_id)
  where active;

create index if not exists user_sector_assignments_org_loc_idx
  on public.user_sector_assignments (organization_id, retail_location_id, sector_id)
  where active;

-- 5. Estrutura de jornadas e escala 5x2
create table if not exists public.user_work_schedules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  retail_location_id uuid not null references public.retail_locations(id) on delete restrict,
  schedule_pattern text not null default '5x2'
    check (schedule_pattern in ('5x2', '6x1', '12x36', 'custom')),
  -- 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  weekly_off_days smallint[] not null default array[0, 6]::smallint[],
  shift_start time not null default '08:00:00',
  shift_end time not null default '17:00:00',
  effective_from date not null default current_date,
  effective_to date,
  active boolean not null default true,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_work_schedules_dates_chk check (effective_to is null or effective_to >= effective_from),
  constraint user_work_schedules_off_days_chk check (
    weekly_off_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  )
);

create unique index if not exists user_work_schedules_active_uidx
  on public.user_work_schedules (user_id, retail_location_id)
  where active;

create index if not exists user_work_schedules_org_user_idx
  on public.user_work_schedules (organization_id, user_id)
  where active;

-- 6. Folgas, férias, feriados e afastamentos (preservam sequência de jornadas)
create table if not exists public.user_absences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  retail_location_id uuid references public.retail_locations(id) on delete restrict,
  absence_type text not null
    check (absence_type in ('day_off', 'vacation', 'medical_leave', 'company_holiday', 'other')),
  start_date date not null,
  end_date date not null,
  status text not null default 'approved'
    check (status in ('scheduled', 'approved', 'cancelled')),
  reason text,
  approved_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_absences_dates_chk check (end_date >= start_date)
);

create index if not exists user_absences_user_period_idx
  on public.user_absences (user_id, start_date, end_date)
  where status <> 'cancelled';

create index if not exists user_absences_org_loc_period_idx
  on public.user_absences (organization_id, retail_location_id, start_date, end_date)
  where status <> 'cancelled';

-- 7. Configurações versionadas aprovadas na Etapa 2.0/2.1 (NÃO concedem XP nesta etapa)
create table if not exists public.xp_curve_versions (
  version_code text primary key,
  description text not null,
  active boolean not null default false,
  xp_engine_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists xp_curve_versions_single_active_uidx
  on public.xp_curve_versions (active)
  where active;

create table if not exists public.xp_curve_levels (
  version_code text not null references public.xp_curve_versions(version_code) on delete cascade,
  level integer not null check (level >= 1),
  rank_id text not null check (rank_id in (
    'aprendiz', 'conferente', 'especialista', 'guardiao',
    'guardiao_elite', 'mestre_prevencao', 'lenda_skalee'
  )),
  rank_name text not null,
  xp_required_for_next integer not null check (xp_required_for_next > 0),
  xp_cumulative_start bigint not null check (xp_cumulative_start >= 0),
  primary key (version_code, level)
);

-- Seed da curva inicial de homologação (Seção 5.5 aprovada — 7 patentes preservadas)
insert into public.xp_curve_versions (version_code, description, active, xp_engine_enabled)
values (
  'v1-homolog',
  'Curva progressiva inicial aprovada na Etapa 2.1 (Seção 5.5). Motor de XP desativado na Etapa 2.1.',
  true,
  false
)
on conflict (version_code) do nothing;

with recursive curve_seed(lvl, rank_id, rank_name, xp_req) as (
  values
    (1,  'aprendiz', 'Aprendiz', 150),
    (2,  'aprendiz', 'Aprendiz', 200),
    (3,  'aprendiz', 'Aprendiz', 250),
    (4,  'aprendiz', 'Aprendiz', 300),
    (5,  'aprendiz', 'Aprendiz', 350),
    (6,  'conferente', 'Conferente', 450),
    (7,  'conferente', 'Conferente', 500),
    (8,  'conferente', 'Conferente', 550),
    (9,  'conferente', 'Conferente', 600),
    (10, 'conferente', 'Conferente', 650),
    (11, 'especialista', 'Especialista', 750),
    (12, 'especialista', 'Especialista', 800),
    (13, 'especialista', 'Especialista', 850),
    (14, 'especialista', 'Especialista', 900),
    (15, 'especialista', 'Especialista', 950),
    (16, 'especialista', 'Especialista', 1000),
    (17, 'especialista', 'Especialista', 1050),
    (18, 'especialista', 'Especialista', 1100),
    (19, 'especialista', 'Especialista', 1150),
    (20, 'especialista', 'Especialista', 1200),
    (21, 'guardiao', 'Guardião', 1350),
    (22, 'guardiao', 'Guardião', 1450),
    (23, 'guardiao', 'Guardião', 1550),
    (24, 'guardiao', 'Guardião', 1650),
    (25, 'guardiao', 'Guardião', 1750),
    (26, 'guardiao', 'Guardião', 1850),
    (27, 'guardiao', 'Guardião', 1950),
    (28, 'guardiao', 'Guardião', 2050),
    (29, 'guardiao', 'Guardião', 2150),
    (30, 'guardiao', 'Guardião', 2250),
    (31, 'guardiao_elite', 'Guardião Elite', 2400),
    (32, 'guardiao_elite', 'Guardião Elite', 2550),
    (33, 'guardiao_elite', 'Guardião Elite', 2700),
    (34, 'guardiao_elite', 'Guardião Elite', 2850),
    (35, 'guardiao_elite', 'Guardião Elite', 3000),
    (36, 'guardiao_elite', 'Guardião Elite', 3150),
    (37, 'guardiao_elite', 'Guardião Elite', 3300),
    (38, 'guardiao_elite', 'Guardião Elite', 3450),
    (39, 'guardiao_elite', 'Guardião Elite', 3600),
    (40, 'guardiao_elite', 'Guardião Elite', 3750),
    (41, 'mestre_prevencao', 'Mestre da Prevenção', 4000),
    (42, 'mestre_prevencao', 'Mestre da Prevenção', 4200),
    (43, 'mestre_prevencao', 'Mestre da Prevenção', 4400),
    (44, 'mestre_prevencao', 'Mestre da Prevenção', 4600),
    (45, 'mestre_prevencao', 'Mestre da Prevenção', 4800),
    (46, 'mestre_prevencao', 'Mestre da Prevenção', 5000),
    (47, 'mestre_prevencao', 'Mestre da Prevenção', 5200),
    (48, 'mestre_prevencao', 'Mestre da Prevenção', 5400),
    (49, 'mestre_prevencao', 'Mestre da Prevenção', 5600),
    (50, 'mestre_prevencao', 'Mestre da Prevenção', 5800),
    (51, 'lenda_skalee', 'Lenda Skalee', 6500)
),
with_cum as (
  select
    lvl,
    rank_id,
    rank_name,
    xp_req,
    coalesce(sum(xp_req) over (order by lvl rows between unbounded preceding and 1 preceding), 0)::bigint as xp_start
  from curve_seed
)
insert into public.xp_curve_levels (version_code, level, rank_id, rank_name, xp_required_for_next, xp_cumulative_start)
select 'v1-homolog', lvl, rank_id, rank_name, xp_req, xp_start
from with_cum
on conflict (version_code, level) do nothing;

-- Configuração versionada do Índice de Qualidade (Decisão 4)
create table if not exists public.quality_index_config_versions (
  version_code text primary key,
  weight_audited_precision numeric(5,2) not null default 60.00,
  weight_assigned_tasks numeric(5,2) not null default 20.00,
  weight_checklist_punctuality numeric(5,2) not null default 10.00,
  weight_pending_resolution numeric(5,2) not null default 10.00,
  min_sample_size integer not null default 5 check (min_sample_size >= 1),
  na_redistribution_mode text not null default 'proportional_renormalize'
    check (na_redistribution_mode in ('proportional_renormalize', 'exclude_day_if_core_missing')),
  excellence_threshold numeric(5,2) not null default 95.00,
  excellence_required_workdays integer not null default 30 check (excellence_required_workdays >= 1),
  excellence_mode text not null default 'accumulated' check (excellence_mode in ('accumulated', 'consecutive')),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint quality_weights_sum_100_chk check (
    weight_audited_precision + weight_assigned_tasks + weight_checklist_punctuality + weight_pending_resolution = 100.00
  )
);

insert into public.quality_index_config_versions (version_code, active)
values ('v1-homolog', true)
on conflict (version_code) do nothing;

-- Planejamento da conquista comemorativa PIONEIRO SKALEE (0 XP, inativa na Etapa 2.1)
create table if not exists public.conquistas_commemorative_catalog (
  id text primary key,
  name text not null,
  description text not null,
  xp_reward integer not null default 0 check (xp_reward = 0),
  eligibility_rule text not null,
  active boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.conquistas_commemorative_catalog (id, name, description, xp_reward, eligibility_rule, active)
values (
  'pioneiro-skalee',
  'PIONEIRO SKALEE',
  'Reconhecimento comemorativo exclusivo para colaboradores com registros históricos confiáveis anteriores ao lançamento da progressão.',
  0,
  'Classe A comprovada anterior à data oficial de ativação (sem concessão de XP).',
  false
)
on conflict (id) do nothing;

-- 8. Helpers privados de autorização (menor privilégio: Admin, Controladoria, Gerente, Colaborador)
create or replace function private.is_store_manager_for_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.audit_account_enabled())
    and exists (
      select 1
      from public.user_location_assignments ula
      where ula.user_id = (select auth.uid())
        and ula.retail_location_id = p_location_id
        and ula.responsibility_role = 'store_manager'
        and ula.active = true
        and (ula.ends_at is null or ula.ends_at >= current_date)
    );
$$;
revoke all on function private.is_store_manager_for_location(uuid) from public, anon;
grant execute on function private.is_store_manager_for_location(uuid) to authenticated;

create or replace function private.is_controller_for_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.audit_account_enabled())
    and (
      exists (
        select 1
        from public.audit_user_location_assignments a
        where a.user_id = (select auth.uid())
          and a.retail_location_id = p_location_id
          and a.active = true
      )
      or exists (
        select 1
        from public.user_location_assignments ula
        where ula.user_id = (select auth.uid())
          and ula.retail_location_id = p_location_id
          and ula.responsibility_role = 'controller'
          and ula.active = true
          and (ula.ends_at is null or ula.ends_at >= current_date)
      )
    );
$$;
revoke all on function private.is_controller_for_location(uuid) from public, anon;
grant execute on function private.is_controller_for_location(uuid) to authenticated;

create or replace function private.can_manage_location_org(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.audit_account_enabled())
    and (
      (select private.is_platform_admin())
      or (select private.is_controller_for_location(p_location_id))
      or (select private.is_store_manager_for_location(p_location_id))
    );
$$;
revoke all on function private.can_manage_location_org(uuid) from public, anon;
grant execute on function private.can_manage_location_org(uuid) to authenticated;

create or replace function private.user_belongs_to_organization(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      (select private.is_platform_admin())
      or exists (
        select 1
        from public.organization_memberships om
        where om.user_id = (select auth.uid())
          and om.organization_id = p_organization_id
          and om.active = true
      )
      or exists (
        select 1
        from public.user_location_assignments ula
        where ula.user_id = (select auth.uid())
          and ula.organization_id = p_organization_id
          and ula.active = true
      )
      or exists (
        select 1
        from public.promoter_location_assignments pla
        join public.retail_locations rl on rl.id = pla.location_id
        where pla.promoter_user_id = (select auth.uid())
          and pla.active = true
          and rl.retailer_organization_id = p_organization_id
      )
    );
$$;
revoke all on function private.user_belongs_to_organization(uuid) from public, anon;
grant execute on function private.user_belongs_to_organization(uuid) to authenticated;

-- 9. RLS estrita nas novas tabelas (escritas controladas por RPC transacional)
alter table public.sectors enable row level security;
revoke all on public.sectors from public, anon, authenticated;
grant select on public.sectors to authenticated;

drop policy if exists sectors_read_scoped on public.sectors;
create policy sectors_read_scoped on public.sectors
for select to authenticated
using (
  (select private.is_platform_admin())
  or (
    (select private.audit_account_enabled())
    and (select private.user_belongs_to_organization(organization_id))
    and (
      retail_location_id is null
      or (select private.can_view_location(retail_location_id))
    )
  )
);

alter table public.user_location_assignments enable row level security;
revoke all on public.user_location_assignments from public, anon, authenticated;
grant select on public.user_location_assignments to authenticated;

drop policy if exists user_location_assignments_read_scoped on public.user_location_assignments;
create policy user_location_assignments_read_scoped on public.user_location_assignments
for select to authenticated
using (
  (select private.is_platform_admin())
  or (user_id = (select auth.uid()) and (select private.audit_account_enabled()))
  or (select private.can_manage_location_org(retail_location_id))
);

alter table public.user_sector_assignments enable row level security;
revoke all on public.user_sector_assignments from public, anon, authenticated;
grant select on public.user_sector_assignments to authenticated;

drop policy if exists user_sector_assignments_read_scoped on public.user_sector_assignments;
create policy user_sector_assignments_read_scoped on public.user_sector_assignments
for select to authenticated
using (
  (select private.is_platform_admin())
  or (user_id = (select auth.uid()) and (select private.audit_account_enabled()))
  or (select private.can_manage_location_org(retail_location_id))
);

alter table public.user_work_schedules enable row level security;
revoke all on public.user_work_schedules from public, anon, authenticated;
grant select on public.user_work_schedules to authenticated;

drop policy if exists user_work_schedules_read_scoped on public.user_work_schedules;
create policy user_work_schedules_read_scoped on public.user_work_schedules
for select to authenticated
using (
  (select private.is_platform_admin())
  or (user_id = (select auth.uid()) and (select private.audit_account_enabled()))
  or (select private.can_manage_location_org(retail_location_id))
);

alter table public.user_absences enable row level security;
revoke all on public.user_absences from public, anon, authenticated;
grant select on public.user_absences to authenticated;

drop policy if exists user_absences_read_scoped on public.user_absences;
create policy user_absences_read_scoped on public.user_absences
for select to authenticated
using (
  (select private.is_platform_admin())
  or (user_id = (select auth.uid()) and (select private.audit_account_enabled()))
  or (
    retail_location_id is not null
    and (select private.can_manage_location_org(retail_location_id))
  )
);

-- Tabelas de configuração somente leitura para autenticados
alter table public.xp_curve_versions enable row level security;
revoke all on public.xp_curve_versions from public, anon, authenticated;
grant select on public.xp_curve_versions to authenticated;
drop policy if exists xp_curve_versions_read on public.xp_curve_versions;
create policy xp_curve_versions_read on public.xp_curve_versions
for select to authenticated using (true);

alter table public.xp_curve_levels enable row level security;
revoke all on public.xp_curve_levels from public, anon, authenticated;
grant select on public.xp_curve_levels to authenticated;
drop policy if exists xp_curve_levels_read on public.xp_curve_levels;
create policy xp_curve_levels_read on public.xp_curve_levels
for select to authenticated using (true);

alter table public.quality_index_config_versions enable row level security;
revoke all on public.quality_index_config_versions from public, anon, authenticated;
grant select on public.quality_index_config_versions to authenticated;
drop policy if exists quality_index_config_versions_read on public.quality_index_config_versions;
create policy quality_index_config_versions_read on public.quality_index_config_versions
for select to authenticated using (true);

alter table public.conquistas_commemorative_catalog enable row level security;
revoke all on public.conquistas_commemorative_catalog from public, anon, authenticated;
grant select on public.conquistas_commemorative_catalog to authenticated;
drop policy if exists conquistas_commemorative_catalog_read on public.conquistas_commemorative_catalog;
create policy conquistas_commemorative_catalog_read on public.conquistas_commemorative_catalog
for select to authenticated using (true);

-- 10. RPCs transacionais de gestão organizacional (menor privilégio)

create or replace function public.upsert_sector(
  p_organization_id uuid,
  p_code text,
  p_name text,
  p_retail_location_id uuid default null,
  p_active boolean default true
)
returns public.sectors
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  loc_org_id uuid;
  result_row public.sectors;
begin
  if actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;

  if p_retail_location_id is not null then
    select retailer_organization_id into loc_org_id
    from public.retail_locations where id = p_retail_location_id;
    if loc_org_id is null or loc_org_id <> p_organization_id then
      raise exception 'A loja informada não pertence à organização informada.' using errcode = '22023';
    end if;
    if not private.can_manage_location_org(p_retail_location_id) then
      raise exception 'Sem permissão para gerenciar setores desta unidade.' using errcode = '42501';
    end if;
  else
    if not private.is_platform_admin() then
      raise exception 'Somente Administrador pode gerenciar setores globais da empresa.' using errcode = '42501';
    end if;
  end if;

  insert into public.sectors (
    organization_id, retail_location_id, code, name, active, created_by, updated_by
  )
  values (
    p_organization_id, p_retail_location_id, upper(btrim(p_code)), btrim(p_name), coalesce(p_active, true), actor, actor
  )
  on conflict (
    organization_id,
    coalesce(retail_location_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(btrim(code))
  )
  do update set
    name = excluded.name,
    active = excluded.active,
    updated_by = actor,
    updated_at = now()
  returning * into result_row;

  return result_row;
end;
$$;
revoke all on function public.upsert_sector(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.upsert_sector(uuid, text, text, uuid, boolean) to authenticated;

create or replace function public.set_user_location_assignment(
  p_user_id uuid,
  p_retail_location_id uuid,
  p_responsibility_role text default 'operator',
  p_is_primary boolean default false,
  p_active boolean default true
)
returns public.user_location_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  loc_org_id uuid;
  result_row public.user_location_assignments;
begin
  if actor is null or not private.can_manage_location_org(p_retail_location_id) then
    raise exception 'Sem permissão para vincular colaboradores a esta unidade.' using errcode = '42501';
  end if;

  if p_responsibility_role in ('store_manager', 'controller') and not private.is_platform_admin() then
    raise exception 'Somente Administrador pode atribuir papel de Gerente ou Controladoria.' using errcode = '42501';
  end if;

  select retailer_organization_id into loc_org_id
  from public.retail_locations where id = p_retail_location_id and active = true;
  if loc_org_id is null then
    raise exception 'Unidade ativa não encontrada ou sem empresa vinculada.' using errcode = '22023';
  end if;

  if p_is_primary and coalesce(p_active, true) then
    update public.user_location_assignments
    set is_primary = false, updated_by = actor, updated_at = now()
    where user_id = p_user_id and organization_id = loc_org_id and is_primary = true and active = true;
  end if;

  update public.user_location_assignments
  set
    responsibility_role = p_responsibility_role,
    is_primary = coalesce(p_is_primary, false),
    active = coalesce(p_active, true),
    ends_at = case when coalesce(p_active, true) then null else current_date end,
    updated_by = actor,
    updated_at = now()
  where user_id = p_user_id and retail_location_id = p_retail_location_id and active = true
  returning * into result_row;

  if not found and coalesce(p_active, true) then
    insert into public.user_location_assignments (
      organization_id, user_id, retail_location_id, responsibility_role, is_primary, active, created_by, updated_by
    )
    values (
      loc_org_id, p_user_id, p_retail_location_id, p_responsibility_role, coalesce(p_is_primary, false), true, actor, actor
    )
    returning * into result_row;
  end if;

  return result_row;
end;
$$;
revoke all on function public.set_user_location_assignment(uuid, uuid, text, boolean, boolean) from public, anon;
grant execute on function public.set_user_location_assignment(uuid, uuid, text, boolean, boolean) to authenticated;

create or replace function public.set_user_sector_assignment(
  p_user_id uuid,
  p_retail_location_id uuid,
  p_sector_id uuid,
  p_is_primary boolean default true,
  p_active boolean default true
)
returns public.user_sector_assignments
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  loc_org_id uuid;
  sec_org_id uuid;
  sec_loc_id uuid;
  result_row public.user_sector_assignments;
begin
  if actor is null or not private.can_manage_location_org(p_retail_location_id) then
    raise exception 'Sem permissão para gerenciar setores desta unidade.' using errcode = '42501';
  end if;

  select retailer_organization_id into loc_org_id from public.retail_locations where id = p_retail_location_id;
  select organization_id, retail_location_id into sec_org_id, sec_loc_id from public.sectors where id = p_sector_id and active = true;

  if loc_org_id is null or sec_org_id is null or sec_org_id <> loc_org_id then
    raise exception 'Setor incompatível com a organização da unidade.' using errcode = '22023';
  end if;
  if sec_loc_id is not null and sec_loc_id <> p_retail_location_id then
    raise exception 'Setor pertence a outra unidade.' using errcode = '22023';
  end if;

  if p_is_primary and coalesce(p_active, true) then
    update public.user_sector_assignments
    set is_primary = false, updated_by = actor, updated_at = now()
    where user_id = p_user_id and retail_location_id = p_retail_location_id and is_primary = true and active = true;
  end if;

  update public.user_sector_assignments
  set
    is_primary = coalesce(p_is_primary, false),
    active = coalesce(p_active, true),
    ends_at = case when coalesce(p_active, true) then null else current_date end,
    updated_by = actor,
    updated_at = now()
  where user_id = p_user_id and retail_location_id = p_retail_location_id and sector_id = p_sector_id and active = true
  returning * into result_row;

  if not found and coalesce(p_active, true) then
    insert into public.user_sector_assignments (
      organization_id, user_id, retail_location_id, sector_id, is_primary, active, created_by, updated_by
    )
    values (
      loc_org_id, p_user_id, p_retail_location_id, p_sector_id, coalesce(p_is_primary, true), true, actor, actor
    )
    returning * into result_row;
  end if;

  return result_row;
end;
$$;
revoke all on function public.set_user_sector_assignment(uuid, uuid, uuid, boolean, boolean) from public, anon;
grant execute on function public.set_user_sector_assignment(uuid, uuid, uuid, boolean, boolean) to authenticated;

create or replace function public.upsert_user_work_schedule(
  p_user_id uuid,
  p_retail_location_id uuid,
  p_schedule_pattern text default '5x2',
  p_weekly_off_days smallint[] default array[0, 6]::smallint[],
  p_shift_start time default '08:00:00',
  p_shift_end time default '17:00:00',
  p_effective_from date default current_date,
  p_notes text default null
)
returns public.user_work_schedules
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  loc_org_id uuid;
  result_row public.user_work_schedules;
begin
  if actor is null or not private.can_manage_location_org(p_retail_location_id) then
    raise exception 'Sem permissão para gerenciar escala nesta unidade.' using errcode = '42501';
  end if;

  select retailer_organization_id into loc_org_id from public.retail_locations where id = p_retail_location_id;
  if loc_org_id is null then
    raise exception 'Unidade inválida.' using errcode = '22023';
  end if;

  update public.user_work_schedules
  set active = false, effective_to = greatest(effective_from, coalesce(p_effective_from, current_date) - 1), updated_by = actor, updated_at = now()
  where user_id = p_user_id and retail_location_id = p_retail_location_id and active = true;

  insert into public.user_work_schedules (
    organization_id, user_id, retail_location_id, schedule_pattern,
    weekly_off_days, shift_start, shift_end, effective_from, active, notes, created_by, updated_by
  )
  values (
    loc_org_id, p_user_id, p_retail_location_id, coalesce(p_schedule_pattern, '5x2'),
    coalesce(p_weekly_off_days, array[0, 6]::smallint[]),
    coalesce(p_shift_start, '08:00:00'::time),
    coalesce(p_shift_end, '17:00:00'::time),
    coalesce(p_effective_from, current_date),
    true, p_notes, actor, actor
  )
  returning * into result_row;

  return result_row;
end;
$$;
revoke all on function public.upsert_user_work_schedule(uuid, uuid, text, smallint[], time, time, date, text) from public, anon;
grant execute on function public.upsert_user_work_schedule(uuid, uuid, text, smallint[], time, time, date, text) to authenticated;

create or replace function public.upsert_user_absence(
  p_user_id uuid,
  p_retail_location_id uuid,
  p_absence_type text,
  p_start_date date,
  p_end_date date,
  p_status text default 'approved',
  p_reason text default null
)
returns public.user_absences
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  loc_org_id uuid;
  result_row public.user_absences;
begin
  if actor is null or not private.can_manage_location_org(p_retail_location_id) then
    raise exception 'Sem permissão para registrar folgas, férias ou afastamentos nesta unidade.' using errcode = '42501';
  end if;

  select retailer_organization_id into loc_org_id from public.retail_locations where id = p_retail_location_id;
  if loc_org_id is null then
    raise exception 'Unidade inválida.' using errcode = '22023';
  end if;

  insert into public.user_absences (
    organization_id, user_id, retail_location_id, absence_type,
    start_date, end_date, status, reason, approved_by, created_by, updated_by
  )
  values (
    loc_org_id, p_user_id, p_retail_location_id, p_absence_type,
    p_start_date, p_end_date, coalesce(p_status, 'approved'), p_reason, actor, actor, actor
  )
  returning * into result_row;

  return result_row;
end;
$$;
revoke all on function public.upsert_user_absence(uuid, uuid, text, date, date, text, text) from public, anon;
grant execute on function public.upsert_user_absence(uuid, uuid, text, date, date, text, text) to authenticated;

create or replace function public.update_retail_location_timezone(
  p_retail_location_id uuid,
  p_timezone text,
  p_workday_cutoff_time time default '23:59:59'
)
returns public.retail_locations
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.retail_locations;
begin
  if auth.uid() is null or not private.can_manage_location_org(p_retail_location_id) then
    raise exception 'Sem permissão para configurar fuso horário desta unidade.' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_timezone_names where name = btrim(p_timezone)) then
    raise exception 'Fuso horário IANA inválido: %', p_timezone using errcode = '22023';
  end if;

  update public.retail_locations
  set timezone = btrim(p_timezone),
      workday_cutoff_time = coalesce(p_workday_cutoff_time, workday_cutoff_time)
  where id = p_retail_location_id
  returning * into result_row;

  return result_row;
end;
$$;
revoke all on function public.update_retail_location_timezone(uuid, text, time) from public, anon;
grant execute on function public.update_retail_location_timezone(uuid, text, time) to authenticated;

create or replace function public.update_own_avatar_url(p_avatar_url text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  cleaned text := nullif(btrim(coalesce(p_avatar_url, '')), '');
begin
  if actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;
  if cleaned is not null and cleaned !~* '^https?://[^[:space:]]+$' then
    raise exception 'URL de avatar inválida.' using errcode = '22023';
  end if;

  insert into public.user_profiles (user_id, avatar_url, updated_at)
  values (actor, cleaned, now())
  on conflict (user_id) do update set
    avatar_url = excluded.avatar_url,
    updated_at = now();

  return cleaned;
end;
$$;
revoke all on function public.update_own_avatar_url(text) from public, anon;
grant execute on function public.update_own_avatar_url(text) to authenticated;

-- 11. RPC principal da Central de Conquistas (Etapa 2.1 — Identidade Real + Estado Inicial Limpo)
create or replace function public.get_conquistas_identity_context(p_selected_location_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  v_email text;
  v_full_name text;
  v_avatar_url text;
  v_access_role text;
  v_is_admin boolean := private.is_platform_admin();
  v_enabled boolean := private.audit_account_enabled();
  v_is_promoter boolean := false;
  v_is_controller boolean := false;
  v_is_manager boolean := false;
  v_locations jsonb := '[]'::jsonb;
  v_selected_loc jsonb := null;
  v_selected_loc_id uuid := null;
  v_selected_org jsonb := null;
  v_selected_sector jsonb := null;
  v_schedule jsonb := null;
  v_active_absence jsonb := null;
  v_curve_version text := 'v1-homolog';
  v_lvl1_xp_req integer := 150;
begin
  if actor is null then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;

  select
    u.email,
    coalesce(nullif(btrim(up.full_name), ''), nullif(btrim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)),
    up.avatar_url,
    coalesce(u.raw_app_meta_data->>'access_role', 'editor')
  into v_email, v_full_name, v_avatar_url, v_access_role
  from auth.users u
  left join public.user_profiles up on up.user_id = u.id
  where u.id = actor;

  select exists (
    select 1 from public.promoter_profiles pp where pp.user_id = actor and pp.active = true
  ) into v_is_promoter;

  select exists (
    select 1 from public.audit_user_location_assignments a where a.user_id = actor and a.active = true
  ) or exists (
    select 1 from public.user_location_assignments ula where ula.user_id = actor and ula.responsibility_role = 'controller' and ula.active = true
  ) into v_is_controller;

  select exists (
    select 1 from public.user_location_assignments ula where ula.user_id = actor and ula.responsibility_role = 'store_manager' and ula.active = true
  ) into v_is_manager;

  select coalesce(jsonb_agg(loc_obj order by is_primary desc, loc_name asc), '[]'::jsonb)
  into v_locations
  from (
    select
      l.id,
      l.name as loc_name,
      coalesce(ula.is_primary, false) as is_primary,
      jsonb_build_object(
        'id', l.id,
        'code', l.code,
        'name', l.name,
        'timezone', coalesce(l.timezone, 'America/Campo_Grande'),
        'organization_id', l.retailer_organization_id,
        'organization_name', o.name,
        'is_primary', coalesce(ula.is_primary, false),
        'responsibility_role', ula.responsibility_role
      ) as loc_obj
    from public.retail_locations l
    left join public.organizations o on o.id = l.retailer_organization_id
    left join public.user_location_assignments ula
      on ula.user_id = actor and ula.retail_location_id = l.id and ula.active = true
    where l.active = true
      and private.can_view_location(l.id)
  ) scoped_locs;

  -- Seleciona loja solicitada (se autorizada) ou a primária/primeira disponível
  if p_selected_location_id is not null then
    select elem into v_selected_loc
    from jsonb_array_elements(v_locations) elem
    where (elem->>'id')::uuid = p_selected_location_id
    limit 1;
  end if;

  if v_selected_loc is null and jsonb_array_length(v_locations) > 0 then
    v_selected_loc := v_locations->0;
  end if;

  if v_selected_loc is not null then
    v_selected_loc_id := (v_selected_loc->>'id')::uuid;
    if v_selected_loc->>'organization_id' is not null then
      v_selected_org := jsonb_build_object(
        'id', v_selected_loc->>'organization_id',
        'name', v_selected_loc->>'organization_name'
      );
    end if;
  end if;

  -- Caso o usuário não tenha loja, ainda busca empresa vinculada em organization_memberships
  if v_selected_org is null then
    select jsonb_build_object('id', o.id, 'name', o.name)
    into v_selected_org
    from public.organization_memberships om
    join public.organizations o on o.id = om.organization_id
    where om.user_id = actor and om.active = true and o.active = true
    order by o.name asc
    limit 1;
  end if;

  -- Setor vinculado na loja selecionada (ou null para P06)
  if v_selected_loc_id is not null then
    select jsonb_build_object(
      'id', s.id,
      'code', s.code,
      'name', s.name,
      'is_primary', usa.is_primary
    )
    into v_selected_sector
    from public.user_sector_assignments usa
    join public.sectors s on s.id = usa.sector_id and s.active = true
    where usa.user_id = actor
      and usa.retail_location_id = v_selected_loc_id
      and usa.active = true
    order by usa.is_primary desc, s.name asc
    limit 1;

    select jsonb_build_object(
      'pattern', uws.schedule_pattern,
      'weekly_off_days', uws.weekly_off_days,
      'shift_start', uws.shift_start,
      'shift_end', uws.shift_end,
      'effective_from', uws.effective_from
    )
    into v_schedule
    from public.user_work_schedules uws
    where uws.user_id = actor
      and uws.retail_location_id = v_selected_loc_id
      and uws.active = true
    limit 1;
  end if;

  select jsonb_build_object(
    'id', ua.id,
    'absence_type', ua.absence_type,
    'start_date', ua.start_date,
    'end_date', ua.end_date,
    'status', ua.status
  )
  into v_active_absence
  from public.user_absences ua
  where ua.user_id = actor
    and ua.status = 'approved'
    and current_date between ua.start_date and ua.end_date
  order by ua.start_date asc
  limit 1;

  select v.version_code, l.xp_required_for_next
  into v_curve_version, v_lvl1_xp_req
  from public.xp_curve_versions v
  join public.xp_curve_levels l on l.version_code = v.version_code and l.level = 1
  where v.active = true
  limit 1;

  return jsonb_build_object(
    'user_id', actor,
    'email', v_email,
    'full_name', v_full_name,
    'avatar_url', v_avatar_url,
    'account_enabled', v_enabled,
    'access_role', case when v_enabled then v_access_role else 'viewer' end,
    'operational_role', case
      when v_is_admin then 'platform_admin'
      when v_is_controller then 'controller'
      when v_is_manager then 'store_manager'
      when v_is_promoter then 'promoter'
      when v_access_role = 'viewer' then 'viewer'
      else 'operator'
    end,
    'is_admin', v_is_admin,
    'is_controller', v_is_controller,
    'is_manager', v_is_manager,
    'is_promoter', v_is_promoter,
    'is_viewer', (v_access_role = 'viewer' or not v_enabled),
    'organization', v_selected_org,
    'selected_location', v_selected_loc,
    'allowed_locations', v_locations,
    'sector', v_selected_sector,
    'work_schedule', v_schedule,
    'active_absence', v_active_absence,
    'progression', jsonb_build_object(
      'level', 1,
      'rank_id', 'aprendiz',
      'rank_name', 'Aprendiz',
      'xp_total', 0,
      'xp_current', 0,
      'xp_required', coalesce(v_lvl1_xp_req, 150),
      'unlocked_achievements', 0,
      'total_achievements', 15,
      'streak_days', 0,
      'best_streak_days', 0,
      'quality_score', null,
      'validated_checks_month', 0
    ),
    'xp_curve_version', coalesce(v_curve_version, 'v1-homolog'),
    'feature_flags', jsonb_build_object(
      'xp_engine_active', false,
      'missions_engine_active', false,
      'ranking_engine_active', false,
      'historical_migration_executed', false
    )
  );
end;
$$;
revoke all on function public.get_conquistas_identity_context(uuid) from public, anon;
grant execute on function public.get_conquistas_identity_context(uuid) to authenticated;
