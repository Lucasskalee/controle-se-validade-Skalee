-- ============================================================================
-- SKALEE CONQUISTAS — ETAPA 2.2
-- ROLLBACK SEGURO PRESERVANDO INTEGRALMENTE OS EVENTOS COLETADOS
-- ============================================================================
-- CLASSIFICAÇÃO: [MODIFICA O BANCO DE DADOS] — REVERSÃO NÃO DESTRUTIVA
--
-- GARANTIA CRÍTICA DA ETAPA 2.2:
--   Este rollback desativa triggers, RPCs operacionais e RPCs de consulta da
--   Etapa 2.2 sem interromper o funcionamento do Skalee, PRESERVANDO
--   INTEGRALMENTE a tabela public.activity_events, public.activity_event_types,
--   public.activity_operation_receipts e TODOS os eventos já coletados.
--
--   Nenhuma linha de auditoria é apagada por este script.
-- ============================================================================

begin;

-- 1. Remove triggers da Etapa 2.2 em public.validity_products
drop trigger if exists validity_products_capture_activity on public.validity_products;
drop trigger if exists validity_products_stamp_actor_fields on public.validity_products;

-- 2. Remove funções de captura ligadas aos triggers
drop function if exists private.capture_validity_product_activity();
drop function if exists private.stamp_validity_product_actor_fields();

-- 3. Remove RPCs públicas da Etapa 2.2 (o cliente possui fallback gracioso)
drop function if exists public.get_individual_activity_indicators(uuid, uuid);
drop function if exists public.get_activity_history_page(integer, timestamptz, uuid, text, uuid, uuid, text, text, text, uuid, boolean);
drop function if exists public.record_checklist_transition(uuid, text, uuid, timestamptz, text, integer, integer, text);
drop function if exists public.record_lot_deletion(uuid, uuid, timestamptz, text, timestamptz, text);
drop function if exists public.record_lot_reopen(uuid, uuid, timestamptz, text, timestamptz, text);
drop function if exists public.record_lot_mutation(uuid, jsonb, uuid, timestamptz, text, timestamptz, text);
drop function if exists public.record_lot_verification(uuid, boolean, uuid, timestamptz, text, timestamptz, text);
drop function if exists public.record_lot_creation(jsonb, uuid, timestamptz, text);

-- 4. Remove função interna de append (impedindo novas gravações após rollback)
drop function if exists private.append_activity_event(
  uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, uuid, text, text, text,
  integer, integer, date, date, text, timestamptz, text, uuid, text, uuid, jsonb
);

-- 5. Remove helpers auxiliares exclusivos da Etapa 2.2
drop function if exists private.count_store_collective_verified_lots(uuid, date);
drop function if exists private.count_user_checklist_participations(uuid, uuid, date);
drop function if exists private.resolve_safe_organization_id(uuid, uuid, uuid);
drop function if exists private.resolve_actor_sector_for_location(uuid, uuid);
drop function if exists private.compute_operational_date(uuid, timestamptz);

-- 6. PRESERVAÇÃO DE AUDITORIA:
--    Mantém public.activity_events, activity_events_immutability_guard,
--    public.activity_event_types, public.activity_operation_receipts e as colunas
--    aditivas em public.validity_products intactas como arquivo histórico somente
--    leitura protegido por RLS.
revoke insert, update, delete on public.activity_events from public, anon, authenticated;
revoke insert, update, delete on public.activity_operation_receipts from public, anon, authenticated;

commit;
