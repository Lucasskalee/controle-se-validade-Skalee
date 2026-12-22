/**
 * Temporary Test Button & Interactive Preview Modal for Skalito Black Glass 3D
 * Self-contained and trivially removable after visual approval.
 */

import {
  SKALITO_STATES,
  STATE_PRESETS,
  getSkalitoRenderMetrics
} from "./SkalitoBlackGlass.js";

const STYLE_ID = "sk-temp-skalito-test-styles";
const ROOT_ID = "skTempSkalitoTestRoot";

const BACKDROPS = [
  { id: "dark", label: "Escuro", bg: "#070b12", fg: "#f8fafc", theme: "dark" },
  {
    id: "glass",
    label: "Fundo Glass",
    bg: "radial-gradient(circle at 28% 35%, rgba(0, 119, 255, 0.42), transparent 52%), radial-gradient(circle at 74% 66%, rgba(0, 217, 255, 0.34), transparent 50%), repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 28px), repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 28px), #0a1426",
    fg: "#f8fafc",
    theme: "dark"
  },
  { id: "black", label: "Preto", bg: "#000000", fg: "#f8fafc", theme: "dark" },
  { id: "white", label: "Branco", bg: "#ffffff", fg: "#0f172a", theme: "light" },
  { id: "slate", label: "Claro", bg: "#f1f5f9", fg: "#0f172a", theme: "light" }
];

const LOOKS = [
  { id: "auto", label: "Cursor" },
  { id: "center", label: "Centro" },
  { id: "left", label: "Esq." },
  { id: "right", label: "Dir." },
  { id: "up", label: "Cima" },
  { id: "down", label: "Baixo" }
];

