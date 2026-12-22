-- ============================================================================
-- SKALEE CONQUISTAS — SCRIPT CONSOLIDADO DE INSTALAÇÃO (ETAPAS 2.1 + 2.2)
-- CLASSIFICAÇÃO: [MODIFICA O BANCO DE DADOS]
-- ============================================================================
-- Este arquivo consolida, em transação única e ordem exata de dependência,
-- as 3 migrações oficiais das Etapas 2.1 e 2.2, preparado para execução
-- manual no Supabase SQL Editor (ambiente de desenvolvimento/homologação).
--
-- Pré-requisito recomendado: executar os scripts somente leitura
--   1) docs/etapa-2.1/00_preflight_audit_etapa_2_1.sql
--   2) docs/etapa-2.2/00_preflight_audit_etapa_2_2.sql
--
-- Pós-instalação recomendada: executar o script somente leitura
--   docs/etapa-2.2/90_validation_queries_etapa_2_1_e_2_2.sql
--
-- Conteúdo consolidado integralmente (sem abreviações):
--   BLOCO 1: supabase/migrations/20261222100000_etapa2_1_org_foundation_and_identity.sql
--   BLOCO 2: supabase/migrations/20261222101000_etapa2_1_multitenant_isolation_guard.sql
--   BLOCO 3: supabase/migrations/20261222110000_etapa2_2_activity_events_and_traceability.sql
-- ============================================================================

begin;

-- ============================================================================
-- BLOCO 1/3 — ETAPA 2.1: FUNDAÇÃO ORGANIZACIONAL E IDENTIDADE INDIVIDUAL
-- Origem: supabase/migrations/20261222100000_etapa2_1_org_foundation_and_identity.sql
-- ============================================================================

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

-- ============================================================================
-- BLOCO 2/3 — ETAPA 2.1: GUARDA DE ISOLAMENTO MULTIEMPRESA
-- Origem: supabase/migrations/20261222101000_etapa2_1_multitenant_isolation_guard.sql
-- ============================================================================

-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.1 (MIGRAÇÃO 2/2)
-- REVISÃO DO ISOLAMENTO MULTIEMPRESA E PROTEÇÃO DE ACESSOS LEGÍTIMOS
-- ============================================================================
-- IMPORTANTE:
--   1. Execute primeiro `docs/etapa-2.1/00_preflight_audit_etapa_2_1.sql`.
--   2. Esta migração introduz `public.tenant_isolation_config` com
--      `enforce_strict_org_membership = false` por padrão na entrada de homologação
--      para preservar acessos legítimos de contas legadas ainda sem vínculo em
--      `organization_memberships`.
--   3. Usuários JÁ vinculados a uma empresa (via `organization_memberships`,
--      `user_location_assignments` ou `promoter_location_assignments`) são
--      IMEDIATAMENTE isolados apenas à(s) sua(s) empresa(s) e loja(s) autorizadas.
--   4. Após o backfill dos usuários sem organização em homologação, ativar
--      `enforce_strict_org_membership = true` fecha 100% do isolamento estrito.
--
-- Reversível via: docs/etapa-2.1/99_rollback_etapa_2_1.sql
-- ============================================================================

-- 1. Chave controlada de transição segura do isolamento multiempresa
create table if not exists public.tenant_isolation_config (
  id boolean primary key default true check (id = true),
  enforce_strict_org_membership boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.tenant_isolation_config (id, enforce_strict_org_membership)
values (true, false)
on conflict (id) do nothing;

alter table public.tenant_isolation_config enable row level security;
revoke all on public.tenant_isolation_config from public, anon, authenticated;
grant select on public.tenant_isolation_config to authenticated;

drop policy if exists tenant_isolation_config_read on public.tenant_isolation_config;
create policy tenant_isolation_config_read on public.tenant_isolation_config
for select to authenticated
using ((select private.is_platform_admin()));

-- 2. Coluna organization_id em validity_products (derivada de retail_locations)
alter table public.validity_products
  add column if not exists organization_id uuid references public.organizations(id) on delete restrict;

create index if not exists validity_products_org_loc_idx
  on public.validity_products (organization_id, retail_location_id);

-- Backfill seguro sem sobrescrever outros dados
update public.validity_products vp
set organization_id = rl.retailer_organization_id
from public.retail_locations rl
where vp.retail_location_id = rl.id
  and vp.organization_id is null
  and rl.retailer_organization_id is not null;

-- Trigger de preenchimento automático de organization_id em novos inserts/updates de retail_location_id
create or replace function private.sync_validity_product_organization_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  loc_org_id uuid;
begin
  if new.retail_location_id is not null then
    select retailer_organization_id into loc_org_id
    from public.retail_locations
    where id = new.retail_location_id;
    if loc_org_id is not null then
      new.organization_id := loc_org_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists validity_products_sync_organization_id on public.validity_products;
create trigger validity_products_sync_organization_id
before insert or update of retail_location_id on public.validity_products
for each row
execute function private.sync_validity_product_organization_id();

-- 3. Helper de verificação se usuário é visualizador (bloqueio de escrita no servidor)
create or replace function private.is_viewer_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and coalesce(u.raw_app_meta_data->>'access_role', 'editor') = 'viewer'
  );
$$;
revoke all on function private.is_viewer_account() from public, anon;
grant execute on function private.is_viewer_account() to authenticated;

