/**
 * Meu Skalito — Estúdio de Personalização & Sincronização Física Local (Etapa 1.1)
 *
 * - Usa o componente real <skalito-black-glass> SEM alterar seu código global.
 * - Lê em modo somente leitura o snapshot físico (scaleX, scaleY, offsetX, offsetY, rotZ)
 *   para que chapéus, óculos, visores, insígnias e contornos acompanhem exatamente a
 *   respiração, deformação gelatinosa, inclinação curiosa e salto de comemoração.
 * - Implementa plataforma tecnológica iluminada com anéis concêntricos e sombra reativa.
 */

import { renderRankEmblemSvg } from "./rankEmblems.js";

let svgUid = 0;
function nextId(prefix) {
  svgUid += 1;
  return `${prefix}-${svgUid}`;
}

export function resolveSkalitoLoadout(equipped, catalog, previewingItemId) {
  const effective = { ...equipped };
  if (previewingItemId) {
    const item = catalog.find((i) => i.id === previewingItemId);
    if (item && item.slot) {
      effective[item.slot] = item.id;
    }
  }
  return effective;
}

/**
 * Gera camadas que acompanham a deformação física do corpo (chapéu, óculos, pin, aparência)
 * separadas das camadas ambientais do palco (aura, partículas, emblema de pedestal).
 */
export function renderSkalitoBodyRigLayers(loadout, { animationsEnabled = true } = {}) {
  const layers = [];

  if (loadout.appearance === "corpo-cristal") {
    layers.push(`<div class="sk-cq-sk-appearance sk-cq-sk-appearance-crystal" aria-hidden="true"></div>`);
  } else if (loadout.appearance === "obsidiana-lendaria") {
    layers.push(`<div class="sk-cq-sk-appearance sk-cq-sk-appearance-obsidian" aria-hidden="true"></div>`);
  }

  if (loadout.hat === "bone-skalee") {
    const gDom = nextId("skCapDom");
    const gBrim = nextId("skCapBrim");
    layers.push(`
      <div class="sk-cq-sk-hat sk-cq-sk-hat-cap" aria-hidden="true">
        <svg viewBox="0 0 120 56" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="${gDom}" x1="20" y1="6" x2="96" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#1e293b"/>
              <stop offset="55%" stop-color="#0b1322"/>
              <stop offset="100%" stop-color="#050912"/>
            </linearGradient>
            <linearGradient id="${gBrim}" x1="24" y1="32" x2="112" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#006bff"/>
              <stop offset="100%" stop-color="#00c8ff"/>
            </linearGradient>
          </defs>
          <path d="M22 36C22 17 38 7 60 7C82 7 96 17 97 35L22 36Z" fill="url(#${gDom})" stroke="#38bdf8" stroke-opacity="0.48" stroke-width="1.4"/>
          <path d="M56 7.5C64 13 69 22 70 35" stroke="#00c8ff" stroke-opacity="0.35" stroke-width="1.2"/>
          <path d="M18 35C44 31 82 32 108 39C111 40 111 45 104 46C79 42 42 42 19 41C15 41 14 36 18 35Z" fill="url(#${gBrim})"/>
          <circle cx="58" cy="22" r="8" fill="#06142a" stroke="#00c8ff" stroke-width="1.2"/>
          <text x="58" y="25.8" text-anchor="middle" font-size="11" font-weight="900" fill="#e0f7ff" font-family="Plus Jakarta Sans, sans-serif">S</text>
        </svg>
      </div>
    `);
  } else if (loadout.hat === "capelo-aprendiz") {
    layers.push(`
      <div class="sk-cq-sk-hat sk-cq-sk-hat-grad" aria-hidden="true">
        <svg viewBox="0 0 120 58" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="60,8 108,23 60,37 12,23" fill="#0f172a" stroke="#7dd3fc" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M34 30V41C34 45 46 49 60 49C74 49 86 45 86 41V30L60 38L34 30Z" fill="#08111f" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="1.2"/>
          <path d="M60 22L94 31V44" stroke="#00c8ff" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="94" cy="46" r="3.4" fill="#00c8ff"/>
        </svg>
      </div>
    `);
  } else if (loadout.hat === "coroa-dourada") {
    const gCr = nextId("skCrownGold");
    layers.push(`
      <div class="sk-cq-sk-hat sk-cq-sk-hat-crown" aria-hidden="true">
        <svg viewBox="0 0 120 56" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="${gCr}" x1="20" y1="10" x2="96" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="50%" stop-color="#eab308"/>
              <stop offset="100%" stop-color="#926009"/>
            </linearGradient>
          </defs>
          <path d="M24 42L18 17L42 29L60 10L78 29L102 17L96 42H24Z" fill="url(#${gCr})" stroke="#fef9c3" stroke-width="1.4" stroke-linejoin="round"/>
          <rect x="24" y="39" width="72" height="7" rx="3" fill="#a16207" stroke="#fde047" stroke-width="1"/>
          <polygon points="60,21 64,27 60,32 56,27" fill="#00e5ff"/>
        </svg>
      </div>
    `);
  }

  if (loadout.eyewear === "oculos-escuros") {
    layers.push(`
      <div class="sk-cq-sk-eyewear sk-cq-sk-eyewear-shades" aria-hidden="true">
        <svg viewBox="0 0 120 40" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="15" y="10" width="38" height="21" rx="8" fill="rgba(5, 10, 18, 0.72)" stroke="#94a3b8" stroke-width="2"/>
          <rect x="67" y="10" width="38" height="21" rx="8" fill="rgba(5, 10, 18, 0.72)" stroke="#94a3b8" stroke-width="2"/>
          <path d="M53 18H67" stroke="#cbd5e1" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M21 15L36 15" stroke="#00d9ff" stroke-opacity="0.48" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M73 15L88 15" stroke="#00d9ff" stroke-opacity="0.48" stroke-width="1.6" stroke-linecap="round"/>
        </svg>
      </div>
    `);
  } else if (loadout.eyewear === "visor-tatico") {
    layers.push(`
      <div class="sk-cq-sk-eyewear sk-cq-sk-eyewear-visor" aria-hidden="true">
        <svg viewBox="0 0 120 42" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 14C12 10 16 8 22 8H98C104 8 108 10 108 14V24C108 29 102 33 94 33H72L60 27L48 33H26C18 33 12 29 12 24V14Z" fill="rgba(0, 180, 255, 0.16)" stroke="#00d9ff" stroke-width="1.8"/>
          <line x1="20" y1="20" x2="100" y2="20" stroke="#7cebff" stroke-opacity="0.54" stroke-width="1.1" stroke-dasharray="6 4"/>
        </svg>
      </div>
    `);
  }

  if (loadout.accessory === "broche-controladoria") {
    layers.push(`
      <div class="sk-cq-sk-acc sk-cq-sk-acc-pin" aria-hidden="true">
        <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="18,3 31,11 27,28 18,33 9,28 5,11" fill="#06234d" stroke="#00c8ff" stroke-width="1.8"/>
          <path d="M13 18.5L16.5 22L23.5 14" stroke="#7cebff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
    `);
  } else if (loadout.accessory === "halo-orbital") {
    layers.push(`<div class="sk-cq-sk-acc sk-cq-sk-acc-orbital${animationsEnabled ? "" : " is-static"}" aria-hidden="true"></div>`);
  }

  return layers.join("");
}

