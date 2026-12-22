/**
 * Skalito Black Glass 3D — Interactive Homologation & Animation Lab Controller
 */

import {
  SKALITO_STATES,
  STATE_PRESETS,
  SYSTEM_EVENT_MAP,
  getSkalitoRenderMetrics
} from "./SkalitoBlackGlass.js";

const BACKDROPS = [
  { id: "dark-skalee", label: "Escuro Skalee", theme: "dark", docTheme: "dark" },
  { id: "pure-black", label: "Preto puro", theme: "dark", docTheme: "dark" },
  { id: "dark-card", label: "Cartão escuro", theme: "dark", docTheme: "dark" },
  { id: "light-white", label: "Claro branco", theme: "light", docTheme: "light" },
  { id: "light-slate", label: "Claro neutro", theme: "light", docTheme: "light" }
];

const LOOK_OPTIONS = [
  { id: "auto", label: "Seguir cursor" },
  { id: "center", label: "Centro" },
  { id: "left", label: "Esquerda" },
  { id: "right", label: "Direita" },
  { id: "up", label: "Cima" },
  { id: "down", label: "Baixo" }
];

const STATE_SWATCHES = {
  idle: "#00F5FF",
  curious: "#38BDF8",
  thinking: "#0EA5E9",
  talking: "#00D9FF",
  happy: "#67E8F9",
  alert: "#FFB020",
  critical: "#FF5252",
  sleeping: "#0E7490"
};

