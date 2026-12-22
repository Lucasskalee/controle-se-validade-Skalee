/**
 * BootAppEntry.js — Inicialização Oficial da Abertura Híbrida Skalee no Aplicativo Principal
 *
 * Aplica a configuração homologada SKALEE OFICIAL — HÍBRIDO:
 * - Logo Skalee: Oficial 2D de alta fidelidade (Monograma + SKALEE + CRIAR. EVOLUIR. IMPACTAR. + CONTROLE DE VALIDADE)
 * - Skalito: WebGL Black Glass 3D original prioritário (SVG somente em emergência real de WebGL)
 * - Qualidade adaptativa e acessibilidade (Reduced Motion) conforme o dispositivo
 * - Identidade sonora oficial (respeitando preferências salvas localmente)
 * - Transição contínua sem flash branco para login ou aplicativo já autenticado
 * - Guarda determinística contra disparo duplicado no mesmo carregamento/atualização
 * - Failsafe de segurança para jamais bloquear o acesso ao sistema operacional
 */

import { SkaleeBoot, SOUND_PROPOSALS } from "./SkaleeBoot.js";
import { BootAudioEngine, loadSoundPreferences } from "./BootAudio.js";

const OVERLAY_ID = "skaleeBootOverlay";
const HARD_FAILSAFE_MS = 4500;
const SAME_PATH_RELOAD_GUARD_MS = 3500;
const LAST_RUN_STORAGE_KEY = "skalee.boot.lastRun.v1";
const PENDING_NAV_STORAGE_KEY = "skalee.boot.pendingNav";

let activeBootInstance = null;
let activeAudioEngine = null;
let hardFailsafeTimer = 0;

function getDocLifecycle() {
  if (typeof window === "undefined") {
    return { started: false, active: false, completed: false, completedAt: 0 };
  }
  if (!window.__skaleeBootLifecycle) {
    window.__skaleeBootLifecycle = {
      started: false,
      active: false,
      completed: false,
      completedAt: 0
    };
  }
  return window.__skaleeBootLifecycle;
}

function normalizeBootPathname(pathname = "") {
  const clean = String(pathname || "/").split("?")[0].split("#")[0].toLowerCase();
  if (clean === "" || clean === "/" || clean === "/index.html") return "/index.html";
  if (clean === "/conquistas-lab" || clean === "/conquistas-lab.html") return "/conquistas-lab.html";
  return clean;
}

