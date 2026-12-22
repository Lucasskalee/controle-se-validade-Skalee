-- ============================================================================
-- SKALEE — AUDITORIA DE CONSUMO DO SUPABASE FREE (100% SOMENTE LEITURA)
-- ============================================================================
-- CLASSIFICAÇÃO: [SOMENTE LEITURA — NÃO MODIFICA O BANCO DE DADOS]
-- Nenhum comando INSERT, UPDATE, DELETE, DROP, TRUNCATE, ALTER ou VACUUM.
-- Execute integralmente no Supabase SQL Editor para auditar o consumo real.
-- ============================================================================

-- 1. TAMANHO TOTAL DO BANCO E PERCENTUAL DO LIMITE FREE (500 MB)
select
  current_database() as database_name,
  pg_size_pretty(pg_database_size(current_database())) as banco_total,
  round(pg_database_size(current_database())::numeric / (1024 * 1024), 2) as banco_mb,
  round((pg_database_size(current_database())::numeric / (500 * 1024 * 1024)) * 100, 1) as pct_limite_free_500mb;

-- 2. TOP 30 MAIORES TABELAS (PUBLIC, PRIVATE, STORAGE E AUTH) — DADOS, TOAST, ÍNDICES E DEAD TUPLES
select
  n.nspname as schema_name,
  c.relname as table_name,
  coalesce(s.n_live_tup, 0) as linhas_vivas_est,
  coalesce(s.n_dead_tup, 0) as dead_tuples,
  round(pg_relation_size(c.oid)::numeric / (1024 * 1024), 2) as tabela_mb,
  round(coalesce(pg_total_relation_size(c.reltoastrelid), 0)::numeric / (1024 * 1024), 2) as toast_mb,
  round(pg_indexes_size(c.oid)::numeric / (1024 * 1024), 2) as indices_mb,
  round(pg_total_relation_size(c.oid)::numeric / (1024 * 1024), 2) as total_mb,
  s.last_vacuum,
  s.last_autovacuum
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_stat_user_tables s on s.relid = c.oid
where c.relkind = 'r'
  and n.nspname in ('public', 'private', 'storage', 'auth')
order by pg_total_relation_size(c.oid) desc
limit 30;

-- 3. ADMIN_AUDIT_LOG — CONSUMO POR TABELA AUDITADA (LINHAS, OLD_DATA, NEW_DATA E % DO TOTAL)
select
  table_name,
  count(*) as total_registros,
  round((count(*)::numeric / nullif(sum(count(*)) over (), 0)) * 100, 1) as pct_registros,
  round(avg(coalesce(pg_column_size(old_data), 0)))::int as avg_old_bytes,
  round(avg(coalesce(pg_column_size(new_data), 0)))::int as avg_new_bytes,
  max(coalesce(pg_column_size(old_data), 0) + coalesce(pg_column_size(new_data), 0)) as max_payload_bytes,
  round(sum(coalesce(pg_column_size(old_data), 0))::numeric / (1024 * 1024), 2) as total_old_data_mb,
  round(sum(coalesce(pg_column_size(new_data), 0))::numeric / (1024 * 1024), 2) as total_new_data_mb,
  round(sum(coalesce(pg_column_size(old_data), 0) + coalesce(pg_column_size(new_data), 0))::numeric / (1024 * 1024), 2) as total_payloads_mb
from public.admin_audit_log
group by table_name
order by total_payloads_mb desc;

-- 4. ADMIN_AUDIT_LOG — CONSUMO POR TABELA E TIPO DE OPERAÇÃO (INSERT / UPDATE / DELETE)
select
  table_name,
  action as tipo_operacao,
  count(*) as total_registros,
  round(avg(coalesce(pg_column_size(old_data), 0)))::int as avg_old_bytes,
  round(avg(coalesce(pg_column_size(new_data), 0)))::int as avg_new_bytes,
  round(sum(coalesce(pg_column_size(old_data), 0) + coalesce(pg_column_size(new_data), 0))::numeric / (1024 * 1024), 2) as payloads_mb
from public.admin_audit_log
group by table_name, action
order by payloads_mb desc;

-- 5. ADMIN_AUDIT_LOG — REGISTROS POR PERÍODO (MÊS)
select
  date_trunc('month', created_at)::date as mes,
  table_name,
  count(*) as registros,
  round(sum(coalesce(pg_column_size(old_data), 0) + coalesce(pg_column_size(new_data), 0))::numeric / (1024 * 1024), 2) as payloads_mb
from public.admin_audit_log
group by 1, 2
order by 1 desc, 4 desc
limit 48;

-- 6. ADMIN_AUDIT_LOG — DETECÇÃO DE PICOS DE IMPORTAÇÃO EM MASSA (> 50 EVENTOS NO MESMO MINUTO)
select
  date_trunc('minute', created_at) as minuto,
  table_name,
  action,
  count(*) as eventos_no_minuto,
  round(sum(coalesce(pg_column_size(old_data), 0) + coalesce(pg_column_size(new_data), 0))::numeric / (1024 * 1024), 2) as mb_no_minuto
