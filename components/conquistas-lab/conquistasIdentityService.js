/**
 * Skalee Conquistas — Etapas 2.1 e 2.2
 * Serviço de Identidade Real Autenticada (UUID Supabase), Isolamento Organizacional,
 * Histórico Operacional Individual Paginado e Indicadores Individuais Reais.
 *
 * Responsabilidades:
 * - Conectar a Central de Conquistas à sessão real do Supabase Auth (chaveada por auth.users.id).
 * - Consultar o contexto real (RPC get_conquistas_identity_context com fallback somente-leitura).
 * - Consultar histórico operacional paginado por cursor (RPC get_activity_history_page)
 *   e indicadores individuais reais (RPC get_individual_activity_indicators).
 * - Nunca exibir dados demonstrativos (Lucas Skalee, Nível 24, 2.450 XP, 98,4%) em rotas operacionais.
 * - Garantir sanitização de URLs de avatar e isolamento de preferência de loja por userId + organizationId.
 * - Não conceder XP real nem recompensas fictícias nesta etapa.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.55.0";
import { INITIAL_TROPHIES, INITIAL_SKALITO_CATALOG } from "./mockData.js";

const SUPABASE_URL = "https://scetuqugfbhozikridaw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RUy69LJc14uWrn0H9WgvKQ_ebicHtdN";

const DEFAULT_TIMEZONE = "America/Campo_Grande";
const SELECTED_STORE_PREFIX = "skalee.conquistas.selectedStore.v1";

/**
 * Curva progressiva inicial v1-homolog (Seção 5.5 aprovada na Etapa 2.1).
 * Mantida configurável/versionada; nenhum XP real é concedido na Etapa 2.1.
 */
export const APPROVED_XP_CURVE_V1 = {
  versionCode: "v1-homolog",
  getXpRequiredForLevel(level) {
    const lvl = Math.max(1, Number(level) || 1);
    if (lvl <= 5) return 150 + (lvl - 1) * 50; // 150..350
    if (lvl <= 10) return 450 + (lvl - 6) * 50; // 450..650
    if (lvl <= 20) return 750 + (lvl - 11) * 50; // 750..1200
    if (lvl <= 30) return 1350 + (lvl - 21) * 100; // 1350..2250
    if (lvl <= 40) return 2400 + (lvl - 31) * 150; // 2400..3750
    if (lvl <= 50) return 4000 + (lvl - 41) * 200; // 4000..5800
    return 6500; // Lenda Skalee 51+
  }
};

export const OPERATIONAL_ROLE_LABELS = {
  platform_admin: "Administrador Skalee",
  controller: "Controladoria",
  store_manager: "Gerente de Unidade",
  promoter: "Promotor",
  viewer: "Visualizador",
  operator: "Colaborador"
};

export const ACTIVITY_EVENT_TYPES = [
  { id: "PRODUCT_CREATED", label: "Cadastro de produto", icon: "create", tone: "info" },
  { id: "VERIFICATION_COMPLETED", label: "Conferência realizada", icon: "verify", tone: "success" },
  { id: "VERIFICATION_REVERSED", label: "Conferência desmarcada", icon: "reverse", tone: "warning" },
  { id: "QUANTITY_UPDATED", label: "Quantidade alterada", icon: "quantity", tone: "info" },
  { id: "EXPIRATION_DATE_UPDATED", label: "Validade corrigida", icon: "calendar", tone: "info" },
  { id: "OFFER_ENABLED", label: "Produto marcado em oferta", icon: "offer", tone: "info" },
  { id: "OFFER_DISABLED", label: "Produto retirado de oferta", icon: "offer_off", tone: "neutral" },
  { id: "LOT_COMPLETED", label: "Lote concluído", icon: "complete", tone: "success" },
  { id: "LOT_REOPENED", label: "Lote reaberto", icon: "reopen", tone: "warning" },
  { id: "PRODUCT_DELETED", label: "Exclusão autorizada", icon: "delete", tone: "danger" },
  { id: "CHECKLIST_COMPLETED", label: "Checklist concluído", icon: "checklist", tone: "success" },
  { id: "CHECKLIST_REOPENED", label: "Checklist reaberto", icon: "checklist_reopen", tone: "warning" }
];

export const ACTIVITY_EVENT_META = Object.fromEntries(
  ACTIVITY_EVENT_TYPES.map((item) => [item.id, item])
);