function initLab() {
  const hero = document.getElementById("skalitoHero");
  const stageWrap = document.getElementById("labStageWrap");
  const sizesStrip = document.getElementById("labSizesStrip");
  const refBox = document.getElementById("labRefBox");
  const compareBtn = document.getElementById("btnCompareRef");
  const stateListEl = document.getElementById("labStatesList");
  const backdropGroupEl = document.getElementById("labBackdropGroup");
  const lookRowEl = document.getElementById("labLookRow");
  const eventsGridEl = document.getElementById("labEventsGrid");
  const summaryTitle = document.getElementById("labStateTitle");
  const summaryDesc = document.getElementById("labStateDesc");
  const fpsReadout = document.getElementById("labFpsReadout");
  const rendererReadout = document.getElementById("labRendererReadout");

  if (!hero) return;

  const sizeInstances = Array.from(document.querySelectorAll("skalito-black-glass[data-sync-size]"));
  const allInstances = [hero, ...sizeInstances];

  let currentState = "idle";
  let currentBackdrop = "dark-skalee";
  let currentLook = "auto";
  let currentRenderer = "auto";
  let reducedMotion = false;
  let paused = false;

  const updateSummary = (stateId, customHint) => {
    const preset = STATE_PRESETS[stateId] || STATE_PRESETS.idle;
    summaryTitle.textContent = `${preset.label} — ${preset.ptLabel}`;
    summaryDesc.textContent = customHint
      ? `${customHint} · ${preset.description}`
      : `${preset.systemTrigger} · ${preset.description}`;
  };

  const applyState = (stateId, customHint = null) => {
    currentState = stateId;
    allInstances.forEach((inst) => inst.setState(stateId));
    stateListEl.querySelectorAll(".sk-lab-state-btn").forEach((btn) => {
      const active = btn.dataset.state === stateId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    updateSummary(stateId, customHint);
  };

  const applyBackdrop = (backdropId) => {
    const cfg = BACKDROPS.find((b) => b.id === backdropId) || BACKDROPS[0];
    currentBackdrop = cfg.id;
    stageWrap.dataset.backdrop = cfg.id;
    sizesStrip.dataset.backdrop = cfg.id;
    document.documentElement.setAttribute("data-theme", cfg.docTheme);
    allInstances.forEach((inst) => inst.setTheme(cfg.theme));

    backdropGroupEl.querySelectorAll(".sk-lab-btn").forEach((btn) => {
      const active = btn.dataset.backdrop === cfg.id;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  };

  const applyLook = (lookId) => {
    currentLook = lookId;
    allInstances.forEach((inst) => inst.lookAt(lookId));
    lookRowEl.querySelectorAll(".sk-lab-btn").forEach((btn) => {
      const active = btn.dataset.look === lookId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    stageWrap.querySelectorAll(".sk-lab-target").forEach((t) => {
      t.classList.toggle("is-active", t.dataset.pos === lookId);
    });
  };

  // 1. Render 8 Personality States
  stateListEl.innerHTML = SKALITO_STATES.map((id) => {
    const p = STATE_PRESETS[id];
    const swatch = STATE_SWATCHES[id] || "#00F5FF";
    return `
      <button type="button" class="sk-lab-state-btn${id === currentState ? " is-active" : ""}" data-state="${id}" aria-pressed="${id === currentState}">
        <span class="sk-lab-state-btn-title">
          <span class="sk-lab-swatch" style="background:${swatch}" aria-hidden="true"></span>
          ${p.label}
        </span>
        <span class="sk-lab-state-btn-sub">${p.ptLabel}</span>
      </button>
    `;
  }).join("");

  stateListEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".sk-lab-state-btn");
    if (!btn) return;
    applyState(btn.dataset.state);
  });

  // 2. Render Backdrop / Theme Switcher
  backdropGroupEl.innerHTML = BACKDROPS.map((b) => `
    <button type="button" class="sk-lab-btn${b.id === currentBackdrop ? " is-active" : ""}" data-backdrop="${b.id}" aria-pressed="${b.id === currentBackdrop}">
      ${b.label}
    </button>
  `).join("");

  backdropGroupEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-backdrop]");
    if (!btn) return;
    applyBackdrop(btn.dataset.backdrop);
  });

  // 3. Render Gaze Direction Buttons
  lookRowEl.innerHTML = LOOK_OPTIONS.map((l) => `
    <button type="button" class="sk-lab-btn${l.id === currentLook ? " is-active" : ""}" data-look="${l.id}" aria-pressed="${l.id === currentLook}">
      ${l.label}
    </button>
  `).join("");

  lookRowEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-look]");
    if (!btn) return;
    applyLook(btn.dataset.look);
  });

  // 4. Interactive Tour Corner Targets on Stage
  stageWrap.querySelectorAll(".sk-lab-target").forEach((targetBtn) => {
    targetBtn.addEventListener("click", () => {
      const pos = targetBtn.dataset.pos;
      applyLook(pos);
      if (currentState === "idle" || currentState === "sleeping") {
        applyState("curious", "Olhar direcionado para elemento destacado");
      } else {
        hero.wave();
      }
    });
  });

  // 5. Action Buttons (Blink, Double Blink, Tap, Celebrate, Sleep, Wake)
  document.getElementById("btnBlink")?.addEventListener("click", () => {
    allInstances.forEach((inst) => inst.blink());
  });

  document.getElementById("btnDoubleBlink")?.addEventListener("click", () => {
    allInstances.forEach((inst) => inst.doubleBlink());
  });

  document.getElementById("btnJellyTap")?.addEventListener("click", () => {
    allInstances.forEach((inst) => inst.tap(0.2, 0.1));
  });

  document.getElementById("btnCelebrate")?.addEventListener("click", () => {
    applyState("happy", "Comemoração concluída");
    allInstances.forEach((inst) => inst.celebrate());
  });

  document.getElementById("btnSleep")?.addEventListener("click", () => {
    applyState("sleeping", "Simulação de inatividade prolongada");
  });

  document.getElementById("btnWake")?.addEventListener("click", () => {
    allInstances.forEach((inst) => inst.wake());
    applyState(hero.state, "Despertado por interação");
  });

  // 6. Reference Comparison Toggle
  compareBtn?.addEventListener("click", () => {
    const isHidden = refBox.hidden;
    refBox.hidden = !isHidden;
    compareBtn.classList.toggle("is-active", !refBox.hidden);
    compareBtn.setAttribute("aria-pressed", String(!refBox.hidden));
  });

  // 7. Renderer Mode (WebGL 3D vs SVG Vector) & Accessibility Toggles
  const btnWebgl = document.getElementById("btnModeWebgl");
  const btnSvg = document.getElementById("btnModeSvg");
  const btnReduced = document.getElementById("btnReducedMotion");
  const btnPause = document.getElementById("btnTogglePause");

  const setRenderer = (mode) => {
    currentRenderer = mode;
    allInstances.forEach((inst) => inst.setRendererMode(mode));
    btnWebgl?.classList.toggle("is-active", mode !== "svg");
    btnSvg?.classList.toggle("is-active", mode === "svg");
    updateMetrics();
  };

  btnWebgl?.addEventListener("click", () => setRenderer("webgl"));
  btnSvg?.addEventListener("click", () => setRenderer("svg"));

  btnReduced?.addEventListener("click", () => {
    reducedMotion = !reducedMotion;
    allInstances.forEach((inst) => inst.setReducedMotion(reducedMotion));
    btnReduced.classList.toggle("is-active", reducedMotion);
    btnReduced.setAttribute("aria-pressed", String(reducedMotion));
    btnReduced.textContent = reducedMotion ? "Movimento reduzido: Ativo" : "Reduzir movimento";
  });

  btnPause?.addEventListener("click", () => {
    paused = !paused;
    allInstances.forEach((inst) => inst.setPaused(paused));
    btnPause.classList.toggle("is-active", paused);
    btnPause.setAttribute("aria-pressed", String(paused));
    btnPause.textContent = paused ? "Retomar animação" : "Pausar animação";
  });

  // Sync wake if user taps sleeping Skalito directly
  hero.addEventListener("skalito:tap", () => {
    if (hero.state !== currentState) {
      applyState(hero.state, "Despertado por toque direto");
    }
  });

  // 8. Real Controle de Validade Event Simulator (Section 6)
  eventsGridEl.innerHTML = Object.entries(SYSTEM_EVENT_MAP).map(([key, item]) => `
    <button type="button" class="sk-lab-event-btn" data-sys-event="${key}">
      <strong>${item.label.split(" → ")[0]}</strong>
      <span>Estado: ${item.state.toUpperCase()} · ${item.label.split(" → ")[1] || ""}</span>
    </button>
  `).join("");

  eventsGridEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sys-event]");
    if (!btn) return;
    const key = btn.dataset.sysEvent;
    let mapped = null;
    allInstances.forEach((inst) => {
      mapped = inst.triggerSystemEvent(key);
    });
    if (mapped) {
      currentState = mapped.state;
      stateListEl.querySelectorAll(".sk-lab-state-btn").forEach((sBtn) => {
        const active = sBtn.dataset.state === mapped.state;
        sBtn.classList.toggle("is-active", active);
        sBtn.setAttribute("aria-pressed", String(active));
      });
      updateSummary(mapped.state, mapped.label);
    }
  });

  // 9. Lightweight live FPS & renderer readout
  const updateMetrics = () => {
    const m = getSkalitoRenderMetrics();
    const activeEngine = hero.activeRenderer === "webgl"
      ? (m.isSoftwareGl ? "WebGL 3D (Software)" : "WebGL 3D (GPU)")
      : "SVG Vetorial";
    if (rendererReadout) rendererReadout.textContent = activeEngine;
    if (fpsReadout) fpsReadout.textContent = paused ? "Pausado" : `${m.fps} FPS`;
  };

  setInterval(updateMetrics, 500);
  applyBackdrop(currentBackdrop);
  applyState("idle");
  updateMetrics();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initLab);
} else {
  initLab();
}