from public.admin_audit_log
group by 1, 2, 3
having count(*) > 50
order by eventos_no_minuto desc
limit 30;

-- 7. ADMIN_AUDIT_LOG — ÍNDICES ESPECÍFICOS E TAMANHO FÍSICO
select
  i.relname as indice,
  coalesce(s.idx_scan, 0) as leituras,
  round(pg_relation_size(i.oid)::numeric / (1024 * 1024), 2) as tamanho_mb,
  pg_get_indexdef(i.oid) as definicao
from pg_index ix
join pg_class t on t.oid = ix.indrelid
join pg_class i on i.oid = ix.indexrelid
join pg_namespace n on n.oid = t.relnamespace
left join pg_stat_user_indexes s on s.indexrelid = i.oid
where n.nspname = 'public'
  and t.relname = 'admin_audit_log'
order by pg_relation_size(i.oid) desc;

-- 8. TRIGGERS RESPONSÁVEIS PELO CRESCIMENTO (TODAS AS TRIGGERS EM PUBLIC.*)
select
  event_object_table as tabela,
  trigger_name,
  action_timing,
  string_agg(event_manipulation, ', ' order by event_manipulation) as eventos,
  action_statement
from information_schema.triggers
where trigger_schema = 'public'
group by 1, 2, 3, 5
order by 1, 2;

-- 9. DADOS POTENCIALMENTE REDUNDANTES — VALIDITY_PRODUCTS (BASE64 LEGADO VS PHOTO_PATH)
select
  count(*) as total_lotes,
  count(*) filter (where completed_at is null) as lotes_ativos,
  count(*) filter (where photo like 'data:image%') as com_photo_base64,
  count(*) filter (where photo_path is not null and btrim(photo_path) <> '') as com_photo_storage_path,
  count(*) filter (where photo like 'data:image%' and photo_path is not null and btrim(photo_path) <> '') as redundantes_base64_e_storage,
  round(coalesce(sum(pg_column_size(photo)), 0)::numeric / (1024 * 1024), 2) as coluna_photo_mb,
  round(pg_total_relation_size('public.validity_products')::numeric / (1024 * 1024), 2) as tabela_total_mb
from public.validity_products;

-- 10. BACKUP ANTIGO DE FOTOS BASE64 (SCHEMA PRIVATE) E VALIDAÇÃO CONTRA STORAGE.OBJECTS
select
  count(*) as total_registros_backup,
  count(o.id) as confirmados_no_storage,
  count(*) - count(o.id) as ausentes_no_storage,
  round(pg_total_relation_size('private.validity_photo_base64_backup_20260817')::numeric / (1024 * 1024), 2) as backup_total_mb
from private.validity_photo_base64_backup_20260817 b
left join storage.objects o
  on o.bucket_id = 'validity-photos'
 and o.name = b.photo_path;

-- 11. CATALOG_PRODUCTS — SOURCE_PAYLOAD E ÍNDICES (INCLUINDO GIN SG_BARCODES)
select
  count(*) as total_catalogo,
  count(*) filter (where source_payload is not null) as com_source_payload,
  round(coalesce(sum(pg_column_size(source_payload)), 0)::numeric / (1024 * 1024), 2) as source_payload_mb,
  round(pg_relation_size('public.catalog_products')::numeric / (1024 * 1024), 2) as heap_mb,
  round(pg_indexes_size('public.catalog_products')::numeric / (1024 * 1024), 2) as indices_mb
from public.catalog_products;

-- 12. PRODUCT_STOCK_SNAPSHOTS (LEGADO) VS SG_STOCK_CURRENT
select
  'product_stock_snapshots' as tabela,
  count(*) as linhas,
  min(snapshot_date) as primeira_data,
  max(snapshot_date) as ultima_data,
  round(pg_total_relation_size('public.product_stock_snapshots')::numeric / (1024 * 1024), 2) as total_mb
from public.product_stock_snapshots;

-- 13. ÍNDICES MAIORES OU SEM USO (IDX_SCAN = 0) EM PUBLIC.*
select
  s.relname as tabela,
  s.indexrelname as indice,
  s.idx_scan as leituras,
  s.idx_tup_read as tuplas_lidas,
  round(pg_relation_size(s.indexrelid)::numeric / (1024 * 1024), 2) as tamanho_mb,
  pg_get_indexdef(s.indexrelid) as definicao
from pg_stat_user_indexes s
where s.schemaname = 'public'
order by pg_relation_size(s.indexrelid) desc
limit 40;

-- 14. PUBLICAÇÕES REALTIME ATIVAS E USO DE STORAGE BUCKETS
select
  pubname,
  schemaname,
  tablename
from pg_publication_tables
order by pubname, schemaname, tablename;

select
  bucket_id,
  count(*) as total_objetos,
  round(coalesce(sum((metadata->>'size')::bigint), 0)::numeric / (1024 * 1024), 2) as total_mb
from storage.objects
group by bucket_id
order by total_mb desc;
