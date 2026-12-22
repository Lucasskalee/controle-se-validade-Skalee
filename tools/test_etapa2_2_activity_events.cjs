/**
 * Skalee Conquistas — Etapa 2.2
 * Suite automatizada de verificação dos cenários E01 a E30:
 *  - Execução real das migrações SQL (Etapas 2.1 + 2.2), pré-auditoria, validação e rollback não destrutivo em PostgreSQL real (@electric-sql/pglite)
 *  - Autoria por auth.uid(), separação ator vs criador, reversão preservando histórico, captura atômica de caminho legado
 *  - Idempotência, concorrência, atribuição individual vs coletiva (100 lotes = 40/35/25)
 *  - Isolamento multiempresa incondicional, loja, setor, transferência de loja, virada operacional por fuso horário
 *  - Fila offline (fake-indexeddb + local-store.js compilado), troca de conta e conflito otimista
 *  - Paginação por cursor (20/página), filtros combináveis, agrupamento por período, imutabilidade, rollback não destrutivo
 *  - Medição real de armazenamento e índices em PostgreSQL (bytes/evento + projeções 1k/5k/10k/dia)
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { PGlite } = require("@electric-sql/pglite");
const { indexedDB, IDBKeyRange } = require("fake-indexeddb");

const ROOT = path.resolve(__dirname, "..");

const results = [];
let measuredStorage = null;

function recordPass(id, title, detail = "") {
  results.push({ id, title, status: "PASS", detail });
  console.log(`[PASS] ${id} — ${title}${detail ? ` (${detail})` : ""}`);
}

function recordFail(id, title, err) {
  const msg = err?.message || String(err);
  results.push({ id, title, status: "FAIL", detail: msg });
  console.error(`[FAIL] ${id} — ${title}: ${msg}`);
}

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const LOC_A1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const LOC_A2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const LOC_B1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const LOC_NO_ORG = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";

const U_ADMIN = "00000001-0000-4000-8000-000000000001";
const U_CONTROLLER = "00000002-0000-4000-8000-000000000002";
const U_MANAGER_A1 = "00000003-0000-4000-8000-000000000003";
const U_LUCAS = "00000004-0000-4000-8000-000000000004";
const U_WILLIAM = "00000005-0000-4000-8000-000000000005";
const U_JOAO = "00000006-0000-4000-8000-000000000006";
const U_VIEWER = "00000008-0000-4000-8000-000000000008";
const U_ORG_B = "00000009-0000-4000-8000-000000000009";
const U_OP_A2 = "00000011-0000-4000-8000-000000000011";

async function bootstrapBaseSchema(db) {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;

    create schema if not exists auth;
    create schema if not exists private;
    grant usage on schema auth, private to authenticated;

    create table auth.users (
      id uuid primary key,
      email text not null unique,
      raw_app_meta_data jsonb not null default '{}'::jsonb,
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      banned_until timestamptz,
      created_at timestamptz not null default now()
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    grant execute on function auth.uid() to authenticated;

    create table public.organizations (
      id uuid primary key default gen_random_uuid(),
      name text not null,
      organization_type text not null default 'retailer',
      active boolean not null default true,
      created_at timestamptz not null default now()
    );

    create table public.organization_memberships (
      id uuid primary key default gen_random_uuid(),
      organization_id uuid not null references public.organizations(id) on delete cascade,
      user_id uuid not null references auth.users(id) on delete cascade,
      role text not null default 'member',
      active boolean not null default true,
      created_at timestamptz not null default now()
    );

    create table public.user_profiles (
      user_id uuid primary key references auth.users(id) on delete cascade,
      full_name text,
      active boolean not null default true,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );

    create table public.retail_locations (
      id uuid primary key default gen_random_uuid(),
      code text,
      name text not null,
      retailer_organization_id uuid references public.organizations(id) on delete restrict,
      active boolean not null default true,
      created_at timestamptz not null default now()
    );

    create table public.promoter_profiles (
      user_id uuid primary key references auth.users(id) on delete cascade,
      agency_organization_id uuid references public.organizations(id) on delete set null,
      active boolean not null default true
    );

    create table public.promoter_location_assignments (
      id uuid primary key default gen_random_uuid(),
      promoter_user_id uuid not null references auth.users(id) on delete cascade,
      location_id uuid not null references public.retail_locations(id) on delete cascade,
      active boolean not null default true
    );

    create table public.audit_user_location_assignments (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references auth.users(id) on delete cascade,
      retail_location_id uuid not null references public.retail_locations(id) on delete cascade,
      active boolean not null default true
    );

    create table public.validity_products (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references auth.users(id) on delete cascade,
      retail_location_id uuid references public.retail_locations(id) on delete set null,
      catalog_product_id uuid,
      brand_id uuid,
      barcode text not null default '',
      product_code text not null default '',
      name text not null,
      store text not null default '',
      quantity integer not null default 1 check (quantity >= 0),
      expiry_date date not null default (current_date + 10),
      offer boolean not null default false,
      supplier_code text,
      supplier_name text,
      photo text not null default '',
      photo_path text,
      is_verified boolean not null default false,
      verified_at timestamptz,
      verified_by_email text,
      completed_at timestamptz,
      updated_by_email text,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );

    alter table public.organizations enable row level security;
    alter table public.organization_memberships enable row level security;
    alter table public.user_profiles enable row level security;
    alter table public.retail_locations enable row level security;
    alter table public.promoter_profiles enable row level security;
    alter table public.promoter_location_assignments enable row level security;
    alter table public.audit_user_location_assignments enable row level security;
    alter table public.validity_products enable row level security;

    grant select, insert, update, delete on public.validity_products to authenticated;
    grant select on public.organizations, public.organization_memberships, public.user_profiles,
      public.retail_locations, public.promoter_profiles, public.promoter_location_assignments,
      public.audit_user_location_assignments to authenticated;

    create or replace function private.is_platform_admin()
    returns boolean
    language sql
    stable
    security definer
    set search_path = ''
    as $$
      select exists (
        select 1 from auth.users u
        where u.id = (select auth.uid())
          and coalesce(u.raw_app_meta_data->>'access_role', 'editor') = 'platform_admin'
      );
    $$;

    create or replace function private.audit_account_enabled()
    returns boolean
    language sql
    stable
    security definer
    set search_path = ''
    as $$
      select coalesce(
        (select up.active from public.user_profiles up where up.user_id = (select auth.uid())),
        true
      );
    $$;

    create or replace function private.can_view_location(target_location_id uuid)
    returns boolean
    language sql
    stable
    security definer
    set search_path = ''
    as $$
      select (select auth.uid()) is not null and (select private.audit_account_enabled());
    $$;

    create or replace function private.can_access_validity_product_fast(
      target_product_id uuid,
      target_supplier_code text,
      target_brand_id uuid
    )
    returns boolean
    language sql
    stable
    security definer
    set search_path = ''
    as $$
      select (select auth.uid()) is not null and (select private.audit_account_enabled());
    $$;

    create or replace function private.can_access_validity_product_by_catalog_supplier(
      target_supplier_code text,
      target_brand_id uuid,
      target_barcode text,
      target_product_code text
    )
    returns boolean
    language sql
    stable
    security definer
    set search_path = ''
    as $$
      select (select auth.uid()) is not null and (select private.audit_account_enabled());
    $$;

    grant execute on function private.is_platform_admin() to authenticated;
    grant execute on function private.audit_account_enabled() to authenticated;
    grant execute on function private.can_view_location(uuid) to authenticated;
    grant execute on function private.can_access_validity_product_fast(uuid, text, uuid) to authenticated;
    grant execute on function private.can_access_validity_product_by_catalog_supplier(text, uuid, text, text) to authenticated;

    create policy retail_locations_read_base on public.retail_locations
      for select to authenticated using (private.can_view_location(id));

    insert into public.organizations (id, name, organization_type) values
      ('${ORG_A}', 'Rede Supermercado Alpha', 'retailer'),
      ('${ORG_B}', 'Grupo Varejo Beta', 'retailer');

    insert into public.retail_locations (id, code, name, retailer_organization_id) values
      ('${LOC_A1}', 'A1', 'Alpha Loja 01 Centro', '${ORG_A}'),
      ('${LOC_A2}', 'A2', 'Alpha Loja 02 Norte', '${ORG_A}'),
      ('${LOC_B1}', 'B1', 'Beta Loja 01 Sul', '${ORG_B}'),
      ('${LOC_NO_ORG}', 'X0', 'Loja Orfa Sem Empresa', null);

    insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
      ('${U_ADMIN}', 'admin@skalee.local', '{"access_role":"platform_admin"}', '{"full_name":"Admin Skalee"}'),
      ('${U_CONTROLLER}', 'controladoria@alpha.local', '{"access_role":"editor"}', '{"full_name":"Carla Controladora"}'),
      ('${U_MANAGER_A1}', 'gerente.a1@alpha.local', '{"access_role":"editor"}', '{"full_name":"Gustavo Gerente"}'),
      ('${U_LUCAS}', 'lucas@alpha.local', '{"access_role":"editor"}', '{"full_name":"Lucas Operador"}'),
      ('${U_WILLIAM}', 'william@alpha.local', '{"access_role":"editor"}', '{"full_name":"William Operador"}'),
      ('${U_JOAO}', 'joao@alpha.local', '{"access_role":"editor"}', '{"full_name":"Joao Operador"}'),
      ('${U_OP_A2}', 'paula.a2@alpha.local', '{"access_role":"editor"}', '{"full_name":"Paula Loja 2"}'),
      ('${U_VIEWER}', 'viewer@alpha.local', '{"access_role":"viewer"}', '{"full_name":"Vera Visualizadora"}'),
      ('${U_ORG_B}', 'bianca@beta.local', '{"access_role":"editor"}', '{"full_name":"Bianca Beta"}');

    insert into public.user_profiles (user_id, full_name, active) values
      ('${U_ADMIN}', 'Admin Skalee', true),
      ('${U_CONTROLLER}', 'Carla Controladora', true),
      ('${U_MANAGER_A1}', 'Gustavo Gerente', true),
      ('${U_LUCAS}', 'Lucas Operador', true),
      ('${U_WILLIAM}', 'William Operador', true),
      ('${U_JOAO}', 'Joao Operador', true),
      ('${U_OP_A2}', 'Paula Loja 2', true),
      ('${U_VIEWER}', 'Vera Visualizadora', true),
      ('${U_ORG_B}', 'Bianca Beta', true);

    insert into public.organization_memberships (organization_id, user_id, role, active) values
      ('${ORG_A}', '${U_CONTROLLER}', 'member', true),
      ('${ORG_A}', '${U_MANAGER_A1}', 'member', true),
      ('${ORG_A}', '${U_LUCAS}', 'member', true),
      ('${ORG_A}', '${U_WILLIAM}', 'member', true),
      ('${ORG_A}', '${U_JOAO}', 'member', true),
      ('${ORG_A}', '${U_OP_A2}', 'member', true),
      ('${ORG_A}', '${U_VIEWER}', 'member', true),
      ('${ORG_B}', '${U_ORG_B}', 'member', true);

    insert into public.audit_user_location_assignments (user_id, retail_location_id, active) values
      ('${U_CONTROLLER}', '${LOC_A1}', true);
  `);
}

async function asUser(db, userId, fn) {
  await db.exec("begin");
  try {
    await db.exec("set local role authenticated");
    if (userId) {
      await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    } else {
      await db.query("select set_config('request.jwt.claim.sub', '', true)");
    }
    const result = await fn();
    await db.exec("commit");
    return result;
  } catch (err) {
    await db.exec("rollback");
    throw err;
  }
}

async function run() {
  const db = new PGlite();
  await bootstrapBaseSchema(db);

  const m21a = fs.readFileSync(path.join(ROOT, "supabase/migrations/20261222100000_etapa2_1_org_foundation_and_identity.sql"), "utf8");
  const m21b = fs.readFileSync(path.join(ROOT, "supabase/migrations/20261222101000_etapa2_1_multitenant_isolation_guard.sql"), "utf8");
  const m22 = fs.readFileSync(path.join(ROOT, "supabase/migrations/20261222110000_etapa2_2_activity_events_and_traceability.sql"), "utf8");
  const preflight22 = fs.readFileSync(path.join(ROOT, "docs/etapa-2.2/00_preflight_audit_etapa_2_2.sql"), "utf8");
  const validationSql = fs.readFileSync(path.join(ROOT, "docs/etapa-2.2/90_validation_queries_etapa_2_1_e_2_2.sql"), "utf8");
  const rollback22 = fs.readFileSync(path.join(ROOT, "docs/etapa-2.2/99_rollback_etapa_2_2_preserve_events.sql"), "utf8");
  const consolidatedSql = fs.readFileSync(path.join(ROOT, "docs/sql-supabase-editor/CONSOLIDADO_INSTALACAO_ETAPAS_2_1_E_2_2.sql"), "utf8");

  // Aplicar pré-auditoria 2.2 (somente leitura) + migrações 2.1 e 2.2
  await db.exec(m21a);
  await db.exec(m21b);
  await db.exec(preflight22);
  await db.exec(m22);

  // Configurar vínculos de loja/setor via Admin
  let sectorA1Id = null;
  let sectorA2Id = null;
  await asUser(db, U_ADMIN, async () => {
    const s1 = await db.query("select (public.upsert_sector($1, 'LAT', 'Laticínios', $2, true)).id as id", [ORG_A, LOC_A1]);
    sectorA1Id = s1.rows[0].id;
    const s2 = await db.query("select (public.upsert_sector($1, 'MER', 'Mercearia', $2, true)).id as id", [ORG_A, LOC_A2]);
    sectorA2Id = s2.rows[0].id;
    await db.query("select public.set_user_location_assignment($1, $2, 'store_manager', true, true)", [U_MANAGER_A1, LOC_A1]);
    await db.query("select public.set_user_location_assignment($1, $2, 'operator', true, true)", [U_LUCAS, LOC_A1]);
    await db.query("select public.set_user_location_assignment($1, $2, 'operator', true, true)", [U_WILLIAM, LOC_A1]);
    await db.query("select public.set_user_location_assignment($1, $2, 'operator', true, true)", [U_JOAO, LOC_A1]);
    await db.query("select public.set_user_location_assignment($1, $2, 'operator', true, true)", [U_OP_A2, LOC_A2]);
    await db.query("select public.set_user_location_assignment($1, $2, 'operator', true, true)", [U_ORG_B, LOC_B1]);
    await db.query("select public.set_user_sector_assignment($1, $2, $3, true, true)", [U_LUCAS, LOC_A1, sectorA1Id]);
    await db.query("select public.set_user_sector_assignment($1, $2, $3, true, true)", [U_WILLIAM, LOC_A1, sectorA1Id]);
    await db.query("select public.set_user_sector_assignment($1, $2, $3, true, true)", [U_JOAO, LOC_A1, sectorA1Id]);
  });

  // =========================================================================
  // E01 — PRODUCT_CREATED
  // =========================================================================
  let lotMainId = null;
  let lotMainUpdatedAt = null;
  try {
    const res = await asUser(db, U_LUCAS, async () => {
      const r = await db.query(
        `select public.record_lot_creation($1::jsonb, $2::uuid, now(), 'online') as data`,
        [
          JSON.stringify({
            name: "Iogurte Natural Integral 170g",
            product_code: "F7-1020",
            barcode: "7891000102030",
            store: "Alpha Loja 01 Centro",
            retail_location_id: LOC_A1,
            quantity: 24,
            expiry_date: "2027-01-15",
            offer: false
          }),
          "10000001-0000-4000-8000-000000000001"
        ]
      );
      return r.rows[0].data;
    });
    assert.equal(res.status, "ok");
    lotMainId = res.lot_id;
    lotMainUpdatedAt = res.updated_at;

    const evs = await db.query(
      `select * from public.activity_events where lot_id = $1 and event_type = 'PRODUCT_CREATED'`,
      [lotMainId]
    );
    assert.equal(evs.rows.length, 1);
    const ev = evs.rows[0];
    assert.equal(ev.actor_user_id, U_LUCAS);
    assert.equal(ev.product_owner_user_id, U_LUCAS);
    assert.equal(ev.organization_id, ORG_A);
    assert.equal(ev.retail_location_id, LOC_A1);
    assert.equal(ev.sector_id, sectorA1Id);
    assert.equal(ev.new_qty, 24);
    assert.equal(ev.internal_code, "F7-1020");
    assert.equal(ev.product_summary, "Iogurte Natural Integral 170g");
    recordPass("E01", "PRODUCT_CREATED captura autoria por auth.uid() e metadados mínimos");
  } catch (err) {
    recordFail("E01", "PRODUCT_CREATED", err);
  }

  // =========================================================================
  // E02 — VERIFICATION_COMPLETED por outro usuário (ator != criador do lote)
  // =========================================================================
  let firstVerifyEventId = null;
  try {
    const res = await asUser(db, U_WILLIAM, async () => {
      const r = await db.query(
        `select public.record_lot_verification($1::uuid, true, $2::uuid, now(), 'online', null, null) as data`,
        [lotMainId, "10000002-0000-4000-8000-000000000002"]
      );
      return r.rows[0].data;
    });
    assert.equal(res.status, "ok");
    assert.equal(res.verified_by_user_id, U_WILLIAM);
    lotMainUpdatedAt = res.updated_at;

    const evs = await db.query(
      `select * from public.activity_events where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'`,
      [lotMainId]
    );
    assert.equal(evs.rows.length, 1);
    assert.equal(evs.rows[0].actor_user_id, U_WILLIAM);
    assert.equal(evs.rows[0].product_owner_user_id, U_LUCAS);
    assert.equal(evs.rows[0].event_status, "active");
    firstVerifyEventId = evs.rows[0].id;
    recordPass("E02", "VERIFICATION_COMPLETED registra ator real distinto do criador original");
  } catch (err) {
    recordFail("E02", "VERIFICATION_COMPLETED", err);
  }

  // =========================================================================
  // E03 — VERIFICATION_REVERSED + re-conferência preserva os 3 eventos
  // =========================================================================
  try {
    await asUser(db, U_WILLIAM, async () => {
      const r = await db.query(
        `select public.record_lot_verification($1::uuid, false, $2::uuid, now(), 'online', null, 'Erro de toque') as data`,
        [lotMainId, "10000003-0000-4000-8000-000000000003"]
      );
      assert.equal(r.rows[0].data.status, "ok");
    });

    const revRes = await asUser(db, U_JOAO, async () => {
      const r = await db.query(
        `select public.record_lot_verification($1::uuid, true, $2::uuid, now(), 'online', null, 'Re-conferência física') as data`,
        [lotMainId, "10000003-0000-4000-8000-000000000004"]
      );
      return r.rows[0].data;
    });
    assert.equal(revRes.status, "ok");
    lotMainUpdatedAt = revRes.updated_at;

    const evs = await db.query(
      `select id, event_type, actor_user_id, reversed_by_user_id, event_status, reference_event_id
       from public.activity_events
       where lot_id = $1 and event_type in ('VERIFICATION_COMPLETED', 'VERIFICATION_REVERSED')
       order by server_recorded_at asc, id asc`,
      [lotMainId]
    );
    assert.equal(evs.rows.length, 3);
    assert.equal(evs.rows[0].id, firstVerifyEventId);
    assert.equal(evs.rows[0].event_status, "reversed");
    assert.equal(evs.rows[0].reversed_by_user_id, U_WILLIAM);
    assert.equal(evs.rows[1].event_type, "VERIFICATION_REVERSED");
    assert.equal(evs.rows[1].reference_event_id, firstVerifyEventId);
    assert.equal(evs.rows[2].event_type, "VERIFICATION_COMPLETED");
    assert.equal(evs.rows[2].actor_user_id, U_JOAO);
    assert.equal(evs.rows[2].event_status, "active");
    assert.equal(evs.rows[2].reference_event_id, evs.rows[1].id);
    recordPass("E03", "VERIFICATION_REVERSED + re-conferência preserva os 3 eventos vinculados");
  } catch (err) {
    recordFail("E03", "VERIFICATION_REVERSED + re-conferência", err);
  }

  // =========================================================================
  // E04 — QUANTITY_UPDATED
  // =========================================================================
  try {
    const res = await asUser(db, U_LUCAS, async () => {
      const r = await db.query(
        `select public.record_lot_mutation($1::uuid, '{"quantity":18}'::jsonb, $2::uuid, now(), 'online', null, 'Contagem física') as data`,
        [lotMainId, "10000004-0000-4000-8000-000000000004"]
      );
      return r.rows[0].data;
    });
    assert.equal(res.status, "ok");
    lotMainUpdatedAt = res.updated_at;

    const evs = await db.query(
      `select * from public.activity_events where lot_id = $1 and event_type = 'QUANTITY_UPDATED'`,
      [lotMainId]
    );
    assert.equal(evs.rows.length, 1);
    assert.equal(evs.rows[0].previous_qty, 24);
    assert.equal(evs.rows[0].new_qty, 18);
    assert.equal(evs.rows[0].actor_user_id, U_LUCAS);
    recordPass("E04", "QUANTITY_UPDATED registra previous_qty=24 e new_qty=18");
  } catch (err) {
    recordFail("E04", "QUANTITY_UPDATED", err);
  }

  // =========================================================================
  // E05 — EXPIRATION_DATE_UPDATED
  // =========================================================================
  try {
    const res = await asUser(db, U_WILLIAM, async () => {
      const r = await db.query(
        `select public.record_lot_mutation($1::uuid, '{"expiry_date":"2027-01-22"}'::jsonb, $2::uuid, now(), 'online', null, 'Correção rótulo') as data`,
        [lotMainId, "10000005-0000-4000-8000-000000000005"]
      );
      return r.rows[0].data;
    });
    assert.equal(res.status, "ok");
    lotMainUpdatedAt = res.updated_at;

    const evs = await db.query(
      `select previous_expiry_date::text, new_expiry_date::text from public.activity_events where lot_id = $1 and event_type = 'EXPIRATION_DATE_UPDATED'`,
      [lotMainId]
    );
    assert.equal(evs.rows.length, 1);
    assert.equal(evs.rows[0].previous_expiry_date, "2027-01-15");
    assert.equal(evs.rows[0].new_expiry_date, "2027-01-22");
    recordPass("E05", "EXPIRATION_DATE_UPDATED registra validade anterior e nova");
  } catch (err) {
    recordFail("E05", "EXPIRATION_DATE_UPDATED", err);
  }

  // =========================================================================
  // E06 — OFFER_ENABLED e OFFER_DISABLED
  // =========================================================================
  try {
    await asUser(db, U_LUCAS, async () => {
      await db.query(
        `select public.record_lot_mutation($1::uuid, '{"offer":true}'::jsonb, $2::uuid, now(), 'online', null, 'Ação promocional')`,
        [lotMainId, "10000006-0000-4000-8000-000000000001"]
      );
    });
    await asUser(db, U_LUCAS, async () => {
      await db.query(
        `select public.record_lot_mutation($1::uuid, '{"offer":false}'::jsonb, $2::uuid, now(), 'online', null, 'Fim oferta')`,
        [lotMainId, "10000006-0000-4000-8000-000000000002"]
      );
    });
    const evs = await db.query(
      `select event_type from public.activity_events where lot_id = $1 and event_type in ('OFFER_ENABLED', 'OFFER_DISABLED') order by server_recorded_at asc, ctid asc`,
      [lotMainId]
    );
    assert.deepEqual(evs.rows.map((r) => r.event_type), ["OFFER_ENABLED", "OFFER_DISABLED"]);
    recordPass("E06", "OFFER_ENABLED e OFFER_DISABLED capturados em sequência");
  } catch (err) {
    recordFail("E06", "OFFER_ENABLED / OFFER_DISABLED", err);
  }

  // =========================================================================
  // E07 — LOT_COMPLETED e LOT_REOPENED
  // =========================================================================
  try {
    await asUser(db, U_LUCAS, async () => {
      const c = await db.query(
        `select public.record_lot_mutation($1::uuid, '{"mark_completed":true}'::jsonb, $2::uuid, now(), 'online', null, 'Vendeu tudo') as data`,
        [lotMainId, "10000007-0000-4000-8000-000000000001"]
      );
      assert.equal(c.rows[0].data.status, "ok");
    });
    await asUser(db, U_MANAGER_A1, async () => {
      const ro = await db.query(
        `select public.record_lot_reopen($1::uuid, $2::uuid, now(), 'online', null, 'Recontagem gerencial') as data`,
        [lotMainId, "10000007-0000-4000-8000-000000000002"]
      );
      assert.equal(ro.rows[0].data.status, "ok");
    });
    const evs = await db.query(
      `select id, event_type, event_status, reversed_by_user_id, reference_event_id
       from public.activity_events
       where lot_id = $1 and event_type in ('LOT_COMPLETED', 'LOT_REOPENED')
       order by server_recorded_at asc, id asc`,
      [lotMainId]
    );
    assert.equal(evs.rows.length, 2);
    assert.equal(evs.rows[0].event_type, "LOT_COMPLETED");
    assert.equal(evs.rows[0].event_status, "reversed");
    assert.equal(evs.rows[0].reversed_by_user_id, U_MANAGER_A1);
    assert.equal(evs.rows[1].event_type, "LOT_REOPENED");
    assert.equal(evs.rows[1].reference_event_id, evs.rows[0].id);
    recordPass("E07", "LOT_COMPLETED e LOT_REOPENED preservam histórico e referência cruzada");
  } catch (err) {
    recordFail("E07", "LOT_COMPLETED / LOT_REOPENED", err);
  }

  // =========================================================================
  // E08 — PRODUCT_DELETED preserva integralmente o histórico
  // =========================================================================
  try {
    const beforeCount = Number((await db.query(`select count(*)::int as c from public.activity_events where lot_id = $1`, [lotMainId])).rows[0].c);
    const delRes = await asUser(db, U_LUCAS, async () => {
      const r = await db.query(
        `select public.record_lot_deletion($1::uuid, $2::uuid, now(), 'online', null, 'Cadastro duplicado') as data`,
        [lotMainId, "10000008-0000-4000-8000-000000000008"]
      );
      return r.rows[0].data;
    });
    assert.equal(delRes.status, "ok");
    const stillExists = await db.query(`select 1 from public.validity_products where id = $1`, [lotMainId]);
    assert.equal(stillExists.rows.length, 0);

    const afterRows = await db.query(
      `select event_type from public.activity_events where lot_id = $1 order by server_recorded_at asc`,
      [lotMainId]
    );
    assert.equal(afterRows.rows.length, beforeCount + 1);
    assert.equal(afterRows.rows[afterRows.rows.length - 1].event_type, "PRODUCT_DELETED");
    recordPass("E08", "PRODUCT_DELETED remove lote e preserva 100% dos eventos anteriores sem cascata");
  } catch (err) {
    recordFail("E08", "PRODUCT_DELETED", err);
  }

  // =========================================================================
  // E09 — CHECKLIST_COMPLETED e CHECKLIST_REOPENED
  // =========================================================================
  try {
    const c1 = await asUser(db, U_JOAO, async () => {
      const r = await db.query(
        `select public.record_checklist_transition($1::uuid, 'complete', $2::uuid, now(), 'online', 7, 10, null) as data`,
        [LOC_A1, "10000009-0000-4000-8000-000000000001"]
      );
      return r.rows[0].data;
    });
    assert.equal(c1.status, "ok");
    assert.equal(c1.event_type, "CHECKLIST_COMPLETED");

    const c2 = await asUser(db, U_WILLIAM, async () => {
      const r = await db.query(
        `select public.record_checklist_transition($1::uuid, 'reopen', $2::uuid, now(), 'online', 7, 10, 'Item desmarcado') as data`,
        [LOC_A1, "10000009-0000-4000-8000-000000000002"]
      );
      return r.rows[0].data;
    });
    assert.equal(c2.status, "ok");
    assert.equal(c2.event_type, "CHECKLIST_REOPENED");

    const evs = await db.query(
      `select id, event_type, event_status, reference_event_id
       from public.activity_events
       where retail_location_id = $1 and event_type in ('CHECKLIST_COMPLETED', 'CHECKLIST_REOPENED')
       order by server_recorded_at asc, id asc`,
      [LOC_A1]
    );
    assert.equal(evs.rows.length, 2);
    assert.equal(evs.rows[0].event_status, "reversed");
    assert.equal(evs.rows[1].reference_event_id, evs.rows[0].id);
    recordPass("E09", "CHECKLIST_COMPLETED e CHECKLIST_REOPENED capturados e vinculados");
  } catch (err) {
    recordFail("E09", "CHECKLIST_COMPLETED / CHECKLIST_REOPENED", err);
  }

  // =========================================================================
  // E10 — Caminho legado (SQL direto em validity_products) capturado por trigger atômico
  // =========================================================================
  try {
    let legacyLotId = null;
    await asUser(db, U_LUCAS, async () => {
      const ins = await db.query(
        `insert into public.validity_products (user_id, retail_location_id, name, store, product_code, quantity, expiry_date)
         values ($1, $2, 'Leite Condensado 395g', 'Alpha Loja 01 Centro', 'F7-9901', 12, '2027-02-01')
         returning id`,
        [U_LUCAS, LOC_A1]
      );
      legacyLotId = ins.rows[0].id;
    });
    await asUser(db, U_WILLIAM, async () => {
      await db.query(
        `update public.validity_products set quantity = 9, is_verified = true, verified_at = now() where id = $1`,
        [legacyLotId]
      );
    });
    const evs = await db.query(
      `select event_type, actor_user_id from public.activity_events where lot_id = $1 order by server_recorded_at asc, event_type asc`,
      [legacyLotId]
    );
    const types = evs.rows.map((r) => r.event_type);
    assert.ok(types.includes("PRODUCT_CREATED"));
    assert.ok(types.includes("QUANTITY_UPDATED"));
    assert.ok(types.includes("VERIFICATION_COMPLETED"));
    const verEv = evs.rows.find((r) => r.event_type === "VERIFICATION_COMPLETED");
    assert.equal(verEv.actor_user_id, U_WILLIAM);
    recordPass("E10", "Caminho legado direto em validity_products capturado atomicamente sem bypass");
  } catch (err) {
    recordFail("E10", "Caminho legado direto", err);
  }

  // =========================================================================
  // E11 — Idempotência contra clique duplo / retry com mesmo operation_id
  // =========================================================================
  let idempLotId = null;
  try {
    const opCreate = "10000011-0000-4000-8000-000000000001";
    const r1 = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, $2::uuid, now(), 'online') as data`,
        [JSON.stringify({ name: "Queijo Mussarela 500g", product_code: "F7-1111", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 10, expiry_date: "2027-03-01" }), opCreate]
      )).rows[0].data
    );
    const r2 = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, $2::uuid, now(), 'online') as data`,
        [JSON.stringify({ name: "Queijo Mussarela 500g", product_code: "F7-1111", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 10, expiry_date: "2027-03-01" }), opCreate]
      )).rows[0].data
    );
    assert.equal(r1.lot_id, r2.lot_id);
    assert.equal(r1.idempotent_replay, false);
    assert.equal(r2.idempotent_replay, true);
    idempLotId = r1.lot_id;

    const opVer = "10000011-0000-4000-8000-000000000002";
    const v1 = await asUser(db, U_LUCAS, async () =>
      (await db.query(`select public.record_lot_verification($1::uuid, true, $2::uuid, now(), 'online', null, null) as data`, [idempLotId, opVer])).rows[0].data
    );
    const v2 = await asUser(db, U_LUCAS, async () =>
      (await db.query(`select public.record_lot_verification($1::uuid, true, $2::uuid, now(), 'online', null, null) as data`, [idempLotId, opVer])).rows[0].data
    );
    assert.equal(v1.idempotent_replay, false);
    assert.equal(v2.idempotent_replay, true);

    const cnt = Number((await db.query(`select count(*)::int as c from public.activity_events where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'`, [idempLotId])).rows[0].c);
    assert.equal(cnt, 1);
    recordPass("E11", "Idempotência por operation_id impede duplicidade em retries e clique duplo");
  } catch (err) {
    recordFail("E11", "Idempotência operation_id", err);
  }

  // =========================================================================
  // E12 — Concorrência: dois usuários tentando conferir o mesmo lote no mesmo dia
  // =========================================================================
  try {
    const secondTry = await asUser(db, U_WILLIAM, async () =>
      (await db.query(
        `select public.record_lot_verification($1::uuid, true, $2::uuid, now(), 'online', null, null) as data`,
        [idempLotId, "10000012-0000-4000-8000-000000000001"]
      )).rows[0].data
    );
    assert.equal(secondTry.status, "already_verified");
    assert.equal(secondTry.verified_by_user_id, U_LUCAS);
    const cnt = Number((await db.query(`select count(*)::int as c from public.activity_events where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'`, [idempLotId])).rows[0].c);
    assert.equal(cnt, 1);
    recordPass("E12", "Concorrência preserva autoria do primeiro operador sem duplicar evento");
  } catch (err) {
    recordFail("E12", "Concorrência de conferência", err);
  }

  // =========================================================================
  // E13 — Atribuição individual vs coletiva: 100 lotes (Lucas 40, William 35, João 25)
  // =========================================================================
  try {
    // Criar loja dedicada A2 limpa para o cenário exato dos 100 lotes
    await asUser(db, U_ADMIN, async () => {
      await db.query("select public.set_user_location_assignment($1, $2, 'operator', false, true)", [U_LUCAS, LOC_A2]);
      await db.query("select public.set_user_location_assignment($1, $2, 'operator', false, true)", [U_WILLIAM, LOC_A2]);
      await db.query("select public.set_user_location_assignment($1, $2, 'operator', false, true)", [U_JOAO, LOC_A2]);
    });

    const lotIds100 = [];
    await asUser(db, U_OP_A2, async () => {
      for (let i = 1; i <= 100; i += 1) {
        const ins = await db.query(
          `insert into public.validity_products (user_id, organization_id, retail_location_id, name, store, product_code, quantity, expiry_date)
           values ($1, $2, $3, $4, 'Alpha Loja 02 Norte', $5, 10, current_date + 3)
           returning id`,
          [U_OP_A2, ORG_A, LOC_A2, `Produto Lote ${String(i).padStart(3, "0")}`, `F7-${3000 + i}`]
        );
        lotIds100.push(ins.rows[0].id);
      }
    });

    // Lucas confere 40
    await asUser(db, U_LUCAS, async () => {
      for (let i = 0; i < 40; i += 1) {
        await db.query(`select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now(), 'online', null, null)`, [lotIds100[i]]);
      }
    });
    // William confere 35
    await asUser(db, U_WILLIAM, async () => {
      for (let i = 40; i < 75; i += 1) {
        await db.query(`select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now(), 'online', null, null)`, [lotIds100[i]]);
      }
    });
    // João confere os 25 finais e encerra o checklist coletivo
    let chkData = null;
    await asUser(db, U_JOAO, async () => {
      for (let i = 75; i < 100; i += 1) {
        await db.query(`select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now(), 'online', null, null)`, [lotIds100[i]]);
      }
      const r = await db.query(
        `select public.record_checklist_transition($1::uuid, 'complete', gen_random_uuid(), now(), 'online', 7, 100, null) as data`,
        [LOC_A2]
      );
      chkData = r.rows[0].data;
    });

    assert.equal(chkData.collective_verified_lots, 100);
    assert.equal(chkData.actor_verified_lots, 25);

    const indLucas = await asUser(db, U_LUCAS, async () => (await db.query(`select public.get_individual_activity_indicators($1::uuid, null) as d`, [LOC_A2])).rows[0].d);
    const indWilliam = await asUser(db, U_WILLIAM, async () => (await db.query(`select public.get_individual_activity_indicators($1::uuid, null) as d`, [LOC_A2])).rows[0].d);
    const indJoao = await asUser(db, U_JOAO, async () => (await db.query(`select public.get_individual_activity_indicators($1::uuid, null) as d`, [LOC_A2])).rows[0].d);

    assert.equal(Number(indLucas.valid_verifications_today), 40);
    assert.equal(Number(indWilliam.valid_verifications_today), 35);
    assert.equal(Number(indJoao.valid_verifications_today), 25);
    assert.equal(Number(indLucas.store_collective_verified_lots_today), 100);
    assert.equal(Number(indLucas.checklist_participations_month), 1);
    assert.equal(Number(indWilliam.checklist_participations_month), 1);
    assert.equal(Number(indJoao.checklist_participations_month), 1);
    assert.equal(Number(indJoao.checklists_closed_by_user_month), 1);
    assert.equal(Number(indLucas.checklists_closed_by_user_month), 0);
    assert.equal(indLucas.xp_engine_active, false);
    assert.equal(indLucas.audited_quality_score, null);
    recordPass("E13", "Atribuição coletiva (100%) vs individual (Lucas 40, William 35, João 25) sem inflação");
  } catch (err) {
    recordFail("E13", "Atribuição coletiva vs individual", err);
  }

  // =========================================================================
  // E14, E15, E16 — Fila Offline (IndexedDB local-store.js), Replay Offline & Troca de Conta
  // =========================================================================
  let localStoreApi = null;
  try {
    global.window = global;
    global.indexedDB = indexedDB;
    global.IDBKeyRange = IDBKeyRange;
    global.CustomEvent = class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    };
    global.dispatchEvent = () => true;
    const memStorage = new Map();
    global.localStorage = {
      getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
      setItem: (k, v) => memStorage.set(k, String(v)),
      removeItem: (k) => memStorage.delete(k),
      clear: () => memStorage.clear(),
      get length() { return memStorage.size; },
      key: (i) => Array.from(memStorage.keys())[i] ?? null
    };

    const localStorePath = path.join(ROOT, "local-store.js");
    delete require.cache[require.resolve(localStorePath)];
    require(localStorePath);
    localStoreApi = global.window.skaleeLocalStore;
    assert.ok(localStoreApi, "skaleeLocalStore carregado");

    localStoreApi.setActiveCacheScope({ userId: U_LUCAS, organizationId: ORG_A });
    const qVerify = await localStoreApi.enqueueSyncOperation(
      "verify",
      { id: idempLotId, verified: true },
      {
        ownerUserId: U_LUCAS,
        organizationId: ORG_A,
        retailLocationId: LOC_A1,
        retailLocationName: "Alpha Loja 01 Centro",
        baseProductId: idempLotId,
        baseProductUpdatedAt: "2026-12-22T10:00:00.000Z"
      }
    );
    const qChecklist = await localStoreApi.enqueueSyncOperation(
      "checklist",
      { retailLocationId: LOC_A1, action: "complete", windowDays: 7, eligibleLotCount: 5 },
      {
        ownerUserId: U_LUCAS,
        organizationId: ORG_A,
        retailLocationId: LOC_A1
      }
    );
    assert.equal(qVerify.operation, "verify");
    assert.equal(qVerify.schemaVersion, 4);
    assert.match(qVerify.operationId, /^[0-9a-f-]{36}$/i);
    assert.equal(qVerify.ownerUserId, U_LUCAS);
    assert.equal(qVerify.organizationId, ORG_A);
    assert.equal(qChecklist.operation, "checklist");
    recordPass("E14", "Fila offline enfileira verify/checklist com operationId, ownerUserId e organizationId");

    // E15 — Replay offline idempotente preservando source_channel='offline' e client_executed_at
    const offlineLotRes = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, $2::uuid, '2026-12-22T09:15:00Z'::timestamptz, 'offline') as data`,
        [JSON.stringify({ name: "Manteiga 200g Offline", product_code: "F7-OFF1", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 6, expiry_date: "2027-04-01" }), "10000015-0000-4000-8000-000000000001"]
      )).rows[0].data
    );
    const replayOffline = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, $2::uuid, '2026-12-22T09:15:00Z'::timestamptz, 'offline') as data`,
        [JSON.stringify({ name: "Manteiga 200g Offline", product_code: "F7-OFF1", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 6, expiry_date: "2027-04-01" }), "10000015-0000-4000-8000-000000000001"]
      )).rows[0].data
    );
    assert.equal(replayOffline.idempotent_replay, true);
    const offEv = (await db.query(`select source_channel, client_executed_at, server_recorded_at from public.activity_events where lot_id = $1`, [offlineLotRes.lot_id])).rows[0];
    assert.equal(offEv.source_channel, "offline");
    assert.ok(offEv.client_executed_at);
    assert.notEqual(new Date(offEv.client_executed_at).toISOString(), new Date(offEv.server_recorded_at).toISOString());
    recordPass("E15", "Replay offline grava source_channel='offline', preserva client_executed_at e bloqueia duplicata");

    // E16 — Troca de conta A -> B isola fila offline
    await localStoreApi.clearSessionCaches({ previousUserId: U_LUCAS, previousOrganizationId: ORG_A, preserveSyncQueue: true });
    localStoreApi.setActiveCacheScope({ userId: U_WILLIAM, organizationId: ORG_A });
    const williamPending = await localStoreApi.getPendingSyncQueueForScope({ ownerUserId: U_WILLIAM, organizationId: ORG_A });
    const lucasPending = await localStoreApi.getPendingSyncQueueForScope({ ownerUserId: U_LUCAS, organizationId: ORG_A });
    assert.equal(williamPending.length, 0);
    assert.equal(lucasPending.length, 2);
    recordPass("E16", "Troca de conta preserva fila do Usuário A isolada e inacessível ao Usuário B");
  } catch (err) {
    recordFail("E14-E16", "Fila offline / replay / troca de conta", err);
  } finally {
    delete global.window;
    delete global.indexedDB;
    delete global.IDBKeyRange;
    delete global.localStorage;
  }

  // =========================================================================
  // E17 — Sessão expirada / não autenticada bloqueada
  // =========================================================================
  try {
    await assert.rejects(
      () => asUser(db, null, async () => {
        await db.query(`select public.get_activity_history_page()`);
      }),
      /Autenticação obrigatória/i
    );
    const svcMod = await import(pathToFileURL(path.join(ROOT, "dist/components/conquistas-lab/conquistasIdentityService.js")).href);
    const fakeExpiredClient = {
      rpc: async () => ({ data: null, error: { code: "PGRST301", status: 401, message: "JWT expired" } })
    };
    const expiredRes = await svcMod.loadActivityHistoryPage({ clientOverride: fakeExpiredClient });
    assert.equal(expiredRes.ok, false);
    assert.equal(expiredRes.sessionExpired, true);
    recordPass("E17", "Sessão expirada/não autenticada rejeitada no banco e no serviço cliente");
  } catch (err) {
    recordFail("E17", "Sessão expirada", err);
  }

  // =========================================================================
  // E18 — Isolamento multiempresa incondicional em activity_events (mesmo com flag strict=false)
  // =========================================================================
  try {
    const strictFlag = (await db.query(`select enforce_strict_org_membership from public.tenant_isolation_config where id = true`)).rows[0].enforce_strict_org_membership;
    assert.equal(strictFlag, false);
    const orgBRead = await asUser(db, U_ORG_B, async () => {
      const r = await db.query(`select count(*)::int as c from public.activity_events where organization_id = $1`, [ORG_A]);
      return r.rows[0].c;
    });
    assert.equal(orgBRead, 0);
    recordPass("E18", "Isolamento multiempresa em activity_events ativo incondicionalmente mesmo com flag legada=false");
  } catch (err) {
    recordFail("E18", "Isolamento multiempresa", err);
  }

  // =========================================================================
  // E19 — Isolamento entre lojas e entre pares na mesma loja
  // =========================================================================
  try {
    // Lucas não vê eventos individuais de William na mesma loja A1
    const lucasSeesWilliam = await asUser(db, U_LUCAS, async () => {
      const r = await db.query(`select count(*)::int as c from public.activity_events where actor_user_id = $1`, [U_WILLIAM]);
      return r.rows[0].c;
    });
    assert.equal(lucasSeesWilliam, 0);

    // Gerente da Loja A1 não vê eventos da Loja A2 de outros usuários
    const mgrSeesA2Others = await asUser(db, U_MANAGER_A1, async () => {
      const r = await db.query(
        `select count(*)::int as c from public.activity_events where retail_location_id = $1 and actor_user_id <> $2`,
        [LOC_A2, U_MANAGER_A1]
      );
      return r.rows[0].c;
    });
    assert.equal(mgrSeesA2Others, 0);

    // Gerente da Loja A1 vê eventos da Loja A1 da sua equipe
    const mgrSeesA1Team = await asUser(db, U_MANAGER_A1, async () => {
      const r = await db.query(
        `select count(*)::int as c from public.activity_events where retail_location_id = $1 and actor_user_id = $2`,
        [LOC_A1, U_LUCAS]
      );
      return r.rows[0].c;
    });
    assert.ok(mgrSeesA1Team > 0);
    recordPass("E19", "Isolamento entre pares (Colaborador) e entre unidades (Gerente Loja 1 vs Loja 2)");
  } catch (err) {
    recordFail("E19", "Isolamento loja e pares", err);
  }

  // =========================================================================
  // E20 — Transferência de loja preserva histórico anterior do colaborador
  // =========================================================================
  try {
    // Transfere Paula (U_OP_A2) — primeiro cria evento em A2, depois transfere para A1 (desativa A2)
    await asUser(db, U_OP_A2, async () => {
      await db.query(
        `select public.record_lot_creation($1::jsonb, gen_random_uuid(), now(), 'online')`,
        [JSON.stringify({ name: "Biscoito Cream Cracker 200g", product_code: "F7-TRF1", store: "Alpha Loja 02 Norte", retail_location_id: LOC_A2, quantity: 15, expiry_date: "2027-05-10" })]
      );
    });
    await asUser(db, U_ADMIN, async () => {
      await db.query(`select public.set_user_location_assignment($1, $2, 'operator', false, false)`, [U_OP_A2, LOC_A2]);
      await db.query(`select public.set_user_location_assignment($1, $2, 'operator', true, true)`, [U_OP_A2, LOC_A1]);
    });
    const histAfterTransfer = await asUser(db, U_OP_A2, async () => {
      const r = await db.query(`select public.get_activity_history_page(20, null, null, 'all', null, null, null, null, null, null, false) as page`);
      return r.rows[0].page;
    });
    assert.ok(histAfterTransfer.items.length >= 1);
    const oldStoreEvent = histAfterTransfer.items.find((ev) => ev.internal_code === "F7-TRF1");
    assert.ok(oldStoreEvent, "Evento da loja anterior preservado após transferência");
    assert.equal(oldStoreEvent.retail_location_name, "Alpha Loja 02 Norte");
    recordPass("E20", "Transferência de loja preserva eventos anteriores e nome da unidade original");
  } catch (err) {
    recordFail("E20", "Transferência de loja", err);
  }

  // =========================================================================
  // E21 — Virada de dia operacional conforme fuso horário da unidade e cutoff
  // =========================================================================
  try {
    await asUser(db, U_ADMIN, async () => {
      await db.query(`select public.update_retail_location_timezone($1, 'America/Campo_Grande', '00:00:00'::time)`, [LOC_A1]);
      await db.query(`select public.update_retail_location_timezone($1, 'America/Sao_Paulo', '00:00:00'::time)`, [LOC_A2]);
    });
    // 03:30 UTC em 2026-12-23 => 23:30 de 2026-12-22 em Campo Grande (-04), mas 00:30 de 2026-12-23 em São Paulo (-03)
    const dCG = (await db.query(`select private.compute_operational_date($1, '2026-12-23T03:30:00Z'::timestamptz)::text as d`, [LOC_A1])).rows[0].d;
    const dSP = (await db.query(`select private.compute_operational_date($1, '2026-12-23T03:30:00Z'::timestamptz)::text as d`, [LOC_A2])).rows[0].d;
    assert.equal(dCG, "2026-12-22");
    assert.equal(dSP, "2026-12-23");

    // Com cutoff 04:00 em São Paulo, 00:30 local ainda pertence ao dia operacional anterior (2026-12-22)
    await asUser(db, U_ADMIN, async () => {
      await db.query(`select public.update_retail_location_timezone($1, 'America/Sao_Paulo', '04:00:00'::time)`, [LOC_A2]);
    });
    const dSPCutoff = (await db.query(`select private.compute_operational_date($1, '2026-12-23T03:30:00Z'::timestamptz)::text as d`, [LOC_A2])).rows[0].d;
    assert.equal(dSPCutoff, "2026-12-22");
    recordPass("E21", "Virada operacional respeita fuso horário da unidade e workday_cutoff_time");
  } catch (err) {
    recordFail("E21", "Virada operacional por fuso horário", err);
  }

  // =========================================================================
  // E22 — Conflito offline vs conferência mais recente no servidor
  // =========================================================================
  try {
    const staleTimestamp = "2026-01-01T00:00:00.000Z";
    const conflictRes = await asUser(db, U_WILLIAM, async () =>
      (await db.query(
        `select public.record_lot_verification($1::uuid, false, gen_random_uuid(), '2026-12-22T08:00:00Z'::timestamptz, 'offline', $2::timestamptz, 'Desmarcação antiga offline') as data`,
        [idempLotId, staleTimestamp]
      )).rows[0].data
    );
    assert.equal(conflictRes.status, "conflict");
    assert.equal(conflictRes.conflict_reason, "updated_at_mismatch");
    // Estado do servidor permanece intacto (ainda verificado por Lucas)
    const lotRow = (await db.query(`select is_verified, verified_by_user_id from public.validity_products where id = $1`, [idempLotId])).rows[0];
    assert.equal(lotRow.is_verified, true);
    assert.equal(lotRow.verified_by_user_id, U_LUCAS);
    recordPass("E22", "Conflito offline não sobrescreve conferência mais recente do servidor");
  } catch (err) {
    recordFail("E22", "Conflito offline", err);
  }

  // =========================================================================
  // E23 — Paginação por cursor (limite 20) + filtros combináveis + agrupamento por período
  // =========================================================================
  try {
    // Lucas já possui > 40 eventos em LOC_A2 + LOC_A1
    const page1 = await asUser(db, U_LUCAS, async () =>
      (await db.query(`select public.get_activity_history_page(20, null, null, 'all', $1::uuid, null, null, 'VERIFICATION_COMPLETED', 'active', null, false) as page`, [LOC_A2])).rows[0].page
    );
    assert.equal(page1.items.length, 20);
    assert.equal(page1.has_more, true);
    assert.ok(page1.next_cursor?.recorded_at && page1.next_cursor?.id);

    const page2 = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.get_activity_history_page(20, $1::timestamptz, $2::uuid, 'all', $3::uuid, null, null, 'VERIFICATION_COMPLETED', 'active', null, false) as page`,
        [page1.next_cursor.recorded_at, page1.next_cursor.id, LOC_A2]
      )).rows[0].page
    );
    assert.equal(page2.items.length, 20);
    assert.equal(page2.has_more, false);

    // Zero sobreposição entre página 1 e página 2
    const ids1 = new Set(page1.items.map((x) => x.id));
    assert.equal(page2.items.filter((x) => ids1.has(x.id)).length, 0);

    // Filtro por texto de produto/código interno
    const searchRes = await asUser(db, U_LUCAS, async () =>
      (await db.query(`select public.get_activity_history_page(20, null, null, 'all', $1::uuid, null, 'F7-3005', null, null, null, false) as page`, [LOC_A2])).rows[0].page
    );
    assert.equal(searchRes.items.length, 1);
    assert.equal(searchRes.items[0].internal_code, "F7-3005");

    // Agrupamento por período no cliente (Hoje, Ontem, Últimos 7 dias, Períodos anteriores)
    const svcMod = await import(pathToFileURL(path.join(ROOT, "dist/components/conquistas-lab/conquistasIdentityService.js")).href);
    const groups = svcMod.groupActivityEventsByPeriod(
      [
        { id: "1", operational_date: "2026-12-22" },
        { id: "2", operational_date: "2026-12-21" },
        { id: "3", operational_date: "2026-12-18" },
        { id: "4", operational_date: "2026-11-30" }
      ],
      "2026-12-22"
    );
    assert.deepEqual(groups.map((g) => g.label), ["Hoje", "Ontem", "Últimos sete dias", "Períodos anteriores"]);
    recordPass("E23", "Paginação cursor (20+20 sem overlap), filtros combináveis e agrupamento nos 4 períodos");
  } catch (err) {
    recordFail("E23", "Paginação e filtros", err);
  }

  // =========================================================================
  // E24 — Permissões Controladoria (apenas lojas autorizadas) vs Admin (global)
  // =========================================================================
  try {
    // Controladoria (autorizada em LOC_A1, NÃO em LOC_A2)
    const ctrlA1 = await asUser(db, U_CONTROLLER, async () =>
      (await db.query(`select count(*)::int as c from public.activity_events where retail_location_id = $1`, [LOC_A1])).rows[0].c
    );
    const ctrlA2 = await asUser(db, U_CONTROLLER, async () =>
      (await db.query(`select count(*)::int as c from public.activity_events where retail_location_id = $1`, [LOC_A2])).rows[0].c
    );
    const ctrlOrgB = await asUser(db, U_CONTROLLER, async () =>
      (await db.query(`select count(*)::int as c from public.activity_events where organization_id = $1`, [ORG_B])).rows[0].c
    );
    const adminTotal = await asUser(db, U_ADMIN, async () =>
      (await db.query(`select count(*)::int as c from public.activity_events`)).rows[0].c
    );
    assert.ok(ctrlA1 > 0);
    assert.equal(ctrlA2, 0);
    assert.equal(ctrlOrgB, 0);
    assert.ok(adminTotal > ctrlA1);
    recordPass("E24", "Controladoria restrita às lojas autorizadas; Admin com visão global");
  } catch (err) {
    recordFail("E24", "Permissões Controladoria/Admin", err);
  }

  // =========================================================================
  // E25 — Bloqueio de INSERT, UPDATE e DELETE diretos em activity_events por usuários
  // =========================================================================
  try {
    await assert.rejects(
      () => asUser(db, U_LUCAS, async () => {
        await db.query(
          `insert into public.activity_events (actor_user_id, organization_id, event_type, operational_date)
           values ($1, $2, 'VERIFICATION_COMPLETED', current_date)`,
          [U_LUCAS, ORG_A]
        );
      }),
      /permission denied/i
    );
    await assert.rejects(
      () => asUser(db, U_LUCAS, async () => {
        await db.query(`update public.activity_events set product_summary = 'FORGED'`);
      }),
      /permission denied/i
    );
    await assert.rejects(
      () => asUser(db, U_ADMIN, async () => {
        await db.query(`delete from public.activity_events`);
      }),
      /permission denied/i
    );
    // Mesmo como superuser/postgres, trigger de imutabilidade impede DELETE ou alteração de colunas históricas
    await assert.rejects(
      () => db.query(`delete from public.activity_events where id = (select id from public.activity_events limit 1)`),
      /permanentes|imutável/i
    );
    recordPass("E25", "INSERT/UPDATE/DELETE diretos bloqueados por grants e trigger de imutabilidade");
  } catch (err) {
    recordFail("E25", "Imutabilidade activity_events", err);
  }

  // =========================================================================
  // E26 — Fail-closed e atomicidade transacional (sem evento órfão nem lote sem organização)
  // =========================================================================
  try {
    const eventsBefore = Number((await db.query(`select count(*)::int as c from public.activity_events`)).rows[0].c);
    await assert.rejects(
      () => asUser(db, U_ADMIN, async () => {
        await db.query(
          `insert into public.validity_products (user_id, retail_location_id, name, store, quantity, expiry_date)
           values ($1, $2, 'Lote Sem Empresa', 'Loja Orfa', 5, current_date + 5)`,
          [U_ADMIN, LOC_NO_ORG]
        );
      }),
      /fail-closed|Organização/i
    );
    const orphanLot = await db.query(`select count(*)::int as c from public.validity_products where name = 'Lote Sem Empresa'`);
    const eventsAfter = Number((await db.query(`select count(*)::int as c from public.activity_events`)).rows[0].c);
    assert.equal(orphanLot.rows[0].c, 0);
    assert.equal(eventsAfter, eventsBefore);

    // Visualizador bloqueado em RPC de conferência
    await assert.rejects(
      () => asUser(db, U_VIEWER, async () => {
        await db.query(`select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now(), 'online', null, null)`, [idempLotId]);
      }),
      /visualização/i
    );
    recordPass("E26", "Atomicidade e fail-closed impedem gravação sem organização e eventos órfãos");
  } catch (err) {
    recordFail("E26", "Atomicidade / fail-closed", err);
  }

  // =========================================================================
  // E28 — Integridade de UI, tokens --sk-*, alvos táteis >= 44px e zero dados demonstrativos
  // =========================================================================
  try {
    const svcMod = await import(pathToFileURL(path.join(ROOT, "dist/components/conquistas-lab/conquistasIdentityService.js")).href);
    const realState = svcMod.buildRealConquistasState({
      user_id: U_LUCAS,
      email: "lucas@alpha.local",
      full_name: "Lucas Operador",
      organization: { id: ORG_A, name: "Rede Supermercado Alpha" },
      selected_location: { id: LOC_A1, name: "Alpha Loja 01 Centro", timezone: "America/Campo_Grande" },
      allowed_locations: [{ id: LOC_A1, name: "Alpha Loja 01 Centro" }],
      progression: { level: 1, xp_total: 0, xp_current: 0, xp_required: 150, quality_score: null }
    });
    assert.equal(realState.profile.level, 1);
    assert.equal(realState.profile.xpTotal, 0);
    assert.equal(realState.profile.qualityScore, null);
    assert.equal(realState.historyState.limit, 20);
    assert.equal(
      svcMod.formatActivityChangeSummary({ event_type: "QUANTITY_UPDATED", previous_qty: 24, new_qty: 18 }),
      "Quantidade anterior: 24 unidades. Quantidade atual: 18 unidades."
    );
    assert.equal(
      svcMod.formatActivityChangeSummary({ event_type: "EXPIRATION_DATE_UPDATED", previous_expiry_date: "2027-01-15", new_expiry_date: "2027-01-22" }),
      "Validade anterior: 15/01/2027. Validade atual: 22/01/2027."
    );

    const cssText = fs.readFileSync(path.join(ROOT, "components/conquistas-lab/conquistasLab.css"), "utf8");
    const etapa22Css = cssText.slice(cssText.indexOf("ETAPA 2.2"));
    assert.ok(etapa22Css.includes("min-height: 44px;"), "Controles do histórico preservam alvo tátil >= 44px");
    assert.ok(!etapa22Css.includes("conic-gradient"), "Sem animações rotativas conic-gradient");
    recordPass("E28", "Serviço Conquistas, formatação PT-BR, zero XP fictício e CSS Etapa 2.2 íntegros");
  } catch (err) {
    recordFail("E28", "UI e serviço Conquistas", err);
  }

  // =========================================================================
  // E29 — Medição REAL de armazenamento e índices no PostgreSQL + projeção 1k/5k/10k/dia
  // =========================================================================
  try {
    // Executar analyze/stats reais sobre os ~220+ eventos já gravados em public.activity_events
    await db.exec("analyze public.activity_events");
    const t0 = Date.now();
    await asUser(db, U_LUCAS, async () => {
      await db.query(`select public.get_activity_history_page(20, null, null, 'all', null, null, null, null, null, null, false)`);
    });
    const queryMs = Date.now() - t0;

    const stats = (await db.query(`
      select
        count(*)::int as total_rows,
        round(avg(pg_column_size(ae.*)))::int as avg_tuple_bytes,
        pg_relation_size('public.activity_events')::bigint as table_bytes,
        pg_indexes_size('public.activity_events')::bigint as indexes_bytes,
        pg_total_relation_size('public.activity_events')::bigint as total_bytes
      from public.activity_events ae
    `)).rows[0];

    const totalRows = Number(stats.total_rows);
    assert.ok(totalRows >= 200, `Esperado >= 200 eventos para amostra real, obtido ${totalRows}`);
    const avgTupleBytes = Number(stats.avg_tuple_bytes);
    const bytesPerRowTable = Number(stats.table_bytes) / totalRows;
    const bytesPerRowIndex = Number(stats.indexes_bytes) / totalRows;
    const totalBytesPerEvent = bytesPerRowTable + bytesPerRowIndex;

    const project = (eventsPerDay) => {
      const monthlyBytes = eventsPerDay * 30 * totalBytesPerEvent;
      const annualBytes = eventsPerDay * 365 * totalBytesPerEvent;
      return {
        eventsPerDay,
        monthlyMB: Number((monthlyBytes / (1024 * 1024)).toFixed(2)),
        annualMB: Number((annualBytes / (1024 * 1024)).toFixed(2)),
        annualGB: Number((annualBytes / (1024 * 1024 * 1024)).toFixed(3))
      };
    };

    measuredStorage = {
      sampleRows: totalRows,
      avgTupleBytes,
      tableBytes: Number(stats.table_bytes),
      indexesBytes: Number(stats.indexes_bytes),
      totalBytes: Number(stats.total_bytes),
      bytesPerRowTable: Math.round(bytesPerRowTable),
      bytesPerRowIndex: Math.round(bytesPerRowIndex),
      totalBytesPerEvent: Math.round(totalBytesPerEvent),
      indexToTableRatio: Number((Number(stats.indexes_bytes) / Math.max(1, Number(stats.table_bytes))).toFixed(2)),
      paginatedQueryMs: queryMs,
      projections: [project(1000), project(5000), project(10000)]
    };

    recordPass(
      "E29",
      "Medição real de armazenamento e desempenho",
      `${totalRows} eventos | tupla média=${avgTupleBytes} B | total/evento=${Math.round(totalBytesPerEvent)} B (tabela=${Math.round(bytesPerRowTable)} B + índices=${Math.round(bytesPerRowIndex)} B) | consulta paginada=${queryMs}ms`
    );
    console.log("  [CAPACIDADE MEDIDA]", JSON.stringify(measuredStorage));
  } catch (err) {
    recordFail("E29", "Medição armazenamento/desempenho", err);
  }

  // =========================================================================
  // E31 — Conferência em novo dia operacional quando is_verified permaneceu true (Etapa 2.2A)
  // =========================================================================
  try {
    // 1) Criar lote via Lucas e simular conferência concluída ONTEM (is_verified permanece true)
    const crossDayLotRpc = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, gen_random_uuid(), now() - interval '2 days', 'online') as data`,
        [JSON.stringify({ name: "Leite Integral 1L CrossDay RPC", product_code: "F7-CD1", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 30, expiry_date: "2027-06-15" })]
      )).rows[0].data.lot_id
    );
    await asUser(db, U_LUCAS, async () => {
      await db.query(
        `select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now() - interval '1 day', 'online', null, 'Conferência Dia 1')`,
        [crossDayLotRpc]
      );
    });
    // Backdate interno de teste para simular ontem (sem disparar trigger operacional, auth.uid() = null)
    const yesterdayOpDate = (await db.query(`select private.compute_operational_date($1, now() - interval '1 day')::text as d`, [LOC_A1])).rows[0].d;
    const todayOpDate = (await db.query(`select private.compute_operational_date($1, now())::text as d`, [LOC_A1])).rows[0].d;
    await db.query(
      `update public.validity_products set verified_at = now() - interval '1 day', updated_at = now() - interval '1 day' where id = $1`,
      [crossDayLotRpc]
    );
    // Ajustar operational_date do evento do Dia 1 no banco de teste (desabilitando trigger de imutabilidade apenas na fixture)
    await db.query(`alter table public.activity_events disable trigger activity_events_immutability_guard`);
    await db.query(
      `update public.activity_events set operational_date = $1::date, server_recorded_at = now() - interval '1 day'
       where lot_id = $2 and event_type = 'VERIFICATION_COMPLETED'`,
      [yesterdayOpDate, crossDayLotRpc]
    );
    await db.query(`alter table public.activity_events enable trigger activity_events_immutability_guard`);

    // 2) Edição de quantidade no Dia 2 SEM alterar verified_at NÃO deve disparar falsa conferência
    await asUser(db, U_WILLIAM, async () => {
      await db.query(
        `select public.record_lot_mutation($1::uuid, $2::jsonb, gen_random_uuid(), now(), 'online', null, 'Ajuste de estoque Dia 2')`,
        [crossDayLotRpc, JSON.stringify({ quantity: 26 })]
      );
    });
    const verifAfterQtyOnly = (await db.query(
      `select count(*)::int as c from public.activity_events where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'`,
      [crossDayLotRpc]
    )).rows[0].c;
    assert.equal(verifAfterQtyOnly, 1, "Ajuste de quantidade não deve gerar falsa conferência cross-day");
    const lotAfterQtyOnly = (await db.query(`select verified_by_user_id from public.validity_products where id = $1`, [crossDayLotRpc])).rows[0];
    assert.equal(lotAfterQtyOnly.verified_by_user_id, U_LUCAS, "Autoria da conferência de ontem preservada até nova conferência");

    // 3) No Dia 2, William confere o MESMO lote (is_verified ainda era true de ontem!) via RPC
    const day2Res = await asUser(db, U_WILLIAM, async () =>
      (await db.query(
        `select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now(), 'online', null, 'Conferência Dia 2') as data`,
        [crossDayLotRpc]
      )).rows[0].data
    );
    assert.equal(day2Res.status, "ok");
    assert.equal(day2Res.verified_by_user_id, U_WILLIAM);

    const verifEventsRpc = (await db.query(
      `select actor_user_id, operational_date::text as op_date, event_status, metadata
       from public.activity_events
       where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'
       order by operational_date asc`,
      [crossDayLotRpc]
    )).rows;
    assert.equal(verifEventsRpc.length, 2, "Deve existir 1 evento de conferência por dia operacional");
    assert.equal(verifEventsRpc[0].actor_user_id, U_LUCAS);
    assert.equal(verifEventsRpc[0].op_date, yesterdayOpDate);
    assert.equal(verifEventsRpc[0].event_status, "active");
    assert.equal(verifEventsRpc[1].actor_user_id, U_WILLIAM);
    assert.equal(verifEventsRpc[1].op_date, todayOpDate);
    assert.equal(verifEventsRpc[1].event_status, "active");
    assert.equal(verifEventsRpc[1].metadata.cross_day_carryover, true);

    // 4) Caminho legado (UPDATE SQL direto) em outro lote que manteve is_verified=true do Dia 1
    const crossDayLotLegacy = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, gen_random_uuid(), now() - interval '2 days', 'online') as data`,
        [JSON.stringify({ name: "Iogurte Natural CrossDay Legado", product_code: "F7-CD2", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 14, expiry_date: "2027-06-20" })]
      )).rows[0].data.lot_id
    );
    await asUser(db, U_LUCAS, async () => {
      await db.query(
        `update public.validity_products set is_verified = true, verified_at = now() where id = $1`,
        [crossDayLotLegacy]
      );
    });
    await db.query(
      `update public.validity_products set verified_at = now() - interval '1 day' where id = $1`,
      [crossDayLotLegacy]
    );
    await db.query(`alter table public.activity_events disable trigger activity_events_immutability_guard`);
    await db.query(
      `update public.activity_events set operational_date = $1::date, server_recorded_at = now() - interval '1 day'
       where lot_id = $2 and event_type = 'VERIFICATION_COMPLETED'`,
      [yesterdayOpDate, crossDayLotLegacy]
    );
    await db.query(`alter table public.activity_events enable trigger activity_events_immutability_guard`);

    // William executa UPDATE direto (sem RPC) no Dia 2
    await asUser(db, U_WILLIAM, async () => {
      await db.query(
        `update public.validity_products set is_verified = true, verified_at = now() where id = $1`,
        [crossDayLotLegacy]
      );
    });
    const legacyRow = (await db.query(`select verified_by_user_id from public.validity_products where id = $1`, [crossDayLotLegacy])).rows[0];
    assert.equal(legacyRow.verified_by_user_id, U_WILLIAM, "Trigger BEFORE deve cravar novo autor em conferência cross-day legada");
    const legacyEvents = (await db.query(
      `select actor_user_id, operational_date::text as op_date, event_status
       from public.activity_events
       where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'
       order by operational_date asc`,
      [crossDayLotLegacy]
    )).rows;
    assert.equal(legacyEvents.length, 2);
    assert.equal(legacyEvents[0].actor_user_id, U_LUCAS);
    assert.equal(legacyEvents[1].actor_user_id, U_WILLIAM);

    // 5) Desmarcar carry-over de ontem no Dia 2 NÃO corrompe nem reverte o evento concluído do Dia 1
    const crossDayLotClear = await asUser(db, U_LUCAS, async () =>
      (await db.query(
        `select public.record_lot_creation($1::jsonb, gen_random_uuid(), now() - interval '2 days', 'online') as data`,
        [JSON.stringify({ name: "Manteiga 200g CrossDay Clear", product_code: "F7-CD3", store: "Alpha Loja 01 Centro", retail_location_id: LOC_A1, quantity: 10, expiry_date: "2027-06-25" })]
      )).rows[0].data.lot_id
    );
    await asUser(db, U_LUCAS, async () => {
      await db.query(`select public.record_lot_verification($1::uuid, true, gen_random_uuid(), now() - interval '1 day', 'online', null, 'Dia 1')`, [crossDayLotClear]);
    });
    await db.query(`update public.validity_products set verified_at = now() - interval '1 day' where id = $1`, [crossDayLotClear]);
    await db.query(`alter table public.activity_events disable trigger activity_events_immutability_guard`);
    await db.query(
      `update public.activity_events set operational_date = $1::date, server_recorded_at = now() - interval '1 day'
       where lot_id = $2 and event_type = 'VERIFICATION_COMPLETED'`,
      [yesterdayOpDate, crossDayLotClear]
    );
    await db.query(`alter table public.activity_events enable trigger activity_events_immutability_guard`);

    await asUser(db, U_WILLIAM, async () => {
      await db.query(`select public.record_lot_verification($1::uuid, false, gen_random_uuid(), now(), 'online', null, 'Limpeza de carry-over')`, [crossDayLotClear]);
    });
    const day1StillActive = (await db.query(
      `select event_status, reversed_by_user_id from public.activity_events where lot_id = $1 and event_type = 'VERIFICATION_COMPLETED'`,
      [crossDayLotClear]
    )).rows[0];
    assert.equal(day1StillActive.event_status, "active", "Evento de conferência de dia anterior NUNCA deve ser revertido retroativamente");
    assert.equal(day1StillActive.reversed_by_user_id, null);

    recordPass("E31", "Conferência em novo dia operacional (RPC + legado) registra nova autoria sem corromper jornadas anteriores");
  } catch (err) {
    recordFail("E31", "Conferência em novo dia operacional (cross-day)", err);
  }

  // =========================================================================
  // E27 — Rollback não destrutivo da Etapa 2.2 (preserva 100% dos eventos coletados)
  // =========================================================================
  try {
    const countBeforeRollback = Number((await db.query(`select count(*)::int as c from public.activity_events`)).rows[0].c);
    await db.exec(rollback22);

    const countAfterRollback = Number((await db.query(`select count(*)::int as c from public.activity_events`)).rows[0].c);
    assert.equal(countAfterRollback, countBeforeRollback);

    // Trigger desativado: novo insert em validity_products funciona normalmente sem erro e sem gravar novo evento
    await asUser(db, U_LUCAS, async () => {
      await db.query(
        `insert into public.validity_products (user_id, retail_location_id, name, store, quantity, expiry_date)
         values ($1, $2, 'Pos Rollback OK', 'Alpha Loja 01 Centro', 5, current_date + 10)`,
        [U_LUCAS, LOC_A1]
      );
    });
    const countAfterPostRollbackInsert = Number((await db.query(`select count(*)::int as c from public.activity_events`)).rows[0].c);
    assert.equal(countAfterPostRollbackInsert, countBeforeRollback);

    // Eventos preservados continuam protegidos contra DELETE/INSERT direto por usuários
    await assert.rejects(
      () => asUser(db, U_LUCAS, async () => {
        await db.query(`delete from public.activity_events`);
      }),
      /permission denied/i
    );
    recordPass("E27", "Rollback não destrutivo desativa triggers/RPCs e preserva 100% dos eventos coletados");
  } catch (err) {
    recordFail("E27", "Rollback não destrutivo Etapa 2.2", err);
  }

  // =========================================================================
  // E30 — Script consolidado (Etapas 2.1 + 2.2) + Consultas de validação em banco limpo
  // =========================================================================
  try {
    const freshDb = new PGlite();
    await bootstrapBaseSchema(freshDb);
    await freshDb.exec(consolidatedSql);
    await freshDb.exec(validationSql);

    const checkTypes = await freshDb.query(`select count(*)::int as c from public.activity_event_types`);
    assert.equal(checkTypes.rows[0].c, 12);
    const checkRls = await freshDb.query(`select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'activity_events'`);
    assert.equal(checkRls.rows[0].rowsecurity, true);
    recordPass("E30", "Script consolidado (2.1 + 2.2) e consultas de validação executados sem erros em banco limpo");
  } catch (err) {
    recordFail("E30", "Script consolidado e validação", err);
  }

  // Resumo final
  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  console.log(`\n============================================================`);
  console.log(`ETAPA 2.2 — RESUMO: ${passed} PASS / ${failed} FAIL (Total: ${results.length})`);
  console.log(`============================================================`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error("Erro fatal na suite Etapa 2.2:", err);
  process.exitCode = 1;
});