function readLastRunMeta() {
  try {
    const raw = window.sessionStorage?.getItem(LAST_RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.path === "string" && Number.isFinite(parsed.startedAt)) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeLastRunMeta(path) {
  try {
    window.sessionStorage?.setItem(
      LAST_RUN_STORAGE_KEY,
      JSON.stringify({ path, startedAt: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

function consumePendingNavFlag() {
  try {
    const val = window.sessionStorage?.getItem(PENDING_NAV_STORAGE_KEY);
    if (val) {
      window.sessionStorage.removeItem(PENDING_NAV_STORAGE_KEY);
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return "";
}

function setBootGlobalState(isRunning) {
  if (typeof window !== "undefined") {
    window.__skaleeBootActive = Boolean(isRunning);
  }
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.dataset.skaleeBootState = isRunning ? "running" : "done";
  }
}

function clearFailsafe() {
  if (hardFailsafeTimer) {
    clearTimeout(hardFailsafeTimer);
    hardFailsafeTimer = 0;
  }
}

function resolvePreferredProposal(saved) {
  const candidate = saved?.proposal;
  if (candidate && candidate !== "metallic_reveal" && SOUND_PROPOSALS.some((p) => p.id === candidate)) {
    return candidate;
  }
  return "signature";
}

function finishAndCleanupOverlay(overlayEl, reason = "finished") {
  clearFailsafe();
  const lifecycle = getDocLifecycle();
  lifecycle.active = false;
  lifecycle.completed = true;
  lifecycle.completedAt = Date.now();
  setBootGlobalState(false);

  if (activeBootInstance) {
    try {
      activeBootInstance.dispose();
    } catch {
      // Descarte resiliente
    }
    activeBootInstance = null;
  }
  if (activeAudioEngine) {
    try {
      activeAudioEngine.dispose();
    } catch {
      // Descarte resiliente
    }
    activeAudioEngine = null;
  }
  if (overlayEl) {
    overlayEl.classList.remove("is-exiting");
    overlayEl.classList.add("is-finished");
    overlayEl.setAttribute("aria-hidden", "true");
    overlayEl.innerHTML = "";
  }
  try {
    window.dispatchEvent(new CustomEvent("skalee:boot-complete", { detail: { reason } }));
  } catch {
    // ignore
  }
}

export function runOfficialSkaleeBoot({ mode = "full" } = {}) {
  if (typeof document === "undefined") return;
  const lifecycle = getDocLifecycle();
  lifecycle.started = true;
  lifecycle.active = true;
  setBootGlobalState(true);

  let overlay = document.getElementById(OVERLAY_ID);
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.className = "sk-boot-app-overlay";
    overlay.setAttribute("aria-label", "Inicialização Skalee");
    document.body.prepend(overlay);
  } else {
    overlay.classList.remove("is-finished", "is-exiting");
    overlay.removeAttribute("aria-hidden");
  }

  // Limpa eventual instância anterior antes de iniciar
  if (activeBootInstance) {
    try {
      activeBootInstance.dispose();
    } catch {
      // ignore
    }
    activeBootInstance = null;
  }
  if (activeAudioEngine) {
    try {
      activeAudioEngine.dispose();
    } catch {
      // ignore
    }
    activeAudioEngine = null;
  }

  writeLastRunMeta(normalizeBootPathname(window.location?.pathname));

  const savedAudio = loadSoundPreferences();
  const proposal = resolvePreferredProposal(savedAudio);

  try {
    activeAudioEngine = new BootAudioEngine({
      proposal,
      volume: savedAudio.volume,
      muted: savedAudio.muted,
      enabled: !savedAudio.muted
    });

    activeBootInstance = new SkaleeBoot(overlay, {
      variant: "skalee_hybrid",
      logoRenderer: "official-2d",
      skalitoRenderer: "webgl",
      quality: "auto",
      reducedMotion: "auto",
      productName: "Controle de Validade",
      showProductLabel: true,
      showMascot: true,
      allowSkip: true,
      showSoundUnlockButton: false,
      audioEngine: activeAudioEngine,
      audioEnabled: !savedAudio.muted,
      soundProposal: proposal,
      onComplete: ({ reason } = {}) => {
        finishAndCleanupOverlay(overlay, reason || "finished");
      }
    });

    clearFailsafe();
    hardFailsafeTimer = window.setTimeout(() => {
      finishAndCleanupOverlay(overlay, "failsafe_timeout");
    }, HARD_FAILSAFE_MS);

    activeBootInstance.play({ mode, withAudio: !savedAudio.muted });
  } catch (err) {
    console.warn("[SkaleeBoot] Encerrando abertura com segurança:", err);
    finishAndCleanupOverlay(overlay, "init_error");
  }
}

function bootstrapOfficialBoot({ trigger = "initial" } = {}) {
  const lifecycle = getDocLifecycle();
  const overlay = document.getElementById(OVERLAY_ID);

  // Impede execução dupla durante o mesmo carregamento do documento
  if (trigger === "initial" && lifecycle.started) {
    return;
  }
  if (lifecycle.active) {
    return;
  }

  // Permite pular via query string técnica (?skipBoot=1) ou iframe simulador (?viewportSim=1)
  try {
    const url = new URL(window.location.href);
    const skipQuery = url.searchParams.get("skipBoot") === "1";
    const isViewportSim = url.searchParams.get("viewportSim") === "1";
    if (skipQuery || isViewportSim) {
      lifecycle.started = true;
      finishAndCleanupOverlay(overlay, isViewportSim ? "viewport_sim_skip" : "query_skip");
      if (skipQuery && !isViewportSim) {
        url.searchParams.delete("skipBoot");
        const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
        try {
          window.history.replaceState(null, "", cleanUrl);
        } catch {
          // ignore
        }
      }
      return;
    }
  } catch {
    // ignore
  }

  const currentPath = normalizeBootPathname(window.location?.pathname);
  const pendingNav = consumePendingNavFlag();
  const lastRun = readLastRunMeta();

  // Em atualização rápida duplicada da MESMA página (ex.: double-reload de navegador/preview/SW),
  // evita reproduzir a transição duas vezes seguidas; navegações entre páginas (ex.: App <-> Conquistas) sempre reproduzem.
  if (
    trigger === "initial" &&
    !pendingNav &&
    lastRun &&
    lastRun.path === currentPath &&
    Date.now() - lastRun.startedAt < SAME_PATH_RELOAD_GUARD_MS
  ) {
    lifecycle.started = true;
    finishAndCleanupOverlay(overlay, "duplicate_reload_guard");
    return;
  }

  // No retorno via BFCache (botão Voltar do navegador/celular), só reproduz se o usuário veio de outra rota
  if (trigger === "bfcache_return") {
    if (!pendingNav && lastRun && lastRun.path === currentPath) {
      finishAndCleanupOverlay(overlay, "bfcache_same_path_skip");
      return;
    }
  }

  runOfficialSkaleeBoot({ mode: "full" });
}

if (typeof window !== "undefined") {
  window.skaleeReplayOfficialBoot = (opts) => runOfficialSkaleeBoot(opts);

  if (!window.__skaleeBootListenersBound) {
    window.__skaleeBootListenersBound = true;

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => bootstrapOfficialBoot({ trigger: "initial" }), { once: true });
    } else {
      bootstrapOfficialBoot({ trigger: "initial" });
    }

    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      const lifecycle = getDocLifecycle();
      if (lifecycle.active) return;
      if (lifecycle.completed && Date.now() - lifecycle.completedAt > 500) {
        bootstrapOfficialBoot({ trigger: "bfcache_return" });
      }
    });

    window.addEventListener("pagehide", () => {
      const lifecycle = getDocLifecycle();
      if (lifecycle.active) {
        const overlay = document.getElementById(OVERLAY_ID);
        finishAndCleanupOverlay(overlay, "pagehide_cleanup");
      }
    });
  }
}