export const EMPTY_ACTIVITY_INDICATORS = Object.freeze({
  reference_operational_date: null,
  valid_verifications_today: 0,
  valid_verifications_week: 0,
  valid_verifications_month: 0,
  distinct_lots_verified_today: 0,
  distinct_lots_verified_month: 0,
  total_verification_actions_month: 0,
  reversed_verifications_month: 0,
  products_created_month: 0,
  quantity_updates_month: 0,
  lots_completed_month: 0,
  lots_reopened_month: 0,
  checklist_participations_month: 0,
  checklists_closed_by_user_month: 0,
  total_events_month: 0,
  audited_quality_score: null,
  xp_engine_active: false,
  store_collective_verified_lots_today: 0
});

let sharedClient = null;

export function getConquistasSupabaseClient() {
  if (!sharedClient) {
    sharedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return sharedClient;
}

export function sanitizeAvatarUrl(rawUrl) {
  const value = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch (_) {
    return null;
  }
  return null;
}

export function computeInitials(fullName, email = "") {
  const source = String(fullName || "").trim() || String(email || "").split("@")[0].trim();
  if (!source) return "SK";
  const parts = source
    .replace(/[._-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatFallbackDisplayName(email) {
  const local = String(email || "").split("@")[0].trim();
  if (!local) return "Colaborador Skalee";
  return local
    .replace(/[._-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function selectedStoreStorageKey(userId, organizationId) {
  if (!userId) return null;
  const org = organizationId ? String(organizationId).trim() : "default_org";
  return `${SELECTED_STORE_PREFIX}:${userId}:${org}`;
}

export function readScopedSelectedLocationId(userId, organizationId = null) {
  if (!userId) return null;
  try {
    const exactKey = selectedStoreStorageKey(userId, organizationId);
    if (exactKey) {
      const exact = localStorage.getItem(exactKey);
      if (exact) return exact;
    }
    const prefix = `${SELECTED_STORE_PREFIX}:${userId}:`;
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const val = localStorage.getItem(k);
        if (val) return val;
      }
    }
  } catch (_) {}
  return null;
}

export function writeScopedSelectedLocationId(userId, organizationId, locationId) {
  if (!userId) return;
  try {
    const key = selectedStoreStorageKey(userId, organizationId);
    if (!key) return;
    if (locationId) {
      localStorage.setItem(key, String(locationId));
    } else {
      localStorage.removeItem(key);
    }
  } catch (_) {}
}

export function clearConquistasUserCache(userId = null) {
  try {
    if (typeof localStorage === "undefined") return;
    const prefix = userId ? `${SELECTED_STORE_PREFIX}:${userId}:` : `${SELECTED_STORE_PREFIX}:`;
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        localStorage.removeItem(k);
      }
    }
  } catch (_) {}
}

function isRpcMissingError(error) {
  const code = String(error?.code || "").toUpperCase();
  const msg = String(error?.message || error?.details || "").toLowerCase();
  return code === "PGRST202" || code === "42883" || msg.includes("could not find the function") || msg.includes("does not exist");
}

function isSessionExpiredError(error) {
  const code = String(error?.code || "").toUpperCase();
  const status = Number(error?.status || error?.statusCode || 0);
  const msg = String(error?.message || "").toLowerCase();
  return (
    code === "PGRST301" ||
    code === "PGRST303" ||
    status === 401 ||
    /jwt expired|invalid jwt|auth session missing|refresh_token_not_found|session_not_found/i.test(msg)
  );
}

/**
 * Fallback somente-leitura usando estritamente tabelas reais do banco atual,
 * caso a migração SQL da Etapa 2.1 ainda não tenha sido aplicada no ambiente remoto.
 * Jamais retorna dados demonstrativos.
 */
async function loadFallbackRealIdentityFromTables(client, user, requestedLocationId = null) {
  const userId = user.id;
  const email = user.email || "";
  const accessRole = user.app_metadata?.access_role || "editor";
  const isAdmin = accessRole === "platform_admin";
  const isViewer = accessRole === "viewer";

  const [profileRes, membershipsRes, promoterRes, auditRes] = await Promise.allSettled([
    client.from("user_profiles").select("user_id,full_name,active,avatar_url").eq("user_id", userId).maybeSingle(),
    client.from("organization_memberships").select("organization_id,active,organizations(id,name,active)").eq("user_id", userId).eq("active", true),
    client.from("promoter_profiles").select("user_id,agency_organization_id,active").eq("user_id", userId).eq("active", true).maybeSingle(),
    client.from("audit_user_location_assignments").select("retail_location_id,active").eq("user_id", userId).eq("active", true)
  ]);

  let profileRow = profileRes.status === "fulfilled" && !profileRes.value.error ? profileRes.value.data : null;
  if (profileRes.status === "fulfilled" && profileRes.value.error) {
    const basicProfile = await client.from("user_profiles").select("user_id,full_name,active").eq("user_id", userId).maybeSingle();
    if (!basicProfile.error) profileRow = basicProfile.data;
  }

  const memberships = membershipsRes.status === "fulfilled" && !membershipsRes.value.error ? (membershipsRes.value.data || []) : [];
  const isPromoter = Boolean(promoterRes.status === "fulfilled" && !promoterRes.value.error && promoterRes.value.data?.active);
  const auditLocations = auditRes.status === "fulfilled" && !auditRes.value.error ? (auditRes.value.data || []) : [];
  const isController = auditLocations.length > 0;

  let locations = [];
  if (isPromoter) {
    const { data: promoLocs } = await client
      .from("promoter_location_assignments")
      .select("location_id")
      .eq("promoter_user_id", userId)
      .eq("active", true);
    const ids = [...new Set((promoLocs || []).map((r) => r.location_id).filter(Boolean))];
    if (ids.length > 0) {
      const { data: locRows } = await client
        .from("retail_locations")
        .select("id,code,name,retailer_organization_id,active,organizations(name)")
        .in("id", ids)
        .eq("active", true)
        .order("name");
      locations = locRows || [];
    }
  } else {
    const { data: locRows } = await client
      .from("retail_locations")
      .select("id,code,name,retailer_organization_id,active,organizations(name)")
      .eq("active", true)
      .order("name");
    locations = locRows || [];
  }

  const normalizedLocations = locations.map((l) => ({
    id: l.id,
    code: l.code || null,
    name: l.name,
    timezone: l.timezone || DEFAULT_TIMEZONE,
    organization_id: l.retailer_organization_id || null,
    organization_name: l.organizations?.name || null,
    is_primary: false,
    responsibility_role: isAdmin ? "platform_admin" : isController ? "controller" : isPromoter ? "promoter" : isViewer ? "viewer" : "operator"
  }));

  let selectedLocation = null;
  if (requestedLocationId) {
    selectedLocation = normalizedLocations.find((l) => l.id === requestedLocationId) || null;
  }
  if (!selectedLocation && normalizedLocations.length > 0) {
    selectedLocation = normalizedLocations[0];
  }

  let organization = null;
  if (selectedLocation?.organization_id) {
    organization = {
      id: selectedLocation.organization_id,
      name: selectedLocation.organization_name || "Empresa vinculada"
    };
  } else {
    const activeMembership = memberships.find((m) => m.organizations?.active !== false && m.organizations?.id);
    if (activeMembership?.organizations) {
      organization = {
        id: activeMembership.organizations.id,
        name: activeMembership.organizations.name
      };
    }
  }

  const fullName =
    String(profileRow?.full_name || "").trim() ||
    String(user.user_metadata?.full_name || "").trim() ||
    formatFallbackDisplayName(email);

  const operationalRole = isAdmin
    ? "platform_admin"
    : isController
      ? "controller"
      : isPromoter
        ? "promoter"
        : isViewer
          ? "viewer"
          : "operator";

  return {
    user_id: userId,
    email,
    full_name: fullName,
    avatar_url: sanitizeAvatarUrl(profileRow?.avatar_url || user.user_metadata?.avatar_url || null),
    account_enabled: profileRow?.active !== false,
    access_role: accessRole,
    operational_role: operationalRole,
    is_admin: isAdmin,
    is_controller: isController,
    is_manager: false,
    is_promoter: isPromoter,
    is_viewer: isViewer,
    organization,
    selected_location: selectedLocation,
    allowed_locations: normalizedLocations,
    sector: null,
    work_schedule: null,
    active_absence: null,
    progression: {
      level: 1,
      rank_id: "aprendiz",
      rank_name: "Aprendiz",
      xp_total: 0,
      xp_current: 0,
      xp_required: APPROVED_XP_CURVE_V1.getXpRequiredForLevel(1),
      unlocked_achievements: 0,
      total_achievements: INITIAL_TROPHIES.length,
      streak_days: 0,
      best_streak_days: 0,
      quality_score: null,
      validated_checks_month: 0
    },
    xp_curve_version: APPROVED_XP_CURVE_V1.versionCode,
    feature_flags: {
      xp_engine_active: false,
      missions_engine_active: false,
      ranking_engine_active: false,
      historical_migration_executed: false
    },
    source: "tables_fallback"
  };
}

/**
 * Carrega a identidade real do usuário autenticado via Supabase Auth (chaveado por UUID).
 * Retorna { authenticated: false, reason } quando sem sessão ou sessão expirada.
 */
export async function loadAuthenticatedIdentityContext({ selectedLocationId = null, clientOverride = null } = {}) {
  const client = clientOverride || getConquistasSupabaseClient();

  try {
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) {
      return { authenticated: false, reason: isSessionExpiredError(sessionError) ? "session_expired" : "auth_error", error: sessionError.message };
    }
    let session = sessionData?.session || null;
    if (!session?.user) {
      return { authenticated: false, reason: "no_session" };
    }

    const expiresAtMs = Number(session.expires_at || 0) * 1000;
    if (expiresAtMs && expiresAtMs <= Date.now() + 60_000) {
      const { data: refreshed, error: refreshErr } = await client.auth.refreshSession();
      if (refreshErr || !refreshed?.session?.user) {
        await client.auth.signOut({ scope: "local" }).catch(() => {});
        return { authenticated: false, reason: "session_expired" };
      }
      session = refreshed.session;
    }

    const user = session.user;
    const savedLocId = selectedLocationId || readScopedSelectedLocationId(user.id);

    const { data: rpcData, error: rpcError } = await client.rpc("get_conquistas_identity_context", {
      p_selected_location_id: savedLocId || null
    });

    if (!rpcError && rpcData && rpcData.user_id === user.id) {
      const normalized = {
        ...rpcData,
        avatar_url: sanitizeAvatarUrl(rpcData.avatar_url),
        source: "etapa2_1_rpc"
      };
      if (normalized.selected_location?.id) {
        writeScopedSelectedLocationId(user.id, normalized.organization?.id || null, normalized.selected_location.id);
      }
      return { authenticated: true, identity: normalized };
    }

    if (rpcError && isSessionExpiredError(rpcError)) {
      return { authenticated: false, reason: "session_expired" };
    }

    if (rpcError && !isRpcMissingError(rpcError)) {
      console.warn("[CONQUISTAS_IDENTITY] RPC indisponível ou erro controlado, usando fallback de tabelas reais:", rpcError.message);
    }

    const fallbackIdentity = await loadFallbackRealIdentityFromTables(client, user, savedLocId);
    if (fallbackIdentity.selected_location?.id) {
      writeScopedSelectedLocationId(user.id, fallbackIdentity.organization?.id || null, fallbackIdentity.selected_location.id);
    }
    return { authenticated: true, identity: fallbackIdentity };
  } catch (err) {
    return {
      authenticated: false,
      reason: isSessionExpiredError(err) ? "session_expired" : "unexpected_error",
      error: err?.message || "Falha ao validar sessão."
    };
  }
}

/**
 * Constrói o estado operacional limpo da Central de Conquistas a partir da identidade real.
 * Garante: Nível 1, Patente Aprendiz, 0 XP, 0 conquistas, sem Lucas Skalee nem indicadores fictícios.
 */
export function buildRealConquistasState(identity) {
  const prog = identity?.progression || {};
  const level = Math.max(1, Number(prog.level) || 1);
  const xpRequired = Number(prog.xp_required) || APPROVED_XP_CURVE_V1.getXpRequiredForLevel(level);
  const fullName = String(identity?.full_name || "").trim() || formatFallbackDisplayName(identity?.email || "");
  const avatarUrl = sanitizeAvatarUrl(identity?.avatar_url);
  const initials = computeInitials(fullName, identity?.email || "");
  const organizationName = identity?.organization?.name || "Empresa não vinculada";
  const organizationId = identity?.organization?.id || null;
  const selectedLoc = identity?.selected_location || null;
  const storeName = selectedLoc?.name || "Loja não vinculada";
  const storeTimezone = selectedLoc?.timezone || DEFAULT_TIMEZONE;
  const sectorName = identity?.sector?.name || "Sem setor vinculado";
  const operationalRole = identity?.operational_role || "operator";

  return {
    mode: "real",
    identity,
    profile: {
      userId: identity?.user_id || null,
      email: identity?.email || "",
      name: fullName,
      initials,
      avatarUrl,
      organizationId,
      organizationName,
      storeId: selectedLoc?.id || null,
      store: storeName,
      timezone: storeTimezone,
      sectorId: identity?.sector?.id || null,
      sector: sectorName,
      operationalRole,
      operationalRoleLabel: OPERATIONAL_ROLE_LABELS[operationalRole] || "Colaborador",
      allowedLocations: Array.isArray(identity?.allowed_locations) ? identity.allowed_locations : [],
      workSchedule: identity?.work_schedule || null,
      activeAbsence: identity?.active_absence || null,
      level,
      xpTotal: Number(prog.xp_total) || 0,
      xpCurrent: Number(prog.xp_current) || 0,
      xpRequired,
      streakDays: Number(prog.streak_days) || 0,
      bestStreak: Number(prog.best_streak_days) || 0,
      qualityScore: prog.quality_score === null || prog.quality_score === undefined ? null : Number(prog.quality_score),
      validatedChecksMonth: Number(prog.validated_checks_month) || 0,
      xpCurveVersion: identity?.xp_curve_version || APPROVED_XP_CURVE_V1.versionCode
    },
    // Catálogo oficial das 15 conquistas com estado inicial 100% real (0 desbloqueios, 0 progresso fictício)
    trophies: INITIAL_TROPHIES.map((t) => ({
      ...t,
      current: 0,
      unlocked: false,
      revealed: false,
      unlockedAt: null,
      unlockRate: null
    })),
    // Preparado para motor de missões (Etapa 2.4) — sem dados fictícios
    missions: [],
    // Preparado para ranking real por empresa/loja (Etapa 2.7) — sem nomes fictícios
    rankingData: {
      individual: { semanal: [], mensal: [], geral: [] },
      setor: { semanal: [], mensal: [], geral: [] },
      loja: { semanal: [], mensal: [], geral: [] }
    },
    // Catálogo oficial do Skalito com estado inicial real (0 recompensas fictícias desbloqueadas)
    skalitoCatalog: INITIAL_SKALITO_CATALOG.map((item) => ({
      ...item,
      unlocked: false
    })),
    equipped: {
      hat: null,
      eyewear: null,
      accessory: null,
      appearance: null,
      aura: null,
      effect: null,
      emblem: null
    },
    previewingItemId: null,
    recentlyUnlockedIds: [],
    // Histórico demonstrativo (usado apenas no modo laboratório; no modo real usa historyState paginado)
    history: [],
    activityIndicators: { ...EMPTY_ACTIVITY_INDICATORS },
    activityIndicatorsLoaded: false,
    activityIndicatorsUnavailable: false,
    historyState: {
      items: [],
      limit: 20,
      hasMore: false,
      nextCursor: null,
      loading: false,
      loadingMore: false,
      loaded: false,
      unavailable: false,
      error: null,
      referenceOperationalDate: null,
      availableSectors: [],
      filters: {
        period: "all",
        locationId: selectedLoc?.id || "",
        sectorId: "",
        productQuery: "",
        eventType: "all",
        status: "all"
      }
    },
    activeTab: "visao-geral",
    trophyFilter: "todos",
    rankingScope: "individual",
    rankingPeriod: "semanal",
    skalitoCategory: "todos",
    animationsEnabled: true,
    forceSvgFallback: false,
    labDrawerOpen: false,
    qaDrawerOpen: false,
    mobileNavOpen: false,
    viewportPreset: "desktop",
    activeQaScenario: null,
    trophyStudioOpen: false,
    studioRarity: "platina",
    studioUnlockState: "unlocked",
    studioLighting: "standard",
    studioAutoRotate: true,
    studioParticles: true,
    studioQuality: "high",
    studioShowFullRef: false,
    studioViewPreset: "front"
  };
}

function formatIsoDateBr(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatUnitsPt(qty) {
  if (qty === null || qty === undefined || Number.isNaN(Number(qty))) return "—";
  const n = Number(qty);
  return `${n.toLocaleString("pt-BR")} ${Math.abs(n) === 1 ? "unidade" : "unidades"}`;
}

/**
 * Gera descrição clara das alterações de cada evento operacional para a linha do tempo.
 */
export function formatActivityChangeSummary(event) {
  if (!event) return "";
  const type = event.event_type;
  const meta = event.metadata && typeof event.metadata === "object" ? event.metadata : {};

  if (type === "QUANTITY_UPDATED") {
    return `Quantidade anterior: ${formatUnitsPt(event.previous_qty)}. Quantidade atual: ${formatUnitsPt(event.new_qty)}.`;
  }
  if (type === "EXPIRATION_DATE_UPDATED") {
    return `Validade anterior: ${formatIsoDateBr(event.previous_expiry_date)}. Validade atual: ${formatIsoDateBr(event.new_expiry_date)}.`;
  }
  if (type === "PRODUCT_CREATED") {
    const parts = [];
    if (event.new_qty !== null && event.new_qty !== undefined) {
      parts.push(`Quantidade inicial: ${formatUnitsPt(event.new_qty)}`);
    }
    if (event.new_expiry_date) {
      parts.push(`Validade: ${formatIsoDateBr(event.new_expiry_date)}`);
    }
    return parts.length > 0 ? `${parts.join(" · ")}.` : "Novo lote registrado na unidade.";
  }
  if (type === "VERIFICATION_COMPLETED") {
    if (event.event_status === "reversed") {
      return "Conferência registrada e posteriormente desmarcada (trilha preservada).";
    }
    return "Conferência individual registrada no dia operacional.";
  }
  if (type === "VERIFICATION_REVERSED") {
    return event.change_reason
      ? `Conferência anterior desmarcada · ${event.change_reason}.`
      : "Conferência anterior desmarcada sem apagar o registro original.";
  }
  if (type === "OFFER_ENABLED") {
    return "Lote sinalizado como produto em oferta.";
  }
  if (type === "OFFER_DISABLED") {
    return "Sinalização de oferta removida do lote.";
  }
  if (type === "LOT_COMPLETED") {
    if (event.event_status === "reversed") {
      return "Lote encerrado e reaberto posteriormente (histórico preservado).";
    }
    return event.change_reason
      ? `Lote concluído · ${event.change_reason}.`
      : "Lote encerrado na operação diária.";
  }
  if (type === "LOT_REOPENED") {
    return event.change_reason
      ? `Lote reaberto · ${event.change_reason}.`
      : "Lote reaberto para nova conferência.";
  }
  if (type === "PRODUCT_DELETED") {
    const qtyInfo = event.previous_qty !== null && event.previous_qty !== undefined
      ? ` (${formatUnitsPt(event.previous_qty)})`
      : "";
    return `Exclusão autorizada${qtyInfo} com histórico integral preservado.`;
  }
  if (type === "CHECKLIST_COMPLETED") {
    const collective = Number(meta.collective_verified_lots ?? event.new_qty ?? 0);
    const individual = Number(meta.actor_verified_lots ?? 0);
    return `Checklist da unidade concluído: ${collective} lotes conferidos pela equipe (${individual} por você).`;
  }
  if (type === "CHECKLIST_REOPENED") {
    return event.change_reason
      ? `Checklist reaberto · ${event.change_reason}.`
      : "Checklist reaberto após alteração nas conferências do dia.";
  }
  return event.change_reason || "Atividade operacional registrada.";
}

function parseYmdToUtcDayNumber(ymd) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Math.floor(ms / 86_400_000);
}

/**
 * Agrupa eventos operacionais nos 4 blocos oficiais:
 * Hoje, Ontem, Últimos sete dias, Períodos anteriores.
 */
export function groupActivityEventsByPeriod(items, referenceOperationalDate = null) {
  const refYmd =
    referenceOperationalDate ||
    new Date().toISOString().slice(0, 10);
  const refDay = parseYmdToUtcDayNumber(refYmd);

  const buckets = {
    today: { key: "today", label: "Hoje", items: [] },
    yesterday: { key: "yesterday", label: "Ontem", items: [] },
    last7: { key: "last7", label: "Últimos sete dias", items: [] },
    older: { key: "older", label: "Períodos anteriores", items: [] }
  };

  (Array.isArray(items) ? items : []).forEach((item) => {
    const opDate = item?.operational_date || String(item?.server_recorded_at || "").slice(0, 10);
    const itemDay = parseYmdToUtcDayNumber(opDate);
    if (refDay === null || itemDay === null) {
      buckets.older.items.push(item);
      return;
    }
    const diff = refDay - itemDay;
    if (diff <= 0) {
      buckets.today.items.push(item);
    } else if (diff === 1) {
      buckets.yesterday.items.push(item);
    } else if (diff <= 6) {
      buckets.last7.items.push(item);
    } else {
      buckets.older.items.push(item);
    }
  });

  return [buckets.today, buckets.yesterday, buckets.last7, buckets.older].filter(
    (group) => group.items.length > 0
  );
}

/**
 * Consulta paginada server-side do histórico operacional (Etapa 2.2).
 * Limite padrão 20 itens por página com cursor (recorded_at, id).
 */
export async function loadActivityHistoryPage({
  limit = 20,
  cursor = null,
  period = "all",
  locationId = null,
  sectorId = null,
  productQuery = "",
  eventType = "all",
  status = "all",
  targetUserId = null,
  includeTeam = false,
  clientOverride = null
} = {}) {
  const client = clientOverride || getConquistasSupabaseClient();
  try {
    const { data, error } = await client.rpc("get_activity_history_page", {
      p_limit: Math.max(1, Math.min(Number(limit) || 20, 50)),
      p_cursor_recorded_at: cursor?.recorded_at || null,
      p_cursor_id: cursor?.id || null,
      p_period: period || "all",
      p_location_id: locationId || null,
      p_sector_id: sectorId || null,
      p_product_query: String(productQuery || "").trim() || null,
      p_event_type: eventType && eventType !== "all" ? eventType : null,
      p_status: status && status !== "all" ? status : null,
      p_target_user_id: targetUserId || null,
      p_include_team: Boolean(includeTeam)
    });

    if (error) {
      if (isSessionExpiredError(error)) {
        return { ok: false, sessionExpired: true, items: [], hasMore: false, nextCursor: null, error: error.message };
      }
      if (isRpcMissingError(error)) {
        return { ok: true, unavailable: true, items: [], hasMore: false, nextCursor: null, referenceOperationalDate: null };
      }
      return { ok: false, unavailable: false, items: [], hasMore: false, nextCursor: null, error: error.message };
    }

    return {
      ok: true,
      unavailable: false,
      items: Array.isArray(data?.items) ? data.items : [],
      limit: Number(data?.limit) || 20,
      hasMore: Boolean(data?.has_more),
      nextCursor: data?.next_cursor || null,
      referenceOperationalDate: data?.reference_operational_date || null
    };
  } catch (err) {
    return {
      ok: false,
      sessionExpired: isSessionExpiredError(err),
      items: [],
      hasMore: false,
      nextCursor: null,
      error: err?.message || "Falha ao consultar histórico operacional."
    };
  }
}

/**
 * Consulta os indicadores individuais reais (diferenciando atividades registradas de resultados validados).
 */
export async function loadIndividualActivityIndicators({
  locationId = null,
  targetUserId = null,
  clientOverride = null
} = {}) {
  const client = clientOverride || getConquistasSupabaseClient();
  try {
    const { data, error } = await client.rpc("get_individual_activity_indicators", {
      p_location_id: locationId || null,
      p_target_user_id: targetUserId || null
    });

    if (error) {
      if (isSessionExpiredError(error)) {
        return { ok: false, sessionExpired: true, indicators: { ...EMPTY_ACTIVITY_INDICATORS } };
      }
      if (isRpcMissingError(error)) {
        return { ok: true, unavailable: true, indicators: { ...EMPTY_ACTIVITY_INDICATORS } };
      }
      return { ok: false, unavailable: false, indicators: { ...EMPTY_ACTIVITY_INDICATORS }, error: error.message };
    }

    return {
      ok: true,
      unavailable: false,
      indicators: { ...EMPTY_ACTIVITY_INDICATORS, ...(data || {}) }
    };
  } catch (err) {
    return {
      ok: false,
      sessionExpired: isSessionExpiredError(err),
      indicators: { ...EMPTY_ACTIVITY_INDICATORS },
      error: err?.message || "Falha ao carregar indicadores individuais."
    };
  }
}

/**
 * Lista setores autorizados (respeitando RLS) para filtro do histórico.
 */
export async function loadAuthorizedSectorsForLocation({ locationId = null, clientOverride = null } = {}) {
  const client = clientOverride || getConquistasSupabaseClient();
  try {
    let query = client
      .from("sectors")
      .select("id,name,retail_location_id,active")
      .eq("active", true)
      .order("name");
    if (locationId) {
      query = query.eq("retail_location_id", locationId);
    }
    const { data, error } = await query;
    if (error) return [];
    return Array.isArray(data) ? data : [];
  } catch (_) {
    return [];
  }
}

