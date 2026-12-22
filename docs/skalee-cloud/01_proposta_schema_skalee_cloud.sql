-- ============================================================================
-- SKALEE CLOUD 1.0 — ESPECIFICAÇÃO SQL PROPOSTA (REVISÃO · NÃO EXECUTAR EM PRODUÇÃO)
-- ============================================================================
-- CLASSIFICAÇÃO: [PROPOSTA ARQUITETURAL — NÃO APLICADA EM PRODUÇÃO]
-- FINALIDADE:
--   Documentar o modelo relacional proposto para controle de manifestos de
--   arquivamento no Google Drive, políticas de retenção configuráveis,
--   indicadores consolidados permanentes por usuário e auditoria de acessos.
--
-- RESTRIÇÕES DA ETAPA 2.2B:
--   - NÃO executar este arquivo no Supabase de produção.
--   - Nenhuma credencial OAuth (Client Secret, Refresh Token) ou chave de
--     criptografia (KEK/DEK) é armazenada em colunas públicas; segredos
--     permanecem exclusivamente no Supabase Vault / Edge Function Secrets.
--   - A rotina de limpeza definitiva permanece DESATIVADA por padrão.
-- ============================================================================

-- 1. Política configurável de retenção por empresa (ou padrão global)
create table if not exists public.cloud_retention_policies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete restrict,
  system_code text not null default 'controle_validade'
    check (system_code in ('controle_validade', 'skalee_cartaz', 'skalee_tv', 'fechamentos', 'almoxarifado')),
  archive_type text not null default 'activity_events'
    check (archive_type in ('activity_events', 'admin_audit_log', 'audits', 'reports', 'photos', 'movements')),
  retention_days integer not null default 30
    check (retention_days between 7 and 3650),
  preserve_open_audits boolean not null default true,
  preserve_pending_validations boolean not null default true,
  auto_archive_enabled boolean not null default false,
  -- TRAVA DE SEGURANÇA: limpeza definitiva desativada por padrão e separada do arquivamento
  auto_cleanup_enabled boolean not null default false,
  min_days_after_restore_test_before_cleanup integer not null default 7
    check (min_days_after_restore_test_before_cleanup >= 1),
  updated_by_user_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, system_code, archive_type)
);