const SWATCH = {
  idle: "#00F5FF",
  curious: "#38BDF8",
  thinking: "#0EA5E9",
  talking: "#00D9FF",
  happy: "#67E8F9",
  alert: "#FFB020",
  critical: "#FF5252",
  sleeping: "#0E7490"
};

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .sk-temp-test-dock {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 3250;
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      align-items: center;
      gap: 10px;
      max-width: calc(100vw - 24px);
    }

    html.android-app .sk-temp-test-dock {
      bottom: calc(84px + env(safe-area-inset-bottom, 0px));
    }

    .sk-temp-test-fab {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      min-height: 46px;
      padding: 6px 16px 6px 12px;
      border-radius: 14px;
      border: 1px solid rgba(0, 217, 255, 0.45);
      background: #0b1220;
      color: #f8fafc;
      font-family: inherit;
      font-size: 13px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
      transition: transform 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
    }

    .sk-temp-test-fab:hover {
      transform: translateY(-2px);
      border-color: #00f5ff;
      background: #101827;
    }

    .sk-temp-test-fab-conquistas {
      border-color: rgba(232, 185, 73, 0.55);
      background: linear-gradient(135deg, #0b162a 0%, #0d1d38 100%);
    }

    .sk-temp-test-fab-conquistas:hover {
      border-color: #facc15;
      background: #10203d;
    }

    .sk-temp-test-fab:focus-visible {
      outline: 2px solid var(--sk-accent-blue, #0077ff);
      outline-offset: 2px;
    }

    .sk-temp-test-fab-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: #00f5ff;
      flex-shrink: 0;
    }

    .sk-temp-test-fab-icon {
      width: 16px;
      height: 16px;
      color: #e8b949;
      flex-shrink: 0;
    }

    .sk-temp-test-backdrop {
      position: fixed;
      inset: 0;
      z-index: 3600;
      background: rgba(3, 6, 12, 0.78);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      overflow-y: auto;
    }

    .sk-temp-test-backdrop[hidden] {
      display: none !important;
    }

    .sk-temp-test-modal {
      width: min(860px, 100%);
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      border-radius: 18px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: #0b1220;
      color: #f8fafc;
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.72);
      display: flex;
      flex-direction: column;
    }

    .sk-temp-test-head {
      padding: 16px 20px;
      border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .sk-temp-test-head-copy h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: #f8fafc;
    }

    .sk-temp-test-head-copy p {
      margin: 2px 0 0;
      font-size: 12px;
      color: #94a3b8;
      font-variant-numeric: tabular-nums;
    }

    .sk-temp-test-close {
      min-width: 44px;
      min-height: 44px;
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.22);
      background: #101827;
      color: #f8fafc;
      font-size: 18px;
      font-weight: 700;
      cursor: pointer;
    }

    .sk-temp-test-close:hover {
      background: #162238;
      border-color: rgba(239, 68, 68, 0.55);
      color: #fca5a5;
    }

    .sk-temp-test-stage {
      padding: 28px 20px;
      min-height: 290px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 32px;
      transition: background-color 0.2s ease;
    }

    .sk-temp-test-hero-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }

    .sk-temp-test-caption {
      font-size: 12px;
      opacity: 0.78;
      text-align: center;
    }

    .sk-temp-test-ref {
      margin: 0;
      padding: 12px;
      border-radius: 14px;
      border: 1px solid rgba(148, 163, 184, 0.22);
      background: #030507;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }

    .sk-temp-test-ref[hidden] {
      display: none !important;
    }

    .sk-temp-test-ref img {
      width: 196px;
      height: 196px;
      object-fit: contain;
      display: block;
    }

    .sk-temp-test-ref figcaption {
      font-size: 11px;
      color: #cbd5e1;
    }

    .sk-temp-test-body {
      padding: 18px 20px 22px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .sk-temp-test-row-label {
      font-size: 12px;
      font-weight: 600;
      color: #94a3b8;
      margin-bottom: 6px;
    }

    .sk-temp-test-states {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
      gap: 8px;
    }

    .sk-temp-test-btn {
      min-height: 44px;
      padding: 0 12px;
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.2);
      background: #101827;
      color: #f8fafc;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      white-space: nowrap;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }

    .sk-temp-test-btn:hover {
      background: #162238;
      border-color: rgba(148, 163, 184, 0.36);
    }

    .sk-temp-test-btn.is-active {
      background: #0077ff;
      border-color: #0077ff;
      color: #ffffff;
    }

    .sk-temp-test-swatch {
      width: 8px;
      height: 8px;
      border-radius: 2px;
      flex-shrink: 0;
    }

    .sk-temp-test-flex {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .sk-temp-test-sizes {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-around;
      gap: 16px;
      padding: 18px 14px;
      border-radius: 12px;
      border: 1px solid rgba(148, 163, 184, 0.16);
      transition: background-color 0.2s ease;
    }

    .sk-temp-test-size-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      opacity: 0.85;
    }
  `;
  document.head.appendChild(style);
}

export function initSkalitoTempTestButton() {
  if (typeof document === "undefined" || document.getElementById(ROOT_ID)) return;
  injectStyles();

  const root = document.createElement("div");
  root.id = ROOT_ID;

  root.innerHTML = `
    <div class="sk-temp-test-dock">
      <a href="/boot-lab" class="sk-temp-test-fab sk-temp-test-fab-conquistas" id="skTempBootLabBtn">
        <svg class="sk-temp-test-fab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="6 3 20 12 6 21 6 3"/>
        </svg>
        <span>TESTAR ABERTURA SKALEE</span>
      </a>
      <a href="/conquistas-lab" class="sk-temp-test-fab sk-temp-test-fab-conquistas" id="skTempConquistasBtn">
        <svg class="sk-temp-test-fab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
          <path d="M4 22h16"/>
          <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
          <path d="M14 14.66V17c0 .55-.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
          <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
        </svg>
        <span>Testar Conquistas</span>
      </a>
      <button type="button" class="sk-temp-test-fab" id="skTempTestOpenBtn" aria-haspopup="dialog" aria-controls="skTempTestDialog">
        <span class="sk-temp-test-fab-dot" aria-hidden="true"></span>
        <span>Testar Skalito 3D</span>
      </button>
    </div>

    <div class="sk-temp-test-backdrop" id="skTempTestBackdrop" hidden>
      <div class="sk-temp-test-modal" id="skTempTestDialog" role="dialog" aria-modal="true" aria-labelledby="skTempTestTitle">
        <div class="sk-temp-test-head">
          <div class="sk-temp-test-head-copy">
            <h2 id="skTempTestTitle">Teste Temporário — Skalito Black Glass 3D</h2>
            <p id="skTempTestMeta">WebGL 3D · 60 FPS · Idle — Repouso</p>
          </div>
          <button type="button" class="sk-temp-test-close" id="skTempTestCloseBtn" aria-label="Fechar teste">×</button>
        </div>

        <div class="sk-temp-test-stage" id="skTempTestStage" style="background:#070b12;color:#f8fafc;">
          <div class="sk-temp-test-hero-col">
            <skalito-black-glass id="skTempHero" size="210" state="idle" theme="dark" paused="true" label="Skalito Black Glass 3D em teste"></skalito-black-glass>
            <span class="sk-temp-test-caption">Toque no Skalito para testar elasticidade · Mova o mouse para o olhar</span>
          </div>
          <figure class="sk-temp-test-ref" id="skTempRefBox" hidden>
            <img src="/public/assets/aistudio/Slime_negro_com_olhos_ciano_c1d879f2.png" alt="Referência oficial Skalito Black Glass" referrerpolicy="no-referrer">
            <figcaption>Referência oficial</figcaption>
          </figure>
        </div>

        <div class="sk-temp-test-body">
          <div>
            <div class="sk-temp-test-row-label">8 Estados de Personalidade</div>
            <div class="sk-temp-test-states" id="skTempStates"></div>
          </div>

          <div>
            <div class="sk-temp-test-row-label">Ações, Piscadas e Física</div>
            <div class="sk-temp-test-flex">
              <button type="button" class="sk-temp-test-btn" data-act="blink">Piscar</button>
              <button type="button" class="sk-temp-test-btn" data-act="doubleblink">Piscada dupla</button>
              <button type="button" class="sk-temp-test-btn" data-act="tap">Toque elástico</button>
              <button type="button" class="sk-temp-test-btn" data-act="celebrate">Comemorar</button>
              <button type="button" class="sk-temp-test-btn" data-act="compare" id="skTempCompareBtn">Comparar referência</button>
              <button type="button" class="sk-temp-test-btn" data-act="tour">Testar Tour</button>
            </div>
          </div>

          <div>
            <div class="sk-temp-test-row-label">Fundo (Light / Dark) e Olhar</div>
            <div class="sk-temp-test-flex" id="skTempBackdrops"></div>
          </div>

          <div class="sk-temp-test-flex" id="skTempLooks"></div>

          <div>
            <div class="sk-temp-test-row-label">Escalas sincronizadas (32 · 48 · 80 · 120 px)</div>
            <div class="sk-temp-test-sizes" id="skTempSizes" style="background:#070b12;color:#f8fafc;">
              <div class="sk-temp-test-size-item">
                <skalito-black-glass data-temp-sync size="32" state="idle" theme="dark" paused="true" label="32px"></skalito-black-glass>
                <span>32 px</span>
              </div>
              <div class="sk-temp-test-size-item">
                <skalito-black-glass data-temp-sync size="48" state="idle" theme="dark" paused="true" label="48px"></skalito-black-glass>
                <span>48 px</span>
              </div>
              <div class="sk-temp-test-size-item">
                <skalito-black-glass data-temp-sync size="80" state="idle" theme="dark" paused="true" label="80px"></skalito-black-glass>
                <span>80 px</span>
              </div>
              <div class="sk-temp-test-size-item">
                <skalito-black-glass data-temp-sync size="120" state="idle" theme="dark" paused="true" label="120px"></skalito-black-glass>
                <span>120 px</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(root);

  const openBtn = root.querySelector("#skTempTestOpenBtn");
  const closeBtn = root.querySelector("#skTempTestCloseBtn");
  const backdrop = root.querySelector("#skTempTestBackdrop");
  const stage = root.querySelector("#skTempTestStage");
  const sizesEl = root.querySelector("#skTempSizes");
  const refBox = root.querySelector("#skTempRefBox");
  const compareBtn = root.querySelector("#skTempCompareBtn");
  const metaEl = root.querySelector("#skTempTestMeta");
  const statesWrap = root.querySelector("#skTempStates");
  const backdropsWrap = root.querySelector("#skTempBackdrops");
  const looksWrap = root.querySelector("#skTempLooks");
  const hero = root.querySelector("#skTempHero");
  const syncEls = Array.from(root.querySelectorAll("skalito-black-glass[data-temp-sync]"));
  const allSkalitos = [hero, ...syncEls];

  let activeState = "idle";
  let activeBackdrop = "dark";
  let activeLook = "auto";
  let activeRenderer = "auto";
  let metricsTimer = null;

  const updateMeta = () => {
    const preset = STATE_PRESETS[activeState] || STATE_PRESETS.idle;
    const m = getSkalitoRenderMetrics();
    const engineName = hero.activeRenderer === "webgl" ? "WebGL 3D" : "SVG Vetorial";
    metaEl.textContent = `${engineName} · ${m.fps} FPS · ${preset.label} — ${preset.ptLabel}`;
  };

  const setOpen = (isOpen) => {
    backdrop.hidden = !isOpen;
    allSkalitos.forEach((el) => el.setPaused(!isOpen));
    if (isOpen) {
      allSkalitos.forEach((el) => el.renderNow());
      updateMeta();
      metricsTimer = setInterval(updateMeta, 600);
    } else if (metricsTimer) {
      clearInterval(metricsTimer);
      metricsTimer = null;
    }
  };

  // Populate 8 state buttons
  statesWrap.innerHTML = SKALITO_STATES.map((id) => {
    const p = STATE_PRESETS[id];
    return `
      <button type="button" class="sk-temp-test-btn${id === activeState ? " is-active" : ""}" data-st="${id}">
        <span class="sk-temp-test-swatch" style="background:${SWATCH[id] || "#00F5FF"}" aria-hidden="true"></span>
        ${p.label}
      </button>
    `;
  }).join("");

  // Populate backdrop + renderer buttons
  backdropsWrap.innerHTML =
    BACKDROPS.map((b) => `
      <button type="button" class="sk-temp-test-btn${b.id === activeBackdrop ? " is-active" : ""}" data-bg="${b.id}">${b.label}</button>
    `).join("") +
    `<button type="button" class="sk-temp-test-btn is-active" data-ren="webgl">WebGL 3D</button>
     <button type="button" class="sk-temp-test-btn" data-ren="svg">SVG</button>`;

  // Populate look buttons
  looksWrap.innerHTML = LOOKS.map((l) => `
    <button type="button" class="sk-temp-test-btn${l.id === activeLook ? " is-active" : ""}" data-lk="${l.id}">Olhar: ${l.label}</button>
  `).join("");

  openBtn.addEventListener("click", () => setOpen(true));
  closeBtn.addEventListener("click", () => setOpen(false));
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !backdrop.hidden) setOpen(false);
  });

  statesWrap.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-st]");
    if (!btn) return;
    activeState = btn.dataset.st;
    allSkalitos.forEach((el) => el.setState(activeState));
    statesWrap.querySelectorAll("[data-st]").forEach((b) => b.classList.toggle("is-active", b === btn));
    updateMeta();
  });

  backdropsWrap.addEventListener("click", (e) => {
    const bgBtn = e.target.closest("[data-bg]");
    if (bgBtn) {
      const cfg = BACKDROPS.find((b) => b.id === bgBtn.dataset.bg) || BACKDROPS[0];
      activeBackdrop = cfg.id;
      stage.style.background = cfg.bg;
      stage.style.color = cfg.fg;
      sizesEl.style.background = cfg.bg;
      sizesEl.style.color = cfg.fg;
      allSkalitos.forEach((el) => el.setTheme(cfg.theme));
      backdropsWrap.querySelectorAll("[data-bg]").forEach((b) => b.classList.toggle("is-active", b === bgBtn));
      return;
    }
    const renBtn = e.target.closest("[data-ren]");
    if (renBtn) {
      activeRenderer = renBtn.dataset.ren;
      allSkalitos.forEach((el) => el.setRendererMode(activeRenderer));
      backdropsWrap.querySelectorAll("[data-ren]").forEach((b) => b.classList.toggle("is-active", b === renBtn));
      updateMeta();
    }
  });

  looksWrap.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-lk]");
    if (!btn) return;
    activeLook = btn.dataset.lk;
    allSkalitos.forEach((el) => el.lookAt(activeLook));
    looksWrap.querySelectorAll("[data-lk]").forEach((b) => b.classList.toggle("is-active", b === btn));
  });

  root.addEventListener("click", (e) => {
    const actBtn = e.target.closest("[data-act]");
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    if (act === "blink") allSkalitos.forEach((el) => el.blink());
    if (act === "doubleblink") allSkalitos.forEach((el) => el.doubleBlink());
    if (act === "tap") allSkalitos.forEach((el) => el.tap(0.25, 0.1));
    if (act === "celebrate") {
      activeState = "happy";
      allSkalitos.forEach((el) => {
        el.setState("happy");
        el.celebrate();
      });
      statesWrap.querySelectorAll("[data-st]").forEach((b) => b.classList.toggle("is-active", b.dataset.st === "happy"));
      updateMeta();
    }
    if (act === "compare") {
      refBox.hidden = !refBox.hidden;
      compareBtn.classList.toggle("is-active", !refBox.hidden);
    }
    if (act === "tour") {
      setOpen(false);
      if (typeof window.startSkalitoTour === "function") {
        window.startSkalitoTour();
      }
    }
  });
}
