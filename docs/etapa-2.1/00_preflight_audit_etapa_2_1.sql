-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.1
-- PRÉ-AUDITORIA SOMENTE LEITURA ANTES DE APLICAR MIGRAÇÕES DE PERMISSÃO
-- ============================================================================
-- Finalidade:
--   1. Mapear todos os vínculos atuais de usuários, organizações, lojas e papéis.
--   2. Identificar usuários sem organização definida.
--   3. Identificar usuários sem loja vinculada.
--   4. Avaliar impacto sobre administradores, Controladoria, promotores e visualizadores.
--   5. Fornecer base objetiva para preservar acessos legítimos antes de ativar
--      `enforce_strict_org_membership = true` em homologação/produção.
--
-- ATENÇÃO: Script 100% SOMENTE LEITURA (SELECT). Não altera nenhum dado.
-- ============================================================================

-- 1. Inventário consolidado de usuários e seus vínculos atuais
with user_roles as (
  select
    u.id as user_id,
    u.email,
    coalesce(u.raw_app_meta_data->>'access_role', 'editor') as access_role,
    (u.banned_until is not null and u.banned_until > now()) as is_banned,
    coalesce(up.full_name, '') as full_name,
    coalesce(up.active, true) as profile_active,
    exists (
      select 1 from public.promoter_profiles pp
      where pp.user_id = u.id and pp.active = true
    ) as is_promoter,
    (
      select count(*) from public.organization_memberships om
      where om.user_id = u.id and om.active = true
    ) as active_org_count,
    (
      select count(*) from public.promoter_location_assignments pla
      where pla.promoter_user_id = u.id and pla.active = true
    ) as promoter_location_count,
    (
      select count(*) from public.audit_user_location_assignments aula
      where aula.user_id = u.id and aula.active = true
    ) as audit_location_count
  from auth.users u
  left join public.user_profiles up on up.user_id = u.id
)
select
  user_id,
  email,
  full_name,
  access_role,
  profile_active,
  is_banned,
  is_promoter,
  active_org_count,
  promoter_location_count,
  audit_location_count,
  case
    when access_role = 'platform_admin' then 'ADMIN_GLOBAL_PRESERVADO'
    when is_promoter and promoter_location_count > 0 then 'PROMOTOR_COM_LOJA_OK'
    when is_promoter and promoter_location_count = 0 then 'ALERTA_PROMOTOR_SEM_LOJA'
    when active_org_count = 0 then 'ALERTA_SEM_ORGANIZACAO'
    when audit_location_count > 0 then 'CONTROLADORIA_COM_LOJA_OK'
    else 'COLABORADOR_SEM_VINCULO_EXPLICITO_DE_LOJA'
  end as diagnostico_etapa_2_1
from user_roles
order by diagnostico_etapa_2_1, email;

-- 2. Resumo quantitativo de usuários sem organização definida (excluindo platform_admin)
select
  count(*) as usuarios_sem_organizacao,
  count(*) filter (where exists (
    select 1 from public.promoter_profiles pp where pp.user_id = u.id and pp.active = true
  )) as promotores_sem_organizacao,
  count(*) filter (where coalesce(u.raw_app_meta_data->>'access_role', 'editor') = 'viewer') as visualizadores_sem_organizacao
from auth.users u
where coalesce(u.raw_app_meta_data->>'access_role', 'editor') <> 'platform_admin'
  and not exists (
    select 1 from public.organization_memberships om
    where om.user_id = u.id and om.active = true
  );

-- 3. Lojas ativas e conferência de vínculo com organização varejista
select
  l.id as retail_location_id,
  l.code,
  l.name as location_name,
  l.retailer_organization_id,
  o.name as organization_name,
  l.active,
  case when l.retailer_organization_id is null then 'ALERTA_LOJA_SEM_ORG' else 'OK' end as status_org
from public.retail_locations l
left join public.organizations o on o.id = l.retailer_organization_id
order by status_org desc, o.name, l.name;

-- 4. Produtos de validade sem retail_location_id (impacto no backfill de organization_id)
select
  count(*) as total_validity_products,
  count(*) filter (where retail_location_id is null) as sem_retail_location_id,
  count(*) filter (where retail_location_id is not null) as com_retail_location_id
from public.validity_products;

-- 5. Organizações cadastradas (base para conferência antes de ativar isolamento estrito)
select
  id,
  name,
  organization_type,
  active,
  (select count(*) from public.retail_locations rl where rl.retailer_organization_id = o.id and rl.active) as lojas_ativas,
  (select count(*) from public.organization_memberships om where om.organization_id = o.id and om.active) as membros_ativos
from public.organizations o
order by active desc, name;