export function renderSkalitoAmbientLayers(loadout, { compact = false, animationsEnabled = true } = {}) {
  const layers = [];

  if (loadout.aura === "aura-eletrica-azul") {
    layers.push(`<div class="sk-cq-sk-aura sk-cq-sk-aura-blue${animationsEnabled ? "" : " is-static"}" aria-hidden="true"></div>`);
  } else if (loadout.aura === "aura-dourada") {
    layers.push(`<div class="sk-cq-sk-aura sk-cq-sk-aura-gold${animationsEnabled ? "" : " is-static"}" aria-hidden="true"></div>`);
  }

  if (loadout.effect === "particulas-cosmicas") {
    layers.push(`
      <div class="sk-cq-sk-particles${animationsEnabled ? "" : " is-static"}" aria-hidden="true">
        <span class="sk-cq-sk-dot sk-cq-sk-dot-1"></span>
        <span class="sk-cq-sk-dot sk-cq-sk-dot-2"></span>
        <span class="sk-cq-sk-dot sk-cq-sk-dot-3"></span>
        <span class="sk-cq-sk-dot sk-cq-sk-dot-4"></span>
        <span class="sk-cq-sk-dot sk-cq-sk-dot-5"></span>
        <span class="sk-cq-sk-dot sk-cq-sk-dot-6"></span>
      </div>
    `);
  }

  if (!compact && loadout.emblem) {
    const rankKey = loadout.emblem === "emblema-platina" ? "lenda_skalee" : "guardiao";
    layers.push(`
      <div class="sk-cq-sk-pedestal-emblem" aria-hidden="true">
        ${renderRankEmblemSvg(rankKey, 30)}
      </div>
    `);
  }

  return layers.join("");
}

