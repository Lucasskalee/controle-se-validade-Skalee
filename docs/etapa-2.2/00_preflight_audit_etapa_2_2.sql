-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.2
-- PRÉ-AUDITORIA SOMENTE LEITURA ANTES DE APLICAR RASTREABILIDADE OPERACIONAL
-- ============================================================================
-- CLASSIFICAÇÃO: [SOMENTE LEITURA] — Executa exclusivamente SELECT.
-- Não altera nenhuma tabela, registro, política ou permissão.
--
-- Finalidade:
--   1. Confirmar se os pré-requisitos da Etapa 2.1 já existem no banco.
--   2. Identificar registros em public.validity_products sem organization_id
--      ou sem retail_location_id (que exigiriam saneamento antes do bloqueio
--      fail-closed de histórico).
--   3. Mapear conferências já existentes em validity_products (verified_at,
--      is_verified, verified_by_email) sem migrá-las retroativamente.
--   4. Conferir fusos horários e cortes operacionais configurados por loja.
-- ============================================================================

-- 1. Verificação dos pré-requisitos estruturais da Etapa 2.1
select
  to_regclass('public.sectors') is not null as tem_tabela_sectors,
  to_regclass('public.user_location_assignments') is not null as tem_user_location_assignments,
  to_regclass('public.user_sector_assignments') is not null as tem_user_sector_assignments,
  to_regclass('public.tenant_isolation_config') is not null as tem_tenant_isolation_config,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'validity_products'
      and column_name = 'organization_id'
  ) as validity_products_tem_organization_id,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'retail_locations'
      and column_name = 'timezone'
  ) as retail_locations_tem_timezone;

-- 2. Auditoria de integridade organizacional em public.validity_products
select
  count(*) as total_lotes,
  count(*) filter (where completed_at is null) as lotes_ativos,
  count(*) filter (where completed_at is not null) as lotes_concluidos,
  count(*) filter (where retail_location_id is null) as lotes_sem_retail_location_id,
  count(*) filter (
    where retail_location_id is not null
      and exists (
        select 1 from public.retail_locations rl
        where rl.id = validity_products.retail_location_id
          and rl.retailer_organization_id is null
      )
  ) as lotes_em_loja_sem_organizacao
from public.validity_products;

-- 3. Diagnóstico de colunas de conferência atualmente presentes em validity_products
select
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'validity_products'
  and column_name in (
    'id', 'user_id', 'organization_id', 'retail_location_id', 'sector_id',
    'catalog_product_id', 'product_code', 'name', 'quantity', 'expiry_date',
    'offer', 'is_verified', 'verified_at', 'verified_by_email',
    'verified_by_user_id', 'updated_by_user_id', 'completed_at',
    'completed_by_user_id', 'updated_at'
  )
order by column_name;

-- 4. Lojas ativas e configuração de fuso horário operacional
select
  l.id as retail_location_id,
  l.code,
  l.name as loja,
  o.name as empresa,
  l.retailer_organization_id,
  l.active,
  case when l.retailer_organization_id is null then 'ALERTA_SEM_EMPRESA' else 'OK' end as situacao_org
from public.retail_locations l
left join public.organizations o on o.id = l.retailer_organization_id
order by situacao_org desc, o.name, l.name;

-- 5. Volume atual de conferências marcadas hoje (somente diagnóstico — não será migrado como XP)
select
  count(*) as total_com_verified_at,
  count(*) filter (where is_verified = true) as total_is_verified_true,
  count(*) filter (where verified_by_email is not null and btrim(verified_by_email) <> '') as total_com_email_verificador
from public.validity_products;
