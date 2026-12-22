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
