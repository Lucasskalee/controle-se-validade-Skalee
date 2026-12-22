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