-- 4. Revisão de private.can_view_location(uuid) com isolamento multiempresa e múltiplas lojas
create or replace function private.can_view_location(target_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (select private.audit_account_enabled())
    and (
      -- 1. Administrador global da plataforma preserva acesso integral
      (select private.is_platform_admin())

      -- 2. Promotor ativo: restrito exclusivamente às suas lojas atribuídas
      or (
        exists (
          select 1
          from public.promoter_profiles profile
          where profile.user_id = (select auth.uid())
            and profile.active = true
        )
        and exists (
          select 1
          from public.promoter_location_assignments assignment
          where assignment.promoter_user_id = (select auth.uid())
            and assignment.location_id = target_location_id
            and assignment.active = true
        )
      )

      -- 3. Usuário NÃO promotor com vínculos explícitos de loja/auditoria:
      --    acesso restrito às lojas vinculadas (suporta múltiplas lojas: Gerente, Controladoria, Operador)
      or (
        not exists (
          select 1 from public.promoter_profiles pp
          where pp.user_id = (select auth.uid()) and pp.active = true
        )
        and (
          exists (
            select 1 from public.user_location_assignments ula
            where ula.user_id = (select auth.uid())
              and ula.retail_location_id = target_location_id
              and ula.active = true
              and (ula.ends_at is null or ula.ends_at >= current_date)
          )
          or exists (
            select 1 from public.audit_user_location_assignments aula
            where aula.user_id = (select auth.uid())
              and aula.retail_location_id = target_location_id
              and aula.active = true
          )
        )
      )

      -- 4. Usuário NÃO promotor vinculado a uma empresa (organization_memberships) mas ainda sem
      --    restrição individual de loja em user_location_assignments / audit_user_location_assignments:
      --    vê apenas lojas da SUA empresa
      or (
        not exists (
          select 1 from public.promoter_profiles pp
          where pp.user_id = (select auth.uid()) and pp.active = true
        )
        and not exists (
          select 1 from public.user_location_assignments ula
          where ula.user_id = (select auth.uid()) and ula.active = true
        )
        and not exists (
          select 1 from public.audit_user_location_assignments aula
          where aula.user_id = (select auth.uid()) and aula.active = true
        )
        and exists (
          select 1
          from public.retail_locations loc
          join public.organization_memberships om
            on om.organization_id = loc.retailer_organization_id
           and om.user_id = (select auth.uid())
           and om.active = true
          where loc.id = target_location_id
            and loc.active = true
        )
      )

      -- 5. Transição segura para contas legadas sem vínculo em organization_memberships / user_location_assignments:
      --    somente ativa enquanto tenant_isolation_config.enforce_strict_org_membership = false
      or (
        exists (
          select 1 from public.tenant_isolation_config cfg
          where cfg.id = true and cfg.enforce_strict_org_membership = false
        )
        and not exists (
          select 1 from public.promoter_profiles pp
          where pp.user_id = (select auth.uid()) and pp.active = true
        )
        and not exists (
          select 1 from public.organization_memberships om
          where om.user_id = (select auth.uid()) and om.active = true
        )
        and not exists (
          select 1 from public.user_location_assignments ula
          where ula.user_id = (select auth.uid()) and ula.active = true
        )
        and not exists (
          select 1 from public.audit_user_location_assignments aula
          where aula.user_id = (select auth.uid()) and aula.active = true
        )
      )
    );
$$;

-- 5. Helper de escopo completo em validity_products combinando loja/empresa + fornecedor/marca
create or replace function private.can_access_validity_product_scoped(
  target_product_id uuid,
  target_location_id uuid,
  target_supplier_code text,
  target_brand_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (select private.audit_account_enabled())
    and (
      (select private.is_platform_admin())
      or (
        (target_location_id is null or (select private.can_view_location(target_location_id)))
        and (select private.can_access_validity_product_fast(target_product_id, target_supplier_code, target_brand_id))
      )
    );
$$;
revoke all on function private.can_access_validity_product_scoped(uuid, uuid, text, uuid) from public, anon;
grant execute on function private.can_access_validity_product_scoped(uuid, uuid, text, uuid) to authenticated;

-- Atualiza políticas de validity_products com isolamento de loja/empresa e bloqueio de escrita para viewer
drop policy if exists "validity_products_read_by_access_scope" on public.validity_products;
create policy "validity_products_read_by_access_scope"
on public.validity_products
for select
to authenticated
using (
  private.can_access_validity_product_scoped(id, retail_location_id, supplier_code, brand_id)
);

drop policy if exists "validity_products_update_by_access_scope" on public.validity_products;
create policy "validity_products_update_by_access_scope"
on public.validity_products
for update
to authenticated
using (
  not (select private.is_viewer_account())
  and private.can_access_validity_product_scoped(id, retail_location_id, supplier_code, brand_id)
)
with check (
  not (select private.is_viewer_account())
  and private.can_access_validity_product_scoped(id, retail_location_id, supplier_code, brand_id)
);

drop policy if exists "validity_products_insert_own_by_access_scope" on public.validity_products;
create policy "validity_products_insert_own_by_access_scope"
on public.validity_products
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and not (select private.is_viewer_account())
  and (retail_location_id is null or private.can_view_location(retail_location_id))
  and private.can_access_validity_product_by_catalog_supplier(
    supplier_code,
    brand_id,
    barcode,
    product_code
  )
);

-- RPC administrativa para ativar/desativar modo estrito após backfill homologado
create or replace function public.set_strict_org_isolation(p_enforce boolean)
returns public.tenant_isolation_config
language plpgsql
security definer
set search_path = ''
as $$
declare
  result_row public.tenant_isolation_config;
begin
  if auth.uid() is null or not private.is_platform_admin() then
    raise exception 'Somente Administrador Skalee pode alterar a política global de isolamento multiempresa.' using errcode = '42501';
  end if;

  update public.tenant_isolation_config
  set enforce_strict_org_membership = coalesce(p_enforce, false),
      updated_by = auth.uid(),
      updated_at = now()
  where id = true
  returning * into result_row;

  return result_row;
end;
$$;
revoke all on function public.set_strict_org_isolation(boolean) from public, anon;
grant execute on function public.set_strict_org_isolation(boolean) to authenticated;

-- ============================================================================
-- BLOCO 3/3 — ETAPA 2.2: HISTÓRICO INDIVIDUAL E RASTREABILIDADE OPERACIONAL
-- Origem: supabase/migrations/20261222110000_etapa2_2_activity_events_and_traceability.sql
-- ============================================================================

-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.2 (MIGRAÇÃO ÚNICA)
-- HISTÓRICO INDIVIDUAL PERMANENTE, RASTREABILIDADE OPERACIONAL E IDEMPOTÊNCIA
-- ============================================================================
-- CLASSIFICAÇÃO: [MODIFICA O BANCO DE DADOS]
-- Escopo estritamente autorizado para ambiente de DESENVOLVIMENTO e HOMOLOGAÇÃO.
-- Pré-requisito: Migrações da Etapa 2.1 (20261222100000 e 20261222101000).
--
-- O que esta migração implementa:
--   1. Colunas aditivas de rastreabilidade por UUID em public.validity_products
--      (verified_by_user_id, updated_by_user_id, completed_by_user_id, sector_id).
--   2. Tabela permanente e imutável public.activity_events (sem DELETE em cascata
--      de lotes, usuários, lojas ou setores) com 12 tipos de eventos iniciais e
--      extensibilidade preparada para etapas futuras.
--   3. Tabela public.activity_operation_receipts para idempotência forte por
--      (actor_user_id, operation_id) contra duplo clique, retry e replay offline.
--   4. Índices compostos otimizados para consultas paginadas, filtros e indicadores.
--   5. Cálculo de data operacional respeitando fuso horário e horário de corte da loja.
--   6. Trigger atômico em public.validity_products garantindo que NENHUM caminho de
--      escrita (novo RPC ou legado) contorne a gravação transacional do histórico,
--      com proteção fail-closed caso organization_id não possa ser determinado.
--   7. RPCs transacionais idempotentes com detecção de conflito otimista:
--        - public.record_lot_creation
--        - public.record_lot_mutation
--        - public.record_lot_verification
--        - public.record_lot_reopen
--        - public.record_lot_deletion
--        - public.record_checklist_transition
--   8. RPCs de consulta paginada e indicadores reais individuais (sem XP/troféus):
--        - public.get_activity_history_page
--        - public.get_individual_activity_indicators
--   9. Políticas RLS estritas com isolamento multiempresa INCONDICIONAL em
--      public.activity_events e bloqueio de INSERT/UPDATE/DELETE direto por usuários.
--
-- Reversível preservando eventos coletados via:
--   docs/etapa-2.2/99_rollback_etapa_2_2_preserve_events.sql
-- ============================================================================

-- 1. Colunas aditivas de rastreabilidade por UUID em public.validity_products
alter table public.validity_products
  add column if not exists verified_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists updated_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists completed_by_user_id uuid references auth.users(id) on delete set null,
  add column if not exists sector_id uuid references public.sectors(id) on delete set null;

create index if not exists validity_products_verified_by_user_idx
  on public.validity_products (verified_by_user_id)
  where verified_by_user_id is not null;

-- 2. Catálogo de tipos de eventos operacionais (extensível sem quebra futura)
create table if not exists public.activity_event_types (
  event_type text primary key,
  category text not null check (category in ('operational', 'checklist', 'audit', 'progression')),
  label_pt text not null,
  active boolean not null default true,
  implemented_stage text not null default '2.2',
  created_at timestamptz not null default now()
);

insert into public.activity_event_types (event_type, category, label_pt, active, implemented_stage)
values
  ('PRODUCT_CREATED', 'operational', 'Cadastro de produto/lote', true, '2.2'),
  ('VERIFICATION_COMPLETED', 'operational', 'Conferência realizada', true, '2.2'),
  ('VERIFICATION_REVERSED', 'operational', 'Conferência desmarcada', true, '2.2'),
  ('QUANTITY_UPDATED', 'operational', 'Quantidade atualizada', true, '2.2'),
  ('EXPIRATION_DATE_UPDATED', 'operational', 'Validade corrigida', true, '2.2'),
  ('OFFER_ENABLED', 'operational', 'Produto marcado em oferta', true, '2.2'),
  ('OFFER_DISABLED', 'operational', 'Produto retirado de oferta', true, '2.2'),
  ('LOT_COMPLETED', 'operational', 'Lote marcado como concluído', true, '2.2'),
  ('LOT_REOPENED', 'operational', 'Lote reaberto', true, '2.2'),
  ('PRODUCT_DELETED', 'operational', 'Exclusão autorizada de lote', true, '2.2'),
  ('CHECKLIST_COMPLETED', 'checklist', 'Checklist operacional concluído', true, '2.2'),
  ('CHECKLIST_REOPENED', 'checklist', 'Checklist operacional reaberto', true, '2.2')
on conflict (event_type) do update set
  label_pt = excluded.label_pt,
  active = excluded.active;

alter table public.activity_event_types enable row level security;
revoke all on public.activity_event_types from public, anon, authenticated;
grant select on public.activity_event_types to authenticated;

drop policy if exists activity_event_types_read on public.activity_event_types;
create policy activity_event_types_read on public.activity_event_types
for select to authenticated
using (true);

-- 3. Tabela permanente e imutável de eventos operacionais (public.activity_events)
--    IMPORTANTE: Nenhuma chave estrangeira usa ON DELETE CASCADE.
--    Exclusões autorizadas de produtos, transferências de loja, trocas de setor
--    ou desativação de contas NUNCA apagam a trilha histórica.
create table if not exists public.activity_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null,
  product_owner_user_id uuid,
  validated_by_user_id uuid,
  reversed_by_user_id uuid,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  retail_location_id uuid references public.retail_locations(id) on delete set null,
  sector_id uuid references public.sectors(id) on delete set null,
  lot_id uuid,
  product_id uuid,
  internal_code text,
  product_summary text,
  event_type text not null references public.activity_event_types(event_type) on delete restrict,
  event_status text not null default 'active'
    check (event_status in ('active', 'reversed', 'superseded')),
  previous_qty integer,
  new_qty integer,
  previous_expiry_date date,
  new_expiry_date date,
  change_reason text,
  client_executed_at timestamptz,
  server_recorded_at timestamptz not null default now(),
  operational_date date not null,
  source_channel text not null default 'online'
    check (source_channel in ('online', 'offline')),
  operation_id uuid not null,
  idempotency_key text not null,
  reference_event_id uuid references public.activity_events(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  constraint activity_events_idempotency_nonempty_chk check (btrim(idempotency_key) <> ''),
  constraint activity_events_metadata_object_chk check (jsonb_typeof(metadata) = 'object'),
  constraint activity_events_metadata_size_chk check (octet_length(metadata::text) <= 4096)
);

-- Índices obrigatórios de desempenho, idempotência e consulta paginada
create unique index if not exists activity_events_actor_idempotency_uidx
  on public.activity_events (actor_user_id, idempotency_key);

create unique index if not exists activity_events_operation_event_uidx
  on public.activity_events (operation_id, event_type);

create index if not exists activity_events_actor_recorded_idx
  on public.activity_events (actor_user_id, server_recorded_at desc, id desc);

create index if not exists activity_events_org_opdate_idx
  on public.activity_events (organization_id, operational_date desc, server_recorded_at desc, id desc);

create index if not exists activity_events_loc_opdate_idx
  on public.activity_events (retail_location_id, operational_date desc, server_recorded_at desc, id desc);

create index if not exists activity_events_lot_recorded_idx
  on public.activity_events (lot_id, server_recorded_at desc)
  where lot_id is not null;

create index if not exists activity_events_type_recorded_idx
  on public.activity_events (event_type, server_recorded_at desc);

create index if not exists activity_events_operation_id_idx
  on public.activity_events (operation_id);

create index if not exists activity_events_actor_type_opdate_idx
  on public.activity_events (organization_id, actor_user_id, event_type, operational_date desc);

-- 4. Recibo transacional de idempotência para operações lógicas (public.activity_operation_receipts)
create table if not exists public.activity_operation_receipts (
  actor_user_id uuid not null,
  operation_id uuid not null,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  operation_kind text not null,
  lot_id uuid,
  result_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (actor_user_id, operation_id),
  constraint activity_operation_receipts_payload_size_chk check (octet_length(result_payload::text) <= 8192)
);

create index if not exists activity_operation_receipts_created_idx
  on public.activity_operation_receipts (created_at desc);

alter table public.activity_operation_receipts enable row level security;
revoke all on public.activity_operation_receipts from public, anon, authenticated;
grant select on public.activity_operation_receipts to authenticated;

drop policy if exists activity_operation_receipts_own_read on public.activity_operation_receipts;
create policy activity_operation_receipts_own_read on public.activity_operation_receipts
for select to authenticated
using (
  (select private.is_platform_admin())
  or (
    actor_user_id = (select auth.uid())
    and (select private.audit_account_enabled())
  )
);

-- 5. Proteção física de imutabilidade (append-only) em public.activity_events
--    Bloqueia DELETE incondicionalmente e bloqueia UPDATE fora do marcador interno
--    de reversão/superação disparado exclusivamente dentro do servidor.
create or replace function private.enforce_activity_events_immutability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Eventos de activity_events são permanentes e não podem ser excluídos.'
      using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if current_setting('skalee.allow_event_status_update', true) is distinct from 'on' then
      raise exception 'Eventos de activity_events são imutáveis. Correções devem registrar um novo evento compensatório.'
        using errcode = '42501';
    end if;

    -- Mesmo internamente, apenas event_status, reversed_by_user_id e validated_by_user_id podem ser atualizados
    if new.id is distinct from old.id
      or new.actor_user_id is distinct from old.actor_user_id
      or new.product_owner_user_id is distinct from old.product_owner_user_id
      or new.organization_id is distinct from old.organization_id
      or new.retail_location_id is distinct from old.retail_location_id
      or new.sector_id is distinct from old.sector_id
      or new.lot_id is distinct from old.lot_id
      or new.product_id is distinct from old.product_id
      or new.internal_code is distinct from old.internal_code
      or new.product_summary is distinct from old.product_summary
      or new.event_type is distinct from old.event_type
      or new.previous_qty is distinct from old.previous_qty
      or new.new_qty is distinct from old.new_qty
      or new.previous_expiry_date is distinct from old.previous_expiry_date
      or new.new_expiry_date is distinct from old.new_expiry_date
      or new.client_executed_at is distinct from old.client_executed_at
      or new.server_recorded_at is distinct from old.server_recorded_at
      or new.operational_date is distinct from old.operational_date
      or new.source_channel is distinct from old.source_channel
      or new.operation_id is distinct from old.operation_id
      or new.idempotency_key is distinct from old.idempotency_key
      or new.reference_event_id is distinct from old.reference_event_id
    then
      raise exception 'Campos históricos de activity_events não podem ser alterados.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists activity_events_immutability_guard on public.activity_events;
create trigger activity_events_immutability_guard
before update or delete on public.activity_events
for each row
execute function private.enforce_activity_events_immutability();

-- 6. Helpers privados: data operacional por fuso da loja, contexto e isolamento estrito
create or replace function private.compute_operational_date(
  p_location_id uuid,
  p_ref_ts timestamptz default now()
)
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text := 'America/Campo_Grande';
  v_cutoff time := '23:59:59'::time;
  v_local_ts timestamp;
  v_ts timestamptz := coalesce(p_ref_ts, now());
begin
  if p_location_id is not null then
    select
      coalesce(nullif(btrim(rl.timezone), ''), 'America/Campo_Grande'),
      coalesce(rl.workday_cutoff_time, '23:59:59'::time)
    into v_tz, v_cutoff
    from public.retail_locations rl
    where rl.id = p_location_id;
  end if;

  v_tz := coalesce(nullif(btrim(v_tz), ''), 'America/Campo_Grande');
  v_cutoff := coalesce(v_cutoff, '23:59:59'::time);

  begin
    v_local_ts := v_ts at time zone v_tz;
  exception when others then
    v_local_ts := v_ts at time zone 'America/Campo_Grande';
  end;

  if v_cutoff = '00:00:00'::time or v_cutoff >= '23:59:59'::time then
    return v_local_ts::date;
  elsif v_cutoff <= '12:00:00'::time then
    -- Virada na madrugada (ex.: 04:00): horarios antes do corte ainda pertencem ao dia operacional anterior
    if v_local_ts::time < v_cutoff then
      return (v_local_ts::date - 1);
    end if;
    return v_local_ts::date;
  else
    -- Virada antecipada noturna (ex.: 22:00): horarios apos o corte ja pertencem ao dia operacional seguinte
    if v_local_ts::time > v_cutoff then
      return (v_local_ts::date + 1);
    end if;
    return v_local_ts::date;
  end if;
end;
$$;
revoke all on function private.compute_operational_date(uuid, timestamptz) from public, anon;
grant execute on function private.compute_operational_date(uuid, timestamptz) to authenticated;

create or replace function private.resolve_actor_sector_for_location(
  p_actor_id uuid,
  p_location_id uuid
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select usa.sector_id
  from public.user_sector_assignments usa
  join public.sectors s on s.id = usa.sector_id and s.active = true
  where usa.user_id = p_actor_id
    and usa.retail_location_id = p_location_id
    and usa.active = true
    and (usa.ends_at is null or usa.ends_at >= current_date)
  order by usa.is_primary desc, usa.created_at asc
  limit 1;
$$;
revoke all on function private.resolve_actor_sector_for_location(uuid, uuid) from public, anon;
grant execute on function private.resolve_actor_sector_for_location(uuid, uuid) to authenticated;

create or replace function private.resolve_safe_organization_id(
  p_explicit_org_id uuid,
  p_location_id uuid,
  p_actor_id uuid
)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org_id uuid := p_explicit_org_id;
  v_org_count integer := 0;
begin
  if v_org_id is not null then
    return v_org_id;
  end if;

  if p_location_id is not null then
    select rl.retailer_organization_id into v_org_id
    from public.retail_locations rl
    where rl.id = p_location_id;
    if v_org_id is not null then
      return v_org_id;
    end if;
  end if;

  if p_actor_id is not null then
    select count(distinct om.organization_id), min(om.organization_id::text)::uuid
    into v_org_count, v_org_id
    from public.organization_memberships om
    where om.user_id = p_actor_id
      and om.active = true;
    if v_org_count = 1 and v_org_id is not null then
      return v_org_id;
    end if;
  end if;

  return null;
end;
$$;
revoke all on function private.resolve_safe_organization_id(uuid, uuid, uuid) from public, anon;
grant execute on function private.resolve_safe_organization_id(uuid, uuid, uuid) to authenticated;

-- 7. Helper de escrita interna de evento (usado por triggers e RPCs na mesma transação)
create or replace function private.append_activity_event(
  p_actor_user_id uuid,
  p_product_owner_user_id uuid,
  p_validated_by_user_id uuid,
  p_reversed_by_user_id uuid,
  p_organization_id uuid,
  p_retail_location_id uuid,
  p_sector_id uuid,
  p_lot_id uuid,
  p_product_id uuid,
  p_internal_code text,
  p_product_summary text,
  p_event_type text,
  p_previous_qty integer,
  p_new_qty integer,
  p_previous_expiry_date date,
  p_new_expiry_date date,
  p_change_reason text,
  p_client_executed_at timestamptz,
  p_source_channel text,
  p_operation_id uuid,
  p_idempotency_key text,
  p_reference_event_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_server_now timestamptz := now();
  v_op_date date;
  v_channel text := case when p_source_channel = 'offline' then 'offline' else 'online' end;
  v_safe_meta jsonb := coalesce(p_metadata, '{}'::jsonb);
  v_existing_id uuid;
  v_inserted_id uuid;
begin
  if p_actor_user_id is null then
    raise exception 'Autor autenticado obrigatório para registrar evento operacional.'
      using errcode = '42501';
  end if;

  if p_organization_id is null then
    raise exception 'Não é possível registrar evento operacional sem organização válida (fail-closed).'
      using errcode = '23514';
  end if;

  if jsonb_typeof(v_safe_meta) <> 'object' then
    v_safe_meta := '{}'::jsonb;
  end if;

  v_op_date := private.compute_operational_date(p_retail_location_id, v_server_now);

  -- Verifica idempotência antes de inserir
  select ae.id into v_existing_id
  from public.activity_events ae
  where ae.actor_user_id = p_actor_user_id
    and ae.idempotency_key = p_idempotency_key
  limit 1;

  if v_existing_id is not null then
    return v_existing_id;
  end if;

  insert into public.activity_events (
    actor_user_id,
    product_owner_user_id,
    validated_by_user_id,
    reversed_by_user_id,
    organization_id,
    retail_location_id,
    sector_id,
    lot_id,
    product_id,
    internal_code,
    product_summary,
    event_type,
    event_status,
    previous_qty,
    new_qty,
    previous_expiry_date,
    new_expiry_date,
    change_reason,
    client_executed_at,
    server_recorded_at,
    operational_date,
    source_channel,
    operation_id,
    idempotency_key,
    reference_event_id,
    metadata
  )
  values (
    p_actor_user_id,
    p_product_owner_user_id,
    p_validated_by_user_id,
    p_reversed_by_user_id,
    p_organization_id,
    p_retail_location_id,
    p_sector_id,
    p_lot_id,
    p_product_id,
    nullif(left(btrim(coalesce(p_internal_code, '')), 64), ''),
    nullif(left(btrim(coalesce(p_product_summary, '')), 180), ''),
    p_event_type,
    'active',
    p_previous_qty,
    p_new_qty,
    p_previous_expiry_date,
    p_new_expiry_date,
    nullif(left(btrim(coalesce(p_change_reason, '')), 240), ''),
    p_client_executed_at,
    v_server_now,
    v_op_date,
    v_channel,
    p_operation_id,
    p_idempotency_key,
    p_reference_event_id,
    v_safe_meta
  )
  on conflict (actor_user_id, idempotency_key) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    select ae.id into v_inserted_id
    from public.activity_events ae
    where ae.actor_user_id = p_actor_user_id
      and ae.idempotency_key = p_idempotency_key
    limit 1;
  end if;

  return v_inserted_id;
end;
$$;
revoke all on function private.append_activity_event(
  uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, text, text, text,
  integer, integer, date, date, text, timestamptz, text, uuid, text, uuid, jsonb
) from public, anon, authenticated;

-- 8. Trigger BEFORE em public.validity_products para cravar autoria por auth.uid() no servidor
create or replace function private.stamp_validity_product_actor_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_prev_op_date date;
  v_new_op_date date;
begin
  if v_actor is null then
    return new;
  end if;

  select u.email into v_email from auth.users u where u.id = v_actor;

  new.updated_by_user_id := v_actor;
  if v_email is not null and (new.updated_by_email is null or btrim(new.updated_by_email) = '') then
    new.updated_by_email := v_email;
  end if;

  if tg_op = 'INSERT' then
    if new.is_verified = true or new.verified_at is not null then
      new.is_verified := true;
      new.verified_at := coalesce(new.verified_at, now());
      new.verified_by_user_id := v_actor;
      if v_email is not null then
        new.verified_by_email := v_email;
      end if;
    end if;
    if new.completed_at is not null then
      new.completed_by_user_id := v_actor;
    end if;
    if new.sector_id is null and new.retail_location_id is not null then
      new.sector_id := private.resolve_actor_sector_for_location(v_actor, new.retail_location_id);
    end if;
  elsif tg_op = 'UPDATE' then
    v_prev_op_date := case
      when old.verified_at is not null then private.compute_operational_date(old.retail_location_id, old.verified_at)
      else null
    end;
    v_new_op_date := case
      when new.verified_at is not null then private.compute_operational_date(coalesce(new.retail_location_id, old.retail_location_id), new.verified_at)
      else private.compute_operational_date(coalesce(new.retail_location_id, old.retail_location_id), now())
    end;

    if (coalesce(old.is_verified, false) = false and coalesce(new.is_verified, false) = true)
      or (old.verified_at is null and new.verified_at is not null)
      or (
        coalesce(new.is_verified, false) = true
        and new.verified_at is not null
        and new.verified_at is distinct from old.verified_at
        and (v_prev_op_date is null or v_new_op_date > v_prev_op_date)
      )
    then
      new.is_verified := true;
      new.verified_at := coalesce(new.verified_at, now());
      new.verified_by_user_id := v_actor;
      if v_email is not null then
        new.verified_by_email := v_email;
      end if;
    elsif (coalesce(old.is_verified, false) = true and coalesce(new.is_verified, false) = false)
      or (old.verified_at is not null and new.verified_at is null)
    then
      new.is_verified := false;
      new.verified_at := null;
      new.verified_by_user_id := null;
      new.verified_by_email := null;
    end if;

    if old.completed_at is null and new.completed_at is not null then
      new.completed_by_user_id := v_actor;
    elsif old.completed_at is not null and new.completed_at is null then
      new.completed_by_user_id := null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists validity_products_stamp_actor_fields on public.validity_products;
create trigger validity_products_stamp_actor_fields
before insert or update on public.validity_products
for each row
execute function private.stamp_validity_product_actor_fields();

-- 9. Trigger AFTER atômico em public.validity_products
--    Garante que TODA escrita operacional autenticada (via RPC ou caminho legado)
--    grave os eventos correspondentes na MESMA transação (atomicidade total).
create or replace function private.capture_validity_product_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_op_id_raw text := nullif(btrim(coalesce(current_setting('skalee.operation_id', true), '')), '');
  v_op_id uuid;
  v_client_ts_raw text := nullif(btrim(coalesce(current_setting('skalee.client_executed_at', true), '')), '');
  v_client_ts timestamptz := null;
  v_channel text := case
    when current_setting('skalee.source_channel', true) = 'offline' then 'offline'
    else 'online'
  end;
  v_reason text := nullif(btrim(coalesce(current_setting('skalee.change_reason', true), '')), '');
  v_ctx_sector_raw text := nullif(btrim(coalesce(current_setting('skalee.sector_id', true), '')), '');
  v_org_id uuid;
  v_loc_id uuid;
  v_sector_id uuid;
  v_ref_event_id uuid;
  v_new_event_id uuid;
  v_prev_verified boolean;
  v_new_verified boolean;
  v_prev_verified_op_date date;
  v_new_verified_op_date date;
  v_is_cross_day_verification boolean;
  v_today_op_date date;
begin
  -- Operações internas de manutenção sem usuário autenticado (ex.: backfill administrativo SQL)
  -- não forjam autoria falsa.
  if v_actor is null then
    return coalesce(new, old);
  end if;

  if current_setting('skalee.skip_activity_trigger', true) = 'on' then
    return coalesce(new, old);
  end if;

  begin
    v_op_id := coalesce(v_op_id_raw::uuid, gen_random_uuid());
  exception when others then
    v_op_id := gen_random_uuid();
  end;

  if v_client_ts_raw is not null then
    begin
      v_client_ts := v_client_ts_raw::timestamptz;
    exception when others then
      v_client_ts := null;
    end;
  end if;

  if tg_op = 'DELETE' then
    v_loc_id := old.retail_location_id;
    v_org_id := private.resolve_safe_organization_id(old.organization_id, v_loc_id, v_actor);
    if v_org_id is null then
      raise exception 'Exclusão bloqueada: organização do lote não pôde ser determinada para o histórico permanente.'
        using errcode = '23514';
    end if;

    v_sector_id := old.sector_id;
    if v_sector_id is null and v_ctx_sector_raw is not null then
      begin v_sector_id := v_ctx_sector_raw::uuid; exception when others then v_sector_id := null; end;
    end if;
    if v_sector_id is null and v_loc_id is not null then
      v_sector_id := private.resolve_actor_sector_for_location(v_actor, v_loc_id);
    end if;

    perform private.append_activity_event(
      v_actor,
      old.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      old.id,
      old.catalog_product_id,
      old.product_code,
      old.name,
      'PRODUCT_DELETED',
      old.quantity,
      null,
      old.expiry_date,
      null,
      coalesce(v_reason, 'Exclusão autorizada do lote'),
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':PRODUCT_DELETED',
      null,
      jsonb_build_object(
        'store_name', coalesce(old.store, ''),
        'was_completed', (old.completed_at is not null),
        'was_verified', coalesce(old.is_verified, false)
      )
    );
    return old;
  end if;

  v_loc_id := new.retail_location_id;
  v_org_id := private.resolve_safe_organization_id(new.organization_id, v_loc_id, v_actor);
  if v_org_id is null then
    raise exception 'Operação bloqueada: organização do lote não pôde ser determinada com segurança para o histórico permanente.'
      using errcode = '23514';
  end if;

  v_sector_id := new.sector_id;
  if v_sector_id is null and v_ctx_sector_raw is not null then
    begin v_sector_id := v_ctx_sector_raw::uuid; exception when others then v_sector_id := null; end;
  end if;
  if v_sector_id is null and v_loc_id is not null then
    v_sector_id := private.resolve_actor_sector_for_location(v_actor, v_loc_id);
  end if;

  if tg_op = 'INSERT' then
    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'PRODUCT_CREATED',
      null,
      new.quantity,
      null,
      new.expiry_date,
      v_reason,
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':PRODUCT_CREATED',
      null,
      jsonb_build_object(
        'store_name', coalesce(new.store, ''),
        'offer', coalesce(new.offer, false)
      )
    );

    if coalesce(new.offer, false) = true then
      perform private.append_activity_event(
        v_actor, new.user_id, null, null, v_org_id, v_loc_id, v_sector_id,
        new.id, new.catalog_product_id, new.product_code, new.name,
        'OFFER_ENABLED', new.quantity, new.quantity, new.expiry_date, new.expiry_date,
        v_reason, v_client_ts, v_channel, v_op_id,
        v_op_id::text || ':OFFER_ENABLED', null,
        jsonb_build_object('on_create', true)
      );
    end if;

    return new;
  end if;

  -- tg_op = 'UPDATE'
  v_prev_verified := coalesce(old.is_verified, false) or (old.verified_at is not null);
  v_new_verified := coalesce(new.is_verified, false) or (new.verified_at is not null);
  v_prev_verified_op_date := case
    when old.verified_at is not null then private.compute_operational_date(coalesce(old.retail_location_id, v_loc_id), old.verified_at)
    else null
  end;
  v_new_verified_op_date := case
    when new.verified_at is not null then private.compute_operational_date(v_loc_id, new.verified_at)
    else private.compute_operational_date(v_loc_id, now())
  end;
  v_is_cross_day_verification := (
    v_prev_verified
    and v_new_verified
    and new.verified_at is not null
    and new.verified_at is distinct from old.verified_at
    and (v_prev_verified_op_date is null or v_new_verified_op_date > v_prev_verified_op_date)
  );

  -- A. Conferência realizada (incluindo novo dia operacional sobre lote que manteve is_verified=true) / desmarcada
  if (not v_prev_verified and v_new_verified) or v_is_cross_day_verification then
    -- Localiza última reversão do mesmo dia operacional (se houver) apenas como referência auditável
    select ae.id into v_ref_event_id
    from public.activity_events ae
    where ae.lot_id = new.id
      and ae.event_type = 'VERIFICATION_REVERSED'
      and ae.operational_date = v_new_verified_op_date
    order by ae.server_recorded_at desc, ae.id desc
    limit 1;

    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'VERIFICATION_COMPLETED',
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      v_reason,
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':VERIFICATION_COMPLETED',
      v_ref_event_id,
      jsonb_build_object(
        'store_name', coalesce(new.store, ''),
        'reverification', (v_ref_event_id is not null),
        'cross_day_carryover', v_is_cross_day_verification,
        'previous_verified_operational_date', v_prev_verified_op_date
      )
    );
  elsif v_prev_verified and not v_new_verified then
    v_today_op_date := private.compute_operational_date(v_loc_id, now());

    -- Somente marca como 'reversed' uma conferência ativa do MESMO dia operacional,
    -- preservando integralmente jornadas anteriores já concluídas.
    select ae.id into v_ref_event_id
    from public.activity_events ae
    where ae.lot_id = new.id
      and ae.event_type = 'VERIFICATION_COMPLETED'
      and ae.event_status = 'active'
      and ae.operational_date = v_today_op_date
    order by ae.server_recorded_at desc, ae.id desc
    limit 1;

    v_new_event_id := private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      v_actor,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'VERIFICATION_REVERSED',
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      coalesce(v_reason, 'Conferência desmarcada'),
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':VERIFICATION_REVERSED',
      v_ref_event_id,
      jsonb_build_object(
        'store_name', coalesce(new.store, ''),
        'previous_verifier_user_id', old.verified_by_user_id,
        'cleared_prior_workday_carryover', (v_prev_verified_op_date is not null and v_prev_verified_op_date < v_today_op_date)
      )
    );

    if v_ref_event_id is not null then
      perform set_config('skalee.allow_event_status_update', 'on', true);
      update public.activity_events
      set event_status = 'reversed',
          reversed_by_user_id = v_actor
      where id = v_ref_event_id;
      perform set_config('skalee.allow_event_status_update', 'off', true);
    end if;
  end if;

  -- B. Quantidade alterada
  if new.quantity is distinct from old.quantity then
    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'QUANTITY_UPDATED',
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      v_reason,
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':QUANTITY_UPDATED',
      null,
      jsonb_build_object(
        'store_name', coalesce(new.store, ''),
        'delta', (coalesce(new.quantity, 0) - coalesce(old.quantity, 0))
      )
    );
  end if;

  -- C. Validade corrigida
  if new.expiry_date is distinct from old.expiry_date then
    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'EXPIRATION_DATE_UPDATED',
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      v_reason,
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':EXPIRATION_DATE_UPDATED',
      null,
      jsonb_build_object('store_name', coalesce(new.store, ''))
    );
  end if;

  -- D. Oferta ativada / desativada
  if coalesce(new.offer, false) is distinct from coalesce(old.offer, false) then
    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      case when coalesce(new.offer, false) then 'OFFER_ENABLED' else 'OFFER_DISABLED' end,
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      v_reason,
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':' || case when coalesce(new.offer, false) then 'OFFER_ENABLED' else 'OFFER_DISABLED' end,
      null,
      jsonb_build_object('store_name', coalesce(new.store, ''))
    );
  end if;

  -- E. Lote concluído / reaberto
  if old.completed_at is null and new.completed_at is not null then
    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      null,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'LOT_COMPLETED',
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      coalesce(v_reason, 'Lote informado como concluído'),
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':LOT_COMPLETED',
      null,
      jsonb_build_object(
        'store_name', coalesce(new.store, ''),
        'validation_pending', true
      )
    );
  elsif old.completed_at is not null and new.completed_at is null then
    select ae.id into v_ref_event_id
    from public.activity_events ae
    where ae.lot_id = new.id
      and ae.event_type = 'LOT_COMPLETED'
      and ae.event_status = 'active'
    order by ae.server_recorded_at desc, ae.id desc
    limit 1;

    perform private.append_activity_event(
      v_actor,
      new.user_id,
      null,
      v_actor,
      v_org_id,
      v_loc_id,
      v_sector_id,
      new.id,
      new.catalog_product_id,
      new.product_code,
      new.name,
      'LOT_REOPENED',
      old.quantity,
      new.quantity,
      old.expiry_date,
      new.expiry_date,
      coalesce(v_reason, 'Lote reaberto'),
      v_client_ts,
      v_channel,
      v_op_id,
      v_op_id::text || ':LOT_REOPENED',
      v_ref_event_id,
      jsonb_build_object('store_name', coalesce(new.store, ''))
    );

    if v_ref_event_id is not null then
      perform set_config('skalee.allow_event_status_update', 'on', true);
      update public.activity_events
      set event_status = 'reversed',
          reversed_by_user_id = v_actor
      where id = v_ref_event_id;
      perform set_config('skalee.allow_event_status_update', 'off', true);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists validity_products_capture_activity on public.validity_products;
