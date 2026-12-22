-- ============================================================================
-- SKALEE CONQUISTAS — ETAPAS 2.1 E 2.2
-- CONSULTAS DE VALIDAÇÃO PÓS-INSTALAÇÃO (SOMENTE LEITURA)
-- ============================================================================
-- CLASSIFICAÇÃO: [SOMENTE LEITURA] — Executa exclusivamente SELECT.
-- Execute após aplicar as migrações das Etapas 2.1 e 2.2 em homologação.
-- ============================================================================

-- 1. Confirmação de existência de todas as tabelas das Etapas 2.1 e 2.2
select
  table_name,
  case when to_regclass('public.' || table_name) is not null then 'OK' else 'AUSENTE' end as status
from (
  values
    ('sectors'),
    ('user_location_assignments'),
    ('user_sector_assignments'),
    ('user_work_schedules'),
    ('user_absences'),
    ('xp_curve_versions'),
    ('xp_curve_levels'),
    ('quality_index_config_versions'),
    ('conquistas_commemorative_catalog'),
    ('tenant_isolation_config'),
    ('activity_event_types'),
    ('activity_events'),
    ('activity_operation_receipts')
) as expected(table_name)
order by table_name;

-- 2. Confirmação de RLS habilitada e ausência de permissão direta de escrita em activity_events
select
  c.relname as tabela,
  c.relrowsecurity as rls_habilitada,
  has_table_privilege('authenticated', c.oid, 'SELECT') as auth_pode_select,
  has_table_privilege('authenticated', c.oid, 'INSERT') as auth_pode_insert_direto,
  has_table_privilege('authenticated', c.oid, 'UPDATE') as auth_pode_update_direto,
  has_table_privilege('authenticated', c.oid, 'DELETE') as auth_pode_delete_direto
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'sectors', 'user_location_assignments', 'user_sector_assignments',
    'user_work_schedules', 'user_absences', 'tenant_isolation_config',
    'activity_event_types', 'activity_events', 'activity_operation_receipts'
  )
order by c.relname;

-- 3. Confirmação de índices obrigatórios em public.activity_events
select
  indexname,
  indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'activity_events'
order by indexname;

-- 4. Confirmação de triggers instalados em validity_products e activity_events
select
  event_object_table as tabela,
  trigger_name,
  action_timing,
  string_agg(event_manipulation, ', ' order by event_manipulation) as eventos
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('validity_products', 'activity_events')
group by event_object_table, trigger_name, action_timing
order by event_object_table, trigger_name;

-- 5. Confirmação dos 12 tipos de eventos operacionais iniciais cadastrados
select
  event_type,
  category,
  label_pt,
  active,
  implemented_stage
from public.activity_event_types
order by category, event_type;

-- 6. Confirmação da curva de XP versionada (motor de XP DESATIVADO) e conquista comemorativa inativa
select
  v.version_code,
  v.active,
  v.xp_engine_enabled,
  count(l.level) as total_niveis_configurados,
  count(distinct l.rank_id) as total_patentes
from public.xp_curve_versions v
left join public.xp_curve_levels l on l.version_code = v.version_code
group by v.version_code, v.active, v.xp_engine_enabled;

select
  id,
  name,
  xp_reward,
  active
from public.conquistas_commemorative_catalog;

-- 7. Confirmação de ausência de FK ON DELETE CASCADE apontando para activity_events
select
  conname as constraint_name,
  pg_get_constraintdef(oid) as definicao
from pg_constraint
where conrelid = 'public.activity_events'::regclass
  and contype = 'f'
order by conname;

-- 8. Confirmação das políticas RLS aplicadas em activity_events e validity_products
select
  tablename,
  policyname,
  cmd,
  roles
from pg_policies
where schemaname = 'public'
  and tablename in ('activity_events', 'activity_operation_receipts', 'validity_products')
order by tablename, policyname;

-- 9. Diagnóstico atual de espaço físico ocupado por public.activity_events e seus índices
select
  count(*) as total_eventos_coletados,
  pg_size_pretty(pg_relation_size('public.activity_events')) as tamanho_tabela,
  pg_size_pretty(pg_indexes_size('public.activity_events')) as tamanho_indices,
  pg_size_pretty(pg_total_relation_size('public.activity_events')) as tamanho_total
from public.activity_events;