-- 2. Metadados não sensíveis da conexão de armazenamento (segredos ficam no Vault/Secrets)
create table if not exists public.cloud_storage_connections (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'google_drive_v3'
    check (provider in ('google_drive_v3', 's3_compatible', 'gcs_archive')),
  account_label text not null,
  owner_email_masked text not null,
  oauth_scope text not null default 'https://www.googleapis.com/auth/drive.file',
  root_folder_id text,
  root_folder_name text not null default 'Skalee Cloud',
  secret_ref_name text not null, -- Apenas referência lógica no Supabase Vault/Secrets (nunca o token!)
  status text not null default 'disconnected'
    check (status in ('disconnected', 'connected', 'token_expired', 'revoked', 'error')),
  quota_total_bytes bigint,
  quota_used_bytes bigint,
  skalee_used_bytes bigint not null default 0,
  last_verified_at timestamptz,
  last_error text,
  updated_by_user_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Tabela principal de controle de arquivos históricos (Seção 7)
create table if not exists public.archive_manifest (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid references public.cloud_storage_connections(id) on delete restrict,
  system_code text not null default 'controle_validade'
    check (system_code in ('controle_validade', 'skalee_cartaz', 'skalee_tv', 'fechamentos', 'almoxarifado')),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  retail_location_id uuid references public.retail_locations(id) on delete restrict,
  archive_type text not null
    check (archive_type in ('activity_events', 'admin_audit_log', 'audits', 'reports', 'photos', 'movements')),
  period_start date not null,
  period_end date not null,
  google_drive_file_id text,
  folder_path text not null,
  file_name text not null,
  original_size_bytes bigint not null default 0 check (original_size_bytes >= 0),
  compressed_size_bytes bigint not null default 0 check (compressed_size_bytes >= 0),
  encrypted_size_bytes bigint not null default 0 check (encrypted_size_bytes >= 0),
  records_count integer not null default 0 check (records_count >= 0),
  checksum_sha256 text not null,
  jsonl_sha256 text,
  gzip_sha256 text,
  encryption_algorithm text not null default 'AES-256-GCM',
  encryption_key_id text not null,
  schema_version text not null default '1.0.0',
  archive_status text not null default 'pending'
    check (archive_status in ('pending', 'processing', 'uploaded', 'verified', 'restore_validated', 'archived', 'failed')),
  cleanup_eligible boolean not null default false,
  cleanup_executed_at timestamptz,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  restore_tested_at timestamptz,
  last_error text,
  constraint archive_manifest_period_valid check (period_end >= period_start),
  constraint archive_manifest_cleanup_requires_restore check (
    cleanup_eligible = false or (verified_at is not null and restore_tested_at is not null)
  ),
  -- Idempotência estrutural por sistema/empresa/loja/tipo/período/versão
  constraint archive_manifest_idempotent_uidx unique (
    system_code, organization_id, retail_location_id, archive_type, period_start, period_end, schema_version
  )
);

-- Índices enxutos e medidos para consulta por manifesto e rotina de arquivamento
create index if not exists archive_manifest_org_loc_period_idx
  on public.archive_manifest (organization_id, retail_location_id, archive_type, period_start desc, period_end desc);

create index if not exists archive_manifest_status_idx
  on public.archive_manifest (archive_status, created_at desc)
  where archive_status in ('pending', 'processing', 'uploaded', 'verified', 'failed');

-- 4. Indicadores consolidados permanentes por usuário (Seção 8)
--    Preserva histórico operacional, jornadas e auditoria mesmo após arquivamento dos eventos brutos.
create table if not exists public.user_activity_daily_summary (
  organization_id uuid not null references public.organizations(id) on delete restrict,
  retail_location_id uuid not null references public.retail_locations(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  operational_date date not null,
  total_events integer not null default 0,
  verifications_completed integer not null default 0,
  verifications_reversed integer not null default 0,
  quantity_updates integer not null default 0,
  expiry_updates integer not null default 0,
  products_created integer not null default 0,
  products_completed integer not null default 0,
  offers_enabled integer not null default 0,
  offline_events integer not null default 0,
  quality_score_snapshot numeric(5,2),
  last_consolidated_at timestamptz not null default now(),
  primary key (organization_id, retail_location_id, actor_user_id, operational_date)
);

create table if not exists public.user_activity_monthly_summary (
  organization_id uuid not null references public.organizations(id) on delete restrict,
  retail_location_id uuid not null references public.retail_locations(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  year_month date not null, -- sempre 1º dia do mês (YYYY-MM-01)
  active_workdays integer not null default 0,
  total_events integer not null default 0,
  verifications_completed integer not null default 0,
  verifications_reversed integer not null default 0,
  quantity_updates integer not null default 0,
  products_created integer not null default 0,
  products_completed integer not null default 0,
  offers_enabled integer not null default 0,
  avg_quality_score numeric(5,2),
  last_consolidated_at timestamptz not null default now(),
  primary key (organization_id, retail_location_id, actor_user_id, year_month)
);

create index if not exists user_activity_monthly_user_idx
  on public.user_activity_monthly_summary (actor_user_id, year_month desc);

-- 5. Registro de auditoria de acessos, exportações e recuperações do Skalee Cloud (Seção 12)
create table if not exists public.cloud_access_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid not null references auth.users(id),
  organization_id uuid references public.organizations(id),
  retail_location_id uuid references public.retail_locations(id),
  manifest_id uuid references public.archive_manifest(id),
  action text not null
    check (action in (
      'CONNECTION_CONFIGURED', 'CONNECTION_VERIFIED', 'CONNECTION_REVOKED',
      'RETENTION_UPDATED', 'ARCHIVE_EXECUTED', 'INTEGRITY_VERIFIED',
      'RESTORE_TESTED', 'HYBRID_HISTORY_READ', 'ADMIN_REPORT_EXPORTED'
    )),
  records_returned integer,
  metadata jsonb,
  recorded_at timestamptz not null default now()
);

create index if not exists cloud_access_audit_log_recorded_idx
  on public.cloud_access_audit_log (recorded_at desc);

-- 6. Segurança RLS (habilitada em todas as tabelas propostas — menor privilégio)
alter table public.cloud_retention_policies enable row level security;
alter table public.cloud_storage_connections enable row level security;
alter table public.archive_manifest enable row level security;
alter table public.user_activity_daily_summary enable row level security;
alter table public.user_activity_monthly_summary enable row level security;
alter table public.cloud_access_audit_log enable row level security;

-- Escritas diretas bloqueadas para clientes autenticados (operações exclusivamente via Edge Functions / RPCs)
revoke insert, update, delete on public.cloud_retention_policies from public, anon, authenticated;
revoke insert, update, delete on public.cloud_storage_connections from public, anon, authenticated;
revoke insert, update, delete on public.archive_manifest from public, anon, authenticated;
revoke insert, update, delete on public.user_activity_daily_summary from public, anon, authenticated;
revoke insert, update, delete on public.user_activity_monthly_summary from public, anon, authenticated;
revoke insert, update, delete on public.cloud_access_audit_log from public, anon, authenticated;
