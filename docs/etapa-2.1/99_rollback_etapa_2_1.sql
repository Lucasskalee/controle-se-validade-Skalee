-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.1
-- PLANO DE ROLLBACK COMPLETO E REVERSÍVEL (AMBIENTE DEV / HOMOLOGAÇÃO)
-- ============================================================================
-- Restaura integralmente as políticas e funções anteriores à Etapa 2.1 sem
-- apagar nem modificar nenhum registro operacional em `validity_products`,
-- `validity_audits`, `sg_stock_current`, `retail_locations` ou `user_profiles`.
-- ============================================================================

begin;

-- 1. Restaura políticas anteriores em public.validity_products
drop policy if exists "validity_products_read_by_access_scope" on public.validity_products;
create policy "validity_products_read_by_access_scope"
on public.validity_products
for select
to authenticated
using (
  private.can_access_validity_product_fast(id, supplier_code, brand_id)
);

drop policy if exists "validity_products_update_by_access_scope" on public.validity_products;
create policy "validity_products_update_by_access_scope"
on public.validity_products
for update
to authenticated
using (
  private.can_access_validity_product_fast(id, supplier_code, brand_id)
)
with check (
  private.can_access_validity_product_fast(id, supplier_code, brand_id)
);

drop policy if exists "validity_products_insert_own_by_access_scope" on public.validity_products;
create policy "validity_products_insert_own_by_access_scope"
on public.validity_products
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and private.can_access_validity_product_by_catalog_supplier(
    supplier_code,
    brand_id,
    barcode,
    product_code
  )
);

-- 2. Restaura versão anterior de private.can_view_location (migration 20260817014612)
create or replace function private.can_view_location(target_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      (select private.is_platform_admin())
      or not exists (
        select 1
        from public.promoter_profiles profile
        where profile.user_id = (select auth.uid())
          and profile.active = true
      )
      or exists (
        select 1
        from public.retail_locations location
        join public.organization_memberships membership
          on membership.organization_id = location.retailer_organization_id
         and membership.user_id = (select auth.uid())
         and membership.active = true
        where location.id = target_location_id
      )
      or exists (
        select 1
        from public.promoter_location_assignments assignment
        where assignment.promoter_user_id = (select auth.uid())
          and assignment.location_id = target_location_id
          and assignment.active = true
      )
    );
$$;

-- 3. Remove triggers e RPCs públicas da Etapa 2.1
drop trigger if exists validity_products_sync_organization_id on public.validity_products;
drop function if exists private.sync_validity_product_organization_id();
drop function if exists private.can_access_validity_product_scoped(uuid, uuid, text, uuid);
drop function if exists private.is_viewer_account();
drop function if exists public.set_strict_org_isolation(boolean);

drop function if exists public.get_conquistas_identity_context(uuid);
drop function if exists public.update_own_avatar_url(text);
drop function if exists public.update_retail_location_timezone(uuid, text, time);
drop function if exists public.upsert_user_absence(uuid, uuid, text, date, date, text, text);
drop function if exists public.upsert_user_work_schedule(uuid, uuid, text, smallint[], time, time, date, text);
drop function if exists public.set_user_sector_assignment(uuid, uuid, uuid, boolean, boolean);
drop function if exists public.set_user_location_assignment(uuid, uuid, text, boolean, boolean);
drop function if exists public.upsert_sector(uuid, text, text, uuid, boolean);

-- 4. Remove tabelas criadas na Etapa 2.1 (ordem reversa de FKs, removendo políticas dependentes)
drop table if exists public.tenant_isolation_config;
drop table if exists public.conquistas_commemorative_catalog;
drop table if exists public.quality_index_config_versions;
drop table if exists public.xp_curve_levels;
drop table if exists public.xp_curve_versions;
drop table if exists public.user_absences;
drop table if exists public.user_work_schedules;
drop table if exists public.user_sector_assignments;
drop table if exists public.user_location_assignments;
drop table if exists public.sectors;

-- 5. Remove funções auxiliares privadas após remoção das políticas dependentes
drop function if exists private.user_belongs_to_organization(uuid);
drop function if exists private.can_manage_location_org(uuid);
drop function if exists private.is_controller_for_location(uuid);
drop function if exists private.is_store_manager_for_location(uuid);

-- 6. Remove colunas aditivas (preservando todas as colunas e linhas pré-existentes)
drop index if exists public.validity_products_org_loc_idx;
alter table public.validity_products drop column if exists organization_id;

alter table public.user_profiles
  drop constraint if exists user_profiles_avatar_url_safe_chk,
  drop column if exists operational_title,
  drop column if exists default_organization_id,
  drop column if exists avatar_url;

alter table public.retail_locations
  drop constraint if exists retail_locations_timezone_nonempty_chk,
  drop column if exists workday_cutoff_time,
  drop column if exists timezone;

commit;
