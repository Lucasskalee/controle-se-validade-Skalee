/**
 * Skalee Conquistas — Etapa 2.1 (Fundação Organizacional e Identidade Individual)
 * Controlador principal da Central de Conquistas em /conquistas-lab.
 * Modo operacional: identidade real autenticada pelo UUID do Supabase Auth,
 * isolamento por empresa/loja/setor e zero dados demonstrativos.
 * Modo laboratório: restrito explicitamente a ?labMode=1 em ambiente local ou simulador de viewport.
 */

import "../skalito-black-glass/SkalitoBlackGlass.js";
import {
  RARITIES,
  RANKS,
  RANKING_DATA,
  SKALITO_CATEGORIES,
  QA_SCENARIOS,
  VIEWPORT_PRESETS,
  createInitialDemoState,
  getRankForLevel,
  getNextRankForLevel,
  getXpRequirementForLevel
} from "./mockData.js";
import { renderRankEmblemSvg } from "./rankEmblems.js";
import {
  renderTrophySnapshot,
  InteractiveTrophyStage,
  getSharedTrophyEngine,
  getTrophyStudioEngine,
  getStudioLightingPresets,
  UNLOCK_VISUAL_STATES,
  isConstrainedMobileDevice
} from "./trophy3dRenderer.js";
import {
  resolveSkalitoLoadout,
  buildCustomizedSkalitoStageHtml,
  syncSkalitoOverlay,
  skalitoSyncManager
} from "./skalitoCustomizer.js";
import { UnlockCelebrationController } from "./unlockOverlay.js";
import {
  loadAuthenticatedIdentityContext,
  buildRealConquistasState,
  writeScopedSelectedLocationId,
  clearConquistasUserCache,
  getConquistasSupabaseClient,
  sanitizeAvatarUrl,
  ACTIVITY_EVENT_TYPES,
  ACTIVITY_EVENT_META,
  formatActivityChangeSummary,
  groupActivityEventsByPeriod,
  loadActivityHistoryPage,
  loadIndividualActivityIndicators,
  loadAuthorizedSectorsForLocation
} from "./conquistasIdentityService.js";

const TABS = [
  { id: "visao-geral", label: "Visão geral" },
  { id: "meus-trofeus", label: "Meus troféus" },
  { id: "missoes", label: "Missões" },
  { id: "ranking", label: "Ranking" },
  { id: "meu-skalito", label: "Meu Skalito" },
  { id: "historico", label: "Histórico" }
];

const TROPHY_FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "desbloqueados", label: "Desbloqueados" },
  { id: "bloqueados", label: "Bloqueados" },
  { id: "em-progresso", label: "Em progresso" },
  { id: "bronze", label: "Bronze", color: RARITIES.bronze.color },
  { id: "prata", label: "Prata", color: RARITIES.prata.color },
  { id: "ouro", label: "Ouro", color: RARITIES.ouro.color },
  { id: "platina", label: "Platina", color: RARITIES.platina.color },
  { id: "secreto", label: "Secretos", color: RARITIES.secreto.color }
];