export function buildCustomizedSkalitoStageHtml({
  id,
  size = 186,
  theme = "dark",
  state = "idle",
  loadout,
  compact = false,
  animationsEnabled = true,
  showPedestal = true,
  renderer = "auto"
}) {
  return `
    <div class="sk-cq-skalito-stage${compact ? " is-compact" : ""}${showPedestal ? " has-pedestal" : ""}" data-skalito-stage="${id}">
      ${
        showPedestal
          ? `
            <div class="sk-cq-sk-pedestal" aria-hidden="true">
              <div class="sk-cq-sk-pedestal-outer-ring"></div>
              <div class="sk-cq-sk-pedestal-ring"></div>
              <div class="sk-cq-sk-pedestal-core"></div>
              <div class="sk-cq-sk-pedestal-shadow" data-skalito-shadow="${id}"></div>
            </div>
          `
          : ""
      }
      <div class="sk-cq-sk-avatar-shell" style="width:${size}px;height:${size}px;" data-skalito-shell="${id}">
        <div class="sk-cq-sk-ambient-root" data-skalito-ambient="${id}">
          ${renderSkalitoAmbientLayers(loadout, { compact, animationsEnabled })}
        </div>
        <div class="sk-cq-sk-motion-rig" data-skalito-rig="${id}">
          <skalito-black-glass
            id="${id}"
            size="${size}"
            state="${state}"
            theme="${theme}"
            renderer="${renderer}"
            label="Mascote Skalito Black Glass personalizado"
          ></skalito-black-glass>
          <div class="sk-cq-sk-accessory-rig" data-skalito-accessories="${id}">
            ${renderSkalitoBodyRigLayers(loadout, { animationsEnabled })}
          </div>
        </div>
      </div>
    </div>
  `;
}

export function syncSkalitoOverlay(containerEl, loadout, { compact = false, animationsEnabled = true } = {}) {
  if (!containerEl) return;
  const ambient = containerEl.querySelector("[data-skalito-ambient]");
  const acc = containerEl.querySelector("[data-skalito-accessories]");
  if (ambient) {
    ambient.innerHTML = renderSkalitoAmbientLayers(loadout, { compact, animationsEnabled });
  }
  if (acc) {
    acc.innerHTML = renderSkalitoBodyRigLayers(loadout, { animationsEnabled });
  }
}

/**
 * Sincronizador físico leve (um único rAF compartilhado para todos os palcos ativos no lab):
 * Lê o snapshot do SkalitoMotionEngine e move o overlay de acessórios em total sincronia com
 * respiração, squash/stretch, salto e inclinação do Skalito Black Glass.
 */