create trigger validity_products_capture_activity
after insert or update or delete on public.validity_products
for each row
execute function private.capture_validity_product_activity();

-- 10. Políticas RLS estritas em public.activity_events
--     - NENHUM INSERT/UPDATE/DELETE direto por usuários comuns.
--     - Isolamento multiempresa INCONDICIONAL (mesmo durante transição da Etapa 2.1).
--     - Colaborador vê apenas o próprio histórico autorizado.
--     - Gerente vê apenas o escopo autorizado da própria unidade.
--     - Controladoria vê apenas as lojas autorizadas.
--     - Administrador vê o escopo administrativo global.
alter table public.activity_events enable row level security;
revoke all on public.activity_events from public, anon, authenticated;
grant select on public.activity_events to authenticated;

drop policy if exists activity_events_read_strict_scope on public.activity_events;
create policy activity_events_read_strict_scope on public.activity_events
for select to authenticated
using (
  (select private.is_platform_admin())
  or (
    (select private.audit_account_enabled())
    and (select private.user_belongs_to_organization(organization_id))
    and (
      actor_user_id = (select auth.uid())
      or (
        retail_location_id is not null
        and (
          (select private.is_store_manager_for_location(retail_location_id))
          or (select private.is_controller_for_location(retail_location_id))
        )
      )
    )
  )
);