function formatNumber(n) {
  return Number(n || 0).toLocaleString("pt-BR");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isLocalDevHost() {
  const host = String(window.location.hostname || "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host.endsWith(".local");
}

function formatScheduleSummary(schedule) {
  if (!schedule) return "";
  const rawPattern = schedule.pattern || schedule.schedule_pattern || schedule.schedule_type || "5x2";
  const typeLabel = rawPattern === "5x2" ? "5×2" : String(rawPattern);
  const start = (schedule.shift_start || schedule.workday_start) ? String(schedule.shift_start || schedule.workday_start).slice(0, 5) : "08:00";
  const end = (schedule.shift_end || schedule.workday_end) ? String(schedule.shift_end || schedule.workday_end).slice(0, 5) : "17:00";
  return `Escala ${typeLabel} · ${start} às ${end}`;
}

function formatAbsenceTypeLabel(absenceType) {
  const map = {
    day_off: "Folga programada",
    vacation: "Férias",
    medical_leave: "Afastamento justificado",
    company_holiday: "Feriado",
    other: "Ausência justificada",
    folga: "Folga programada",
    ferias: "Férias",
    afastamento: "Afastamento justificado",
    licenca: "Licença",
    feriado: "Feriado"
  };
  return map[absenceType] || "Ausência registrada";
}

function getTodayFormatted() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getTimeFormatted() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  return `Agora · ${hh}:${mi}`;
}

function renderMissionIconSvg(iconKey) {
  const paths = {
    checklist: `<path d="M9 11l3 3 7-7"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>`,
    pvps: `<path d="M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9H3m9 9a9 9 0 0 1-9-9m9 9c1.66 0 3-4.03 3-9s-1.34-9-3-9m0 18c-1.66 0-3-4.03-3-9s1.34-9 3-9"/>`,
    shield: `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>`,
    streak: `<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>`,
    batch: `<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.27 6.96L12 12.01l8.73-5.05"/><path d="M12 22.08V12"/>`,
    audit: `<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/><path d="M8.5 11l1.8 1.8 3.2-3.4"/>`
  };
  return `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      ${paths[iconKey] || paths.shield}
    </svg>
  `;
}

function renderLockSvg() {
  return `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2"/>
      <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
    </svg>
  `;
}

function renderTrophyNavIcon() {
  return `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
      <path d="M4 22h16"/>
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
    </svg>
  `;
}

function renderActivityEventIconSvg(iconKey) {
  const paths = {
    create: `<path d="M12 5v14"/><path d="M5 12h14"/>`,
    verify: `<path d="M20 6L9 17l-5-5"/>`,
    reverse: `<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>`,
    quantity: `<path d="M12 3v18"/><path d="M5 8h14"/><path d="M5 16h14"/>`,
    calendar: `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>`,
    offer: `<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>`,
    offer_off: `<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="4" y1="4" x2="20" y2="20"/>`,
    complete: `<circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/>`,
    reopen: `<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>`,
    delete: `<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>`,
    checklist: `<path d="M9 11l3 3 7-7"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>`,
    checklist_reopen: `<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>`
  };
  return `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      ${paths[iconKey] || paths.verify}
    </svg>
  `;
}

function formatEventDateTime(isoStr, timeZone = "America/Campo_Grande") {
  if (!isoStr) return "—";
  try {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return String(isoStr);
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: timeZone || "America/Campo_Grande",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(dt);
  } catch (_) {
    return String(isoStr).slice(0, 16).replace("T", " ");
  }
}

class ConquistasLabApp {
  constructor() {
    this.urlParams = new URLSearchParams(window.location.search);
    this.isViewportSimChild = this.urlParams.get("viewportSim") === "1";
    this.simDeviceId = this.urlParams.get("simDevice") || "";
    this.isLabMode = this.isViewportSimChild || (this.urlParams.get("labMode") === "1" && isLocalDevHost());

    this.authStatus = this.isLabMode ? "authenticated" : "loading";
    this.authReason = null;
    this.activeUserId = null;
    this.authSubscription = null;
    this.isSwitchingStore = false;

    this.state = this.isLabMode ? createInitialDemoState() : buildRealConquistasState(null);
    const initialThemeParam = this.urlParams.get("simTheme");
    if (initialThemeParam === "light" || initialThemeParam === "dark") {
      this.theme = initialThemeParam;
      document.documentElement.setAttribute("data-theme", this.theme);
    } else {
      this.theme = this.resolveSystemTheme();
      document.documentElement.setAttribute("data-theme", this.theme);
    }

    if (this.isViewportSimChild) {
      document.documentElement.setAttribute("data-viewport-sim", "1");
      const preset = VIEWPORT_PRESETS.find((p) => p.id === this.simDeviceId);
      if (preset) {
        document.documentElement.style.setProperty("--sk-sim-safe-top", `${preset.safeTop}px`);
        document.documentElement.style.setProperty("--sk-sim-safe-bottom", `${preset.safeBottom}px`);
      }
    }

    this.studioSkalitoState = "idle";
    this.modalStage = null;
    this.studioGoldStage = null;
    this.studioLegacyStage = null;
    this.openModalTrophyId = null;
    this.levelFlashTimer = 0;
    this.trophyObserver = null;

    this.rootEl = document.getElementById("conquistasLabRoot");
    this.modalHostEl = document.getElementById("conquistasModalHost");
    this.unlockHostEl = document.getElementById("conquistasUnlockHost");

    this.bootDeferred = this.isBootOverlayPending();
    this.bootReleaseTimer = 0;
    this.engine = null;
    if (!this.bootDeferred) {
      this.ensureTrophyEngine();
    }

    this.unlockController = new UnlockCelebrationController(this.unlockHostEl);
    this.renderShell();
    this.bindGlobalEvents();
    this.bindViewportSimBridge();

    if (this.isLabMode) {
      const initialScenario = this.urlParams.get("simScenario");
      if (initialScenario && QA_SCENARIOS.some((s) => s.id === initialScenario) && initialScenario !== "perfil-inicial") {
        this.applyQaScenario(initialScenario);
      } else {
        this.renderAll();
      }
    } else {
      this.renderAll();
      this.bindRealAuthListener();
      this.bootstrapRealIdentity();
    }

    if (this.bootDeferred) {
      this.pauseLabSkalitosDuringBoot();
      this.bindBootCompleteRelease();
    }

    // Expor diagnósticos somente leitura para inspeção de homologação técnica
    window.__skaleeConquistasLab = {
      getDiagnostics: () => ({
        mode: this.isLabMode ? "lab" : "real",
        authStatus: this.authStatus,
        authReason: this.authReason,
        userId: this.state?.profile?.userId || null,
        organizationId: this.state?.profile?.organizationId || null,
        storeId: this.state?.profile?.storeId || null,
        trophyEngine: this.engine ? this.engine.getDiagnostics() : null,
        bootDeferred: this.bootDeferred,
        activeTab: this.state.activeTab,
        theme: this.theme,
        level: this.state.profile.level,
        unlockedCount: this.getUnlockedCount(),
        animationsEnabled: this.state.animationsEnabled,
        forceSvgFallback: this.state.forceSvgFallback,
        viewportPreset: this.state.viewportPreset,
        isViewportSimChild: this.isViewportSimChild,
        mobileConstrained: isConstrainedMobileDevice()
      }),
      applyScenario: (id) => (this.isLabMode ? this.applyQaScenario(id) : undefined),
      setViewportPreset: (id) => (this.isLabMode ? this.setViewportPreset(id) : undefined)
    };
  }

  bindRealAuthListener() {
    if (this.isLabMode || this.authSubscription) return;
    try {
      const client = getConquistasSupabaseClient();
      const { data } = client.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || !session?.user) {
          const prevUid = this.activeUserId;
          clearConquistasUserCache(prevUid);
          this.activeUserId = null;
          this.authStatus = "unauthenticated";
          this.authReason = event === "SIGNED_OUT" ? "session_expired" : "no_session";
          this.state = buildRealConquistasState(null);
          this.closeTrophyModal();
          skalitoSyncManager.unregister("skCqHeroSkalito");
          skalitoSyncManager.unregister("skCqStudioSkalito");
          this.renderAll();
          return;
        }
        if (session.user.id !== this.activeUserId) {
          if (this.activeUserId) {
            clearConquistasUserCache(this.activeUserId);
          }
          this.bootstrapRealIdentity();
        }
      });
      this.authSubscription = data?.subscription || null;
    } catch (err) {
      console.warn("[CONQUISTAS_AUTH] Falha ao assinar eventos de autenticação:", err);
    }
  }

  async bootstrapRealIdentity({ selectedLocationId = null } = {}) {
    if (this.isLabMode) return;
    if (!selectedLocationId) {
      this.authStatus = "loading";
      this.authReason = null;
      this.renderAll();
    } else {
      this.isSwitchingStore = true;
    }

    const result = await loadAuthenticatedIdentityContext({ selectedLocationId });
    this.isSwitchingStore = false;

    if (!result.authenticated || !result.identity) {
      const prevUid = this.activeUserId;
      if (prevUid) clearConquistasUserCache(prevUid);
      this.activeUserId = null;
      this.authStatus = "unauthenticated";
      this.authReason = result.reason || "no_session";
      this.state = buildRealConquistasState(null);
      this.closeTrophyModal();
      skalitoSyncManager.unregister("skCqHeroSkalito");
      skalitoSyncManager.unregister("skCqStudioSkalito");
      this.renderAll();
      return;
    }

    const prevTab = this.state?.activeTab || "visao-geral";
    const prevFilter = this.state?.trophyFilter || "todos";
    const prevRankScope = this.state?.rankingScope || "individual";
    const prevRankPeriod = this.state?.rankingPeriod || "semanal";
    const prevSkCat = this.state?.skalitoCategory || "todos";
    const sameUser = this.activeUserId && this.activeUserId === result.identity.user_id;

    if (this.activeUserId && !sameUser) {
      clearConquistasUserCache(this.activeUserId);
      skalitoSyncManager.unregister("skCqHeroSkalito");
      skalitoSyncManager.unregister("skCqStudioSkalito");
    }

    this.activeUserId = result.identity.user_id;
    this.authStatus = "authenticated";
    this.authReason = null;
    this.state = buildRealConquistasState(result.identity);
    if (sameUser) {
      this.state.activeTab = prevTab;
      this.state.trophyFilter = prevFilter;
      this.state.rankingScope = prevRankScope;
      this.state.rankingPeriod = prevRankPeriod;
      this.state.skalitoCategory = prevSkCat;
    }

    this.renderAll();
    void this.loadRealOperationalData();
  }

  async loadRealOperationalData() {
    if (this.isLabMode || this.authStatus !== "authenticated" || !this.activeUserId) return;
    const expectedUserId = this.activeUserId;
    const locId = this.state?.profile?.storeId || null;

    const [indRes, sectors] = await Promise.all([
      loadIndividualActivityIndicators({ locationId: locId }),
      loadAuthorizedSectorsForLocation({ locationId: locId })
    ]);

    if (this.activeUserId !== expectedUserId) return;

    if (indRes.sessionExpired) {
      this.authStatus = "unauthenticated";
      this.authReason = "session_expired";
      this.state = buildRealConquistasState(null);
      this.renderAll();
      return;
    }

    if (indRes.ok) {
      this.state.activityIndicators = indRes.indicators;
      this.state.activityIndicatorsLoaded = true;
      this.state.activityIndicatorsUnavailable = Boolean(indRes.unavailable);
      this.state.profile.validatedChecksMonth = Number(indRes.indicators.valid_verifications_month || 0);
    }

    if (this.state.historyState) {
      this.state.historyState.availableSectors = Array.isArray(sectors) ? sectors : [];
    }

    this.renderHero();
    if (this.state.activeTab === "visao-geral") {
      this.renderActiveTabContent();
    } else if (this.state.activeTab === "historico") {
      await this.loadRealHistoryPage({ append: false });
    }
  }

  async loadRealHistoryPage({ append = false } = {}) {
    if (this.isLabMode || this.authStatus !== "authenticated" || !this.activeUserId) return;
    const hs = this.state?.historyState;
    if (!hs) return;
    if (append && (!hs.hasMore || !hs.nextCursor || hs.loadingMore)) return;
    if (!append && hs.loading) return;

    const expectedUserId = this.activeUserId;
    if (append) {
      hs.loadingMore = true;
    } else {
      hs.loading = true;
      hs.error = null;
    }
    if (this.state.activeTab === "historico") {
      this.renderActiveTabContent();
    }

    const f = hs.filters;
    const res = await loadActivityHistoryPage({
      limit: hs.limit || 20,
      cursor: append ? hs.nextCursor : null,
      period: f.period || "all",
      locationId: f.locationId || null,
      sectorId: f.sectorId || null,
      productQuery: f.productQuery || "",
      eventType: f.eventType || "all",
      status: f.status || "all"
    });

    if (this.activeUserId !== expectedUserId) return;

    hs.loading = false;
    hs.loadingMore = false;

    if (res.sessionExpired) {
      this.authStatus = "unauthenticated";
      this.authReason = "session_expired";
      this.state = buildRealConquistasState(null);
      this.renderAll();
      return;
    }

    if (!res.ok) {
      hs.error = res.error || "Não foi possível carregar o histórico operacional.";
      if (this.state.activeTab === "historico") this.renderActiveTabContent();
      return;
    }

    hs.loaded = true;
    hs.unavailable = Boolean(res.unavailable);
    hs.referenceOperationalDate = res.referenceOperationalDate || hs.referenceOperationalDate;
    hs.hasMore = Boolean(res.hasMore);
    hs.nextCursor = res.nextCursor || null;
    hs.items = append ? [...hs.items, ...res.items] : res.items;

    if (this.state.activeTab === "historico") {
      this.renderActiveTabContent();
    }
  }

  async updateHistoryFilter(field, value) {
    if (this.isLabMode || !this.state?.historyState) return;
    const hs = this.state.historyState;
    hs.filters[field] = value;
    if (field === "locationId") {
      hs.filters.sectorId = "";
      hs.availableSectors = await loadAuthorizedSectorsForLocation({ locationId: value || null });
    }
    hs.items = [];
    hs.nextCursor = null;
    hs.hasMore = false;
    await this.loadRealHistoryPage({ append: false });
  }

  async resetHistoryFilters() {
    if (this.isLabMode || !this.state?.historyState) return;
    const hs = this.state.historyState;
    const defaultLoc = this.state?.profile?.storeId || "";
    hs.filters = {
      period: "all",
      locationId: defaultLoc,
      sectorId: "",
      productQuery: "",
      eventType: "all",
      status: "all"
    };
    hs.availableSectors = await loadAuthorizedSectorsForLocation({ locationId: defaultLoc || null });
    hs.items = [];
    hs.nextCursor = null;
    hs.hasMore = false;
    await this.loadRealHistoryPage({ append: false });
  }

  async handleStoreChange(nextLocationId) {
    if (this.isLabMode || !nextLocationId || this.isSwitchingStore) return;
    const p = this.state?.profile;
    if (!p?.userId) return;
    const allowed = (p.allowedLocations || []).find((loc) => loc.id === nextLocationId);
    if (!allowed) return;
    writeScopedSelectedLocationId(p.userId, allowed.organization_id || p.organizationId, nextLocationId);
    await this.bootstrapRealIdentity({ selectedLocationId: nextLocationId });
  }

  isBootOverlayPending() {
    if (this.isViewportSimChild || this.urlParams.get("skipBoot") === "1") return false;
    if (window.__skaleeBootActive === true) return true;
    const overlay = document.getElementById("skaleeBootOverlay");
    return Boolean(overlay && !overlay.classList.contains("is-finished") && document.documentElement.dataset.skaleeBootState !== "done");
  }

  getLabSkalitoElements() {
    return document.querySelectorAll(
      "#conquistasLabRoot skalito-black-glass, #conquistasModalHost skalito-black-glass, #conquistasUnlockHost skalito-black-glass"
    );
  }

  pauseLabSkalitosDuringBoot() {
    this.getLabSkalitoElements().forEach((el) => {
      el.setPaused?.(true);
    });
  }

  ensureTrophyEngine() {
    if (this.engine) return this.engine;
    this.engine = getSharedTrophyEngine();
    this.engine.onLogoReady(() => {
      if (!this.bootDeferred) this.paintAllTrophyCanvases();
    });
    if (this.state.forceSvgFallback) {
      this.engine.setForceSvgFallback(true);
    }
    return this.engine;
  }

  bindBootCompleteRelease() {
    const release = () => {
      if (!this.bootDeferred) return;
      this.bootDeferred = false;
      if (this.bootReleaseTimer) {
        clearTimeout(this.bootReleaseTimer);
        this.bootReleaseTimer = 0;
      }
      window.removeEventListener("skalee:boot-complete", release);
      requestAnimationFrame(() => {
        this.ensureTrophyEngine();
        this.getLabSkalitoElements().forEach((el) => {
          el.setPaused?.(!this.state.animationsEnabled);
        });
        this.paintAllTrophyCanvases();
      });
    };

    window.addEventListener("skalee:boot-complete", release, { once: true });
    this.bootReleaseTimer = window.setTimeout(release, 4600);
  }

  bindViewportSimBridge() {
    window.addEventListener("message", (event) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || msg.source !== "skalee-conquistas-sim") return;

      if (msg.type === "set-theme" && (msg.theme === "dark" || msg.theme === "light")) {
        if (this.theme !== msg.theme) this.toggleTheme({ broadcast: false });
      } else if (msg.type === "apply-scenario" && msg.scenarioId) {
        this.applyQaScenario(msg.scenarioId, { broadcast: false });
      } else if (msg.type === "reset") {
        this.resetDemo({ broadcast: false });
      } else if (msg.type === "set-animations") {
        this.setAnimationsEnabled(Boolean(msg.enabled), { broadcast: false });
      } else if (msg.type === "set-svg-fallback") {
        this.setForceSvgFallback(Boolean(msg.enabled), { broadcast: false });
      }
    });

    window.addEventListener("storage", (event) => {
      if (this.isViewportSimChild) return;
      if (event.key === "skalee.theme" || event.key === "skalee_theme") {
        const nextTheme = this.resolveSystemTheme();
        if (nextTheme !== this.theme) {
          this.applyResolvedTheme(nextTheme, { persist: false, broadcast: true });
        }
      }
    });

    window.addEventListener("pageshow", () => {
      if (this.isViewportSimChild) return;
      const nextTheme = this.resolveSystemTheme();
      if (nextTheme !== this.theme) {
        this.applyResolvedTheme(nextTheme, { persist: false, broadcast: true });
      }
    });
  }

  resolveSystemTheme() {
    try {
      const sysTheme = localStorage.getItem("skalee.theme");
      if (sysTheme === "light") return "light";
      if (sysTheme === "auto") {
        return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      }
      if (sysTheme) return "dark";
      const legacy = localStorage.getItem("skalee_theme");
      if (legacy === "light" || legacy === "dark") return legacy;
    } catch {
      // ignore storage errors
    }
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  applyResolvedTheme(nextTheme, { persist = true, broadcast = true } = {}) {
    const normalized = nextTheme === "light" ? "light" : "dark";
    this.theme = normalized;
    document.documentElement.setAttribute("data-theme", this.theme);
    if (persist && !this.isViewportSimChild) {
      try {
        const prevSystem = localStorage.getItem("skalee.theme");
        if (this.theme === "light") {
          if (prevSystem && prevSystem !== "light" && prevSystem !== "auto") {
            localStorage.setItem("skalee.lastDarkTheme", prevSystem);
          }
          localStorage.setItem("skalee.theme", "light");
        } else {
          const restoredDark = localStorage.getItem("skalee.lastDarkTheme");
          const validDark = ["dark", "skalee-i", "industrial", "creative", "executive"];
          localStorage.setItem("skalee.theme", validDark.includes(restoredDark) ? restoredDark : "dark");
        }
        localStorage.setItem("skalee_theme", this.theme);
      } catch {
        // ignore storage errors
      }
    }
    this.renderShellTopbarActions();
    this.renderDrawers();
    this.renderMobileNavDrawer();
    this.getLabSkalitoElements().forEach((el) => {
      el.setTheme?.(this.theme);
    });
    if (broadcast) this.postToSimIframe({ type: "set-theme", theme: this.theme });
  }

  postToSimIframe(payload) {
    if (this.isViewportSimChild || this.state.viewportPreset === "desktop") return;
    const iframe = document.getElementById("skCqViewportIframe");
    if (iframe?.contentWindow) {
      iframe.contentWindow.postMessage({ source: "skalee-conquistas-sim", ...payload }, window.location.origin);
    }
  }

  setViewportPreset(presetId) {
    if (!this.isLabMode || this.isViewportSimChild) return;
    const valid = VIEWPORT_PRESETS.find((p) => p.id === presetId);
    if (!valid) return;
    this.state.viewportPreset = valid.id;
    this.renderDrawers();
    this.renderViewportSimulator();
  }

  renderViewportSimulator() {
    const simHost = document.getElementById("skCqViewportSimHost");
    const nativeContent = document.getElementById("skCqNativeWorkspaceContent");
    if (!simHost || !nativeContent) return;

    const preset = VIEWPORT_PRESETS.find((p) => p.id === this.state.viewportPreset);
    if (!preset || preset.id === "desktop") {
      simHost.hidden = true;
      simHost.innerHTML = "";
      if (!this.state.trophyStudioOpen) {
        nativeContent.hidden = false;
        this.paintAllTrophyCanvases();
      }
      return;
    }

    if (this.state.trophyStudioOpen) {
      this.state.trophyStudioOpen = false;
      this.destroyTrophyStudioStages();
      const studioHost = document.getElementById("skCqTrophyStudioHost");
      if (studioHost) {
        studioHost.hidden = true;
        studioHost.innerHTML = "";
      }
    }

    nativeContent.hidden = true;
    simHost.hidden = false;

    const params = new URLSearchParams({
      viewportSim: "1",
      skipBoot: "1",
      simDevice: preset.id,
      simTheme: this.theme,
      simScenario: this.state.activeQaScenario || "perfil-inicial"
    });
    const iframeSrc = `/conquistas-lab?${params.toString()}`;

    const existingIframe = document.getElementById("skCqViewportIframe");
    const existingDevice = simHost.dataset.activePreset;

    if (existingIframe && existingDevice === preset.id) {
      this.postToSimIframe({ type: "set-theme", theme: this.theme });
      return;
    }

    simHost.dataset.activePreset = preset.id;
    simHost.innerHTML = `
      <div class="sk-cq-sim-bar">
        <div class="sk-cq-sim-bar-info">
          <strong class="sk-cq-sim-device-title">${preset.label}</strong>
          <span class="sk-cq-sim-dims sk-cq-num">${preset.dims}</span>
          <span class="sk-cq-sim-badge">Viewport real (CSS/media queries nativas)</span>
        </div>
        <div class="sk-cq-sim-bar-actions">
          <button type="button" class="sk-cq-btn sk-cq-btn-subtle" data-action="reload-viewport-sim">Recarregar viewport</button>
          <button type="button" class="sk-cq-btn sk-cq-btn-primary" data-viewport-preset="desktop">Voltar ao Desktop nativo</button>
        </div>
      </div>

      <p class="sk-cq-sim-disclaimer">
        Esta prévia renderiza a interface real em um viewport isolado de ${preset.width} × ${preset.height} px (sem redução de escala do desktop). Todas as abas, carrosséis, drawers e modais funcionam normalmente aqui dentro. Observação: a simulação não substitui a validação física final no aparelho.
      </p>

      <div class="sk-cq-sim-stage">
        <div class="sk-cq-sim-bezel is-${preset.platform}" style="width:${preset.width + 20}px;">
          <div class="sk-cq-sim-bezel-top" aria-hidden="true">
            <span class="sk-cq-sim-notch"></span>
          </div>
          <iframe
            id="skCqViewportIframe"
            class="sk-cq-sim-iframe"
            src="${iframeSrc}"
            title="Simulador de viewport real — ${preset.label} (${preset.dims})"
            style="width:${preset.width}px;height:${preset.height}px;"
          ></iframe>
          <div class="sk-cq-sim-bezel-bottom" aria-hidden="true">
            <span class="sk-cq-sim-home-bar"></span>
          </div>
        </div>
      </div>
    `;
  }

  getUnlockedCount() {
    return this.state.trophies.filter((t) => t.unlocked).length;
  }

  getXpPercent() {
    const { xpCurrent, xpRequired } = this.state.profile;
    return Math.min(100, Math.round((xpCurrent / Math.max(1, xpRequired)) * 100));
  }

  getTrophyVisualState(trophy) {
    if (trophy.rarity === "secreto" && !trophy.revealed && !trophy.unlocked) {
      return { key: "secreto", label: "Secreto" };
    }
    if (trophy.unlocked) {
      if (this.state.recentlyUnlockedIds.includes(trophy.id)) {
        return { key: "recente", label: "Recém-conquistado" };
      }
      return { key: "desbloqueado", label: "Desbloqueado" };
    }
    const pct = (trophy.current / Math.max(1, trophy.target)) * 100;
    if (pct >= 70) {
      return { key: "proximo", label: "Próximo de desbloquear" };
    }
    if (pct > 0) {
      return { key: "progresso", label: "Em progresso" };
    }
    return { key: "bloqueado", label: "Bloqueado" };
  }

  flashXpLevelUp() {
    const panel = document.querySelector(".sk-cq-xp-panel");
    if (!panel || !this.state.animationsEnabled) return;
    panel.classList.remove("is-levelup-flash");
    void panel.offsetWidth;
    panel.classList.add("is-levelup-flash");
    clearTimeout(this.levelFlashTimer);
    this.levelFlashTimer = setTimeout(() => panel.classList.remove("is-levelup-flash"), 1400);
  }

  addXp(amount, sourceLabel) {
    const p = this.state.profile;
    let remaining = p.xpCurrent + amount;
    let leveledUp = false;
    const previousRank = getRankForLevel(p.level);

    while (remaining >= p.xpRequired) {
      remaining -= p.xpRequired;
      p.level += 1;
      p.xpRequired = getXpRequirementForLevel(p.level);
      leveledUp = true;
    }
    p.xpCurrent = remaining;

    const currentRank = getRankForLevel(p.level);
    if (leveledUp) {
      const rankChanged = previousRank.id !== currentRank.id;
      this.state.history.unshift({
        id: `h-lvl-${Date.now()}`,
        type: "level",
        rarity: rankChanged ? "platina" : "prata",
        title: rankChanged
          ? `Nova patente: ${currentRank.name} · Nível ${p.level}`
          : `Evolução para o Nível ${p.level} · ${currentRank.name}`,
        detail: rankChanged
          ? `Transição de ${previousRank.name} para ${currentRank.name} concluída.`
          : `Evolução acionada por ${sourceLabel}.`,
        xpDelta: `Nível ${p.level}`,
        date: getTimeFormatted()
      });
      return { newLevel: p.level, rank: currentRank, rankChanged, previousRank };
    }
    return null;
  }

  triggerHeroSkalitoCelebration(isLevelUp = false) {
    skalitoSyncManager.celebrate("skCqHeroSkalito", { isLevelUp, returnState: "idle" });
    if (this.state.activeTab === "meu-skalito") {
      skalitoSyncManager.celebrate("skCqStudioSkalito", {
        isLevelUp,
        returnState: this.studioSkalitoState
      });
    }
  }

  unlockTrophyById(trophyId, { silent = false } = {}) {
    const trophy = this.state.trophies.find((t) => t.id === trophyId);
    if (!trophy) return;
    const alreadyUnlocked = trophy.unlocked;

    trophy.unlocked = true;
    trophy.current = trophy.target;
    if (trophy.rarity === "secreto") trophy.revealed = true;
    if (!trophy.unlockedAt) trophy.unlockedAt = getTodayFormatted();
    if (!this.state.recentlyUnlockedIds.includes(trophy.id)) {
      this.state.recentlyUnlockedIds.push(trophy.id);
    }

    const mainUnlocked = this.state.trophies.filter(
      (t) => t.unlocked && ["bronze", "prata", "ouro"].includes(t.rarity)
    ).length;
    const plat = this.state.trophies.find((t) => t.id === "lenda-skalee");
    if (plat && !plat.unlocked) {
      plat.current = Math.min(plat.target, mainUnlocked);
    }

    if (trophy.rarity === "ouro") {
      this.unlockSkalitoItem("coroa-dourada");
      this.unlockSkalitoItem("aura-dourada");
    }
    if (trophy.rarity === "platina") {
      this.unlockSkalitoItem("halo-orbital");
      this.unlockSkalitoItem("corpo-cristal");
      this.unlockSkalitoItem("emblema-platina");
    }
    if (trophy.rarity === "secreto") {
      this.unlockSkalitoItem("obsidiana-lendaria");
    }

    let levelUpInfo = null;
    if (!alreadyUnlocked) {
      levelUpInfo = this.addXp(trophy.xp, trophy.name);
      this.state.history.unshift({
        id: `h-tr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type: "trophy",
        rarity: trophy.rarity,
        title:
          trophy.rarity === "secreto"
            ? `Conquista secreta revelada: ${trophy.name}`
            : `Conquista desbloqueada: ${trophy.name}`,
        detail: trophy.description,
        xpDelta: `+${formatNumber(trophy.xp)} XP`,
        date: getTimeFormatted()
      });
    }

    if (silent) return;

    this.renderAll();
    if (this.openModalTrophyId === trophy.id) {
      this.openTrophyModal(trophy.id);
    }

    if (levelUpInfo) this.flashXpLevelUp();
    this.triggerHeroSkalitoCelebration(Boolean(levelUpInfo));
    this.unlockController.show({
      trophy,
      levelUpInfo,
      xpPercentAfter: this.getXpPercent(),
      animationsEnabled: this.state.animationsEnabled,
      theme: this.theme,
      forceSvgFallback: this.state.forceSvgFallback
    });
  }

  unlockSkalitoItem(itemId) {
    const item = this.state.skalitoCatalog.find((i) => i.id === itemId);
    if (item) item.unlocked = true;
  }

  demoUnlockByRarity(rarity) {
    if (!this.isLabMode) return;
    const lockedMatch = this.state.trophies.find((t) => t.rarity === rarity && !t.unlocked);
    const target = lockedMatch || this.state.trophies.find((t) => t.rarity === rarity);
    if (!target) return;
    this.unlockTrophyById(target.id);
  }

  demoLevelUp() {
    if (!this.isLabMode) return;
    const p = this.state.profile;
    const needed = Math.max(120, p.xpRequired - p.xpCurrent);
    const info = this.addXp(needed + 260, "Simulação de evolução de nível");
    const rank = getRankForLevel(p.level);

    if (p.level >= 31) {
      this.unlockSkalitoItem("visor-tatico");
      this.unlockSkalitoItem("corpo-cristal");
    }

    this.renderAll();
    this.flashXpLevelUp();
    this.triggerHeroSkalitoCelebration(true);

    this.unlockController.show({
      trophy: {
        id: "demo-level-up",
        customHeading: info?.rankChanged ? "Nova patente conquistada" : "Subida de nível",
        name: `Nível ${p.level} — ${rank.name}`,
        rarity: p.level >= 51 ? "platina" : p.level >= 41 ? "ouro" : "prata",
        xp: needed + 260,
        unlocked: true,
        description: info?.rankChanged
          ? `Você evoluiu de ${info.previousRank.name} para ${rank.name}.`
          : `Experiência atualizada para ${formatNumber(p.xpCurrent)} / ${formatNumber(p.xpRequired)} XP.`
      },
      levelUpInfo: info,
      xpPercentAfter: this.getXpPercent(),
      animationsEnabled: this.state.animationsEnabled,
      theme: this.theme,
      forceSvgFallback: this.state.forceSvgFallback
    });
  }

  demoEquipSkalitoShowcase() {
    if (!this.isLabMode) return;
    this.unlockSkalitoItem("bone-skalee");
    this.unlockSkalitoItem("oculos-escuros");
    this.unlockSkalitoItem("broche-controladoria");
    this.unlockSkalitoItem("aura-eletrica-azul");
    this.unlockSkalitoItem("particulas-cosmicas");

    this.state.equipped = {
      hat: "bone-skalee",
      eyewear: "oculos-escuros",
      accessory: "broche-controladoria",
      appearance: null,
      aura: "aura-eletrica-azul",
      effect: "particulas-cosmicas",
      emblem: "emblema-guardiao"
    };
    this.state.previewingItemId = null;
    this.state.activeTab = "meu-skalito";
    this.renderAll();
    this.triggerHeroSkalitoCelebration(false);
  }

  setForceSvgFallback(enabled, { broadcast = true } = {}) {
    this.state.forceSvgFallback = Boolean(enabled);
    this.ensureTrophyEngine().setForceSvgFallback(this.state.forceSvgFallback);
    this.getLabSkalitoElements().forEach((el) => {
      el.setRendererMode?.(this.state.forceSvgFallback ? "svg" : "auto");
    });
    this.renderDrawers();
    this.paintAllTrophyCanvases();
    if (this.state.trophyStudioOpen) {
      this.renderTrophyStudio();
    }
    if (this.openModalTrophyId) {
      this.openTrophyModal(this.openModalTrophyId);
    }
    if (broadcast) this.postToSimIframe({ type: "set-svg-fallback", enabled: this.state.forceSvgFallback });
  }

  setAnimationsEnabled(enabled, { broadcast = true } = {}) {
    this.state.animationsEnabled = Boolean(enabled);
    skalitoSyncManager.setAnimationsEnabled(this.state.animationsEnabled);
    this.getLabSkalitoElements().forEach((el) => {
      el.setReducedMotion?.(!this.state.animationsEnabled);
    });
    if (this.modalStage) {
      this.modalStage.setAnimationsEnabled(this.state.animationsEnabled);
    }
    if (this.studioGoldStage) {
      this.studioGoldStage.setAnimationsEnabled(this.state.animationsEnabled);
    }
    if (this.studioLegacyStage) {
      this.studioLegacyStage.setAnimationsEnabled(this.state.animationsEnabled);
    }
    this.renderAll();
    if (broadcast) this.postToSimIframe({ type: "set-animations", enabled: this.state.animationsEnabled });
  }

  resetDemo({ keepDrawers = true, broadcast = true } = {}) {
    if (!this.isLabMode) return;
    const keepLabOpen = keepDrawers ? this.state.labDrawerOpen : false;
    const keepQaOpen = keepDrawers ? this.state.qaDrawerOpen : false;
    const keepViewport = this.state.viewportPreset;
    const keepAnim = this.state.animationsEnabled;
    const keepSvg = this.state.forceSvgFallback;
    const keepQuality = this.state.studioQuality;

    if (this.state.trophyStudioOpen) {
      this.destroyTrophyStudioStages();
      const host = document.getElementById("skCqTrophyStudioHost");
      if (host) {
        host.hidden = true;
        host.innerHTML = "";
      }
    }

    this.state = createInitialDemoState();
    this.state.labDrawerOpen = keepLabOpen;
    this.state.qaDrawerOpen = keepQaOpen;
    this.state.viewportPreset = keepViewport;
    this.state.animationsEnabled = keepAnim;
    this.state.forceSvgFallback = keepSvg;
    this.state.studioQuality = keepQuality;

    this.unlockController.dismiss();
    this.closeTrophyModal();
    this.renderAll();
    if (broadcast) this.postToSimIframe({ type: "reset" });
  }

  /**
   * FASE L — Cenários rápidos de Homologação Visual (restritos ao modo laboratório)
   */
  applyQaScenario(scenarioId, { broadcast = true } = {}) {
    if (!this.isLabMode) return;
    const keepQaOpen = this.state.qaDrawerOpen;
    const keepLabOpen = this.state.labDrawerOpen;
    const keepViewport = this.state.viewportPreset;
    const keepAnim = this.state.animationsEnabled;
    const keepSvg = this.state.forceSvgFallback;
    const keepQuality = this.state.studioQuality;

    if (this.state.trophyStudioOpen) {
      this.destroyTrophyStudioStages();
      const host = document.getElementById("skCqTrophyStudioHost");
      if (host) {
        host.hidden = true;
        host.innerHTML = "";
      }
    }

    this.state = createInitialDemoState();
    this.state.qaDrawerOpen = keepQaOpen;
    this.state.labDrawerOpen = keepLabOpen;
    this.state.viewportPreset = keepViewport;
    this.state.animationsEnabled = keepAnim;
    this.state.forceSvgFallback = keepSvg;
    this.state.studioQuality = keepQuality;
    this.state.activeQaScenario = scenarioId;
    this.unlockController.dismiss();
    this.closeTrophyModal();
    if (broadcast) this.postToSimIframe({ type: "apply-scenario", scenarioId });

    if (scenarioId === "perfil-inicial") {
      this.state.activeTab = "visao-geral";
      this.renderAll();
      return;
    }

    if (scenarioId === "perfil-avancado") {
      this.state.profile.level = 38;
      this.state.profile.xpRequired = getXpRequirementForLevel(38);
      this.state.profile.xpCurrent = 3420;
      this.state.profile.streakDays = 27;
      this.state.profile.qualityScore = 99.1;
      this.state.trophies.forEach((t) => {
        if (t.rarity === "bronze" || t.rarity === "prata" || t.id === "excelencia-operacional") {
          t.unlocked = true;
          t.current = t.target;
          t.unlockedAt = t.unlockedAt || "14/12/2026";
        }
      });
      this.unlockSkalitoItem("visor-tatico");
      this.unlockSkalitoItem("corpo-cristal");
      this.state.equipped = {
        hat: "capelo-aprendiz",
        eyewear: "visor-tatico",
        accessory: "broche-controladoria",
        appearance: "corpo-cristal",
        aura: "aura-eletrica-azul",
        effect: "particulas-cosmicas",
        emblem: "emblema-guardiao"
      };
      this.state.activeTab = "visao-geral";
      this.renderAll();
      return;
    }

    if (scenarioId === "colecao-completa") {
      this.state.profile.level = 54;
      this.state.profile.xpRequired = getXpRequirementForLevel(54);
      this.state.profile.xpCurrent = 6150;
      this.state.profile.streakDays = 45;
      this.state.trophies.forEach((t) => {
        t.unlocked = true;
        t.revealed = true;
        t.current = t.target;
        t.unlockedAt = t.unlockedAt || "20/12/2026";
      });
      this.state.skalitoCatalog.forEach((i) => { i.unlocked = true; });
      this.state.equipped = {
        hat: "coroa-dourada",
        eyewear: "visor-tatico",
        accessory: "halo-orbital",
        appearance: "corpo-cristal",
        aura: "aura-dourada",
        effect: "particulas-cosmicas",
        emblem: "emblema-platina"
      };
      this.state.activeTab = "visao-geral";
      this.renderAll();
      return;
    }

    if (scenarioId === "todas-raridades") {
      this.state.activeTab = "meus-trofeus";
      this.state.trophyFilter = "todos";
      this.renderAll();
      return;
    }

    if (scenarioId === "todos-bloqueados") {
      this.state.trophies.forEach((t) => {
        t.unlocked = false;
        t.revealed = false;
        t.unlockedAt = null;
        t.current = t.rarity === "secreto" ? 0 : Math.floor(t.target * 0.35);
      });
      this.state.activeTab = "meus-trofeus";
      this.state.trophyFilter = "todos";
      this.renderAll();
      return;
    }

    if (scenarioId === "todos-desbloqueados") {
      this.state.trophies.forEach((t) => {
        t.unlocked = true;
        t.revealed = true;
        t.current = t.target;
        t.unlockedAt = t.unlockedAt || "20/12/2026";
      });
      this.state.activeTab = "meus-trofeus";
      this.state.trophyFilter = "todos";
      this.renderAll();
      return;
    }

    if (scenarioId === "celebracao-platina") {
      this.state.trophies.forEach((t) => {
        if (["bronze", "prata", "ouro"].includes(t.rarity)) {
          t.unlocked = true;
          t.current = t.target;
          t.unlockedAt = t.unlockedAt || "19/12/2026";
        }
      });
      this.state.activeTab = "meus-trofeus";
      this.state.trophyFilter = "platina";
      this.unlockTrophyById("lenda-skalee");
      return;
    }

    if (scenarioId === "evolucao-patente") {
      this.state.profile.level = 30;
      this.state.profile.xpRequired = getXpRequirementForLevel(30);
      this.state.profile.xpCurrent = 2850;
      this.state.activeTab = "visao-geral";
      this.renderAll();
      setTimeout(() => this.demoLevelUp(), 140);
      return;
    }

    if (scenarioId === "skalito-original") {
      this.state.equipped = {
        hat: null,
        eyewear: null,
        accessory: null,
        appearance: null,
        aura: null,
        effect: null,
        emblem: null
      };
      this.state.activeTab = "meu-skalito";
      this.renderAll();
      return;
    }

    if (scenarioId === "skalito-personalizado") {
      this.demoEquipSkalitoShowcase();
      return;
    }

    if (scenarioId === "ranking-completo") {
      this.state.activeTab = "ranking";
      this.state.rankingScope = "individual";
      this.state.rankingPeriod = "semanal";
      this.renderAll();
    }
  }

  completeDemoMission(missionId) {
    if (!this.isLabMode) return;
    const mission = this.state.missions.find((m) => m.id === missionId);
    if (!mission || mission.completed) return;
    mission.current = mission.target;
    mission.completed = true;
    mission.deadline = "Concluída na demonstração";

    const lvl = this.addXp(mission.xp, mission.title);
    this.state.history.unshift({
      id: `h-ms-${Date.now()}`,
      type: "mission",
      rarity: mission.cadence === "semanal" ? "ouro" : "prata",
      title: `Missão concluída: ${mission.title}`,
      detail: mission.objective,
      xpDelta: `+${formatNumber(mission.xp)} XP`,
      date: getTimeFormatted()
    });

    this.renderAll();
    if (lvl) this.flashXpLevelUp();
    this.triggerHeroSkalitoCelebration(Boolean(lvl));
    this.unlockController.show({
      trophy: {
        id: mission.id,
        customHeading: "Missão concluída",
        name: mission.title,
        rarity: mission.cadence === "semanal" ? "ouro" : "prata",
        xp: mission.xp,
        unlocked: true,
        description: "Missão operacional concluída com validação."
      },
      levelUpInfo: lvl,
      xpPercentAfter: this.getXpPercent(),
      animationsEnabled: this.state.animationsEnabled,
      theme: this.theme,
      forceSvgFallback: this.state.forceSvgFallback
    });
  }

  toggleTheme({ broadcast = true } = {}) {
    const nextTheme = this.theme === "dark" ? "light" : "dark";
    this.applyResolvedTheme(nextTheme, { persist: !this.isViewportSimChild, broadcast });
  }

  toggleMobileNav(forceState) {
    this.state.mobileNavOpen = typeof forceState === "boolean" ? forceState : !this.state.mobileNavOpen;
    this.renderMobileNavDrawer();
  }

  renderMobileNavDrawer() {
    const host = document.getElementById("skCqMobileNavHost");
    if (!host) return;
    host.hidden = !this.state.mobileNavOpen;
    if (!this.state.mobileNavOpen) {
      host.innerHTML = "";
      return;
    }

    host.innerHTML = `
      <div class="sk-cq-mobile-drawer-backdrop" data-action="close-mobile-nav">
        <aside class="sk-cq-mobile-drawer" role="dialog" aria-modal="true" aria-label="Menu de navegação Skalee">
          <div class="sk-cq-mobile-drawer-head">
            <div class="sk-cq-brand-group">
              <img src="/skalee-header-brand.png" alt="Skalee" class="sk-cq-brand-logo" />
              <strong class="sk-cq-breadcrumb-title">SKALEE</strong>
            </div>
            <button type="button" class="sk-cq-modal-close" data-action="close-mobile-nav" aria-label="Fechar menu">×</button>
          </div>

          <div class="sk-cq-nav-group-label">Módulos Skalee</div>
          <nav class="sk-cq-side-list">
            <a href="index.html" class="sk-cq-side-link">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
              <span>Produtos</span>
            </a>
            <a href="index.html" class="sk-cq-side-link">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3 7-7"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
              <span>Checklist</span>
            </a>
            <a href="index.html" class="sk-cq-side-link">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>
              <span>Relatórios</span>
            </a>
            <a href="index.html" class="sk-cq-side-link">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <span>Auditoria</span>
            </a>
            <div class="sk-cq-side-divider"></div>
            <button type="button" class="sk-cq-side-link is-active" data-tab="visao-geral" data-close-nav="1" aria-current="page">
              ${renderTrophyNavIcon()}
              <span>Conquistas</span>
            </button>
          </nav>

          <div class="sk-cq-side-divider"></div>
          <div class="sk-cq-nav-group-label">${this.isLabMode ? "Ferramentas do Laboratório" : "Preferências"}</div>
          <div class="sk-cq-mobile-drawer-tools">
            ${
              this.isLabMode
                ? `
                  <button type="button" class="sk-cq-btn${this.state.labDrawerOpen ? " is-active" : ""}" data-action="toggle-lab-drawer" data-close-nav="1">
                    Controles do laboratório
                  </button>
                  <button type="button" class="sk-cq-btn${this.state.qaDrawerOpen ? " is-active" : ""}" data-action="toggle-qa-drawer" data-close-nav="1">
                    Homologação Visual
                  </button>
                `
                : ""
            }
            <button type="button" class="sk-cq-btn" data-action="toggle-theme">
              Alternar para ${this.theme === "dark" ? "Tema Claro" : "Tema Escuro"}
            </button>
            <a href="index.html" class="sk-cq-btn sk-cq-btn-primary">Voltar ao Skalee</a>
          </div>

          <div class="sk-cq-side-note">
            ${
              this.isLabMode
                ? `<strong>Modo Laboratório Local</strong> Dados demonstrativos exclusivos para testes visuais.`
                : `<strong>Rastreabilidade ativa · Etapa 2.2</strong> Identidade individual e histórico operacional permanente vinculados à sua conta Skalee. XP e missões serão ativados nas próximas etapas.`
            }
          </div>
        </aside>
      </div>
    `;
  }

  renderShell() {
    const subTitle = this.isLabMode
      ? "Central de Reconhecimento e Evolução Profissional · Modo Laboratório"
      : "Central de Reconhecimento e Evolução Profissional";
    const sideNoteHtml = this.isLabMode
      ? `<strong>Modo Laboratório Local</strong> Dados demonstrativos exclusivos para testes visuais.`
      : `<strong>Rastreabilidade ativa · Etapa 2.2</strong> Identidade individual e histórico operacional permanente vinculados à sua conta Skalee. XP e missões serão ativados nas próximas etapas.`;

    this.rootEl.innerHTML = `
      <div class="sk-cq-app">
        <header class="sk-cq-topbar">
          <div class="sk-cq-brand-group">
            <button
              type="button"
              class="sk-cq-mobile-menu-btn"
              data-action="toggle-mobile-nav"
              aria-label="Abrir menu de navegação"
              aria-expanded="false"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7"/>
                <line x1="4" y1="12" x2="20" y2="12"/>
                <line x1="4" y1="17" x2="20" y2="17"/>
              </svg>
            </button>
            <img src="/skalee-header-brand.png" alt="Skalee" class="sk-cq-brand-logo" />
            <div class="sk-cq-breadcrumb">
              <h1 class="sk-cq-breadcrumb-title">CONQUISTAS</h1>
              <p class="sk-cq-breadcrumb-sub">${subTitle}</p>
            </div>
          </div>
          <div class="sk-cq-topbar-actions" id="skCqTopbarActions"></div>
        </header>

        <div id="skCqMobileNavHost" hidden></div>

        <div class="sk-cq-workspace">
          <aside class="sk-cq-sidebar" aria-label="Módulos principais Skalee">
            <div class="sk-cq-nav-group-label">Navegação Skalee</div>
            <nav class="sk-cq-side-list">
              <a href="index.html" class="sk-cq-side-link">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
                <span>Produtos</span>
              </a>
              <a href="index.html" class="sk-cq-side-link">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3 7-7"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                <span>Checklist</span>
              </a>
              <a href="index.html" class="sk-cq-side-link">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>
                <span>Relatórios</span>
              </a>
              <a href="index.html" class="sk-cq-side-link">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                <span>Auditoria</span>
              </a>
              <div class="sk-cq-side-divider"></div>
              <button type="button" class="sk-cq-side-link is-active" data-tab="visao-geral" aria-current="page">
                ${renderTrophyNavIcon()}
                <span>Conquistas</span>
              </button>
            </nav>

            <div class="sk-cq-side-note">
              ${sideNoteHtml}
            </div>
          </aside>

          <main class="sk-cq-main">
            <section id="skCqLabDrawer" class="sk-cq-drawer" aria-label="Controles do laboratório" hidden></section>
            <section id="skCqQaDrawer" class="sk-cq-drawer sk-cq-drawer-qa" aria-label="Homologação Visual" hidden></section>

            <section id="skCqViewportSimHost" class="sk-cq-viewport-sim-host" aria-label="Simulador de viewport mobile" hidden></section>

            <section id="skCqTrophyStudioHost" class="sk-cq-studio3d-host" aria-label="Coleção Oficial Skalee 3D — Piloto Ouro" hidden></section>

            <div id="skCqNativeWorkspaceContent" class="sk-cq-native-wrap">
              <section id="skCqHeroHost" aria-label="Perfil do colaborador"></section>

              <nav class="sk-cq-tabs" id="skCqTabsHost" data-hscroll="1" role="tablist" aria-label="Abas da Central de Conquistas"></nav>

              <section id="skCqTabContentHost" class="sk-cq-section"></section>
            </div>
          </main>
        </div>
      </div>
    `;
    this.renderShellTopbarActions();
  }

  renderShellTopbarActions() {
    const el = document.getElementById("skCqTopbarActions");
    if (!el) return;
    el.innerHTML = `
      ${
        this.isLabMode
          ? `
            <button type="button" class="sk-cq-btn sk-cq-btn-subtle sk-cq-desktop-action${this.state.labDrawerOpen ? " is-active" : ""}" data-action="toggle-lab-drawer" aria-expanded="${this.state.labDrawerOpen}">
              Controles do laboratório
            </button>
            <button type="button" class="sk-cq-btn sk-cq-btn-subtle sk-cq-desktop-action${this.state.qaDrawerOpen ? " is-active" : ""}" data-action="toggle-qa-drawer" aria-expanded="${this.state.qaDrawerOpen}">
              Homologação Visual
            </button>
          `
          : ""
      }
      <button type="button" class="sk-cq-btn sk-cq-theme-btn" data-action="toggle-theme" aria-label="Alternar tema">
        ${this.theme === "dark" ? "Tema Claro" : "Tema Escuro"}
      </button>
      <a href="index.html" class="sk-cq-btn sk-cq-btn-primary sk-cq-desktop-action">Voltar ao Skalee</a>
    `;
  }

  renderDrawers() {
    const labEl = document.getElementById("skCqLabDrawer");
    const qaEl = document.getElementById("skCqQaDrawer");
    if (!this.isLabMode) {
      if (labEl) {
        labEl.hidden = true;
        labEl.innerHTML = "";
      }
      if (qaEl) {
        qaEl.hidden = true;
        qaEl.innerHTML = "";
      }
      return;
    }
    if (labEl) {
      labEl.hidden = !this.state.labDrawerOpen;
      if (this.state.labDrawerOpen) {
        labEl.innerHTML = `
          <div class="sk-cq-drawer-head">
            <div>
              <span class="sk-cq-drawer-title">Controles do laboratório · Simulação interativa</span>
              <span class="sk-cq-sep" aria-hidden="true">·</span>
              <span class="sk-cq-drawer-sub">Teste desbloqueios 3D, evolução de patente e modos técnicos sem gravar no banco.</span>
            </div>
            <button type="button" class="sk-cq-btn sk-cq-btn-subtle" data-action="toggle-lab-drawer">Fechar</button>
          </div>
          <div class="sk-cq-demo-controls">
            <button type="button" class="sk-cq-demo-btn" data-demo="bronze">
              <span class="sk-cq-rarity-swatch" style="background:${RARITIES.bronze.color}"></span>
              Desbloquear Bronze
            </button>
            <button type="button" class="sk-cq-demo-btn" data-demo="prata">
              <span class="sk-cq-rarity-swatch" style="background:${RARITIES.prata.color}"></span>
              Desbloquear Prata
            </button>
            <button type="button" class="sk-cq-demo-btn" data-demo="ouro">
              <span class="sk-cq-rarity-swatch" style="background:${RARITIES.ouro.color}"></span>
              Desbloquear Ouro
            </button>
            <button type="button" class="sk-cq-demo-btn" data-demo="platina">
              <span class="sk-cq-rarity-swatch" style="background:${RARITIES.platina.color}"></span>
              Desbloquear Platina
            </button>
            <button type="button" class="sk-cq-demo-btn" data-demo="secreto">
              <span class="sk-cq-rarity-swatch" style="background:${RARITIES.secreto.color}"></span>
              Revelar conquista secreta
            </button>
            <button type="button" class="sk-cq-demo-btn" data-demo="level-up">Subir de nível</button>
            <button type="button" class="sk-cq-demo-btn" data-demo="equip-skalito">Equipar acessórios no Skalito</button>
            <button type="button" class="sk-cq-demo-btn${this.state.animationsEnabled ? "" : " is-active"}" data-demo="toggle-anim">
              ${this.state.animationsEnabled ? "Reduzir animações (H27)" : "Reativar animações"}
            </button>
            <button type="button" class="sk-cq-demo-btn${this.state.forceSvgFallback ? " is-active" : ""}" data-demo="toggle-svg">
              ${this.state.forceSvgFallback ? "Fallback sem WebGL ativo (H26)" : "Simular sem WebGL (H26)"}
            </button>
            <button type="button" class="sk-cq-demo-btn" data-demo="reset">Restaurar demonstração</button>
          </div>
        `;
      }
    }

    if (qaEl) {
      qaEl.hidden = !this.state.qaDrawerOpen;
      if (this.state.qaDrawerOpen) {
        const simSectionHtml = !this.isViewportSimChild
          ? `
            <div class="sk-cq-qa-subblock">
              <div class="sk-cq-qa-sublabel">Simulador de Viewport Mobile (renderização responsiva real)</div>
              <div class="sk-cq-demo-controls">
                ${VIEWPORT_PRESETS.map(
                  (vp) => `
                    <button
                      type="button"
                      class="sk-cq-demo-btn${this.state.viewportPreset === vp.id ? " is-active" : ""}"
                      data-viewport-preset="${vp.id}"
                    >
                      <span>${vp.label}</span>
                      <span class="sk-cq-vp-dims sk-cq-num">${vp.dims}</span>
                    </button>
                  `
                ).join("")}
              </div>
            </div>
          `
          : "";

        qaEl.innerHTML = `
          <div class="sk-cq-drawer-head">
            <div>
              <span class="sk-cq-drawer-title">Homologação Visual · Cenários e Simulador Mobile</span>
              <span class="sk-cq-sep" aria-hidden="true">·</span>
              <span class="sk-cq-drawer-sub">Valide perfis, raridades, temas claro/escuro e viewports mobile reais.</span>
            </div>
            <div class="sk-cq-drawer-head-actions">
              <button type="button" class="sk-cq-btn" data-action="toggle-theme">
                Alternar para ${this.theme === "dark" ? "Tema Claro" : "Tema Escuro"}
              </button>
              <button type="button" class="sk-cq-btn" data-demo="reset">Restaurar estado inicial</button>
              <button type="button" class="sk-cq-btn sk-cq-btn-subtle" data-action="toggle-qa-drawer">Fechar</button>
            </div>
          </div>
          <div class="sk-cq-qa-subblock">
            <div class="sk-cq-qa-sublabel">Coleção Oficial Skalee 3D · Etapa 1.3B (Coleção Completa PBR)</div>
            <div class="sk-cq-demo-controls">
              <button
                type="button"
                class="sk-cq-demo-btn${this.state.trophyStudioOpen ? " is-active" : ""}"
                data-action="toggle-trophy-studio"
              >
                <span class="sk-cq-rarity-swatch" style="background:${RARITIES.platina.color}"></span>
                ${this.state.trophyStudioOpen ? "Fechar Estúdio 3D · Coleção 1.3B" : "Abrir Estúdio 3D · 5 Troféus (1.3B)"}
              </button>
              <button type="button" class="sk-cq-demo-btn" data-studio-act="compare-platina">
                Comparar Platina Anterior vs Novo
              </button>
              <button type="button" class="sk-cq-demo-btn" data-studio-act="open-platina-modal">
                Inspecionar Platina no Modal 3D
              </button>
            </div>
          </div>
          ${simSectionHtml}
          <div class="sk-cq-qa-subblock">
            <div class="sk-cq-qa-sublabel">Cenários rápidos de homologação (11 cenários)</div>
            <div class="sk-cq-demo-controls">
              ${QA_SCENARIOS.map(
                (sc) => `
                  <button
                    type="button"
                    class="sk-cq-demo-btn${this.state.activeQaScenario === sc.id ? " is-active" : ""}"
                    data-qa-scenario="${sc.id}"
                  >
                    ${sc.label}
                  </button>
                `
              ).join("")}
            </div>
          </div>
        `;
      }
    }
  }

  renderAuthGate() {
    const heroHost = document.getElementById("skCqHeroHost");
    const tabsHost = document.getElementById("skCqTabsHost");
    const contentHost = document.getElementById("skCqTabContentHost");
    if (tabsHost) tabsHost.innerHTML = "";
    if (contentHost) contentHost.innerHTML = "";
    if (!heroHost) return;

    if (this.authStatus === "loading") {
      heroHost.innerHTML = `
        <div class="sk-cq-panel sk-cq-auth-gate" role="status" aria-live="polite">
          <h2 class="sk-cq-section-title">Validando sua conta Skalee...</h2>
          <p class="sk-cq-section-desc">Carregando sua identidade autenticada, empresa, unidade e setor vinculados.</p>
        </div>
      `;
      return;
    }

    const isExpired = this.authReason === "session_expired";
    heroHost.innerHTML = `
      <div class="sk-cq-panel sk-cq-auth-gate" role="region" aria-label="Autenticação necessária">
        <h2 class="sk-cq-section-title">${isExpired ? "Sua sessão expirou" : "Entre com sua conta Skalee"}</h2>
        <p class="sk-cq-section-desc">
          ${
            isExpired
              ? "Por segurança, sua sessão foi encerrada e os dados locais foram limpos. Faça login novamente para acessar sua Central de Conquistas individual."
              : "A Central de Conquistas exibe exclusivamente a identidade e o histórico reais da sua conta autenticada."
          }
        </p>
        <div class="sk-cq-auth-gate-actions">
          <a href="index.html" class="sk-cq-btn sk-cq-btn-primary">Ir para o login no Skalee</a>
          <button type="button" class="sk-cq-btn" data-action="retry-auth">Verificar sessão novamente</button>
        </div>
      </div>
    `;
  }

  renderHero() {
    const host = document.getElementById("skCqHeroHost");
    if (!host) return;
    if (!this.isLabMode && this.authStatus !== "authenticated") {
      this.renderAuthGate();
      return;
    }

    const p = this.state.profile;
    const rank = getRankForLevel(p.level);
    const nextRank = getNextRankForLevel(p.level);
    const xpPct = this.getXpPercent();
    const xpMissing = Math.max(0, p.xpRequired - p.xpCurrent);
    const unlockedCount = this.getUnlockedCount();
    const totalTrophies = this.state.trophies.length;
    const loadout = resolveSkalitoLoadout(
      this.state.equipped,
      this.state.skalitoCatalog,
      this.state.previewingItemId
    );

    const existingHeroSkalito = document.getElementById("skCqHeroSkalito");

    if (!existingHeroSkalito) {
      const heroSkalitoSize = window.innerWidth <= 370 ? 136 : window.innerWidth <= 430 ? 152 : 186;
      host.innerHTML = `
        <div class="sk-cq-hero">
          <div class="sk-cq-hero-left" id="skCqHeroLeft"></div>
          <div class="sk-cq-hero-right">
            ${buildCustomizedSkalitoStageHtml({
              id: "skCqHeroSkalito",
              size: heroSkalitoSize,
              theme: this.theme,
              state: "idle",
              loadout,
              compact: true,
              animationsEnabled: this.state.animationsEnabled,
              showPedestal: true,
              renderer: this.state.forceSvgFallback ? "svg" : "auto"
            })}
            <span class="sk-cq-hero-mascot-caption">Aproxime o cursor ou toque no Skalito</span>
          </div>
        </div>
      `;
      skalitoSyncManager.register(
        "skCqHeroSkalito",
        host.querySelector('[data-skalito-stage="skCqHeroSkalito"]'),
        { interactiveHover: true, getBaseState: () => "idle" }
      );
    } else {
      syncSkalitoOverlay(host.querySelector(".sk-cq-hero-right"), loadout, {
        compact: true,
        animationsEnabled: this.state.animationsEnabled
      });
    }

    const leftEl = document.getElementById("skCqHeroLeft");
    if (!leftEl) return;

    const levelsToNextRank = nextRank ? Math.max(1, nextRank.minLevel - p.level) : 0;
    const nextRankCopy = nextRank
      ? `<span>Próxima patente simbólica: <strong>${escapeHtml(nextRank.name)}</strong> (Nível ${nextRank.minLevel})</span><span class="sk-cq-num">Faltam ${levelsToNextRank} ${levelsToNextRank === 1 ? "nível" : "níveis"}</span>`
      : `<span>Patente simbólica máxima alcançada: <strong>${escapeHtml(rank.name)}</strong></span><span>Coleção de honra</span>`;

    const safeAvatarUrl = sanitizeAvatarUrl(p.avatarUrl);
    const avatarInnerHtml = safeAvatarUrl
      ? `<img src="${escapeHtml(safeAvatarUrl)}" alt="Avatar de ${escapeHtml(p.name)}" class="sk-cq-avatar-img" data-fallback-initials="${escapeHtml(p.initials)}" />`
      : escapeHtml(p.initials);

    const allowedLocations = Array.isArray(p.allowedLocations) ? p.allowedLocations : [];
    let storeMarkup = escapeHtml(p.store);
    if (!this.isLabMode && allowedLocations.length > 1) {
      storeMarkup = `
        <select id="skCqStoreSelector" class="sk-cq-store-select" aria-label="Selecionar loja vinculada">
          ${allowedLocations
            .map(
              (loc) =>
                `<option value="${escapeHtml(loc.id)}"${loc.id === p.storeId ? " selected" : ""}>${escapeHtml(loc.name)}</option>`
            )
            .join("")}
        </select>
      `;
    }

    const metaParts = [];
    if (!this.isLabMode && p.organizationName) {
      metaParts.push(`<span class="sk-cq-meta-org">${escapeHtml(p.organizationName)}</span>`);
    }
    metaParts.push(`<span class="sk-cq-meta-store">${storeMarkup}</span>`);
    metaParts.push(`<span class="sk-cq-meta-sector">${escapeHtml(p.sector)}</span>`);
    if (!this.isLabMode && p.timezone) {
      metaParts.push(`<span class="sk-cq-meta-tz">${escapeHtml(p.timezone)}</span>`);
    }

    const qualityValText =
      p.qualityScore === null || p.qualityScore === undefined
        ? "Ainda sem dados"
        : `${Number(p.qualityScore).toFixed(1).replace(".", ",")}%`;
    const qualitySubText =
      p.qualityScore === null || p.qualityScore === undefined
        ? "Aguardando auditorias validadas"
        : "Validado em auditoria";
    const streakSubText =
      !this.isLabMode && Number(p.bestStreak || 0) === 0
        ? "Ainda sem dados"
        : `Recorde: ${p.bestStreak} completas`;
    const checksSubText = !this.isLabMode
      ? Number(p.validatedChecksMonth || 0) === 0
        ? "Ainda sem dados"
        : "Atividades registradas · sem XP"
      : "Critérios PVPS ativos";

    leftEl.innerHTML = `
      <div class="sk-cq-hero-identity">
        <div class="sk-cq-avatar-wrap ${rank.frameClass}" title="Moldura da patente ${escapeHtml(rank.name)}">
          <div class="sk-cq-avatar-core" aria-hidden="${safeAvatarUrl ? "false" : "true"}">${avatarInnerHtml}</div>
          <span class="sk-cq-avatar-level sk-cq-num">Nv ${p.level}</span>
        </div>

        <div class="sk-cq-identity-copy">
          <div class="sk-cq-hero-name-row">
            <h2 class="sk-cq-hero-name">${escapeHtml(p.name)}</h2>
            ${!this.isLabMode && p.operationalRoleLabel ? `<span class="sk-cq-role-badge">${escapeHtml(p.operationalRoleLabel)}</span>` : ""}
          </div>
          <div class="sk-cq-hero-meta">
            ${metaParts.join(`<span class="sk-cq-sep" aria-hidden="true">·</span>`)}
          </div>
        </div>

        <div class="sk-cq-rank-showcase">
          ${renderRankEmblemSvg(rank.id, 54)}
          <div class="sk-cq-rank-showcase-copy">
            <span class="sk-cq-rank-showcase-eyebrow">Patente atual</span>
            <strong class="sk-cq-rank-showcase-name">${escapeHtml(rank.name)}</strong>
            <span class="sk-cq-rank-showcase-lvl sk-cq-num">Nível ${p.level}</span>
          </div>
        </div>
      </div>

      <div class="sk-cq-xp-panel">
        <div class="sk-cq-xp-top">
          <span class="sk-cq-xp-title sk-cq-num">
            Nível ${p.level} — ${escapeHtml(rank.name)} <span class="sk-cq-sep" aria-hidden="true">·</span> ${formatNumber(p.xpCurrent)} / ${formatNumber(p.xpRequired)} XP
          </span>
          <span class="sk-cq-xp-remaining sk-cq-num">
            Faltam ${formatNumber(xpMissing)} XP para o nível ${p.level + 1} (${xpPct}%)
          </span>
        </div>

        <div class="sk-cq-xp-bar-row">
          <span class="sk-cq-xp-endpoint sk-cq-num">Nv ${p.level}</span>
          <div class="sk-cq-xp-track" role="progressbar" aria-valuenow="${xpPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso de experiência para o próximo nível">
            <div class="sk-cq-xp-fill${this.state.animationsEnabled ? "" : " is-static"}" style="width:${xpPct}%"></div>
          </div>
          <span class="sk-cq-xp-endpoint sk-cq-xp-endpoint-next sk-cq-num">Nv ${p.level + 1}</span>
        </div>

        <div class="sk-cq-xp-rank-divider">
          ${nextRankCopy}
        </div>
      </div>

      <div class="sk-cq-hero-stats">
        <div class="sk-cq-hero-stat">
          <span class="sk-cq-hero-stat-label">Conquistas desbloqueadas</span>
          <strong class="sk-cq-hero-stat-val sk-cq-num">${unlockedCount} / ${totalTrophies}</strong>
          <span class="sk-cq-hero-stat-sub sk-cq-num">${Math.round((unlockedCount / Math.max(1, totalTrophies)) * 100)}% da coleção</span>
        </div>
        <div class="sk-cq-hero-stat">
          <span class="sk-cq-hero-stat-label">Sequência ativa</span>
          <strong class="sk-cq-hero-stat-val sk-cq-num">${p.streakDays} jornadas</strong>
          <span class="sk-cq-hero-stat-sub sk-cq-num">${streakSubText}</span>
        </div>
        <div class="sk-cq-hero-stat">
          <span class="sk-cq-hero-stat-label">Qualidade operacional</span>
          <strong class="sk-cq-hero-stat-val sk-cq-num">${qualityValText}</strong>
          <span class="sk-cq-hero-stat-sub">${qualitySubText}</span>
        </div>
        <div class="sk-cq-hero-stat">
          <span class="sk-cq-hero-stat-label">Conferências no mês</span>
          <strong class="sk-cq-hero-stat-val sk-cq-num">${formatNumber(p.validatedChecksMonth)}</strong>
          <span class="sk-cq-hero-stat-sub">${checksSubText}</span>
        </div>
      </div>
    `;

    const avatarImg = leftEl.querySelector(".sk-cq-avatar-img");
    if (avatarImg) {
      avatarImg.addEventListener("error", () => {
        const parent = avatarImg.parentElement;
        if (parent) {
          parent.textContent = avatarImg.dataset.fallbackInitials || p.initials || "SK";
        }
      }, { once: true });
    }
  }

  renderTabs() {
    const unlockedCount = this.getUnlockedCount();
    const pendingMissions = this.state.missions.filter((m) => !m.completed).length;

    const counts = {
      "meus-trofeus": `${unlockedCount}/${this.state.trophies.length}`,
      missoes: `${pendingMissions}`
    };

    const tabsHost = document.getElementById("skCqTabsHost");
    if (tabsHost) {
      tabsHost.innerHTML = TABS.map(
        (t) => `
          <button
            type="button"
            role="tab"
            class="sk-cq-tab${this.state.activeTab === t.id ? " is-active" : ""}"
            aria-selected="${this.state.activeTab === t.id ? "true" : "false"}"
            data-tab="${t.id}"
          >
            <span>${t.label}</span>
            ${counts[t.id] ? `<span class="sk-cq-tab-count sk-cq-num">${counts[t.id]}</span>` : ""}
          </button>
        `
      ).join("");

      const activeBtn = tabsHost.querySelector(".sk-cq-tab.is-active");
      if (activeBtn && typeof activeBtn.scrollIntoView === "function" && window.innerWidth <= 900) {
        activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }
  }

  renderTrophyCardHtml(trophy) {
    const rarity = RARITIES[trophy.rarity] || RARITIES.bronze;
    const vState = this.getTrophyVisualState(trophy);
    const isSecretHidden = trophy.rarity === "secreto" && !trophy.revealed && !trophy.unlocked;
    const displayName = isSecretHidden ? trophy.hiddenTitle : trophy.name;
    const displayDesc = isSecretHidden ? trophy.hiddenDescription : trophy.description;
    const pct = Math.min(100, Math.round((trophy.current / Math.max(1, trophy.target)) * 100));

    const cueMarkup =
      vState.key === "recente"
        ? `<span class="sk-cq-state-cue sk-cq-state-cue-recent">Recém-conquistado</span>`
        : vState.key === "proximo"
          ? `<span class="sk-cq-state-cue">Próximo · ${pct}%</span>`
          : "";

    return `
      <button
        type="button"
        class="sk-cq-trophy-card is-${trophy.rarity} is-state-${vState.key}${trophy.unlocked ? " is-unlocked" : " is-locked"}"
        data-open-trophy="${trophy.id}"
      >
        <div class="sk-cq-trophy-stage">
          <canvas
            class="sk-cq-trophy-canvas"
            width="284"
            height="284"
            data-trophy-canvas="${trophy.id}"
            aria-hidden="true"
          ></canvas>
          ${cueMarkup}
          ${!trophy.unlocked ? `<span class="sk-cq-lock-mark" title="Bloqueado">${renderLockSvg()}</span>` : ""}
        </div>

        <div class="sk-cq-trophy-meta-line">
          <span class="sk-cq-trophy-rarity-label sk-cq-ink-${trophy.rarity}">
            <span class="sk-cq-rarity-swatch" style="background:${rarity.color}"></span>
            ${rarity.label}
          </span>
          <span class="sk-cq-num">+${formatNumber(trophy.xp)} XP</span>
        </div>

        <h4 class="sk-cq-trophy-name">${displayName}</h4>
        <p class="sk-cq-trophy-desc">${displayDesc}</p>

        <div class="sk-cq-progress-wrap">
          <div class="sk-cq-progress-row sk-cq-num">
            <span>${vState.label}</span>
            <span>${isSecretHidden ? "—" : `${formatNumber(trophy.current)} / ${formatNumber(trophy.target)} (${pct}%)`}</span>
          </div>
          <div class="sk-cq-progress-track">
            <div class="sk-cq-progress-bar" style="width:${isSecretHidden ? 0 : pct}%;background:linear-gradient(90deg, ${rarity.barStart}, ${rarity.barEnd});"></div>
          </div>
        </div>

        <div class="sk-cq-trophy-foot sk-cq-num">
          <span>${trophy.unlocked ? `Desbloqueado em ${escapeHtml(trophy.unlockedAt)}` : "Ainda bloqueado"}</span>
          <span>${trophy.unlockRate === null || trophy.unlockRate === undefined ? "Ainda sem dados" : `${trophy.unlockRate.toFixed(1).replace(".", ",")}% da rede`}</span>
        </div>
      </button>
    `;
  }

  renderOverviewTab() {
    const rarityKeys = ["bronze", "prata", "ouro", "platina", "secreto"];
    const rarityCards = rarityKeys
      .map((key) => {
        const cfg = RARITIES[key];
        const all = this.state.trophies.filter((t) => t.rarity === key);
        const done = all.filter((t) => t.unlocked).length;
        const pct = Math.round((done / Math.max(1, all.length)) * 100);
        let subLabel = `${pct}% da coleção`;
        if (key === "platina" && done === 0) subLabel = "Bloqueado";
        else if (key === "secreto" && done === 0) subLabel = "Descobertas pendentes";
        else if (key === "secreto" && done > 0 && done < all.length) subLabel = `${done} revelada · ${all.length - done} pendente`;
        else if (pct === 100) subLabel = "Coleção completa";

        return `
          <button
            type="button"
            class="sk-cq-rarity-card sk-cq-rarity-card-${key}"
            data-jump-rarity="${key}"
            title="Abrir galeria filtrada por ${cfg.label}"
          >
            <div class="sk-cq-rarity-card-top">
              <div class="sk-cq-rarity-thumb-wrap">
                <canvas
                  class="sk-cq-rarity-thumb-canvas"
                  width="132"
                  height="132"
                  data-rarity-thumb="${key}"
                  aria-hidden="true"
                ></canvas>
              </div>
              <div class="sk-cq-rarity-card-copy">
                <span class="sk-cq-rarity-card-name sk-cq-ink-${key}">${cfg.label}</span>
                <strong class="sk-cq-rarity-card-count sk-cq-num">${done} de ${all.length}</strong>
                <span class="sk-cq-rarity-card-sub sk-cq-num">${subLabel}</span>
              </div>
            </div>
            <div class="sk-cq-rarity-progress-track">
              <div class="sk-cq-rarity-progress-fill" style="width:${pct}%;background:linear-gradient(90deg, ${cfg.barStart}, ${cfg.barEnd});"></div>
            </div>
          </button>
        `;
      })
      .join("");

    const featuredIds = ["especialista-em-pvps", "guardiao-da-validade", "lenda-skalee", "olhos-de-aguia"];
    const featured = featuredIds
      .map((id) => this.state.trophies.find((t) => t.id === id))
      .filter(Boolean);

    const activeMissions = this.state.missions.filter((m) => !m.completed).slice(0, 3);
    const currentRank = getRankForLevel(this.state.profile.level);

    return `
      <div class="sk-cq-rarity-carousel" data-hscroll-wrap="rarity">
        <div class="sk-cq-rarity-carousel-bar">
          <span class="sk-cq-rarity-carousel-label">Raridades · deslize para os lados</span>
          <div class="sk-cq-rarity-carousel-nav">
            <button type="button" class="sk-cq-scroll-nav-btn" data-hscroll-dir="-1" aria-label="Rolar raridades para a esquerda" disabled>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <button type="button" class="sk-cq-scroll-nav-btn" data-hscroll-dir="1" aria-label="Rolar raridades para a direita">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
        </div>
        <div class="sk-cq-rarity-strip" data-hscroll="1" aria-label="Resumo da coleção por raridade">${rarityCards}</div>
      </div>

      <div class="sk-cq-section-head">
        <div>
          <h3 class="sk-cq-section-title">Troféus em Destaque</h3>
          <p class="sk-cq-section-desc">Selecione qualquer troféu para inspecionar em 3D com rotação e zoom.</p>
        </div>
        <button type="button" class="sk-cq-btn" data-tab="meus-trofeus">Ver galeria completa (${this.state.trophies.length})</button>
      </div>

      <div class="sk-cq-trophy-grid">
        ${featured.map((t) => this.renderTrophyCardHtml(t)).join("")}
      </div>

      ${!this.isLabMode ? this.renderRealIndicatorsPanelHtml() : ""}

      <div class="sk-cq-overview-grid">
        <div class="sk-cq-panel">
          <div class="sk-cq-section-head" style="margin-bottom:14px;">
            <div>
              <h3 class="sk-cq-section-title">Progressão de Patentes</h3>
              <p class="sk-cq-section-desc">Evolução simbólica de reconhecimento profissional por faixa de nível.</p>
            </div>
          </div>
          <div class="sk-cq-ranks-grid">
            ${RANKS.map((r) => {
              const isCurrent = r.id === currentRank.id;
              const isLocked = this.state.profile.level < r.minLevel;
              const rangeLabel = r.maxLevel >= 999 ? `Nível ${r.minLevel}+` : `Nível ${r.minLevel} a ${r.maxLevel}`;
              return `
                <div class="sk-cq-rank-card${isCurrent ? " is-current" : ""}${isLocked ? " is-locked" : ""}">
                  ${renderRankEmblemSvg(r.id, 48)}
                  <span class="sk-cq-rank-card-name">${r.name}</span>
                  <span class="sk-cq-rank-card-lvl sk-cq-num">${rangeLabel}</span>
                </div>
              `;
            }).join("")}
          </div>
          <p class="sk-cq-note-line">
            As patentes são exclusivamente simbólicas e de reconhecimento profissional. Não representam cargos hierárquicos nem concedem permissões administrativas ou de auditoria.
          </p>
        </div>

        <div class="sk-cq-panel">
          <div class="sk-cq-section-head" style="margin-bottom:14px;">
            <div>
              <h3 class="sk-cq-section-title">Missões Prioritárias Ativas</h3>
              <p class="sk-cq-section-desc">Objetivos do turno e da semana com bonificação em XP.</p>
            </div>
            <button type="button" class="sk-cq-btn" data-tab="missoes">Ver todas</button>
          </div>
          <div class="sk-cq-mission-list">
            ${
              activeMissions.length > 0
                ? activeMissions.map((m) => this.renderMissionCardHtml(m)).join("")
                : this.isLabMode
                  ? `<p class="sk-cq-note-line">Todas as missões demonstrativas desta rodada foram concluídas.</p>`
                  : `<div class="sk-cq-empty-panel"><strong>Ainda sem dados</strong><p>As missões diárias e semanais adaptadas à sua loja e setor serão ativadas nas próximas etapas.</p></div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  renderTrophiesTab() {
    const f = this.state.trophyFilter;
    const filtered = this.state.trophies.filter((t) => {
      if (f === "todos") return true;
      if (f === "desbloqueados") return t.unlocked;
      if (f === "bloqueados") return !t.unlocked;
      if (f === "em-progresso") return !t.unlocked && t.current > 0;
      return t.rarity === f;
    });

    return `
      <div class="sk-cq-section-head">
        <div>
          <h3 class="sk-cq-section-title">Galeria de Troféus 3D Skalee</h3>
          <p class="sk-cq-section-desc">Coleção inicial de 15 conquistas com geometria e materiais exclusivos por raridade.</p>
        </div>
      </div>

      <div class="sk-cq-filters" data-hscroll="1" role="group" aria-label="Filtros da galeria de troféus">
        ${TROPHY_FILTERS.map(
          (flt) => `
            <button
              type="button"
              class="sk-cq-filter-btn${this.state.trophyFilter === flt.id ? " is-active" : ""}"
              data-trophy-filter="${flt.id}"
            >
              ${flt.color ? `<span class="sk-cq-rarity-swatch" style="background:${flt.color}"></span>` : ""}
              <span>${flt.label}</span>
            </button>
          `
        ).join("")}
      </div>

      ${
        filtered.length > 0
          ? `<div class="sk-cq-trophy-grid">${filtered.map((t) => this.renderTrophyCardHtml(t)).join("")}</div>`
          : `<div class="sk-cq-panel"><p class="sk-cq-note-line" style="margin:0;">Nenhuma conquista encontrada para o filtro selecionado.</p></div>`
      }
    `;
  }

  renderMissionCardHtml(mission) {
    const pct = Math.min(100, Math.round((mission.current / Math.max(1, mission.target)) * 100));
    return `
      <article class="sk-cq-mission-card${mission.completed ? " is-done" : ""}">
        <div class="sk-cq-mission-top">
          <div class="sk-cq-mission-icon">${renderMissionIconSvg(mission.icon)}</div>
          <div class="sk-cq-mission-copy">
            <h4>${mission.title}</h4>
            <p>${mission.objective}</p>
          </div>
          <span class="sk-cq-mission-xp sk-cq-num">+${formatNumber(mission.xp)} XP</span>
        </div>

        <div class="sk-cq-progress-wrap">
          <div class="sk-cq-progress-row sk-cq-num">
            <span>Progresso</span>
            <span>${mission.current} / ${mission.target} (${pct}%)</span>
          </div>
          <div class="sk-cq-progress-track">
            <div class="sk-cq-progress-bar" style="width:${pct}%"></div>
          </div>
        </div>

        <div class="sk-cq-mission-foot">
          <span>${mission.completed ? `<span class="sk-cq-status-done">Concluída</span> · ${escapeHtml(mission.deadline)}` : escapeHtml(mission.deadline)}</span>
          ${
            this.isLabMode && !mission.completed
              ? `<button type="button" class="sk-cq-btn" data-complete-mission="${mission.id}">Simular conclusão</button>`
              : ""
          }
        </div>
      </article>
    `;
  }

  renderMissionsTab() {
    const daily = this.state.missions.filter((m) => m.cadence === "diaria");
    const weekly = this.state.missions.filter((m) => m.cadence === "semanal");
    const p = this.state.profile;
    const scheduleLine = formatScheduleSummary(p.workSchedule);
    const absenceLine = p.activeAbsence
      ? `${formatAbsenceTypeLabel(p.activeAbsence.absence_type)} ativa até ${escapeHtml(p.activeAbsence.end_date || p.activeAbsence.ends_on || "")}`
      : "";

    return `
      <div class="sk-cq-section-head">
        <div>
          <h3 class="sk-cq-section-title">Missões Diárias e Semanais</h3>
          <p class="sk-cq-section-desc">Metas operacionais alinhadas às conferências diárias, rodízio PVPS e conclusão de lotes.</p>
        </div>
      </div>

      <div class="sk-cq-missions-cols">
        <div class="sk-cq-panel">
          <h4 class="sk-cq-section-title" style="font-size:16px;margin-bottom:14px;">Missões Diárias</h4>
          <div class="sk-cq-mission-list">
            ${
              daily.length > 0
                ? daily.map((m) => this.renderMissionCardHtml(m)).join("")
                : `<div class="sk-cq-empty-panel"><strong>Ainda sem dados</strong><p>Nenhuma missão diária ativa nesta etapa. As metas reais do turno serão ativadas nas próximas etapas.</p></div>`
            }
          </div>
        </div>

        <div class="sk-cq-panel">
          <h4 class="sk-cq-section-title" style="font-size:16px;margin-bottom:14px;">Missões Semanais</h4>
          <div class="sk-cq-mission-list">
            ${
              weekly.length > 0
                ? weekly.map((m) => this.renderMissionCardHtml(m)).join("")
                : `<div class="sk-cq-empty-panel"><strong>Ainda sem dados</strong><p>Nenhuma missão semanal ativa nesta etapa. As metas semanais respeitarão sua escala configurada.</p></div>`
            }
          </div>
        </div>
      </div>

      <div class="sk-cq-panel">
        <h4 class="sk-cq-section-title" style="font-size:15px;">Proteção de Escala 5×2, Folgas Programadas e Férias</h4>
        ${
          !this.isLabMode && (scheduleLine || absenceLine)
            ? `<p class="sk-cq-note-line" style="margin-top:6px;"><strong>Sua configuração atual:</strong> ${escapeHtml(scheduleLine || "Escala padrão 5×2")}${absenceLine ? ` · ${absenceLine}` : ""}</p>`
            : ""
        }
        <p class="sk-cq-note-line" style="margin-top:6px;">
          As sequências de jornadas e missões semanais consideram apenas os dias úteis previstos na escala oficial do colaborador. Folgas programadas, feriados, férias e afastamentos justificados preservam integralmente a sequência sem penalização.
        </p>
      </div>
    `;
  }

  renderRankingTab() {
    const scope = this.state.rankingScope;
    const period = this.state.rankingPeriod;
    const rankingSource = this.isLabMode ? RANKING_DATA : (this.state.rankingData || {});
    const rows = (rankingSource[scope] && rankingSource[scope][period]) || [];
    const top3 = rows.slice(0, 3);
    const placeMeta = [
      { cls: "sk-cq-podium-1", label: "1º Lugar · Ouro", ink: "sk-cq-ink-ouro" },
      { cls: "sk-cq-podium-2", label: "2º Lugar · Prata", ink: "sk-cq-ink-prata" },
      { cls: "sk-cq-podium-3", label: "3º Lugar · Bronze", ink: "sk-cq-ink-bronze" }
    ];

    const scopeNote =
      scope === "individual"
        ? "O ranking individual é restrito à própria loja por padrão (a Controladoria pode consultar as lojas autorizadas)."
        : scope === "loja"
          ? "O ranking coletivo compara apenas lojas da mesma empresa, preservando o isolamento multiempresa."
          : "O comparativo por setor respeita o vínculo organizacional da sua empresa e unidade.";

    const bodyHtml =
      rows.length === 0
        ? `
          <div class="sk-cq-panel sk-cq-empty-panel">
            <strong>Ainda sem dados de pontuação</strong>
            <p>O ranking real ainda não possui pontuação registrada neste período. ${escapeHtml(scopeNote)}</p>
          </div>
        `
        : `
          <div class="sk-cq-podium">
            ${top3
              .map((row, idx) => {
                const meta = placeMeta[idx];
                const rank = getRankForLevel(row.level);
                return `
                  <div class="sk-cq-podium-slot ${meta.cls}">
                    <span class="sk-cq-podium-place ${meta.ink}">${meta.label}</span>
                    <div class="sk-cq-podium-avatar">${escapeHtml(row.initials)}</div>
                    <strong class="sk-cq-podium-name">${escapeHtml(row.name)}</strong>
                    <span class="sk-cq-podium-sub">${escapeHtml(row.store)} · ${escapeHtml(row.sector)}</span>
                    <div style="display:flex;align-items:center;gap:6px;margin-top:2px;">
                      ${renderRankEmblemSvg(rank.id, 24)}
                      <span class="sk-cq-podium-sub">${escapeHtml(rank.name)} · Nv ${row.level}</span>
                    </div>
                    <strong class="sk-cq-podium-pts sk-cq-num">${formatNumber(row.points)} pts</strong>
                  </div>
                `;
              })
              .join("")}
          </div>

          <div class="sk-cq-table-wrap">
            <table class="sk-cq-table">
              <thead>
                <tr>
                  <th>Posição</th>
                  <th>${scope === "individual" ? "Colaborador" : scope === "setor" ? "Setor" : "Unidade"}</th>
                  <th>Loja / Referência</th>
                  <th>Patente</th>
                  <th>Pontuação</th>
                  <th>Evolução</th>
                  <th>Troféus</th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map((row, idx) => {
                    const rank = getRankForLevel(row.level);
                    const deltaCls = row.delta.startsWith("+")
                      ? "sk-cq-delta-up"
                      : row.delta.startsWith("-")
                        ? "sk-cq-delta-down"
                        : "sk-cq-delta-flat";
                    const deltaText = row.delta === "0" ? "Estável" : row.delta;
                    return `
                      <tr class="${row.isCurrentUser ? "is-self" : ""}">
                        <td class="sk-cq-num"><strong>#${idx + 1}</strong></td>
                        <td>
                          <div class="sk-cq-table-user">
                            <span class="sk-cq-mini-avatar">${escapeHtml(row.initials)}</span>
                            <div>
                              <strong>${escapeHtml(row.name)}</strong>${row.isCurrentUser ? " (Você)" : ""}
                              <div style="font-size:11.5px;color:var(--sk-text-muted,#94a3b8);">${escapeHtml(row.sector)}</div>
                            </div>
                          </div>
                        </td>
                        <td>${escapeHtml(row.store)}</td>
                        <td>
                          <div style="display:inline-flex;align-items:center;gap:8px;">
                            ${renderRankEmblemSvg(rank.id, 24)}
                            <span>${escapeHtml(rank.name)}</span>
                          </div>
                        </td>
                        <td class="sk-cq-num"><strong>${formatNumber(row.points)}</strong></td>
                        <td class="sk-cq-num ${deltaCls}">${escapeHtml(deltaText)}</td>
                        <td class="sk-cq-num">
                          <span class="sk-cq-ink-platina">${row.trophies.platina}P</span> ·
                          <span class="sk-cq-ink-ouro">${row.trophies.ouro}O</span> ·
                          <span class="sk-cq-ink-prata">${row.trophies.prata}Pr</span> ·
                          <span class="sk-cq-ink-bronze">${row.trophies.bronze}B</span>
                        </td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>

          <div class="sk-cq-ranking-cards" aria-label="Classificação compacta mobile">
            ${rows
              .map((row, idx) => {
                const rank = getRankForLevel(row.level);
                const deltaCls = row.delta.startsWith("+")
                  ? "sk-cq-delta-up"
                  : row.delta.startsWith("-")
                    ? "sk-cq-delta-down"
                    : "sk-cq-delta-flat";
                const deltaText = row.delta === "0" ? "Estável" : row.delta;
                return `
                  <article class="sk-cq-rank-row-card${row.isCurrentUser ? " is-self" : ""}">
                    <div class="sk-cq-rank-row-top">
                      <div class="sk-cq-rank-row-id">
                        <span class="sk-cq-rank-pos sk-cq-num">#${idx + 1}</span>
                        <span class="sk-cq-mini-avatar">${escapeHtml(row.initials)}</span>
                        <div class="sk-cq-rank-row-copy">
                          <strong>${escapeHtml(row.name)}${row.isCurrentUser ? " (Você)" : ""}</strong>
                          <span>${escapeHtml(row.store)} · ${escapeHtml(row.sector)}</span>
                        </div>
                      </div>
                      <div class="sk-cq-rank-row-score sk-cq-num">
                        <strong>${formatNumber(row.points)} pts</strong>
                        <span class="${deltaCls}">${escapeHtml(deltaText)}</span>
                      </div>
                    </div>
                    <div class="sk-cq-rank-row-foot">
                      <span class="sk-cq-rank-row-patente">
                        ${renderRankEmblemSvg(rank.id, 20)}
                        <span>${escapeHtml(rank.name)} · Nv ${row.level}</span>
                      </span>
                      <span class="sk-cq-rank-row-trophies sk-cq-num">
                        <span class="sk-cq-ink-platina">${row.trophies.platina}P</span> ·
                        <span class="sk-cq-ink-ouro">${row.trophies.ouro}O</span> ·
                        <span class="sk-cq-ink-prata">${row.trophies.prata}Pr</span> ·
                        <span class="sk-cq-ink-bronze">${row.trophies.bronze}B</span>
                      </span>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>
        `;

    return `
      <div class="sk-cq-section-head">
        <div>
          <h3 class="sk-cq-section-title">Ranking Operacional Skalee</h3>
          <p class="sk-cq-section-desc">Reconhecimento saudável ponderado por qualidade validada, critérios PVPS e consistência.</p>
        </div>
      </div>

      <div class="sk-cq-ranking-toolbar">
        <div class="sk-cq-segmented" role="group" aria-label="Escopo do ranking">
          <button type="button" class="sk-cq-seg-btn${scope === "individual" ? " is-active" : ""}" data-rank-scope="individual">Individual</button>
          <button type="button" class="sk-cq-seg-btn${scope === "setor" ? " is-active" : ""}" data-rank-scope="setor">Por setor</button>
          <button type="button" class="sk-cq-seg-btn${scope === "loja" ? " is-active" : ""}" data-rank-scope="loja">Por loja</button>
        </div>

        <div class="sk-cq-segmented" role="group" aria-label="Período do ranking">
          <button type="button" class="sk-cq-seg-btn${period === "semanal" ? " is-active" : ""}" data-rank-period="semanal">Semanal</button>
          <button type="button" class="sk-cq-seg-btn${period === "mensal" ? " is-active" : ""}" data-rank-period="mensal">Mensal</button>
          <button type="button" class="sk-cq-seg-btn${period === "geral" ? " is-active" : ""}" data-rank-period="geral">Geral</button>
        </div>
      </div>

      ${bodyHtml}

      <div class="sk-cq-panel">
        <h4 class="sk-cq-section-title" style="font-size:15px;">Critério Justo, Isolamento e Anti-Distorção</h4>
        <p class="sk-cq-note-line" style="margin-top:6px;">
          O ranking prioriza qualidade validada, conformidade em auditoria e equilíbrio de carga por setor — nunca volume bruto de cliques. O registro honesto de perdas inevitáveis nunca penaliza a pontuação do colaborador e dados nunca são compartilhados entre empresas distintas.
        </p>
      </div>
    `;
  }

  renderSkalitoCatalogHtml() {
    const cat = this.state.skalitoCategory;
    const items = this.state.skalitoCatalog.filter((item) => cat === "todos" || item.category === cat);
    return `
      <div class="sk-cq-filters" data-hscroll="1" role="group" aria-label="Categorias de personalização do Skalito">
        ${SKALITO_CATEGORIES.map(
          (c) => `
            <button
              type="button"
              class="sk-cq-filter-btn${this.state.skalitoCategory === c.id ? " is-active" : ""}"
              data-skalito-cat="${c.id}"
            >
              ${c.label}
            </button>
          `
        ).join("")}
      </div>

      <div class="sk-cq-catalog-grid">
        ${items
          .map((item) => {
            const rarity = RARITIES[item.rarity] || RARITIES.bronze;
            const isEquipped = this.state.equipped[item.slot] === item.id;
            const isPreviewing = this.state.previewingItemId === item.id;
            return `
              <article class="sk-cq-item-card${isEquipped ? " is-equipped" : ""}${isPreviewing ? " is-previewing" : ""}">
                <div class="sk-cq-item-top">
                  <span class="sk-cq-ink-${item.rarity}">${rarity.label}</span>
                  <span>${item.unlocked ? (isEquipped ? "Equipado" : "Desbloqueado") : "Bloqueado"}</span>
                </div>
                <h4 class="sk-cq-item-name">${item.name}</h4>
                <p class="sk-cq-item-desc">${item.description}</p>
                <div class="sk-cq-item-req">${item.requirement}</div>
                <div class="sk-cq-item-actions">
                  ${
                    item.unlocked
                      ? `<button type="button" class="sk-cq-btn${isEquipped ? "" : " sk-cq-btn-primary"}" data-equip-item="${item.id}">
                           ${isEquipped ? "Remover" : "Equipar"}
                         </button>`
                      : `<button type="button" class="sk-cq-btn" data-preview-item="${item.id}">
                           ${isPreviewing ? "Parar prévia" : "Pré-visualizar"}
                         </button>`
                  }
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
  }

  renderSkalitoStudioBannerHtml() {
    const previewItem = this.state.previewingItemId
      ? this.state.skalitoCatalog.find((i) => i.id === this.state.previewingItemId)
      : null;

    if (previewItem) {
      return `
        <div class="sk-cq-preview-banner">
          <strong>Pré-visualização ativa: ${previewItem.name}</strong><br />
          ${previewItem.unlocked ? "Item desbloqueado e pronto para equipar." : `Bloqueado · Requisito: ${previewItem.requirement}`}
        </div>
      `;
    }
    return `<div class="sk-cq-hero-mascot-caption">Toque no Skalito para testar a física elástica com os acessórios sincronizados.</div>`;
  }

  mountOrSyncMeuSkalitoTab(host) {
    const loadout = resolveSkalitoLoadout(
      this.state.equipped,
      this.state.skalitoCatalog,
      this.state.previewingItemId
    );
    const existingStudio = document.getElementById("skCqStudioSkalito");

    if (existingStudio && host.contains(existingStudio)) {
      syncSkalitoOverlay(host.querySelector(".sk-cq-skalito-studio"), loadout, {
        compact: false,
        animationsEnabled: this.state.animationsEnabled
      });
      const bannerHost = host.querySelector("#skCqStudioBannerHost");
      if (bannerHost) bannerHost.innerHTML = this.renderSkalitoStudioBannerHtml();
      const clearPreviewBtn = host.querySelector('[data-skalito-act="clear-preview"]');
      if (clearPreviewBtn) clearPreviewBtn.hidden = !this.state.previewingItemId;
      const catalogHost = host.querySelector("#skCqStudioCatalogHost");
      if (catalogHost) catalogHost.innerHTML = this.renderSkalitoCatalogHtml();
      return;
    }

    const studioSkalitoSize = window.innerWidth <= 370 ? 158 : window.innerWidth <= 430 ? 176 : 204;
    host.innerHTML = `
      <div class="sk-cq-section-head">
        <div>
          <h3 class="sk-cq-section-title">Meu Skalito · Personalização Colecionável</h3>
          <p class="sk-cq-section-desc">Os acessórios acompanham os movimentos, a escala e as deformações gelatinosas do Skalito Black Glass em tempo real.</p>
        </div>
      </div>

      <div class="sk-cq-skalito-layout">
        <div class="sk-cq-skalito-studio">
          ${buildCustomizedSkalitoStageHtml({
            id: "skCqStudioSkalito",
            size: studioSkalitoSize,
            theme: this.theme,
            state: this.studioSkalitoState,
            loadout,
            compact: false,
            animationsEnabled: this.state.animationsEnabled,
            showPedestal: true,
            renderer: this.state.forceSvgFallback ? "svg" : "auto"
          })}

          <div id="skCqStudioBannerHost" style="width:100%;">
            ${this.renderSkalitoStudioBannerHtml()}
          </div>

          <div class="sk-cq-studio-actions">
            <button type="button" class="sk-cq-btn${this.studioSkalitoState === "idle" ? " sk-cq-btn-primary" : ""}" data-studio-mood="idle">Idle</button>
            <button type="button" class="sk-cq-btn${this.studioSkalitoState === "happy" ? " sk-cq-btn-primary" : ""}" data-studio-mood="happy">Happy</button>
            <button type="button" class="sk-cq-btn${this.studioSkalitoState === "curious" ? " sk-cq-btn-primary" : ""}" data-studio-mood="curious">Curious</button>
            <button type="button" class="sk-cq-btn${this.studioSkalitoState === "thinking" ? " sk-cq-btn-primary" : ""}" data-studio-mood="thinking">Thinking</button>
          </div>

          <div class="sk-cq-studio-actions">
            <button type="button" class="sk-cq-btn" data-skalito-act="clear-preview" ${this.state.previewingItemId ? "" : "hidden"}>Sair da pré-visualização</button>
            <button type="button" class="sk-cq-btn" data-skalito-act="restore-original">Restaurar Skalito original</button>
          </div>
        </div>

        <div class="sk-cq-section" id="skCqStudioCatalogHost" style="gap:14px;">
          ${this.renderSkalitoCatalogHtml()}
        </div>
      </div>
    `;

    skalitoSyncManager.register(
      "skCqStudioSkalito",
      host.querySelector('[data-skalito-stage="skCqStudioSkalito"]'),
      { interactiveHover: true, getBaseState: () => this.studioSkalitoState }
    );
  }

  renderRealIndicatorsPanelHtml({ compact = false } = {}) {
    const ind = this.state.activityIndicators || {};
    const items = [
      {
        label: "Conferências válidas (hoje)",
        value: formatNumber(ind.valid_verifications_today || 0),
        sub: `${formatNumber(ind.distinct_lots_verified_today || 0)} lotes distintos`
      },
      {
        label: "Conferências (7 dias / mês)",
        value: `${formatNumber(ind.valid_verifications_week || 0)} / ${formatNumber(ind.valid_verifications_month || 0)}`,
        sub: `${formatNumber(ind.distinct_lots_verified_month || 0)} lotes distintos no mês`
      },
      {
        label: "Cadastros e ajustes (mês)",
        value: `${formatNumber(ind.products_created_month || 0)} / ${formatNumber(ind.quantity_updates_month || 0)}`,
        sub: "Novos lotes · alterações de qtd."
      },
      {
        label: "Lotes concluídos (mês)",
        value: formatNumber(ind.lots_completed_month || 0),
        sub: `${formatNumber(ind.reversed_verifications_month || 0)} desmarcações registradas`
      },
      {
        label: "Checklists com participação",
        value: formatNumber(ind.checklist_participations_month || 0),
        sub: "Participação individual no mês"
      }
    ];

    return `
      <div class="sk-cq-panel sk-cq-ops-panel${compact ? " is-compact" : ""}">
        <div class="sk-cq-section-head sk-cq-ops-head">
          <div>
            <h3 class="sk-cq-section-title">Indicadores Operacionais Individuais</h3>
            <p class="sk-cq-section-desc">
              Contagens reais das suas atividades registradas no período. Não representam resultados auditados nem concessão de XP.
            </p>
          </div>
          ${
            !compact
              ? `<button type="button" class="sk-cq-btn" data-tab="historico">Ver histórico completo</button>`
              : `<button type="button" class="sk-cq-btn" data-action="refresh-history">Atualizar</button>`
          }
        </div>
        <div class="sk-cq-ops-grid">
          ${items
            .map(
              (card) => `
                <div class="sk-cq-ops-card">
                  <span class="sk-cq-ops-label">${escapeHtml(card.label)}</span>
                  <strong class="sk-cq-ops-val sk-cq-num">${escapeHtml(card.value)}</strong>
                  <span class="sk-cq-ops-sub sk-cq-num">${escapeHtml(card.sub)}</span>
                </div>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  renderRealHistoryEventCardHtml(ev) {
    const meta = ACTIVITY_EVENT_META[ev.event_type] || {
      label: ev.event_label || ev.event_type,
      icon: "verify",
      tone: "info"
    };
    const isReversed = ev.event_status === "reversed";
    const statusBadge = isReversed
      ? `<span class="sk-cq-ev-badge is-reversed">Revertida</span>`
      : ev.event_type === "VERIFICATION_COMPLETED" || ev.event_type === "LOT_COMPLETED" || ev.event_type === "CHECKLIST_COMPLETED"
        ? `<span class="sk-cq-ev-badge is-valid">Válida</span>`
        : `<span class="sk-cq-ev-badge is-recorded">Registrada</span>`;
    const offlineBadge =
      ev.source_channel === "offline"
        ? `<span class="sk-cq-ev-badge is-offline">Offline sincronizado</span>`
        : "";
    const changeSummary = formatActivityChangeSummary(ev);
    const formattedDt = formatEventDateTime(ev.server_recorded_at, ev.location_timezone || this.state.profile.timezone);
    const productLine = ev.product_summary
      ? `${escapeHtml(ev.product_summary)}${ev.internal_code ? ` <span class="sk-cq-ev-code sk-cq-num">· Cód. ${escapeHtml(ev.internal_code)}</span>` : ""}`
      : "Operação de unidade";

    return `
      <article class="sk-cq-ev-card is-tone-${escapeHtml(meta.tone)}${isReversed ? " is-reversed-row" : ""}">
        <div class="sk-cq-ev-icon is-tone-${escapeHtml(meta.tone)}">
          ${renderActivityEventIconSvg(meta.icon)}
        </div>
        <div class="sk-cq-ev-body">
          <div class="sk-cq-ev-top">
            <h4 class="sk-cq-ev-title">${escapeHtml(ev.event_label || meta.label)}</h4>
            <div class="sk-cq-ev-badges">
              ${statusBadge}
              ${offlineBadge}
            </div>
          </div>
          <p class="sk-cq-ev-product">${productLine}</p>
          ${changeSummary ? `<p class="sk-cq-ev-summary">${escapeHtml(changeSummary)}</p>` : ""}
          <div class="sk-cq-ev-meta sk-cq-num">
            <span>${escapeHtml(formattedDt)}</span>
            <span class="sk-cq-sep" aria-hidden="true">·</span>
            <span>${escapeHtml(ev.retail_location_name || "Loja não informada")}</span>
            ${
              ev.sector_name
                ? `<span class="sk-cq-sep" aria-hidden="true">·</span><span>${escapeHtml(ev.sector_name)}</span>`
                : ""
            }
          </div>
        </div>
      </article>
    `;
  }

  renderHistoryTab() {
    if (this.isLabMode) {
      const historyHtml =
        this.state.history.length > 0
          ? `
            <div class="sk-cq-history-list">
              ${this.state.history
                .map((item) => {
                  const rarity = RARITIES[item.rarity] || RARITIES.prata;
                  return `
                    <div class="sk-cq-history-item">
                      <div class="sk-cq-history-left">
                        <span class="sk-cq-history-dot" style="background:${rarity.color}" aria-hidden="true"></span>
                        <div>
                          <h4 class="sk-cq-history-title">${escapeHtml(item.title)}</h4>
                          <p class="sk-cq-history-detail">${escapeHtml(item.detail)}</p>
                        </div>
                      </div>
                      <div class="sk-cq-history-right sk-cq-num">
                        <strong class="sk-cq-history-xp">${escapeHtml(item.xpDelta)}</strong>
                        <span class="sk-cq-history-date">${escapeHtml(item.date)}</span>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          `
          : `
            <div class="sk-cq-panel sk-cq-empty-panel">
              <strong>Ainda sem dados</strong>
              <p>Use os controles do laboratório para simular conquistas, missões e evoluções.</p>
            </div>
          `;

      return `
        <div class="sk-cq-section-head">
          <div>
            <h3 class="sk-cq-section-title">Histórico de Conquistas e Evolução</h3>
            <p class="sk-cq-section-desc">Linha do tempo demonstrativa atualizada conforme conquistas, missões e subidas de nível são simuladas.</p>
          </div>
        </div>
        ${historyHtml}
      `;
    }

    const hs = this.state.historyState;
    const f = hs.filters;
    const allowedLocations = Array.isArray(this.state.profile.allowedLocations)
      ? this.state.profile.allowedLocations
      : [];
    const sectors = Array.isArray(hs.availableSectors) ? hs.availableSectors : [];
    const grouped = groupActivityEventsByPeriod(hs.items, hs.referenceOperationalDate);

    let timelineHtml = "";
    if (hs.loading) {
      timelineHtml = `
        <div class="sk-cq-panel sk-cq-empty-panel">
          <strong>Carregando histórico operacional...</strong>
          <p>Buscando seus eventos individuais mais recentes no servidor.</p>
        </div>
      `;
    } else if (hs.error) {
      timelineHtml = `
        <div class="sk-cq-panel sk-cq-empty-panel">
          <strong>Não foi possível consultar o histórico</strong>
          <p>${escapeHtml(hs.error)}</p>
          <div style="margin-top:8px;">
            <button type="button" class="sk-cq-btn" data-action="refresh-history">Tentar novamente</button>
          </div>
        </div>
      `;
    } else if (hs.unavailable) {
      timelineHtml = `
        <div class="sk-cq-panel sk-cq-empty-panel">
          <strong>Ainda sem dados · Migração Etapa 2.2 pendente no banco remoto</strong>
          <p>A tabela permanente de eventos operacionais ainda não foi instalada neste ambiente. Assim que a migração SQL da Etapa 2.2 for aplicada, suas atividades aparecerão aqui automaticamente.</p>
        </div>
      `;
    } else if (grouped.length === 0) {
      timelineHtml = `
        <div class="sk-cq-panel sk-cq-empty-panel">
          <strong>Ainda sem atividades registradas para os filtros selecionados</strong>
          <p>Suas conferências, cadastros, ajustes de quantidade, atualizações de validade, ofertas e conclusões de lote aparecerão aqui em ordem cronológica permanente.</p>
        </div>
      `;
    } else {
      timelineHtml = `
        <div class="sk-cq-ev-timeline">
          ${grouped
            .map(
              (group) => `
                <section class="sk-cq-ev-group" aria-label="${escapeHtml(group.label)}">
                  <div class="sk-cq-ev-group-head">
                    <h4 class="sk-cq-ev-group-title">${escapeHtml(group.label)}</h4>
                    <span class="sk-cq-ev-group-count sk-cq-num">${group.items.length} ${group.items.length === 1 ? "registro" : "registros"}</span>
                  </div>
                  <div class="sk-cq-ev-list">
                    ${group.items.map((ev) => this.renderRealHistoryEventCardHtml(ev)).join("")}
                  </div>
                </section>
              `
            )
            .join("")}
        </div>
        ${
          hs.hasMore
            ? `
              <div class="sk-cq-ev-load-more">
                <button
                  type="button"
                  class="sk-cq-btn sk-cq-btn-primary"
                  data-action="load-more-history"
                  ${hs.loadingMore ? "disabled" : ""}
                >
                  ${hs.loadingMore ? "Carregando mais..." : "Carregar mais"}
                </button>
              </div>
            `
            : ""
        }
      `;
    }

    return `
      <div class="sk-cq-section-head">
        <div>
          <h3 class="sk-cq-section-title">Histórico Operacional Individual</h3>
          <p class="sk-cq-section-desc">
            Linha do tempo permanente e auditável vinculada ao seu identificador autenticado Skalee (20 registros por página).
          </p>
        </div>
      </div>

      ${this.renderRealIndicatorsPanelHtml({ compact: true })}

      <div class="sk-cq-panel sk-cq-ev-filters-panel" role="region" aria-label="Filtros do histórico operacional">
        <div class="sk-cq-ev-filters-grid">
          <label class="sk-cq-ev-field">
            <span>Período</span>
            <select class="sk-cq-ev-control" data-history-filter="period">
              <option value="all"${f.period === "all" ? " selected" : ""}>Todos os períodos</option>
              <option value="today"${f.period === "today" ? " selected" : ""}>Hoje</option>
              <option value="yesterday"${f.period === "yesterday" ? " selected" : ""}>Ontem</option>
              <option value="7d"${f.period === "7d" ? " selected" : ""}>Últimos 7 dias</option>
              <option value="30d"${f.period === "30d" ? " selected" : ""}>Últimos 30 dias</option>
            </select>
          </label>

          <label class="sk-cq-ev-field">
            <span>Loja autorizada</span>
            <select class="sk-cq-ev-control" data-history-filter="locationId">
              <option value=""${!f.locationId ? " selected" : ""}>Todas autorizadas</option>
              ${allowedLocations
                .map(
                  (loc) =>
                    `<option value="${escapeHtml(loc.id)}"${f.locationId === loc.id ? " selected" : ""}>${escapeHtml(loc.name)}</option>`
                )
                .join("")}
            </select>
          </label>

          <label class="sk-cq-ev-field">
            <span>Setor</span>
            <select class="sk-cq-ev-control" data-history-filter="sectorId">
              <option value=""${!f.sectorId ? " selected" : ""}>Todos os setores</option>
              ${sectors
                .map(
                  (sec) =>
                    `<option value="${escapeHtml(sec.id)}"${f.sectorId === sec.id ? " selected" : ""}>${escapeHtml(sec.name)}</option>`
                )
                .join("")}
            </select>
          </label>

          <label class="sk-cq-ev-field">
            <span>Tipo de evento</span>
            <select class="sk-cq-ev-control" data-history-filter="eventType">
              <option value="all"${f.eventType === "all" ? " selected" : ""}>Todos os tipos</option>
              ${ACTIVITY_EVENT_TYPES.map(
                (et) =>
                  `<option value="${escapeHtml(et.id)}"${f.eventType === et.id ? " selected" : ""}>${escapeHtml(et.label)}</option>`
              ).join("")}
            </select>
          </label>

          <label class="sk-cq-ev-field">
            <span>Situação</span>
            <select class="sk-cq-ev-control" data-history-filter="status">
              <option value="all"${f.status === "all" ? " selected" : ""}>Todas as situações</option>
              <option value="active"${f.status === "active" ? " selected" : ""}>Válida / Ativa</option>
              <option value="reversed"${f.status === "reversed" ? " selected" : ""}>Revertida</option>
            </select>
          </label>

          <label class="sk-cq-ev-field sk-cq-ev-field-search">
            <span>Produto ou código interno</span>
            <input
              type="search"
              class="sk-cq-ev-control"
              id="skCqHistoryProductSearch"
              value="${escapeHtml(f.productQuery || "")}"
              placeholder="Nome ou código..."
            />
          </label>
        </div>

        <div class="sk-cq-ev-filters-actions">
          <button type="button" class="sk-cq-btn sk-cq-btn-primary" data-action="apply-history-search">Filtrar</button>
          <button type="button" class="sk-cq-btn" data-action="reset-history-filters">Limpar filtros</button>
        </div>
      </div>

      ${timelineHtml}

      <div class="sk-cq-panel">
        <h4 class="sk-cq-section-title" style="font-size:15px;">Integridade da Trilha Operacional</h4>
        <p class="sk-cq-note-line" style="margin-top:6px;">
          Cada atividade é registrada de forma permanente no servidor com autoria identificada pela sua sessão autenticada. Desmarcações, reaberturas, transferências de unidade e exclusões autorizadas preservam a trilha histórica para futuras etapas de missões, XP e auditoria.
        </p>
      </div>
    `;
  }

  renderActiveTabContent() {
    const host = document.getElementById("skCqTabContentHost");
    if (!host) return;

    const tab = this.state.activeTab;
    if (tab !== "meu-skalito") {
      skalitoSyncManager.unregister("skCqStudioSkalito");
    }

    if (tab === "visao-geral") host.innerHTML = this.renderOverviewTab();
    else if (tab === "meus-trofeus") host.innerHTML = this.renderTrophiesTab();
    else if (tab === "missoes") host.innerHTML = this.renderMissionsTab();
    else if (tab === "ranking") host.innerHTML = this.renderRankingTab();
    else if (tab === "meu-skalito") {
      this.mountOrSyncMeuSkalitoTab(host);
      return;
    } else if (tab === "historico") host.innerHTML = this.renderHistoryTab();

    this.paintAllTrophyCanvases();
    this.syncHorizontalScrollers();
  }

  syncHorizontalScrollers() {
    document.querySelectorAll("[data-hscroll-wrap]").forEach((wrap) => {
      const strip = wrap.querySelector("[data-hscroll]");
      if (!strip) return;
      const prevBtn = wrap.querySelector('[data-hscroll-dir="-1"]');
      const nextBtn = wrap.querySelector('[data-hscroll-dir="1"]');

      const updateNavState = () => {
        const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
        if (prevBtn) prevBtn.disabled = strip.scrollLeft <= 2;
        if (nextBtn) nextBtn.disabled = strip.scrollLeft >= maxScroll - 2;
      };

      if (!strip.dataset.hscrollBound) {
        strip.dataset.hscrollBound = "1";
        strip.addEventListener("scroll", updateNavState, { passive: true });
      }
      requestAnimationFrame(updateNavState);
    });
  }

  paintSingleTrophyCanvas(canvas) {
    const id = canvas?.dataset?.trophyCanvas;
    if (!id) return;
    const trophy = this.state.trophies.find((t) => t.id === id);
    if (!trophy) return;
    const size = window.innerWidth <= 600 ? 112 : 142;
    renderTrophySnapshot(canvas, trophy, {
      size,
      yaw: 0.14,
      pitch: 0.06,
      zoom: 1.0,
      time: 1.4,
      particles: this.state.animationsEnabled,
      quality: this.state.studioQuality,
      lightingPreset: this.state.studioLighting
    });
  }

  paintAllTrophyCanvases() {
    if (this.bootDeferred) return;
    this.ensureTrophyEngine();
    if (this.trophyObserver) {
      this.trophyObserver.disconnect();
      this.trophyObserver = null;
    }

    // Miniaturas 3D dos cards de raridade (Coleção Oficial 1.3B PBR)
    document.querySelectorAll("[data-rarity-thumb]").forEach((canvas) => {
      const rarity = canvas.dataset.rarityThumb;
      const unlockedOfRarity = this.state.trophies.some((t) => t.rarity === rarity && t.unlocked);
      renderTrophySnapshot(
        canvas,
        {
          rarity,
          unlocked: rarity === "secreto" ? unlockedOfRarity : true,
          revealed: unlockedOfRarity
        },
        {
          size: window.innerWidth <= 600 ? 58 : 66,
          yaw: 0.14,
          pitch: 0.06,
          zoom: 1.0,
          time: 1.4,
          particles: this.state.animationsEnabled,
          quality: this.state.studioQuality,
          lightingPreset: this.state.studioLighting,
          unlockState: rarity === "secreto" && !unlockedOfRarity ? "progress" : "unlocked"
        }
      );
    });

    // Troféus da galeria e destaques — em mobile suspende renderizações fora da área visível
    const trophyCanvases = [...document.querySelectorAll("[data-trophy-canvas]")];
    const useLazyObserver =
      typeof IntersectionObserver !== "undefined" && isConstrainedMobileDevice() && trophyCanvases.length > 6;

    if (useLazyObserver) {
      this.trophyObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const c = entry.target;
            this.paintSingleTrophyCanvas(c);
            this.trophyObserver?.unobserve(c);
          }
        },
        { rootMargin: "160px 0px" }
      );
      trophyCanvases.forEach((canvas) => this.trophyObserver.observe(canvas));
      return;
    }

    trophyCanvases.forEach((canvas) => this.paintSingleTrophyCanvas(canvas));
  }

  destroyTrophyStudioStages() {
    if (this.studioGoldStage) {
      this.studioGoldStage.destroy();
      this.studioGoldStage = null;
    }
    if (this.studioLegacyStage) {
      this.studioLegacyStage.destroy();
      this.studioLegacyStage = null;
    }
  }

  toggleTrophyStudio(forceState) {
    if (!this.isLabMode) return;
    const next = typeof forceState === "boolean" ? forceState : !this.state.trophyStudioOpen;
    this.state.trophyStudioOpen = next;
    if (next && this.state.viewportPreset !== "desktop") {
      this.state.viewportPreset = "desktop";
    }
    this.renderDrawers();
    this.renderViewportSimulator();
    this.renderTrophyStudio();
  }

  paintStudioLineupSlots() {
    const host = document.getElementById("skCqTrophyStudioHost");
    if (!host) return;
    host.querySelectorAll("[data-studio-slot]").forEach((canvas) => {
      const key = canvas.dataset.studioSlot;
      renderTrophySnapshot(
        canvas,
        { rarity: key, unlocked: this.state.studioUnlockState === "unlocked", revealed: true },
        {
          size: 136,
          yaw: 0.0,
          pitch: 0.06,
          zoom: 1.0,
          time: 1.2,
          particles: this.state.studioParticles && this.state.animationsEnabled,
          quality: this.state.studioQuality,
          lightingPreset: this.state.studioLighting,
          unlockState: this.state.studioUnlockState
        }
      );
    });
  }

  renderTrophyStudio() {
    const host = document.getElementById("skCqTrophyStudioHost");
    const nativeContent = document.getElementById("skCqNativeWorkspaceContent");
    if (!host || !nativeContent) return;

    this.destroyTrophyStudioStages();

    if (!this.state.trophyStudioOpen) {
      host.hidden = true;
      host.innerHTML = "";
      if (this.state.viewportPreset === "desktop") {
        nativeContent.hidden = false;
        this.paintAllTrophyCanvases();
      }
      return;
    }

    nativeContent.hidden = true;
    host.hidden = false;

    const qualityLabels = { high: "Alta", medium: "Média", low: "Econômica" };
    const lightingPresets = getStudioLightingPresets();
    const unlockStateList = [
      UNLOCK_VISUAL_STATES.unlocked,
      UNLOCK_VISUAL_STATES.near,
      UNLOCK_VISUAL_STATES.progress,
      UNLOCK_VISUAL_STATES.locked
    ];
    const refImgUrl = "/public/assets/aistudio/Cinco_trof_us_Skalee__do_bronze_ao_secreto_1c477139.png";
    const collectionMeta = {
      bronze: {
        name: "Bronze",
        badge: "Novo PBR 1.3B",
        legacyNote: "Taça SDF simples em bronze plano com alças básicas e emblema 2D.",
        refNote: "Alvo artístico: taça clássica em bronze escovado, reflexos cobre, alças em espiral voluta, caneluras verticais e S oficial 3D.",
        stageClass: "is-bronze-studio"
      },
      prata: {
        name: "Prata",
        badge: "Novo PBR 1.3B",
        legacyNote: "Taça SDF prismática simples com aletas retangulares e brilho azul genérico.",
        refNote: "Alvo artístico: taça futurista em prata polida, detalhes luminosos azul elétrico, duas asas metálicas afiadas e S oficial 3D.",
        stageClass: "is-prata-studio"
      },
      ouro: {
        name: "Ouro",
        badge: "Piloto 1.3A Aprovado",
        legacyNote: "Raymarching SDF simples com asas tubulares e símbolo sobreposto em 2D.",
        refNote: "Modelo piloto aprovado: asas esculpidas com penas 3D, tampa + diamante facetado, escudo esmalte preto, monograma Skalee 3D e base hexagonal.",
        stageClass: "is-gold-studio"
      },
      platina: {
        name: "Platina",
        badge: "Destaque 1.3B · Reconstrução Completa",
        legacyNote: "Modelo anterior excessivamente cinza/opaco e com geometria de diamante simplificada.",
        refNote: "Alvo artístico: grande cristal central azul-ciano multifacetado com profundidade interna, transparência controlada, hastes em platina branca, 2 anéis orbitais 3D e fragmentos flutuantes.",
        stageClass: "is-platina-studio"
      },
      secreto: {
        name: "Secreto",
        badge: "Novo PBR 1.3B",
        legacyNote: "Monólito SDF escuro simples com anel fino e interrogação plana.",
        refNote: "Alvo artístico: cristal monolítico obsidiana-ametista suspenso, anel violeta luminoso, ? 3D e monograma Skalee oficial na base hexagonal.",
        stageClass: "is-secreto-studio"
      }
    };

    const selectedRarity = collectionMeta[this.state.studioRarity] ? this.state.studioRarity : "platina";
    const meta = collectionMeta[selectedRarity];
    const collectionOrder = ["bronze", "prata", "ouro", "platina", "secreto"];
    const activeUnlockCfg = UNLOCK_VISUAL_STATES[this.state.studioUnlockState] || UNLOCK_VISUAL_STATES.unlocked;

    host.innerHTML = `
      <div class="sk-cq-studio3d-shell">
        <div class="sk-cq-studio3d-head">
          <div>
            <span class="sk-cq-studio3d-eyebrow">COLEÇÃO OFICIAL SKALEE 3D · HOMOLOGAÇÃO ARTÍSTICA FASE 1.3B</span>
            <h2 class="sk-cq-studio3d-title">Coleção Completa PBR — Comparação: ${meta.name} (${activeUnlockCfg.label})</h2>
            <p class="sk-cq-studio3d-sub">
              Compare todos os 5 troféus oficiais lado a lado, alterne entre estados de desbloqueio (100% / 85% / 65% / 35%), valide o novo Platina frente ao modelo anterior e inspecione em 360° sem cortes.
            </p>
          </div>
          <div class="sk-cq-studio3d-head-actions">
            <button type="button" class="sk-cq-btn sk-cq-btn-primary" data-studio-inspect-rarity="${selectedRarity}">Inspecionar ${meta.name} no Modal 3D</button>
            <button type="button" class="sk-cq-btn sk-cq-btn-subtle" data-action="toggle-trophy-studio">Fechar Estúdio</button>
          </div>
        </div>

        <div class="sk-cq-studio3d-toolbar" role="toolbar" aria-label="Controles do estúdio de troféus 3D">
          <div class="sk-cq-studio3d-ctrl-group">
            <span class="sk-cq-studio3d-ctrl-label">Raridade</span>
            ${collectionOrder
              .map(
                (rk) => `
                  <button type="button" class="sk-cq-demo-btn${selectedRarity === rk ? " is-active" : ""}" data-studio-rarity="${rk}">
                    <span class="sk-cq-rarity-swatch" style="background:${RARITIES[rk].color}"></span>
                    ${collectionMeta[rk].name}
                  </button>
                `
              )
              .join("")}
          </div>

          <div class="sk-cq-studio3d-ctrl-group">
            <span class="sk-cq-studio3d-ctrl-label">Estado visual</span>
            ${unlockStateList
              .map(
                (st) => `
                  <button type="button" class="sk-cq-demo-btn${this.state.studioUnlockState === st.id ? " is-active" : ""}" data-studio-unlock="${st.id}">
                    ${st.label}
                  </button>
                `
              )
              .join("")}
          </div>

          <div class="sk-cq-studio3d-ctrl-group">
            <span class="sk-cq-studio3d-ctrl-label">Câmera</span>
            <button type="button" class="sk-cq-demo-btn${this.state.studioViewPreset === "front" ? " is-active" : ""}" data-studio-view="front">Frontal</button>
            <button type="button" class="sk-cq-demo-btn${this.state.studioViewPreset === "side" ? " is-active" : ""}" data-studio-view="side">Lateral</button>
            <button type="button" class="sk-cq-demo-btn${this.state.studioViewPreset === "back" ? " is-active" : ""}" data-studio-view="back">Traseira</button>
            <button type="button" class="sk-cq-demo-btn${this.state.studioViewPreset === "top" ? " is-active" : ""}" data-studio-view="top">Superior 3/4</button>
          </div>

          <div class="sk-cq-studio3d-ctrl-group">
            <span class="sk-cq-studio3d-ctrl-label">Iluminação</span>
            ${lightingPresets
              .map(
                (lp) => `
                  <button type="button" class="sk-cq-demo-btn${this.state.studioLighting === lp.id ? " is-active" : ""}" data-studio-lighting="${lp.id}">
                    ${lp.label}
                  </button>
                `
              )
              .join("")}
          </div>

          <div class="sk-cq-studio3d-ctrl-group">
            <span class="sk-cq-studio3d-ctrl-label">Movimento & Qualidade</span>
            <button type="button" class="sk-cq-demo-btn${this.state.studioAutoRotate ? " is-active" : ""}" data-studio-toggle="autorotate">
              ${this.state.studioAutoRotate ? "Rotação automática: On" : "Rotação automática: Off"}
            </button>
            <button type="button" class="sk-cq-demo-btn${!this.state.animationsEnabled ? " is-active" : ""}" data-studio-toggle="animations">
              ${this.state.animationsEnabled ? "Pausar animações" : "Retomar animações"}
            </button>
            <button type="button" class="sk-cq-demo-btn${this.state.studioParticles ? " is-active" : ""}" data-studio-toggle="particles">
              ${this.state.studioParticles ? "Partículas: On" : "Partículas: Off"}
            </button>
            ${["high", "medium", "low"]
              .map(
                (q) => `
                  <button type="button" class="sk-cq-demo-btn${this.state.studioQuality === q ? " is-active" : ""}" data-studio-quality="${q}">
                    ${qualityLabels[q]}
                  </button>
                `
              )
              .join("")}
            <button type="button" class="sk-cq-demo-btn${this.state.studioShowFullRef ? " is-active" : ""}" data-studio-toggle="fullref">
              ${this.state.studioShowFullRef ? "Ocultar referência completa" : "Ver referência completa (5 troféus)"}
            </button>
          </div>
        </div>

        ${
          this.state.studioShowFullRef
            ? `
              <div class="sk-cq-studio3d-fullref">
                <div class="sk-cq-studio3d-fullref-head">
                  <strong>Referência Artística Oficial — Coleção Completa (BRONZE | PRATA | OURO | PLATINA | SECRETO)</strong>
                  <span>Usada exclusivamente como referência visual de direção artística; todos os 5 troféus são objetos 3D reais em WebGL PBR.</span>
                </div>
                <img src="${refImgUrl}" alt="Referência artística oficial dos cinco troféus Skalee" class="sk-cq-studio3d-fullref-img" />
              </div>
            `
            : ""
        }

        <div class="sk-cq-studio3d-compare" data-hscroll="1" aria-label="Comparação lado a lado do Troféu ${meta.name}">
          <article class="sk-cq-studio3d-card">
            <div class="sk-cq-studio3d-card-head">
              <span class="sk-cq-studio3d-tag">1 · Modelo Anterior</span>
              <strong>${meta.name} SDF (Etapa 1.1)</strong>
            </div>
            <div class="sk-cq-studio3d-stage">
              <canvas id="skCqStudioLegacyCanvas" class="sk-cq-studio3d-canvas" width="560" height="560" aria-label="Modelo ${meta.name} anterior em WebGL SDF"></canvas>
            </div>
            <p class="sk-cq-studio3d-card-note">${meta.legacyNote}</p>
          </article>

          <article class="sk-cq-studio3d-card is-pilot is-rarity-${selectedRarity}">
            <div class="sk-cq-studio3d-card-head">
              <span class="sk-cq-studio3d-tag is-gold">2 · ${meta.badge} (WebGL 3D Real)</span>
              <strong>${meta.name} PBR · Three.js Studio</strong>
            </div>
            <div class="sk-cq-studio3d-stage ${meta.stageClass}">
              <canvas id="skCqStudioGoldCanvas" class="sk-cq-studio3d-canvas" width="640" height="640" aria-label="Novo modelo 3D ${meta.name} em tempo real"></canvas>
            </div>
            <div class="sk-cq-modal-3d-controls" role="group" aria-label="Zoom do Troféu ${meta.name}">
              <button type="button" class="sk-cq-modal-3d-btn" data-studio-zoom="out" aria-label="Reduzir zoom">−</button>
              <span class="sk-cq-modal-zoom-readout sk-cq-num" id="skCqStudioZoomVal">100%</span>
              <button type="button" class="sk-cq-modal-3d-btn" data-studio-zoom="in" aria-label="Ampliar zoom">+</button>
              <button type="button" class="sk-cq-modal-3d-btn" data-studio-zoom="reset">Restaurar posição</button>
            </div>
            <div class="sk-cq-studio3d-metrics sk-cq-num" id="skCqStudioMetrics">
              Calculando enquadramento automático e FPS real...
            </div>
          </article>

          <article class="sk-cq-studio3d-card">
            <div class="sk-cq-studio3d-card-head">
              <span class="sk-cq-studio3d-tag">3 · Referência Oficial</span>
              <strong>Arte Conceitual · ${meta.name}</strong>
            </div>
            <div class="sk-cq-studio3d-stage is-ref-frame">
              <img src="${refImgUrl}" alt="Recorte de referência artística oficial do troféu ${meta.name}" class="sk-cq-studio3d-ref-crop" data-ref-rarity="${selectedRarity}" />
            </div>
            <p class="sk-cq-studio3d-card-note">${meta.refNote}</p>
          </article>
        </div>

        <div class="sk-cq-studio3d-lineup-wrap">
          <div class="sk-cq-studio3d-lineup-head">
            <div>
              <h3 class="sk-cq-section-title">Coleção Oficial Completa — 5 Modelos 3D PBR Lado a Lado</h3>
              <p class="sk-cq-section-desc">BRONZE | PRATA | OURO | PLATINA | SECRETO · Todos renderizados em Three.js PBR no estado atual (${activeUnlockCfg.label}). Selecione qualquer raridade para comparar com o modelo anterior.</p>
            </div>
          </div>
          <div class="sk-cq-studio3d-lineup" data-hscroll="1">
            ${collectionOrder
              .map(
                (rk) => `
                  <div class="sk-cq-studio3d-slot${selectedRarity === rk ? " is-active-pilot" : ""}">
                    <div class="sk-cq-studio3d-slot-stage">
                      <canvas class="sk-cq-studio3d-slot-canvas" width="260" height="260" data-studio-slot="${rk}" aria-hidden="true"></canvas>
                    </div>
                    <strong class="sk-cq-ink-${rk}" style="font-size:13px;letter-spacing:0.12em;text-transform:uppercase;">${collectionMeta[rk].name}</strong>
                    <span class="sk-cq-studio3d-slot-status">${collectionMeta[rk].badge}</span>
                    <div class="sk-cq-studio3d-slot-actions">
                      <button type="button" class="sk-cq-btn${selectedRarity === rk ? " sk-cq-btn-primary" : ""}" data-studio-rarity="${rk}">Comparar</button>
                      <button type="button" class="sk-cq-btn" data-studio-inspect-rarity="${rk}">Modal 3D</button>
                    </div>
                  </div>
                `
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    // Montar palcos interativos sincronizados (Novo PBR + Modelo Anterior SDF da raridade em foco)
    const pbrCanvas = document.getElementById("skCqStudioGoldCanvas");
    const legacyCanvas = document.getElementById("skCqStudioLegacyCanvas");
    const zoomReadout = document.getElementById("skCqStudioZoomVal");
    const metricsEl = document.getElementById("skCqStudioMetrics");
    const sampleTrophy = {
      id: `studio-13b-${selectedRarity}`,
      rarity: selectedRarity,
      unlocked: this.state.studioUnlockState === "unlocked",
      revealed: true
    };
    const stageSize = window.innerWidth <= 600 ? 256 : 310;

    if (pbrCanvas) {
      this.studioGoldStage = new InteractiveTrophyStage(pbrCanvas, sampleTrophy, {
        animationsEnabled: this.state.animationsEnabled,
        autoRotate: this.state.studioAutoRotate,
        particlesEnabled: this.state.studioParticles,
        quality: this.state.studioQuality,
        lightingPreset: this.state.studioLighting,
        unlockState: this.state.studioUnlockState,
        size: stageSize,
        initialYaw: 0.0,
        initialPitch: 0.06,
        onZoomChange: (z) => {
          if (zoomReadout) zoomReadout.textContent = `${Math.round(z * 100)}%`;
        },
        onMetrics: ({ fps, renderMs, framing }) => {
          if (!metricsEl) return;
          const marginInfo = framing ? `Margem ≥${framing.marginPct}% · ${framing.triangles.toLocaleString("pt-BR")} tris` : "Auto-framing ativo";
          metricsEl.textContent = `${fps} FPS · ${renderMs} ms/frame · ${marginInfo}`;
        }
      });
      if (this.state.studioViewPreset !== "front") {
        this.studioGoldStage.setViewPreset(this.state.studioViewPreset);
      }
    }

    if (legacyCanvas) {
      this.studioLegacyStage = new InteractiveTrophyStage(legacyCanvas, sampleTrophy, {
        animationsEnabled: this.state.animationsEnabled,
        autoRotate: this.state.studioAutoRotate,
        particlesEnabled: this.state.studioParticles,
        unlockState: this.state.studioUnlockState,
        forceLegacy: true,
        size: stageSize,
        initialYaw: 0.0,
        initialPitch: 0.06
      });
      if (this.state.studioViewPreset !== "front") {
        this.studioLegacyStage.setViewPreset(this.state.studioViewPreset);
      }
    }

    this.paintStudioLineupSlots();
    this.syncHorizontalScrollers();
  }

  openTrophyModal(trophyId) {
    const trophy = this.state.trophies.find((t) => t.id === trophyId);
    if (!trophy || !this.modalHostEl) return;

    this.closeTrophyModal();
    this.openModalTrophyId = trophy.id;

    const rarity = RARITIES[trophy.rarity] || RARITIES.bronze;
    const vState = this.getTrophyVisualState(trophy);
    const isSecretHidden = trophy.rarity === "secreto" && !trophy.revealed && !trophy.unlocked;
    const pct = Math.min(100, Math.round((trophy.current / Math.max(1, trophy.target)) * 100));

    const isMobileHint = isConstrainedMobileDevice() || window.innerWidth <= 768;
    const modalHintText = isMobileHint
      ? "Arraste para girar e use dois dedos para ampliar."
      : "Arraste para girar e utilize a roda do mouse para ampliar.";

    this.modalHostEl.innerHTML = `
      <div class="sk-cq-modal-backdrop" id="skCqModalBackdrop">
        <div class="sk-cq-modal" role="dialog" aria-modal="true" aria-labelledby="skCqModalTitle">
          <button type="button" class="sk-cq-modal-close sk-cq-modal-close-floating" id="skCqModalCloseFloating" aria-label="Fechar detalhes">×</button>
          <div class="sk-cq-modal-stage sk-cq-modal-stage-${trophy.rarity}">
            <div class="sk-cq-modal-canvas-box">
              <canvas class="sk-cq-modal-canvas" id="skCqModalCanvas" width="544" height="544" aria-label="Visualização 3D interativa do troféu"></canvas>
            </div>
            <div class="sk-cq-modal-3d-controls" role="group" aria-label="Controles da visualização 3D">
              <button type="button" class="sk-cq-modal-3d-btn" data-modal-3d="zoom-out" aria-label="Reduzir zoom">−</button>
              <span class="sk-cq-modal-zoom-readout sk-cq-num" id="skCqModalZoomVal">100%</span>
              <button type="button" class="sk-cq-modal-3d-btn" data-modal-3d="zoom-in" aria-label="Ampliar zoom">+</button>
              <button type="button" class="sk-cq-modal-3d-btn" data-modal-3d="reset-view">Restaurar posição</button>
            </div>
            <span class="sk-cq-modal-hint">${modalHintText}</span>
          </div>

          <div class="sk-cq-modal-body">
            <div class="sk-cq-modal-head">
              <div>
                <div class="sk-cq-trophy-rarity-label sk-cq-ink-${trophy.rarity}" style="font-size:12px;font-weight:700;">
                  <span class="sk-cq-rarity-swatch" style="background:${rarity.color}"></span>
                  <span>${rarity.label}</span>
                  <span class="sk-cq-sep" aria-hidden="true">·</span>
                  <span>${vState.label}</span>
                </div>
                <h2 class="sk-cq-modal-title" id="skCqModalTitle">${isSecretHidden ? trophy.hiddenTitle : trophy.name}</h2>
              </div>
              <button type="button" class="sk-cq-modal-close" id="skCqModalClose" aria-label="Fechar detalhes">×</button>
            </div>

            <p class="sk-cq-modal-story">
              ${isSecretHidden ? trophy.hiddenDescription : trophy.story}
            </p>

            <div class="sk-cq-modal-specs">
              <div>
                <span class="sk-cq-spec-label">Requisito</span>
                <span class="sk-cq-spec-val">${isSecretHidden ? "Revelado após cumprimento ou confirmação de auditoria." : trophy.requirement}</span>
              </div>
              <div>
                <span class="sk-cq-spec-label">Recompensa</span>
                <span class="sk-cq-spec-val sk-cq-num">+${formatNumber(trophy.xp)} XP</span>
              </div>
              <div>
                <span class="sk-cq-spec-label">Data de conquista</span>
                <span class="sk-cq-spec-val sk-cq-num">${trophy.unlocked ? trophy.unlockedAt : "Pendente"}</span>
              </div>
              <div>
                <span class="sk-cq-spec-label">Taxa de desbloqueio</span>
                <span class="sk-cq-spec-val sk-cq-num">${trophy.unlockRate === null || trophy.unlockRate === undefined ? "Ainda sem dados" : `${trophy.unlockRate.toFixed(1).replace(".", ",")}% dos colaboradores`}</span>
              </div>
            </div>

            <div class="sk-cq-progress-wrap">
              <div class="sk-cq-progress-row sk-cq-num">
                <span>Progresso atual</span>
                <span>${isSecretHidden ? "Confidencial" : `${formatNumber(trophy.current)} / ${formatNumber(trophy.target)} (${pct}%)`}</span>
              </div>
              <div class="sk-cq-progress-track">
                <div class="sk-cq-progress-bar" style="width:${isSecretHidden ? 0 : pct}%;background:linear-gradient(90deg, ${rarity.barStart}, ${rarity.barEnd});"></div>
              </div>
            </div>

            <div class="sk-cq-modal-actions">
              ${
                !trophy.unlocked
                  ? this.isLabMode
                    ? `<button type="button" class="sk-cq-btn sk-cq-btn-primary" data-modal-unlock="${trophy.id}">
                         ${isSecretHidden ? "Simular revelação e desbloqueio" : "Simular desbloqueio"}
                       </button>`
                    : ""
                  : `<button type="button" class="sk-cq-btn" data-modal-replay="${trophy.id}">Rever celebração</button>`
              }
              <button type="button" class="sk-cq-btn" id="skCqModalCloseFoot">Fechar</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = document.getElementById("skCqModalCanvas");
    const zoomReadout = document.getElementById("skCqModalZoomVal");
    if (canvas) {
      this.modalStage = new InteractiveTrophyStage(canvas, trophy, {
        animationsEnabled: this.state.animationsEnabled,
        particlesEnabled: this.state.studioParticles,
        quality: this.state.studioQuality,
        size: window.innerWidth <= 480 ? 236 : 272,
        onZoomChange: (z) => {
          if (zoomReadout) zoomReadout.textContent = `${Math.round(z * 100)}%`;
        }
      });
    }

    const backdrop = document.getElementById("skCqModalBackdrop");
    document.getElementById("skCqModalClose")?.addEventListener("click", () => this.closeTrophyModal());
    document.getElementById("skCqModalCloseFloating")?.addEventListener("click", () => this.closeTrophyModal());
    document.getElementById("skCqModalCloseFoot")?.addEventListener("click", () => this.closeTrophyModal());
    backdrop?.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeTrophyModal();
    });
  }

  closeTrophyModal() {
    this.openModalTrophyId = null;
    if (this.modalStage) {
      this.modalStage.destroy();
      this.modalStage = null;
    }
    if (this.modalHostEl) {
      this.modalHostEl.innerHTML = "";
    }
  }

  renderAll() {
    this.renderShellTopbarActions();
    this.renderDrawers();
    if (!this.isLabMode && this.authStatus !== "authenticated") {
      this.renderAuthGate();
      return;
    }
    this.renderHero();
    this.renderTabs();
    this.renderActiveTabContent();
    if (this.isLabMode) {
      this.renderViewportSimulator();
      if (this.state.trophyStudioOpen) {
        this.renderTrophyStudio();
      }
    }
  }

  bindGlobalEvents() {
    this.suppressHScrollClickUntil = 0;

    // Arraste horizontal com mouse e rolagem pela roda do mouse nos carrosséis/abas (<= 768px ou overflow)
    let activeDrag = null;
    document.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !(e.target instanceof Element)) return;
      const scroller = e.target.closest("[data-hscroll]");
      if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 2) return;
      activeDrag = {
        el: scroller,
        startX: e.clientX,
        startScrollLeft: scroller.scrollLeft,
        moved: false
      };
    });

    document.addEventListener("pointermove", (e) => {
      if (!activeDrag) return;
      const dx = e.clientX - activeDrag.startX;
      if (!activeDrag.moved && Math.abs(dx) > 6) {
        activeDrag.moved = true;
        activeDrag.el.classList.add("is-dragging");
      }
      if (activeDrag.moved) {
        activeDrag.el.scrollLeft = activeDrag.startScrollLeft - dx;
      }
    });

    const endMouseDrag = () => {
      if (!activeDrag) return;
      if (activeDrag.moved) {
        activeDrag.el.classList.remove("is-dragging");
        this.suppressHScrollClickUntil = performance.now() + 180;
      }
      activeDrag = null;
    };
    document.addEventListener("pointerup", endMouseDrag);
    document.addEventListener("pointercancel", endMouseDrag);

    document.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || !(e.target instanceof Element)) return;
        const scroller = e.target.closest("[data-hscroll]");
        if (!scroller || scroller.scrollWidth <= scroller.clientWidth + 2) return;
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;

        const maxScroll = scroller.scrollWidth - scroller.clientWidth;
        const canLeft = scroller.scrollLeft > 1;
        const canRight = scroller.scrollLeft < maxScroll - 1;
        if ((e.deltaY > 0 && canRight) || (e.deltaY < 0 && canLeft)) {
          e.preventDefault();
          scroller.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );

    window.addEventListener("resize", () => this.syncHorizontalScrollers(), { passive: true });

    document.addEventListener("click", (e) => {
      if (performance.now() < this.suppressHScrollClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      const target = e.target;
      if (!(target instanceof Element)) return;

      const hscrollBtn = target.closest("[data-hscroll-dir]");
      if (hscrollBtn) {
        const wrap = hscrollBtn.closest("[data-hscroll-wrap]");
        const scroller = wrap?.querySelector("[data-hscroll]");
        if (scroller) {
          const dir = Number(hscrollBtn.dataset.hscrollDir) || 1;
          const step = Math.max(194, Math.round(scroller.clientWidth * 0.72));
          scroller.scrollBy({ left: dir * step, behavior: "smooth" });
        }
        return;
      }

      const closeNavTrigger = target.closest("[data-close-nav]");
      if (closeNavTrigger) {
        this.toggleMobileNav(false);
      }

      const vpBtn = target.closest("[data-viewport-preset]");
      if (vpBtn) {
        this.setViewportPreset(vpBtn.dataset.viewportPreset);
        return;
      }

      const tabBtn = target.closest("[data-tab]");
      if (tabBtn) {
        this.state.activeTab = tabBtn.dataset.tab;
        this.renderTabs();
        this.renderActiveTabContent();
        if (!this.isLabMode && this.state.activeTab === "historico" && this.state.historyState && !this.state.historyState.loaded && !this.state.historyState.loading) {
          void this.loadRealHistoryPage({ append: false });
        }
        return;
      }

      const jumpRarity = target.closest("[data-jump-rarity]");
      if (jumpRarity) {
        this.state.activeTab = "meus-trofeus";
        this.state.trophyFilter = jumpRarity.dataset.jumpRarity;
        this.renderTabs();
        this.renderActiveTabContent();
        return;
      }

      const actionBtn = target.closest("[data-action]");
      if (actionBtn) {
        const act = actionBtn.dataset.action;
        if (act === "toggle-theme") {
          this.toggleTheme();
        } else if (act === "retry-auth") {
          this.bootstrapRealIdentity();
        } else if (act === "load-more-history" && !this.isLabMode) {
          void this.loadRealHistoryPage({ append: true });
        } else if (act === "refresh-history" && !this.isLabMode) {
          void this.loadRealOperationalData();
          void this.loadRealHistoryPage({ append: false });
        } else if (act === "apply-history-search" && !this.isLabMode) {
          const searchEl = document.getElementById("skCqHistoryProductSearch");
          void this.updateHistoryFilter("productQuery", searchEl ? searchEl.value.trim() : "");
        } else if (act === "reset-history-filters" && !this.isLabMode) {
          void this.resetHistoryFilters();
        } else if (act === "toggle-mobile-nav") {
          this.toggleMobileNav();
        } else if (act === "close-mobile-nav") {
          if (target === actionBtn || actionBtn.tagName === "BUTTON") {
            this.toggleMobileNav(false);
          }
        } else if (act === "reload-viewport-sim" && this.isLabMode) {
          const simHost = document.getElementById("skCqViewportSimHost");
          if (simHost) delete simHost.dataset.activePreset;
          this.renderViewportSimulator();
        } else if (act === "toggle-lab-drawer" && this.isLabMode) {
          this.state.labDrawerOpen = !this.state.labDrawerOpen;
          if (this.state.labDrawerOpen) this.state.qaDrawerOpen = false;
          this.renderShellTopbarActions();
          this.renderDrawers();
        } else if (act === "toggle-qa-drawer" && this.isLabMode) {
          this.state.qaDrawerOpen = !this.state.qaDrawerOpen;
          if (this.state.qaDrawerOpen) this.state.labDrawerOpen = false;
          this.renderShellTopbarActions();
          this.renderDrawers();
        } else if (act === "toggle-trophy-studio" && this.isLabMode) {
          this.toggleTrophyStudio();
        }
        return;
      }

      const studioViewBtn = target.closest("[data-studio-view]");
      if (studioViewBtn) {
        const preset = studioViewBtn.dataset.studioView;
        this.state.studioViewPreset = preset;
        this.state.studioAutoRotate = false;
        this.studioGoldStage?.setAutoRotate(false);
        this.studioLegacyStage?.setAutoRotate(false);
        this.studioGoldStage?.setViewPreset(preset);
        this.studioLegacyStage?.setViewPreset(preset);
        document.querySelectorAll("[data-studio-view]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.studioView === preset);
        });
        const autoBtn = document.querySelector('[data-studio-toggle="autorotate"]');
        if (autoBtn) {
          autoBtn.classList.remove("is-active");
          autoBtn.textContent = "Rotação automática: Off";
        }
        return;
      }

      const studioToggleBtn = target.closest("[data-studio-toggle]");
      if (studioToggleBtn) {
        const kind = studioToggleBtn.dataset.studioToggle;
        if (kind === "autorotate") {
          this.state.studioAutoRotate = !this.state.studioAutoRotate;
          this.studioGoldStage?.setAutoRotate(this.state.studioAutoRotate);
          this.studioLegacyStage?.setAutoRotate(this.state.studioAutoRotate);
          studioToggleBtn.classList.toggle("is-active", this.state.studioAutoRotate);
          studioToggleBtn.textContent = this.state.studioAutoRotate
            ? "Rotação automática: On"
            : "Rotação automática: Off";
        } else if (kind === "animations") {
          this.setAnimationsEnabled(!this.state.animationsEnabled);
        } else if (kind === "particles") {
          this.state.studioParticles = !this.state.studioParticles;
          this.studioGoldStage?.setParticlesEnabled(this.state.studioParticles);
          this.studioLegacyStage?.setParticlesEnabled(this.state.studioParticles);
          studioToggleBtn.classList.toggle("is-active", this.state.studioParticles);
          studioToggleBtn.textContent = this.state.studioParticles ? "Partículas: On" : "Partículas: Off";
        } else if (kind === "fullref") {
          this.state.studioShowFullRef = !this.state.studioShowFullRef;
          this.renderTrophyStudio();
        }
        return;
      }

      const studioRarityBtn = target.closest("[data-studio-rarity]");
      if (studioRarityBtn) {
        this.state.studioRarity = studioRarityBtn.dataset.studioRarity;
        this.renderTrophyStudio();
        return;
      }

      const studioUnlockBtn = target.closest("[data-studio-unlock]");
      if (studioUnlockBtn) {
        const nextUnlock = studioUnlockBtn.dataset.studioUnlock;
        this.state.studioUnlockState = nextUnlock;
        this.studioGoldStage?.setUnlockState(nextUnlock);
        this.studioLegacyStage?.setUnlockState(nextUnlock);
        document.querySelectorAll("[data-studio-unlock]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.studioUnlock === nextUnlock);
        });
        this.paintStudioLineupSlots();
        const titleEl = document.querySelector(".sk-cq-studio3d-title");
        const cfg = UNLOCK_VISUAL_STATES[nextUnlock];
        if (titleEl && cfg) {
          const rName = RARITIES[this.state.studioRarity]?.label || "Platina";
          titleEl.textContent = `Coleção Completa PBR — Comparação: ${rName} (${cfg.label})`;
        }
        return;
      }

      const studioLightingBtn = target.closest("[data-studio-lighting]");
      if (studioLightingBtn) {
        const lp = studioLightingBtn.dataset.studioLighting;
        this.state.studioLighting = lp;
        getTrophyStudioEngine().setLightingPreset(lp);
        this.studioGoldStage?.setLightingPreset(lp);
        document.querySelectorAll("[data-studio-lighting]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.studioLighting === lp);
        });
        this.paintStudioLineupSlots();
        return;
      }

      const studioQualityBtn = target.closest("[data-studio-quality]");
      if (studioQualityBtn) {
        const q = studioQualityBtn.dataset.studioQuality;
        this.state.studioQuality = q;
        getTrophyStudioEngine().setQuality(q);
        this.studioGoldStage?.setQuality(q);
        document.querySelectorAll("[data-studio-quality]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.studioQuality === q);
        });
        this.paintStudioLineupSlots();
        return;
      }

      const studioZoomBtn = target.closest("[data-studio-zoom]");
      if (studioZoomBtn && this.studioGoldStage) {
        const cmd = studioZoomBtn.dataset.studioZoom;
        if (cmd === "in") {
          this.studioGoldStage.adjustZoom(0.14);
          this.studioLegacyStage?.adjustZoom(0.14);
        } else if (cmd === "out") {
          this.studioGoldStage.adjustZoom(-0.14);
          this.studioLegacyStage?.adjustZoom(-0.14);
        } else if (cmd === "reset") {
          this.studioGoldStage.resetView();
          this.studioLegacyStage?.resetView();
        }
        return;
      }

      const studioActBtn = target.closest("[data-studio-act]");
      if (studioActBtn) {
        const actKind = studioActBtn.dataset.studioAct;
        if (actKind === "compare-platina") {
          this.state.studioRarity = "platina";
          this.state.studioUnlockState = "unlocked";
          this.toggleTrophyStudio(true);
        } else if (actKind === "open-platina-modal") {
          const platTrophy =
            this.state.trophies.find((t) => t.rarity === "platina" && t.unlocked) ||
            this.state.trophies.find((t) => t.rarity === "platina");
          if (platTrophy) this.openTrophyModal(platTrophy.id);
        } else if (actKind === "open-gold-modal") {
          const goldTrophy =
            this.state.trophies.find((t) => t.rarity === "ouro" && t.unlocked) ||
            this.state.trophies.find((t) => t.rarity === "ouro");
          if (goldTrophy) this.openTrophyModal(goldTrophy.id);
        }
        return;
      }

      const studioInspectBtn = target.closest("[data-studio-inspect-rarity]");
      if (studioInspectBtn) {
        const rar = studioInspectBtn.dataset.studioInspectRarity;
        const match =
          this.state.trophies.find((t) => t.rarity === rar && t.unlocked) ||
          this.state.trophies.find((t) => t.rarity === rar);
        if (match) this.openTrophyModal(match.id);
        return;
      }

      const qaBtn = target.closest("[data-qa-scenario]");
      if (qaBtn) {
        this.applyQaScenario(qaBtn.dataset.qaScenario);
        return;
      }

      const demoBtn = target.closest("[data-demo]");
      if (demoBtn) {
        const d = demoBtn.dataset.demo;
        if (["bronze", "prata", "ouro", "platina", "secreto"].includes(d)) {
          this.demoUnlockByRarity(d);
        } else if (d === "level-up") {
          this.demoLevelUp();
        } else if (d === "equip-skalito") {
          this.demoEquipSkalitoShowcase();
        } else if (d === "toggle-anim") {
          this.setAnimationsEnabled(!this.state.animationsEnabled);
        } else if (d === "toggle-svg") {
          this.setForceSvgFallback(!this.state.forceSvgFallback);
        } else if (d === "reset") {
          this.resetDemo();
        }
        return;
      }

      const modal3dBtn = target.closest("[data-modal-3d]");
      if (modal3dBtn && this.modalStage) {
        const cmd = modal3dBtn.dataset.modal3d;
        if (cmd === "zoom-in") this.modalStage.adjustZoom(0.14);
        else if (cmd === "zoom-out") this.modalStage.adjustZoom(-0.14);
        else if (cmd === "reset-view") this.modalStage.resetView();
        return;
      }

      const fltBtn = target.closest("[data-trophy-filter]");
      if (fltBtn) {
        this.state.trophyFilter = fltBtn.dataset.trophyFilter;
        this.renderActiveTabContent();
        if (window.innerWidth <= 900) {
          document
            .querySelector(`[data-trophy-filter="${this.state.trophyFilter}"]`)
            ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }
        return;
      }

      const openTrophy = target.closest("[data-open-trophy]");
      if (openTrophy) {
        this.openTrophyModal(openTrophy.dataset.openTrophy);
        return;
      }

      const modalUnlock = target.closest("[data-modal-unlock]");
      if (modalUnlock) {
        if (this.isLabMode) {
          this.unlockTrophyById(modalUnlock.dataset.modalUnlock);
        }
        return;
      }

      const modalReplay = target.closest("[data-modal-replay]");
      if (modalReplay) {
        const t = this.state.trophies.find((x) => x.id === modalReplay.dataset.modalReplay);
        if (t) {
          this.triggerHeroSkalitoCelebration(false);
          this.unlockController.show({
            trophy: t,
            xpPercentAfter: this.getXpPercent(),
            animationsEnabled: this.state.animationsEnabled,
            theme: this.theme,
            forceSvgFallback: this.state.forceSvgFallback
          });
        }
        return;
      }

      const missionBtn = target.closest("[data-complete-mission]");
      if (missionBtn) {
        this.completeDemoMission(missionBtn.dataset.completeMission);
        return;
      }

      const rankScopeBtn = target.closest("[data-rank-scope]");
      if (rankScopeBtn) {
        this.state.rankingScope = rankScopeBtn.dataset.rankScope;
        this.renderActiveTabContent();
        return;
      }

      const rankPeriodBtn = target.closest("[data-rank-period]");
      if (rankPeriodBtn) {
        this.state.rankingPeriod = rankPeriodBtn.dataset.rankPeriod;
        this.renderActiveTabContent();
        return;
      }

      const skCatBtn = target.closest("[data-skalito-cat]");
      if (skCatBtn) {
        this.state.skalitoCategory = skCatBtn.dataset.skalitoCat;
        this.renderActiveTabContent();
        if (window.innerWidth <= 900) {
          document
            .querySelector(`[data-skalito-cat="${this.state.skalitoCategory}"]`)
            ?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
        }
        return;
      }

      const equipBtn = target.closest("[data-equip-item]");
      if (equipBtn) {
        const item = this.state.skalitoCatalog.find((i) => i.id === equipBtn.dataset.equipItem);
        if (item && item.unlocked) {
          this.state.previewingItemId = null;
          this.state.equipped[item.slot] =
            this.state.equipped[item.slot] === item.id ? null : item.id;
          this.renderHero();
          this.renderActiveTabContent();
        }
        return;
      }

      const previewBtn = target.closest("[data-preview-item]");
      if (previewBtn) {
        const id = previewBtn.dataset.previewItem;
        this.state.previewingItemId = this.state.previewingItemId === id ? null : id;
        this.renderHero();
        this.renderActiveTabContent();
        return;
      }

      const skActBtn = target.closest("[data-skalito-act]");
      if (skActBtn) {
        const act = skActBtn.dataset.skalitoAct;
        if (act === "clear-preview") {
          this.state.previewingItemId = null;
        } else if (act === "restore-original") {
          this.state.previewingItemId = null;
          this.state.equipped = {
            hat: null,
            eyewear: null,
            accessory: null,
            appearance: null,
            aura: null,
            effect: null,
            emblem: null
          };
        }
        this.renderHero();
        this.renderActiveTabContent();
        return;
      }

      const moodBtn = target.closest("[data-studio-mood]");
      if (moodBtn) {
        this.studioSkalitoState = moodBtn.dataset.studioMood;
        const studioEl = document.getElementById("skCqStudioSkalito");
        if (studioEl) {
          studioEl.setState?.(this.studioSkalitoState);
          if (this.studioSkalitoState === "happy") {
            skalitoSyncManager.celebrate("skCqStudioSkalito", {
              isLevelUp: false,
              returnState: "happy"
            });
          }
        }
        document.querySelectorAll("[data-studio-mood]").forEach((b) => {
          b.classList.toggle("sk-cq-btn-primary", b === moodBtn);
        });
      }
    });

    document.addEventListener("change", (e) => {
      const target = e.target;
      if (target instanceof HTMLSelectElement && target.id === "skCqStoreSelector") {
        this.handleStoreChange(target.value);
        return;
      }
      if (target instanceof HTMLSelectElement && target.dataset.historyFilter && !this.isLabMode) {
        void this.updateHistoryFilter(target.dataset.historyFilter, target.value);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.id === "skCqHistoryProductSearch" && !this.isLabMode) {
        e.preventDefault();
        void this.updateHistoryFilter("productQuery", e.target.value.trim());
      }
    });

    // Rotação sutil sob demanda ao passar o cursor nos cards de troféus ou raridades (todos os 5 modelos PBR)
    document.addEventListener(
      "pointerenter",
      (e) => {
        if (!this.state.animationsEnabled || !(e.target instanceof Element)) return;
        const card = e.target.closest("[data-open-trophy]");
        if (card) {
          const canvas = card.querySelector("[data-trophy-canvas]");
          const trophy = this.state.trophies.find((t) => t.id === card.dataset.openTrophy);
          if (canvas && trophy) {
            renderTrophySnapshot(canvas, trophy, {
              size: 142,
              yaw: 0.42,
              pitch: 0.08,
              zoom: 1.03,
              time: 2.3,
              particles: true,
              quality: this.state.studioQuality,
              lightingPreset: this.state.studioLighting
            });
          }
          return;
        }
        const rarCard = e.target.closest("[data-jump-rarity]");
        if (rarCard) {
          const canvas = rarCard.querySelector("[data-rarity-thumb]");
          const rarity = rarCard.dataset.jumpRarity;
          const unlockedOfRarity = this.state.trophies.some((t) => t.rarity === rarity && t.unlocked);
          if (canvas) {
            renderTrophySnapshot(
              canvas,
              {
                rarity,
                unlocked: rarity === "secreto" ? unlockedOfRarity : true,
                revealed: unlockedOfRarity
              },
              {
                size: 66,
                yaw: 0.42,
                pitch: 0.08,
                zoom: 1.03,
                time: 2.1,
                particles: true,
                quality: this.state.studioQuality,
                lightingPreset: this.state.studioLighting,
                unlockState: rarity === "secreto" && !unlockedOfRarity ? "progress" : "unlocked"
              }
            );
          }
        }
      },
      true
    );

    document.addEventListener(
      "pointerleave",
      (e) => {
        if (!(e.target instanceof Element)) return;
        const card = e.target.closest("[data-open-trophy]");
        if (card) {
          const canvas = card.querySelector("[data-trophy-canvas]");
          const trophy = this.state.trophies.find((t) => t.id === card.dataset.openTrophy);
          if (canvas && trophy) {
            renderTrophySnapshot(canvas, trophy, {
              size: 142,
              yaw: 0.14,
              pitch: 0.06,
              zoom: 1.0,
              time: 1.4,
              particles: this.state.animationsEnabled,
              quality: this.state.studioQuality,
              lightingPreset: this.state.studioLighting
            });
          }
          return;
        }
        const rarCard = e.target.closest("[data-jump-rarity]");
        if (rarCard) {
          const canvas = rarCard.querySelector("[data-rarity-thumb]");
          const rarity = rarCard.dataset.jumpRarity;
          const unlockedOfRarity = this.state.trophies.some((t) => t.rarity === rarity && t.unlocked);
          if (canvas) {
            renderTrophySnapshot(
              canvas,
              {
                rarity,
                unlocked: rarity === "secreto" ? unlockedOfRarity : true,
                revealed: unlockedOfRarity
              },
              {
                size: 66,
                yaw: 0.14,
                pitch: 0.06,
                zoom: 1.0,
                time: 1.4,
                particles: this.state.animationsEnabled,
                quality: this.state.studioQuality,
                lightingPreset: this.state.studioLighting,
                unlockState: rarity === "secreto" && !unlockedOfRarity ? "progress" : "unlocked"
              }
            );
          }
        }
      },
      true
    );

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (this.openModalTrophyId) this.closeTrophyModal();
        else if (this.state.mobileNavOpen) this.toggleMobileNav(false);
      }
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new ConquistasLabApp();
});