class SkalitoAccessorySyncManager {
  constructor() {
    this.stages = new Map();
    this.rafId = 0;
    this.animationsEnabled = true;
    this.observer = null;
    this.tick = this.tick.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.onVisibilityChange);
    }
    if (typeof IntersectionObserver !== "undefined") {
      this.observer = new IntersectionObserver(
        (entries) => {
          let anyVisible = false;
          for (const ioEntry of entries) {
            const stageId = ioEntry.target?.dataset?.skalitoStage;
            const tracked = stageId ? this.stages.get(stageId) : null;
            if (tracked) {
              tracked.isVisible = ioEntry.isIntersecting;
              if (tracked.isVisible) anyVisible = true;
            }
          }
          if (anyVisible) this.ensureLoop();
        },
        { rootMargin: "80px 0px" }
      );
    }
  }

  onVisibilityChange() {
    if (document.hidden) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    } else {
      this.ensureLoop();
    }
  }

  hasAnyVisibleStage() {
    for (const entry of this.stages.values()) {
      if (entry.isVisible && entry.skalitoEl.isConnected) return true;
    }
    return false;
  }

  ensureLoop() {
    if (typeof document === "undefined" || document.hidden) return;
    if (!this.animationsEnabled || this.rafId || !this.hasAnyVisibleStage()) return;
    this.rafId = requestAnimationFrame(this.tick);
  }

  setAnimationsEnabled(enabled) {
    this.animationsEnabled = Boolean(enabled);
    if (!this.animationsEnabled) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.stages.forEach((entry) => {
        if (entry.accEl) entry.accEl.style.transform = "";
      });
    } else {
      this.ensureLoop();
    }
  }

  register(id, stageEl, { interactiveHover = true, getBaseState = () => "idle" } = {}) {
    this.unregister(id);
    if (!stageEl) return;

    const skalitoEl = stageEl.querySelector("skalito-black-glass");
    const accEl = stageEl.querySelector("[data-skalito-accessories]");
    const rigEl = stageEl.querySelector("[data-skalito-rig]");
    const shadowEl = stageEl.querySelector("[data-skalito-shadow]");
    if (!skalitoEl || !accEl) return;

    const entry = {
      id,
      stageEl,
      skalitoEl,
      accEl,
      rigEl,
      shadowEl,
      isVisible: true,
      celebratingUntil: 0,
      jumpTimer: 0,
      cleanups: []
    };

    if (this.observer) {
      this.observer.observe(stageEl);
    }

    if (interactiveHover) {
      const onEnter = () => {
        if (performance.now() < entry.celebratingUntil) return;
        skalitoEl.setState?.("curious");
      };
      const onLeave = () => {
        if (performance.now() < entry.celebratingUntil) return;
        skalitoEl.setState?.(getBaseState());
      };
      const onDown = () => {
        if (rigEl && this.animationsEnabled && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
          rigEl.classList.remove("is-jumping");
          void rigEl.offsetWidth;
          rigEl.classList.add("is-jumping");
          clearTimeout(entry.jumpTimer);
          entry.jumpTimer = setTimeout(() => rigEl.classList.remove("is-jumping"), 480);
        }
      };

      stageEl.addEventListener("pointerenter", onEnter);
      stageEl.addEventListener("pointerleave", onLeave);
      stageEl.addEventListener("pointerdown", onDown);
      entry.cleanups.push(() => {
        stageEl.removeEventListener("pointerenter", onEnter);
        stageEl.removeEventListener("pointerleave", onLeave);
        stageEl.removeEventListener("pointerdown", onDown);
      });
    }

    this.stages.set(id, entry);
    this.ensureLoop();
  }

  celebrate(id, { isLevelUp = false, returnState = "idle" } = {}) {
    const entry = this.stages.get(id);
    if (!entry) return;
    const duration = isLevelUp ? 3400 : 2600;
    entry.celebratingUntil = performance.now() + duration;

    entry.skalitoEl.setState?.("happy");
    entry.skalitoEl.celebrate?.();

    const reduced = !this.animationsEnabled || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && entry.rigEl) {
      const cls = isLevelUp ? "is-levelup-hop" : "is-jumping";
      entry.rigEl.classList.remove("is-jumping", "is-levelup-hop");
      void entry.rigEl.offsetWidth;
      entry.rigEl.classList.add(cls);
      clearTimeout(entry.jumpTimer);
      entry.jumpTimer = setTimeout(() => entry.rigEl?.classList.remove("is-jumping", "is-levelup-hop"), 850);
    }

    if (!reduced && isLevelUp && entry.stageEl) {
      entry.stageEl.classList.remove("is-pedestal-flare");
      void entry.stageEl.offsetWidth;
      entry.stageEl.classList.add("is-pedestal-flare");
      setTimeout(() => entry.stageEl?.classList.remove("is-pedestal-flare"), 1200);
    }

    setTimeout(() => {
      if (performance.now() >= entry.celebratingUntil - 40) {
        entry.skalitoEl?.setState?.(returnState);
      }
    }, duration);
  }

  unregister(id) {
    const prev = this.stages.get(id);
    if (!prev) return;
    clearTimeout(prev.jumpTimer);
    if (this.observer && prev.stageEl) {
      this.observer.unobserve(prev.stageEl);
    }
    prev.cleanups.forEach((fn) => fn());
    this.stages.delete(id);
    if (this.stages.size === 0 && this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  tick() {
    this.rafId = 0;
    if (this.stages.size === 0 || document.hidden) return;

    const reduced = !this.animationsEnabled || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let activeVisibleCount = 0;

    this.stages.forEach((entry) => {
      if (!entry.skalitoEl.isConnected || !entry.isVisible) return;
      activeVisibleCount += 1;
      if (reduced) {
        entry.accEl.style.transform = "";
        return;
      }
      const snap = entry.skalitoEl.engine?.snapshot;
      if (!snap) return;

      const size = entry.skalitoEl.size || 180;
      const tx = (snap.offsetX || 0) * size * 0.24;
      const ty = -(snap.offsetY || 0) * size * 0.28;
      const sx = snap.scaleX || 1;
      const sy = snap.scaleY || 1;
      const rotDeg = ((snap.rotZ || 0) * 180) / Math.PI * 0.85;

      entry.accEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) rotate(${rotDeg.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

      if (entry.shadowEl) {
        const shScale = snap.shadowScale || 1;
        const shAlpha = Math.max(0.35, Math.min(1, snap.shadowAlpha || 1));
        entry.shadowEl.style.transform = `scale(${shScale.toFixed(3)})`;
        entry.shadowEl.style.opacity = shAlpha.toFixed(3);
      }
    });

    if (!document.hidden && activeVisibleCount > 0 && !reduced) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }
}

export const skalitoSyncManager = new SkalitoAccessorySyncManager();