-- 11. RPCs transacionais idempotentes de operação (com proteção de conflito e concorrência)

-- 11.0 Criação idempotente e transacional de produto/lote
create or replace function public.record_lot_creation(
  p_payload jsonb,
  p_operation_id uuid default null,
  p_client_executed_at timestamptz default null,
  p_source_channel text default 'online'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_op_id uuid := coalesce(p_operation_id, gen_random_uuid());
  v_receipt jsonb;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_loc_id uuid := nullif(btrim(coalesce(v_payload->>'retail_location_id', '')), '')::uuid;
  v_org_id uuid;
  v_supplier_code text := nullif(btrim(coalesce(v_payload->>'supplier_code', '')), '');
  v_brand_id uuid := nullif(btrim(coalesce(v_payload->>'brand_id', '')), '')::uuid;
  v_barcode text := coalesce(btrim(v_payload->>'barcode'), '');
  v_product_code text := coalesce(btrim(v_payload->>'product_code'), '');
  v_email text;
  v_lot public.validity_products;
  v_result jsonb;
begin
  if v_actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;
  if private.is_viewer_account() then
    raise exception 'Contas de visualização não podem cadastrar lotes.' using errcode = '42501';
  end if;

  select r.result_payload into v_receipt
  from public.activity_operation_receipts r
  where r.actor_user_id = v_actor
    and r.operation_id = v_op_id;
  if v_receipt is not null then
    return v_receipt || jsonb_build_object('idempotent_replay', true);
  end if;

  if v_loc_id is not null and not private.can_view_location(v_loc_id) then
    raise exception 'Sem permissão para cadastrar lotes nesta unidade.' using errcode = '42501';
  end if;

  if not private.can_access_validity_product_by_catalog_supplier(
    v_supplier_code, v_brand_id, v_barcode, v_product_code
  ) then
    raise exception 'Sem permissão para cadastrar produto deste fornecedor ou marca.' using errcode = '42501';
  end if;

  v_org_id := private.resolve_safe_organization_id(
    nullif(btrim(coalesce(v_payload->>'organization_id', '')), '')::uuid,
    v_loc_id,
    v_actor
  );
  if v_org_id is null then
    raise exception 'Organização do lote não pôde ser determinada com segurança (fail-closed).' using errcode = '23514';
  end if;

  select u.email into v_email from auth.users u where u.id = v_actor;

  perform set_config('skalee.operation_id', v_op_id::text, true);
  perform set_config('skalee.client_executed_at', coalesce(p_client_executed_at::text, ''), true);
  perform set_config('skalee.source_channel', case when p_source_channel = 'offline' then 'offline' else 'online' end, true);
  perform set_config('skalee.change_reason', coalesce(v_payload->>'change_reason', ''), true);

  insert into public.validity_products (
    user_id,
    organization_id,
    retail_location_id,
    sector_id,
    catalog_product_id,
    brand_id,
    barcode,
    product_code,
    name,
    store,
    quantity,
    expiry_date,
    offer,
    supplier_code,
    supplier_name,
    photo,
    photo_path,
    updated_by_user_id,
    updated_by_email
  )
  values (
    v_actor,
    v_org_id,
    v_loc_id,
    nullif(btrim(coalesce(v_payload->>'sector_id', '')), '')::uuid,
    nullif(btrim(coalesce(v_payload->>'catalog_product_id', '')), '')::uuid,
    v_brand_id,
    v_barcode,
    v_product_code,
    btrim(coalesce(v_payload->>'name', '')),
    btrim(coalesce(v_payload->>'store', '')),
    coalesce((v_payload->>'quantity')::integer, (v_payload->>'qty')::integer, 0),
    coalesce((v_payload->>'expiry_date')::date, (v_payload->>'expiry')::date),
    coalesce((v_payload->>'offer')::boolean, false),
    v_supplier_code,
    nullif(btrim(coalesce(v_payload->>'supplier_name', '')), ''),
    coalesce(v_payload->>'photo', ''),
    nullif(v_payload->>'photo_path', ''),
    v_actor,
    v_email
  )
  returning * into v_lot;

  v_result := jsonb_build_object(
    'status', 'ok',
    'operation_id', v_op_id,
    'lot_id', v_lot.id,
    'organization_id', v_lot.organization_id,
    'retail_location_id', v_lot.retail_location_id,
    'created_at', v_lot.created_at,
    'updated_at', v_lot.updated_at,
    'idempotent_replay', false
  );

  insert into public.activity_operation_receipts (
    actor_user_id, operation_id, organization_id, operation_kind, lot_id, result_payload
  )
  values (
    v_actor, v_op_id, v_org_id, 'PRODUCT_CREATED', v_lot.id, v_result
  )
  on conflict (actor_user_id, operation_id) do nothing;

  return v_result;
end;
$$;
revoke all on function public.record_lot_creation(jsonb, uuid, timestamptz, text) from public, anon;
grant execute on function public.record_lot_creation(jsonb, uuid, timestamptz, text) to authenticated;

-- 11.1 Conferência / Desmarcação de conferência de lote
create or replace function public.record_lot_verification(
  p_lot_id uuid,
  p_verified boolean,
  p_operation_id uuid default null,
  p_client_executed_at timestamptz default null,
  p_source_channel text default 'online',
  p_expected_updated_at timestamptz default null,
  p_change_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_op_id uuid := coalesce(p_operation_id, gen_random_uuid());
  v_receipt jsonb;
  v_lot public.validity_products;
  v_org_id uuid;
  v_email text;
  v_now timestamptz := now();
  v_cur_op_date date;
  v_lot_verified_op_date date;
  v_already_verified_today boolean := false;
  v_result jsonb;
begin
  if v_actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;
  if private.is_viewer_account() then
    raise exception 'Contas de visualização não podem registrar conferências.' using errcode = '42501';
  end if;

  -- Idempotência: se esta operação lógica já foi confirmada para este usuário, retorna o recibo original
  select r.result_payload into v_receipt
  from public.activity_operation_receipts r
  where r.actor_user_id = v_actor
    and r.operation_id = v_op_id;
  if v_receipt is not null then
    return v_receipt || jsonb_build_object('idempotent_replay', true);
  end if;

  -- Lock otimista/pessimista na linha do lote para serializar concorrência real
  select * into v_lot
  from public.validity_products vp
  where vp.id = p_lot_id
  for update;

  if not found then
    raise exception 'Lote não encontrado.' using errcode = 'P0002';
  end if;

  if not private.can_access_validity_product_scoped(v_lot.id, v_lot.retail_location_id, v_lot.supplier_code, v_lot.brand_id) then
    raise exception 'Sem permissão para conferir este lote.' using errcode = '42501';
  end if;

  if v_lot.completed_at is not null then
    return jsonb_build_object(
      'status', 'conflict',
      'conflict_reason', 'lot_already_completed',
      'lot_id', v_lot.id,
      'updated_at', v_lot.updated_at,
      'completed_at', v_lot.completed_at
    );
  end if;

  -- Detecção de conflito offline / concorrente por updated_at
  if p_expected_updated_at is not null
    and v_lot.updated_at is not null
    and date_trunc('milliseconds', v_lot.updated_at) <> date_trunc('milliseconds', p_expected_updated_at)
  then
    return jsonb_build_object(
      'status', 'conflict',
      'conflict_reason', 'updated_at_mismatch',
      'lot_id', v_lot.id,
      'server_updated_at', v_lot.updated_at,
      'server_is_verified', coalesce(v_lot.is_verified, false),
      'server_verified_at', v_lot.verified_at,
      'server_verified_by_user_id', v_lot.verified_by_user_id,
      'server_verified_by_email', v_lot.verified_by_email
    );
  end if;

  v_cur_op_date := private.compute_operational_date(v_lot.retail_location_id, v_now);
  if v_lot.verified_at is not null then
    v_lot_verified_op_date := private.compute_operational_date(v_lot.retail_location_id, v_lot.verified_at);
    v_already_verified_today := (coalesce(v_lot.is_verified, false) = true and v_lot_verified_op_date = v_cur_op_date);
  end if;

  -- Concorrência de dois usuários tentando conferir o mesmo lote no mesmo dia operacional
  if coalesce(p_verified, true) = true and v_already_verified_today then
    return jsonb_build_object(
      'status', 'already_verified',
      'lot_id', v_lot.id,
      'is_verified', true,
      'verified_at', v_lot.verified_at,
      'verified_by_user_id', v_lot.verified_by_user_id,
      'verified_by_email', v_lot.verified_by_email,
      'updated_at', v_lot.updated_at,
      'idempotent_replay', false
    );
  end if;

  -- Desmarcar lote que já está desmarcado não cria evento duplicado
  if coalesce(p_verified, true) = false and not coalesce(v_lot.is_verified, false) and v_lot.verified_at is null then
    return jsonb_build_object(
      'status', 'already_unverified',
      'lot_id', v_lot.id,
      'is_verified', false,
      'verified_at', null,
      'verified_by_user_id', null,
      'verified_by_email', null,
      'updated_at', v_lot.updated_at,
      'idempotent_replay', false
    );
  end if;

  v_org_id := private.resolve_safe_organization_id(v_lot.organization_id, v_lot.retail_location_id, v_actor);
  if v_org_id is null then
    raise exception 'Organização do lote indisponível para gravação do histórico.' using errcode = '23514';
  end if;

  select u.email into v_email from auth.users u where u.id = v_actor;

  -- Propaga contexto transacional para o trigger atômico
  perform set_config('skalee.operation_id', v_op_id::text, true);
  perform set_config('skalee.client_executed_at', coalesce(p_client_executed_at::text, ''), true);
  perform set_config('skalee.source_channel', case when p_source_channel = 'offline' then 'offline' else 'online' end, true);
  perform set_config('skalee.change_reason', coalesce(p_change_reason, ''), true);

  update public.validity_products
  set
    is_verified = coalesce(p_verified, true),
    verified_at = case when coalesce(p_verified, true) then v_now else null end,
    verified_by_user_id = case when coalesce(p_verified, true) then v_actor else null end,
    verified_by_email = case when coalesce(p_verified, true) then v_email else null end,
    updated_by_user_id = v_actor,
    updated_by_email = coalesce(v_email, updated_by_email),
    updated_at = v_now
  where id = v_lot.id
  returning * into v_lot;

  v_result := jsonb_build_object(
    'status', 'ok',
    'operation_id', v_op_id,
    'lot_id', v_lot.id,
    'is_verified', v_lot.is_verified,
    'verified_at', v_lot.verified_at,
    'verified_by_user_id', v_lot.verified_by_user_id,
    'verified_by_email', v_lot.verified_by_email,
    'updated_at', v_lot.updated_at,
    'idempotent_replay', false
  );

  insert into public.activity_operation_receipts (
    actor_user_id, operation_id, organization_id, operation_kind, lot_id, result_payload
  )
  values (
    v_actor, v_op_id, v_org_id,
    case when coalesce(p_verified, true) then 'VERIFICATION_COMPLETED' else 'VERIFICATION_REVERSED' end,
    v_lot.id, v_result
  )
  on conflict (actor_user_id, operation_id) do nothing;

  return v_result;
end;
$$;
revoke all on function public.record_lot_verification(uuid, boolean, uuid, timestamptz, text, timestamptz, text) from public, anon;
grant execute on function public.record_lot_verification(uuid, boolean, uuid, timestamptz, text, timestamptz, text) to authenticated;

-- 11.2 Atualização operacional de lote (quantidade, validade, oferta, conclusão, reabertura, dados)
create or replace function public.record_lot_mutation(
  p_lot_id uuid,
  p_changes jsonb,
  p_operation_id uuid default null,
  p_client_executed_at timestamptz default null,
  p_source_channel text default 'online',
  p_expected_updated_at timestamptz default null,
  p_change_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_op_id uuid := coalesce(p_operation_id, gen_random_uuid());
  v_receipt jsonb;
  v_lot public.validity_products;
  v_org_id uuid;
  v_email text;
  v_now timestamptz := now();
  v_changes jsonb := coalesce(p_changes, '{}'::jsonb);
  v_result jsonb;
begin
  if v_actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;
  if private.is_viewer_account() then
    raise exception 'Contas de visualização não podem alterar lotes.' using errcode = '42501';
  end if;

  select r.result_payload into v_receipt
  from public.activity_operation_receipts r
  where r.actor_user_id = v_actor
    and r.operation_id = v_op_id;
  if v_receipt is not null then
    return v_receipt || jsonb_build_object('idempotent_replay', true);
  end if;

  select * into v_lot
  from public.validity_products vp
  where vp.id = p_lot_id
  for update;

  if not found then
    raise exception 'Lote não encontrado.' using errcode = 'P0002';
  end if;

  if not private.can_access_validity_product_scoped(v_lot.id, v_lot.retail_location_id, v_lot.supplier_code, v_lot.brand_id) then
    raise exception 'Sem permissão para alterar este lote.' using errcode = '42501';
  end if;

  if p_expected_updated_at is not null
    and v_lot.updated_at is not null
    and date_trunc('milliseconds', v_lot.updated_at) <> date_trunc('milliseconds', p_expected_updated_at)
  then
    return jsonb_build_object(
      'status', 'conflict',
      'conflict_reason', 'updated_at_mismatch',
      'lot_id', v_lot.id,
      'server_updated_at', v_lot.updated_at,
      'server_quantity', v_lot.quantity,
      'server_expiry_date', v_lot.expiry_date,
      'server_offer', v_lot.offer,
      'server_completed_at', v_lot.completed_at
    );
  end if;

  v_org_id := private.resolve_safe_organization_id(v_lot.organization_id, v_lot.retail_location_id, v_actor);
  if v_org_id is null then
    raise exception 'Organização do lote indisponível para gravação do histórico.' using errcode = '23514';
  end if;

  select u.email into v_email from auth.users u where u.id = v_actor;

  perform set_config('skalee.operation_id', v_op_id::text, true);
  perform set_config('skalee.client_executed_at', coalesce(p_client_executed_at::text, ''), true);
  perform set_config('skalee.source_channel', case when p_source_channel = 'offline' then 'offline' else 'online' end, true);
  perform set_config('skalee.change_reason', coalesce(p_change_reason, ''), true);

  update public.validity_products
  set
    quantity = case
      when v_changes ? 'quantity' then (v_changes->>'quantity')::integer
      when v_changes ? 'qty' then (v_changes->>'qty')::integer
      else quantity
    end,
    expiry_date = case
      when v_changes ? 'expiry_date' then (v_changes->>'expiry_date')::date
      when v_changes ? 'expiry' then (v_changes->>'expiry')::date
      else expiry_date
    end,
    offer = case
      when v_changes ? 'offer' then (v_changes->>'offer')::boolean
      else offer
    end,
    completed_at = case
      when v_changes ? 'completed_at' then nullif(v_changes->>'completed_at', '')::timestamptz
      when (v_changes->>'mark_completed')::boolean is true then coalesce(completed_at, v_now)
      when (v_changes->>'reopen_lot')::boolean is true then null
      else completed_at
    end,
    name = case
      when v_changes ? 'name' and nullif(btrim(v_changes->>'name'), '') is not null then btrim(v_changes->>'name')
      else name
    end,
    product_code = case
      when v_changes ? 'product_code' then btrim(coalesce(v_changes->>'product_code', ''))
      when v_changes ? 'code' then btrim(coalesce(v_changes->>'code', ''))
      else product_code
    end,
    barcode = case
      when v_changes ? 'barcode' then btrim(coalesce(v_changes->>'barcode', ''))
      else barcode
    end,
    photo_path = case
      when v_changes ? 'photo_path' then v_changes->>'photo_path'
      else photo_path
    end,
    updated_by_user_id = v_actor,
    updated_by_email = coalesce(v_email, updated_by_email),
    updated_at = v_now
  where id = v_lot.id
  returning * into v_lot;

  v_result := jsonb_build_object(
    'status', 'ok',
    'operation_id', v_op_id,
    'lot_id', v_lot.id,
    'quantity', v_lot.quantity,
    'expiry_date', v_lot.expiry_date,
    'offer', v_lot.offer,
    'completed_at', v_lot.completed_at,
    'updated_at', v_lot.updated_at,
    'idempotent_replay', false
  );

  insert into public.activity_operation_receipts (
    actor_user_id, operation_id, organization_id, operation_kind, lot_id, result_payload
  )
  values (
    v_actor, v_op_id, v_org_id, 'LOT_MUTATION', v_lot.id, v_result
  )
  on conflict (actor_user_id, operation_id) do nothing;

  return v_result;
end;
$$;
revoke all on function public.record_lot_mutation(uuid, jsonb, uuid, timestamptz, text, timestamptz, text) from public, anon;
grant execute on function public.record_lot_mutation(uuid, jsonb, uuid, timestamptz, text, timestamptz, text) to authenticated;

-- 11.3 Reabertura explícita de lote concluído (preservando LOT_COMPLETED anterior)
create or replace function public.record_lot_reopen(
  p_lot_id uuid,
  p_operation_id uuid default null,
  p_client_executed_at timestamptz default null,
  p_source_channel text default 'online',
  p_expected_updated_at timestamptz default null,
  p_change_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return public.record_lot_mutation(
    p_lot_id,
    jsonb_build_object('reopen_lot', true),
    p_operation_id,
    p_client_executed_at,
    p_source_channel,
    p_expected_updated_at,
    coalesce(p_change_reason, 'Lote reaberto para nova conferência')
  );
end;
$$;
revoke all on function public.record_lot_reopen(uuid, uuid, timestamptz, text, timestamptz, text) from public, anon;
grant execute on function public.record_lot_reopen(uuid, uuid, timestamptz, text, timestamptz, text) to authenticated;

-- 11.4 Exclusão autorizada de lote com preservação integral do histórico
create or replace function public.record_lot_deletion(
  p_lot_id uuid,
  p_operation_id uuid default null,
  p_client_executed_at timestamptz default null,
  p_source_channel text default 'online',
  p_expected_updated_at timestamptz default null,
  p_change_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_op_id uuid := coalesce(p_operation_id, gen_random_uuid());
  v_receipt jsonb;
  v_lot public.validity_products;
  v_org_id uuid;
  v_result jsonb;
begin
  if v_actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;
  if private.is_viewer_account() then
    raise exception 'Contas de visualização não podem excluir lotes.' using errcode = '42501';
  end if;

  select r.result_payload into v_receipt
  from public.activity_operation_receipts r
  where r.actor_user_id = v_actor
    and r.operation_id = v_op_id;
  if v_receipt is not null then
    return v_receipt || jsonb_build_object('idempotent_replay', true);
  end if;

  select * into v_lot
  from public.validity_products vp
  where vp.id = p_lot_id
  for update;

  if not found then
    raise exception 'Lote não encontrado.' using errcode = 'P0002';
  end if;

  if not (
    private.is_platform_admin()
    or (
      v_lot.user_id = v_actor
      and private.can_access_validity_product_scoped(v_lot.id, v_lot.retail_location_id, v_lot.supplier_code, v_lot.brand_id)
    )
  ) then
    raise exception 'Sem permissão para excluir este lote.' using errcode = '42501';
  end if;

  if p_expected_updated_at is not null
    and v_lot.updated_at is not null
    and date_trunc('milliseconds', v_lot.updated_at) <> date_trunc('milliseconds', p_expected_updated_at)
  then
    return jsonb_build_object(
      'status', 'conflict',
      'conflict_reason', 'updated_at_mismatch',
      'lot_id', v_lot.id,
      'server_updated_at', v_lot.updated_at
    );
  end if;

  v_org_id := private.resolve_safe_organization_id(v_lot.organization_id, v_lot.retail_location_id, v_actor);
  if v_org_id is null then
    raise exception 'Organização do lote indisponível para gravação do histórico.' using errcode = '23514';
  end if;

  perform set_config('skalee.operation_id', v_op_id::text, true);
  perform set_config('skalee.client_executed_at', coalesce(p_client_executed_at::text, ''), true);
  perform set_config('skalee.source_channel', case when p_source_channel = 'offline' then 'offline' else 'online' end, true);
  perform set_config('skalee.change_reason', coalesce(p_change_reason, 'Exclusão autorizada'), true);

  delete from public.validity_products where id = v_lot.id;

  v_result := jsonb_build_object(
    'status', 'ok',
    'operation_id', v_op_id,
    'lot_id', v_lot.id,
    'photo_path', v_lot.photo_path,
    'idempotent_replay', false
  );

  insert into public.activity_operation_receipts (
    actor_user_id, operation_id, organization_id, operation_kind, lot_id, result_payload
  )
  values (
    v_actor, v_op_id, v_org_id, 'PRODUCT_DELETED', v_lot.id, v_result
  )
  on conflict (actor_user_id, operation_id) do nothing;

  return v_result;
end;
$$;
revoke all on function public.record_lot_deletion(uuid, uuid, timestamptz, text, timestamptz, text) from public, anon;
grant execute on function public.record_lot_deletion(uuid, uuid, timestamptz, text, timestamptz, text) to authenticated;

-- 11.5 Conclusão / Reabertura do Checklist Operacional (com atribuição individual vs coletiva)
--      NUNCA atribui 100% dos lotes da equipe ao último operador que encerrou o checklist.
create or replace function public.record_checklist_transition(
  p_retail_location_id uuid,
  p_action text,
  p_operation_id uuid default null,
  p_client_executed_at timestamptz default null,
  p_source_channel text default 'online',
  p_window_days integer default 7,
  p_eligible_lot_count integer default null,
  p_change_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_op_id uuid := coalesce(p_operation_id, gen_random_uuid());
  v_receipt jsonb;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_event_type text;
  v_org_id uuid;
  v_store_name text;
  v_sector_id uuid;
  v_op_date date;
  v_ref_event_id uuid := null;
  v_event_id uuid;
  v_actor_lots_today integer := 0;
  v_collective_lots_today integer := 0;
  v_contributors jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  if v_actor is null or not private.audit_account_enabled() then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;
  if private.is_viewer_account() then
    raise exception 'Contas de visualização não podem concluir checklists.' using errcode = '42501';
  end if;
  if v_action not in ('complete', 'reopen') then
    raise exception 'Ação de checklist inválida: %', p_action using errcode = '22023';
  end if;
  if p_retail_location_id is null or not private.can_view_location(p_retail_location_id) then
    raise exception 'Sem permissão para registrar checklist nesta unidade.' using errcode = '42501';
  end if;

  select r.result_payload into v_receipt
  from public.activity_operation_receipts r
  where r.actor_user_id = v_actor
    and r.operation_id = v_op_id;
  if v_receipt is not null then
    return v_receipt || jsonb_build_object('idempotent_replay', true);
  end if;

  select rl.retailer_organization_id, rl.name
  into v_org_id, v_store_name
  from public.retail_locations rl
  where rl.id = p_retail_location_id;

  if v_org_id is null then
    raise exception 'Unidade sem empresa vinculada; checklist não pode ser registrado (fail-closed).'
      using errcode = '23514';
  end if;

  v_op_date := private.compute_operational_date(p_retail_location_id, now());
  v_sector_id := private.resolve_actor_sector_for_location(v_actor, p_retail_location_id);
  v_event_type := case when v_action = 'complete' then 'CHECKLIST_COMPLETED' else 'CHECKLIST_REOPENED' end;

  -- Calcula contribuição real individual vs progresso coletivo da loja no dia operacional
  with valid_today as (
    select ae.actor_user_id, count(distinct ae.lot_id) as distinct_lots
    from public.activity_events ae
    where ae.organization_id = v_org_id
      and ae.retail_location_id = p_retail_location_id
      and ae.operational_date = v_op_date
      and ae.event_type = 'VERIFICATION_COMPLETED'
      and ae.event_status = 'active'
      and ae.lot_id is not null
    group by ae.actor_user_id
  )
  select
    coalesce((select distinct_lots from valid_today where actor_user_id = v_actor), 0),
    coalesce((
      select count(distinct ae.lot_id)
      from public.activity_events ae
      where ae.organization_id = v_org_id
        and ae.retail_location_id = p_retail_location_id
        and ae.operational_date = v_op_date
        and ae.event_type = 'VERIFICATION_COMPLETED'
        and ae.event_status = 'active'
        and ae.lot_id is not null
    ), 0),
    coalesce((
      select jsonb_agg(
        jsonb_build_object('user_id', actor_user_id, 'distinct_lots', distinct_lots)
        order by distinct_lots desc
      )
      from valid_today
    ), '[]'::jsonb)
  into v_actor_lots_today, v_collective_lots_today, v_contributors;

  if v_action = 'reopen' then
    select ae.id into v_ref_event_id
    from public.activity_events ae
    where ae.organization_id = v_org_id
      and ae.retail_location_id = p_retail_location_id
      and ae.operational_date = v_op_date
      and ae.event_type = 'CHECKLIST_COMPLETED'
      and ae.event_status = 'active'
    order by ae.server_recorded_at desc, ae.id desc
    limit 1;
  end if;

  v_event_id := private.append_activity_event(
    v_actor,
    null,
    null,
    case when v_action = 'reopen' then v_actor else null end,
    v_org_id,
    p_retail_location_id,
    v_sector_id,
    null,
    null,
    null,
    'Checklist operacional · ' || coalesce(v_store_name, 'Unidade'),
    v_event_type,
    null,
    v_collective_lots_today,
    null,
    null,
    coalesce(p_change_reason, case when v_action = 'complete' then 'Checklist diário concluído' else 'Checklist diário reaberto' end),
    p_client_executed_at,
    p_source_channel,
    v_op_id,
    v_op_id::text || ':' || v_event_type,
    v_ref_event_id,
    jsonb_build_object(
      'store_name', coalesce(v_store_name, ''),
      'window_days', coalesce(p_window_days, 7),
      'eligible_lot_count', coalesce(p_eligible_lot_count, v_collective_lots_today),
      'collective_verified_lots', v_collective_lots_today,
      'actor_verified_lots', v_actor_lots_today,
      'contributor_count', jsonb_array_length(v_contributors)
    )
  );

  if v_action = 'reopen' and v_ref_event_id is not null then
    perform set_config('skalee.allow_event_status_update', 'on', true);
    update public.activity_events
    set event_status = 'reversed',
        reversed_by_user_id = v_actor
    where id = v_ref_event_id;
    perform set_config('skalee.allow_event_status_update', 'off', true);
  end if;

  v_result := jsonb_build_object(
    'status', 'ok',
    'operation_id', v_op_id,
    'event_id', v_event_id,
    'event_type', v_event_type,
    'operational_date', v_op_date,
    'actor_verified_lots', v_actor_lots_today,
    'collective_verified_lots', v_collective_lots_today,
    'contributors', v_contributors,
    'idempotent_replay', false
  );

  insert into public.activity_operation_receipts (
    actor_user_id, operation_id, organization_id, operation_kind, lot_id, result_payload
  )
  values (
    v_actor, v_op_id, v_org_id, v_event_type, null, v_result
  )
  on conflict (actor_user_id, operation_id) do nothing;

  return v_result;
end;
$$;
revoke all on function public.record_checklist_transition(uuid, text, uuid, timestamptz, text, integer, integer, text) from public, anon;
grant execute on function public.record_checklist_transition(uuid, text, uuid, timestamptz, text, integer, integer, text) to authenticated;

-- 12. RPCs de consulta paginada e indicadores operacionais reais (Etapa 2.2)

-- 12.1 Histórico paginado por cursor (server-side, limite inicial 20, filtros combináveis)
create or replace function public.get_activity_history_page(
  p_limit integer default 20,
  p_cursor_recorded_at timestamptz default null,
  p_cursor_id uuid default null,
  p_period text default 'all',
  p_location_id uuid default null,
  p_sector_id uuid default null,
  p_product_query text default null,
  p_event_type text default null,
  p_status text default null,
  p_target_user_id uuid default null,
  p_include_team boolean default false
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_period text := lower(btrim(coalesce(p_period, 'all')));
  v_query text := nullif(btrim(coalesce(p_product_query, '')), '');
  v_event_type text := nullif(btrim(coalesce(p_event_type, '')), '');
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_today date := private.compute_operational_date(p_location_id, now());
  v_min_date date := null;
  v_max_date date := null;
  v_items jsonb := '[]'::jsonb;
  v_has_more boolean := false;
  v_next_cursor jsonb := null;
begin
  if v_actor is null then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;

  if v_period = 'today' then
    v_min_date := v_today;
    v_max_date := v_today;
  elsif v_period = 'yesterday' then
    v_min_date := v_today - 1;
    v_max_date := v_today - 1;
  elsif v_period = '7d' then
    v_min_date := v_today - 6;
    v_max_date := v_today;
  elsif v_period = '30d' then
    v_min_date := v_today - 29;
    v_max_date := v_today;
  end if;

  with filtered as (
    select
      ae.id,
      ae.actor_user_id,
      ae.product_owner_user_id,
      ae.validated_by_user_id,
      ae.reversed_by_user_id,
      ae.organization_id,
      ae.retail_location_id,
      rl.name as retail_location_name,
      coalesce(rl.timezone, 'America/Campo_Grande') as location_timezone,
      ae.sector_id,
      s.name as sector_name,
      ae.lot_id,
      ae.product_id,
      ae.internal_code,
      ae.product_summary,
      ae.event_type,
      et.label_pt as event_label,
      ae.event_status,
      ae.previous_qty,
      ae.new_qty,
      ae.previous_expiry_date,
      ae.new_expiry_date,
      ae.change_reason,
      ae.client_executed_at,
      ae.server_recorded_at,
      ae.operational_date,
      ae.source_channel,
      ae.operation_id,
      ae.reference_event_id,
      ae.metadata
    from public.activity_events ae
    left join public.activity_event_types et on et.event_type = ae.event_type
    left join public.retail_locations rl on rl.id = ae.retail_location_id
    left join public.sectors s on s.id = ae.sector_id
    where (
        (p_target_user_id is not null and ae.actor_user_id = p_target_user_id)
        or (p_target_user_id is null and coalesce(p_include_team, false) = true)
        or (p_target_user_id is null and coalesce(p_include_team, false) = false and ae.actor_user_id = v_actor)
      )
      and (p_location_id is null or ae.retail_location_id = p_location_id)
      and (p_sector_id is null or ae.sector_id = p_sector_id)
      and (v_event_type is null or v_event_type = 'all' or ae.event_type = v_event_type)
      and (v_status is null or v_status = 'all' or ae.event_status = v_status)
      and (v_min_date is null or ae.operational_date >= v_min_date)
      and (v_max_date is null or ae.operational_date <= v_max_date)
      and (
        v_query is null
        or position(lower(v_query) in lower(coalesce(ae.product_summary, ''))) > 0
        or position(lower(v_query) in lower(coalesce(ae.internal_code, ''))) > 0
      )
      and (
        p_cursor_recorded_at is null
        or (ae.server_recorded_at, ae.id) < (p_cursor_recorded_at, coalesce(p_cursor_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
      )
    order by ae.server_recorded_at desc, ae.id desc
    limit v_limit + 1
  ),
  numbered as (
    select f.*, row_number() over (order by f.server_recorded_at desc, f.id desc) as rn
    from filtered f
  ),
  page_rows as (
    select * from numbered where rn <= v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'actor_user_id', r.actor_user_id,
          'product_owner_user_id', r.product_owner_user_id,
          'reversed_by_user_id', r.reversed_by_user_id,
          'organization_id', r.organization_id,
          'retail_location_id', r.retail_location_id,
          'retail_location_name', coalesce(r.retail_location_name, r.metadata->>'store_name', 'Loja não informada'),
          'location_timezone', r.location_timezone,
          'sector_id', r.sector_id,
          'sector_name', r.sector_name,
          'lot_id', r.lot_id,
          'product_id', r.product_id,
          'internal_code', r.internal_code,
          'product_summary', r.product_summary,
          'event_type', r.event_type,
          'event_label', coalesce(r.event_label, r.event_type),
          'event_status', r.event_status,
          'previous_qty', r.previous_qty,
          'new_qty', r.new_qty,
          'previous_expiry_date', r.previous_expiry_date,
          'new_expiry_date', r.new_expiry_date,
          'change_reason', r.change_reason,
          'client_executed_at', r.client_executed_at,
          'server_recorded_at', r.server_recorded_at,
          'operational_date', r.operational_date,
          'source_channel', r.source_channel,
          'operation_id', r.operation_id,
          'reference_event_id', r.reference_event_id,
          'metadata', r.metadata
        )
        order by r.rn asc
      )
      from page_rows r
    ), '[]'::jsonb),
    exists (select 1 from numbered where rn > v_limit),
    (
      select jsonb_build_object(
        'recorded_at', r.server_recorded_at,
        'id', r.id
      )
      from page_rows r
      order by r.rn desc
      limit 1
    )
  into v_items, v_has_more, v_next_cursor;

  return jsonb_build_object(
    'items', v_items,
    'limit', v_limit,
    'has_more', v_has_more,
    'next_cursor', case when v_has_more then v_next_cursor else null end,
    'reference_operational_date', v_today
  );
end;
$$;
revoke all on function public.get_activity_history_page(integer, timestamptz, uuid, text, uuid, uuid, text, text, text, uuid, boolean) from public, anon;
grant execute on function public.get_activity_history_page(integer, timestamptz, uuid, text, uuid, uuid, text, text, text, uuid, boolean) to authenticated;

-- Helpers agregados estritamente escopados (sem vazar linhas individuais de outros colaboradores)
create or replace function private.count_user_checklist_participations(
  p_target_user_id uuid,
  p_location_id uuid,
  p_month_start date
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select count(distinct chk.operational_date)::integer
    from public.activity_events chk
    where chk.event_type = 'CHECKLIST_COMPLETED'
      and chk.event_status = 'active'
      and chk.operational_date >= p_month_start
      and (p_location_id is null or chk.retail_location_id = p_location_id)
      and (select private.user_belongs_to_organization(chk.organization_id))
      and (
        p_target_user_id = (select auth.uid())
        or (select private.is_platform_admin())
        or (
          chk.retail_location_id is not null
          and (
            (select private.is_store_manager_for_location(chk.retail_location_id))
            or (select private.is_controller_for_location(chk.retail_location_id))
          )
        )
      )
      and (
        chk.actor_user_id = p_target_user_id
        or exists (
          select 1
          from public.activity_events uv
          where uv.actor_user_id = p_target_user_id
            and uv.organization_id = chk.organization_id
            and uv.retail_location_id = chk.retail_location_id
            and uv.operational_date = chk.operational_date
            and uv.event_type = 'VERIFICATION_COMPLETED'
            and uv.event_status = 'active'
        )
      )
  ), 0);
$$;
revoke all on function private.count_user_checklist_participations(uuid, uuid, date) from public, anon;
grant execute on function private.count_user_checklist_participations(uuid, uuid, date) to authenticated;

create or replace function private.count_store_collective_verified_lots(
  p_location_id uuid,
  p_op_date date
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_location_id is null or not (select private.can_view_location(p_location_id)) then 0
    else coalesce((
      select count(distinct ae.lot_id)::integer
      from public.activity_events ae
      where ae.retail_location_id = p_location_id
        and ae.operational_date = p_op_date
        and ae.event_type = 'VERIFICATION_COMPLETED'
        and ae.event_status = 'active'
        and ae.lot_id is not null
        and (select private.user_belongs_to_organization(ae.organization_id))
    ), 0)
  end;
$$;
revoke all on function private.count_store_collective_verified_lots(uuid, date) from public, anon;
grant execute on function private.count_store_collective_verified_lots(uuid, date) to authenticated;

-- 12.2 Indicadores individuais reais (diferenciando atividades realizadas de resultados validados)
create or replace function public.get_individual_activity_indicators(
  p_location_id uuid default null,
  p_target_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_target uuid := coalesce(p_target_user_id, auth.uid());
  v_today date := private.compute_operational_date(p_location_id, now());
  v_week_start date := v_today - 6;
  v_month_start date := date_trunc('month', v_today::timestamp)::date;
  v_metrics jsonb;
  v_checklist_participations integer := 0;
  v_collective_today integer := 0;
begin
  if v_actor is null then
    raise exception 'Autenticação obrigatória.' using errcode = '42501';
  end if;

  v_checklist_participations := private.count_user_checklist_participations(v_target, p_location_id, v_month_start);
  if p_location_id is not null then
    v_collective_today := private.count_store_collective_verified_lots(p_location_id, v_today);
  end if;

  with scoped as (
    select ae.*
    from public.activity_events ae
    where ae.actor_user_id = v_target
      and (p_location_id is null or ae.retail_location_id = p_location_id)
      and ae.operational_date >= least(v_week_start, v_month_start)
  )
  select jsonb_build_object(
    'reference_operational_date', v_today,
    'target_user_id', v_target,
    'retail_location_id', p_location_id,
    -- Conferências válidas (ativas, não revertidas)
    'valid_verifications_today', count(*) filter (
      where event_type = 'VERIFICATION_COMPLETED' and event_status = 'active' and operational_date = v_today
    ),
    'valid_verifications_week', count(*) filter (
      where event_type = 'VERIFICATION_COMPLETED' and event_status = 'active' and operational_date >= v_week_start
    ),
    'valid_verifications_month', count(*) filter (
      where event_type = 'VERIFICATION_COMPLETED' and event_status = 'active' and operational_date >= v_month_start
    ),
    -- Lotes distintos conferidos pelo colaborador (não infla se conferiu e re-conferiu o mesmo lote)
    'distinct_lots_verified_today', count(distinct lot_id) filter (
      where event_type = 'VERIFICATION_COMPLETED' and event_status = 'active' and operational_date = v_today and lot_id is not null
    ),
    'distinct_lots_verified_month', count(distinct lot_id) filter (
      where event_type = 'VERIFICATION_COMPLETED' and event_status = 'active' and operational_date >= v_month_start and lot_id is not null
    ),
    -- Total bruto de ações de conferência (inclui revertidas) vs revertidas
    'total_verification_actions_month', count(*) filter (
      where event_type = 'VERIFICATION_COMPLETED' and operational_date >= v_month_start
    ),
    'reversed_verifications_month', count(*) filter (
      where event_type = 'VERIFICATION_REVERSED' and operational_date >= v_month_start
    ),
    -- Outras atividades operacionais registradas
    'products_created_month', count(*) filter (
      where event_type = 'PRODUCT_CREATED' and operational_date >= v_month_start
    ),
    'quantity_updates_month', count(*) filter (
      where event_type = 'QUANTITY_UPDATED' and operational_date >= v_month_start
    ),
    'lots_completed_month', count(*) filter (
      where event_type = 'LOT_COMPLETED' and event_status = 'active' and operational_date >= v_month_start
    ),
    'lots_reopened_month', count(*) filter (
      where event_type = 'LOT_REOPENED' and operational_date >= v_month_start
    ),
    'checklist_participations_month', v_checklist_participations,
    'checklists_closed_by_user_month', count(*) filter (
      where event_type = 'CHECKLIST_COMPLETED' and event_status = 'active' and operational_date >= v_month_start
    ),
    'total_events_month', count(*) filter (
      where operational_date >= v_month_start
    ),
    -- Clareza semântica: resultados validados por auditoria e XP ainda não estão ativos na Etapa 2.2
    'audited_quality_score', null,
    'xp_engine_active', false,
    'store_collective_verified_lots_today', v_collective_today
  )
  into v_metrics
  from scoped;

  return coalesce(v_metrics, '{}'::jsonb);
end;
$$;
revoke all on function public.get_individual_activity_indicators(uuid, uuid) from public, anon;
grant execute on function public.get_individual_activity_indicators(uuid, uuid) to authenticated;

commit;
