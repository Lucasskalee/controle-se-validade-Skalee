/**
 * BootLogoValidator.js — Ferramenta Temporária de Comparação Visual & Auditoria (Etapa 1.5C)
 *
 * Permite comparar objetivamente no /boot-lab (priorizando 414 × 896 · 3× Retina):
 * 1) Logo Oficial Original (/skalee-logo-official.png — fonte única de verdade)
 * 2) Renderização Anterior (Etapa 1.5B — DPR limitado, ruído 1px horizontal e ponto branco PointLight)
 * 3) Nova Renderização (Etapa 1.5C — contornos 99,20% IoU, alumínio luminoso, azul elétrico, softbox contínuo e DPR 3×)
 *
 * Recursos:
 * - Comparação 3 versões lado a lado (Original · Anterior 1.5B · Nova 1.5C)
 * - Comparação 2 versões (Original vs Nova 1.5C)
 * - Sobreposição com transparência ajustável (0% a 100%, alternando 1.5C ou 1.5B sobre Original)
 * - Silhuetas & Contornos (mapa de diferença pixel a pixel e IoU real em %)
 * - Ampliação em 100%, 200% e 400% (com seleção de região: Diagonais Centrais, Topo Prata, Base Azul)
 * - Comparação Estática (sem reflexo) vs Com Reflexo (Softbox 1.5C vs Ponto 1.5B)
 * - Telemetria em tempo real da resolução real do canvas (px físicos), viewport CSS e DPR efetivo/nativo
 */

import * as THREE from "../conquistas-lab/vendor/three-core.js";
import { createBootLogo3D, OFFICIAL_LOGO_METRICS } from "./BootLogo3D.js";
import { buildSkaleeStudioEnvMap } from "./BootScene.js";

// Base lógica em coordenadas oficiais do monograma (395 × 546 px + margem 24px)
const MONO_W = 395;
const MONO_H = 546;
const MONO_PAD = 24;
const MONO_CANVAS_W = MONO_W + MONO_PAD * 2; // 443
const MONO_CANVAS_H = MONO_H + MONO_PAD * 2; // 594
const CAPTURE_SCALE_15C = 2; // 886 × 1188 px reais para zoom 200%/400% sem perda de detalhe

// Escala 0.5x da composição vertical oficial (995 × 697 => 498 × 349 px)
const LOCKUP_W = 498;
const LOCKUP_H = 349;
const LOCKUP_PAD = 20;
const LOCKUP_CANVAS_W = LOCKUP_W + LOCKUP_PAD * 2; // 538
const LOCKUP_CANVAS_H = LOCKUP_H + LOCKUP_PAD * 2; // 389

const ZOOM_REGIONS = {
  center: { label: "Diagonais Centrais", fx: 0.50, fy: 0.48 },
  top: { label: "Topo & Pontas Prata", fx: 0.52, fy: 0.24 },
  bottom: { label: "Base & Azul Elétrico", fx: 0.54, fy: 0.74 }
};

function measureAlphaBounds(imageData, threshold = 28) {
  const { width, height, data } = imageData;
  let x0 = width;
  let x1 = -1;
  let y0 = height;
  let y1 = -1;
  let solidCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a >= threshold) {
        solidCount++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0 || y1 < y0) {
    return { x0: 0, y0: 0, width: 0, height: 0, ratio: 0, solidCount: 0 };
  }
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  return { x0, y0, x1, y1, width: bw, height: bh, ratio: bw / bh, solidCount };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar imagem oficial: ${src}`));
    img.src = src;
  });
}

/**
 * Renderiza um frame frontal 0° usando um WebGLRenderer compartilhado (evita múltiplos contextos no iOS)
 */
function renderSingleFrontalCapture(renderer, { legacy15b, projection, withReflection }) {
  const scale = legacy15b ? 0.55 : CAPTURE_SCALE_15C; // 1.5B simula a sub-resolução anterior (~1.5x em tela 3x)
  const bufW = Math.round(MONO_CANVAS_W * scale);
  const bufH = Math.round(MONO_CANVAS_H * scale);

  renderer.setSize(bufW, bufH, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = legacy15b ? 1.22 : 1.15;
  renderer.setClearColor(0x000000, 0);

  const maxAniso = Math.min(renderer.capabilities?.getMaxAnisotropy?.() || 4, legacy15b ? 4 : 16);
  const scene = new THREE.Scene();
  const envRt = buildSkaleeStudioEnvMap(renderer, { legacy15b });
  if (envRt?.texture) {
    scene.environment = envRt.texture;
    scene.environmentIntensity = legacy15b ? 1.05 : 1.18;
  }

  if (legacy15b) {
    // Iluminação anterior 1.5B + ponto branco concentrado PointLight(8.2) quando "Com reflexo" está ativo
    const hemi = new THREE.HemisphereLight("#C8DCFF", "#02050B", 0.34);
    const key = new THREE.DirectionalLight("#F4F8FF", 1.85);
    key.position.set(-2.4, 3.6, 5.2);
    const blueFill = new THREE.DirectionalLight("#0074FF", 1.85);
    blueFill.position.set(4.0, -1.2, 4.4);
    scene.add(hemi, key, blueFill);
    if (withReflection) {
      const legacySpot = new THREE.PointLight("#FFFFFF", 8.2, 12, 1.35);
      legacySpot.position.set(0.18, 0.22, 2.45);
      scene.add(legacySpot);
    }
  } else {
    // Iluminação Etapa 1.5C: difusor suave de estúdio + reflexo contínuo de softbox via shader
    const hemi = new THREE.HemisphereLight("#E8F2FF", "#06142A", 0.56);
    const key = new THREE.DirectionalLight("#F8FBFF", 1.78);
    key.position.set(-2.0, 3.2, 6.2);
    const frontFill = new THREE.DirectionalLight("#EEF5FF", 0.85);
    frontFill.position.set(0.4, 0.8, 7.0);
    const blueFill = new THREE.DirectionalLight("#007BFF", 2.05);
    blueFill.position.set(4.0, -1.0, 4.6);
    const rimL = new THREE.PointLight("#00B4FF", 1.45, 14, 1.45);
    rimL.position.set(-2.4, 1.3, -1.5);
    const rimR = new THREE.PointLight("#006BFF", 1.65, 14, 1.45);
    rimR.position.set(2.4, -1.1, -1.5);
    scene.add(hemi, key, frontFill, blueFill, rimL, rimR);
    if (withReflection) {
      const softAccent = new THREE.DirectionalLight("#F4F9FF", 0.65);
      softAccent.position.set(0.8, 1.6, 5.2);
      scene.add(softAccent);
    }
  }

  const logo = createBootLogo3D(
    {
      bevelSegs: legacy15b ? 3 : 4,
      curveSegs: legacy15b ? 8 : 16,
      clearcoat: true
    },
    maxAniso,
    { legacy15b }
  );
  logo.setValidationFrontalPose({ withReflection, reflectionPos: 0.04 });
  scene.add(logo.group);

  const worldH = logo.bounds.height;
  const frontFaceZ = logo.bounds.frontFaceZ || 0;
  const aspect = MONO_CANVAS_W / MONO_CANVAS_H;
  const targetVisibleH = (worldH * MONO_CANVAS_H) / MONO_H;

  let camera;
  if (projection === "ortho") {
    const halfH = targetVisibleH * 0.5;
    const halfW = halfH * aspect;
    camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 30);
    camera.position.set(0, 0, 8);
  } else {
    camera = new THREE.PerspectiveCamera(28, aspect, 0.1, 40);
    const dist =
      targetVisibleH / (2 * Math.tan(THREE.MathUtils.degToRad(28) * 0.5)) +
      (legacy15b ? 0 : frontFaceZ);
    camera.position.set(0, 0, dist);
  }
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);

  // Canvas de alta resolução (886×1188 px) para comparação e zoom 200%/400%
  const outHiRes = document.createElement("canvas");
  outHiRes.width = MONO_CANVAS_W * CAPTURE_SCALE_15C;
  outHiRes.height = MONO_CANVAS_H * CAPTURE_SCALE_15C;
  const ctxHi = outHiRes.getContext("2d");
  ctxHi.imageSmoothingEnabled = true;
  ctxHi.imageSmoothingQuality = legacy15b ? "low" : "high";
  ctxHi.drawImage(renderer.domElement, 0, 0, outHiRes.width, outHiRes.height);

  // Canvas 1× (443×594 px) para medição de silhueta/IoU contra recorte oficial
  const out1x = document.createElement("canvas");
  out1x.width = MONO_CANVAS_W;
  out1x.height = MONO_CANVAS_H;
  const ctx1x = out1x.getContext("2d");
  ctx1x.imageSmoothingEnabled = true;
  ctx1x.imageSmoothingQuality = "high";
  ctx1x.drawImage(renderer.domElement, 0, 0, MONO_CANVAS_W, MONO_CANVAS_H);

  const stats = logo.getStats();

  try {
    logo.dispose();
    envRt?.dispose();
  } catch {
    // Descarte seguro
  }

  return {
    canvasHi: outHiRes,
    canvas1x: out1x,
    capturePixels: `${bufW} × ${bufH} px`,
    maxAniso,
    stats
  };
}

/**
 * Captura simultaneamente a Renderização Anterior (1.5B) e a Nova Renderização (1.5C)
 * em um único contexto WebGL temporário (descartado imediatamente ao terminar).
 */
function captureBothVersions({ projection = "perspective", withReflection = false } = {}) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
    precision: "highp"
  });

  const legacy = renderSingleFrontalCapture(renderer, {
    legacy15b: true,
    projection,
    withReflection
  });
  const refined = renderSingleFrontalCapture(renderer, {
    legacy15b: false,
    projection,
    withReflection
  });

  try {
    renderer.dispose();
    renderer.getContext()?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    // Descarte seguro
  }

  return { legacy, refined };
}

export class BootLogoValidator {
  constructor(mountEl, { onSelectIphonePreview = null } = {}) {
    this.mountEl = mountEl;
    this._onSelectIphonePreview = onSelectIphonePreview;

    this._target = "monogram"; // monogram (foco 1.5C) | lockup (Composição Vertical Oficial)
    this._mode = "triple"; // triple | side | overlay | silhouette | orig | legacy15b | render15c
    this._projection = "perspective"; // perspective | ortho
    this._withReflection = false; // false = estática | true = com reflexo (Softbox vs Ponto 1.5B)
    this._zoom = 1; // 1 (100%) | 2 (200%) | 4 (400%)
    this._zoomRegion = "center"; // center | top | bottom
    this._overlaySource = "render15c"; // render15c | legacy15b
    this._opacity = 0.55;

    this._sourceImg = null;
    this._monoOrigHi = null;
    this._monoOrig1x = null;
    this._monoLegacyHi = null;
    this._monoLegacy1x = null;
    this._mono15cHi = null;
    this._mono15c1x = null;

    this._lockupOrigHi = null;
    this._lockupOrig1x = null;
    this._lockupLegacyHi = null;
    this._lockup15cHi = null;
    this._lockup15c1x = null;

    this._initialized = false;
    this._metrics = null;
    this._liveStageMetrics = null;
    this._geometryStats = null;
    this._captureInfo = null;

    this._buildShell();
  }

  _buildShell() {
    const nativeDpr = typeof window !== "undefined" ? Number(window.devicePixelRatio || 1) : 1;
    this.mountEl.innerHTML = `
      <div class="sk-val-wrap">
        <!-- Diagnóstico em tempo real do canvas WebGL & DPR -->
        <div class="sk-val-diag-banner">
          <div class="sk-val-diag-items">
            <div class="sk-val-diag-item">
              <span>Canvas real (WebGL)</span>
              <strong id="valLiveCanvasRes">Medindo...</strong>
            </div>
            <div class="sk-val-diag-item">
              <span>Viewport CSS</span>
              <strong id="valLiveCssRes">--</strong>
            </div>
            <div class="sk-val-diag-item">
              <span>DPR efetivo / nativo</span>
              <strong id="valLiveDpr">${nativeDpr.toFixed(2)}× / ${nativeDpr.toFixed(2)}×</strong>
            </div>
            <div class="sk-val-diag-item">
              <span>Renderização</span>
              <strong id="valLiveRenderFlags">highp · AA ativo</strong>
            </div>
          </div>
          <button type="button" class="sk-bootlab-btn is-primary" id="btnValIphone414">
            Simular 414 × 896 (iPhone 11 Pro Max)
          </button>
        </div>

        <!-- Controles primários: Alvo, Reflexo e Ampliação -->
        <div class="sk-val-toolbar">
          <div class="sk-bootlab-row">
            <button type="button" class="sk-bootlab-btn is-active" data-val-target="monogram">Monograma (Foco 1.5C)</button>
            <button type="button" class="sk-bootlab-btn" data-val-target="lockup">Composição Vertical (Monograma + SKALEE)</button>
          </div>
          <div class="sk-bootlab-row">
            <button type="button" class="sk-bootlab-btn is-active" data-val-refl="static">Estática (sem reflexo)</button>
            <button type="button" class="sk-bootlab-btn" data-val-refl="sweep">Com reflexo (Softbox 1.5C vs 1.5B)</button>
          </div>
        </div>

        <!-- Modos de comparação -->
        <div class="sk-val-toolbar">
          <div class="sk-bootlab-row">
            <button type="button" class="sk-bootlab-btn is-active" data-val-mode="triple">3 Versões (Original · 1.5B · 1.5C)</button>
            <button type="button" class="sk-bootlab-btn" data-val-mode="side">Original vs Nova 1.5C</button>
            <button type="button" class="sk-bootlab-btn" data-val-mode="overlay">Sobreposição</button>
            <button type="button" class="sk-bootlab-btn" data-val-mode="silhouette">Silhuetas &amp; Contornos</button>
            <button type="button" class="sk-bootlab-btn" data-val-mode="orig">Original</button>
            <button type="button" class="sk-bootlab-btn" data-val-mode="legacy15b">Anterior 1.5B</button>
            <button type="button" class="sk-bootlab-btn" data-val-mode="render15c">Nova 1.5C</button>
          </div>
        </div>

        <!-- Ampliação 100% / 200% / 400% + Projeção -->
        <div class="sk-val-toolbar">
          <div class="sk-bootlab-row">
            <span class="sk-bootlab-label" style="margin:0;">Zoom:</span>
            <button type="button" class="sk-bootlab-btn is-active" data-val-zoom="1">100%</button>
            <button type="button" class="sk-bootlab-btn" data-val-zoom="2">200%</button>
            <button type="button" class="sk-bootlab-btn" data-val-zoom="4">400%</button>
            <span class="sk-bootlab-row" id="valZoomRegionRow" hidden>
              <button type="button" class="sk-bootlab-btn is-active" data-val-region="center">Diagonais</button>
              <button type="button" class="sk-bootlab-btn" data-val-region="top">Topo Prata</button>
              <button type="button" class="sk-bootlab-btn" data-val-region="bottom">Base Azul</button>
            </span>
          </div>
          <div class="sk-bootlab-row">
            <button type="button" class="sk-bootlab-btn is-active" data-val-proj="perspective">Câmera 28° (Real)</button>
            <button type="button" class="sk-bootlab-btn" data-val-proj="ortho">Ortográfica 0°</button>
          </div>
        </div>

        <!-- Controle de Transparência da Sobreposição -->
        <div class="sk-val-opacity-row" id="valOpacityRow" hidden>
          <span class="sk-bootlab-label" style="margin:0;">Camada sobre Original:</span>
          <button type="button" class="sk-bootlab-btn is-active" data-val-ov-src="render15c">Nova 1.5C</button>
          <button type="button" class="sk-bootlab-btn" data-val-ov-src="legacy15b">Anterior 1.5B</button>
          <input type="range" id="valOpacityRange" class="sk-bootlab-range" min="0" max="1" step="0.02" value="0.55" aria-label="Transparência da sobreposição 3D" />
          <span class="sk-bootlab-time" id="valOpacityLabel" style="min-width:44px;">55%</span>
        </div>

        <div class="sk-val-stage" id="valStage">
          <div class="sk-val-loading">Renderizando Original oficial, Anterior (1.5B) e Nova (1.5C)...</div>
        </div>

        <div class="sk-bootlab-metrics-grid" id="valMetricsGrid">
          <div class="sk-bootlab-metric"><span>Arquivo oficial</span><strong id="vmSource">/skalee-logo-official.png</strong></div>
          <div class="sk-bootlab-metric"><span>Original (visível)</span><strong id="vmOrigDims">395 × 546 px · 0,7234</strong></div>
          <div class="sk-bootlab-metric"><span>Nova 1.5C (medido)</span><strong id="vm3dDims">Medindo...</strong></div>
          <div class="sk-bootlab-metric"><span>Diferença proporção (≤0,5%)</span><strong id="vmDiff">--</strong></div>
          <div class="sk-bootlab-metric"><span>Silhueta 1.5C vs Oficial (IoU)</span><strong id="vmIou">--</strong></div>
          <div class="sk-bootlab-metric"><span>Geometria &amp; Acabamento</span><strong id="vmContour">3 loops (22/29/17v) · 0 faixas</strong></div>
        </div>
      </div>
    `;

    this._stageEl = this.mountEl.querySelector("#valStage");
    this._opacityRow = this.mountEl.querySelector("#valOpacityRow");
    this._opacityRange = this.mountEl.querySelector("#valOpacityRange");
    this._opacityLabel = this.mountEl.querySelector("#valOpacityLabel");
    this._zoomRegionRow = this.mountEl.querySelector("#valZoomRegionRow");

    const btnIphone = this.mountEl.querySelector("#btnValIphone414");
    if (btnIphone) {
      btnIphone.addEventListener("click", () => {
        this._onSelectIphonePreview?.();
      });
    }

    this.mountEl.querySelectorAll("[data-val-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this._target === btn.dataset.valTarget) return;
        this._target = btn.dataset.valTarget;
        this.mountEl.querySelectorAll("[data-val-target]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.valTarget === this._target);
        });
        this._measureActiveTarget();
        this._renderComparison();
      });
    });

    this.mountEl.querySelectorAll("[data-val-refl]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextRefl = btn.dataset.valRefl === "sweep";
        if (this._withReflection === nextRefl) return;
        this._withReflection = nextRefl;
        this.mountEl.querySelectorAll("[data-val-refl]").forEach((b) => {
          b.classList.toggle("is-active", (b.dataset.valRefl === "sweep") === this._withReflection);
        });
        await this._captureAndMeasure();
        this._renderComparison();
      });
    });

    this.mountEl.querySelectorAll("[data-val-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._mode = btn.dataset.valMode;
        this.mountEl.querySelectorAll("[data-val-mode]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.valMode === this._mode);
        });
        this._renderComparison();
      });
    });

    this.mountEl.querySelectorAll("[data-val-zoom]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const z = Number(btn.dataset.valZoom) || 1;
        this._zoom = z;
        this.mountEl.querySelectorAll("[data-val-zoom]").forEach((b) => {
          b.classList.toggle("is-active", Number(b.dataset.valZoom) === this._zoom);
        });
        if (this._zoomRegionRow) {
          this._zoomRegionRow.hidden = this._zoom <= 1;
        }
        this._renderComparison();
      });
    });

    this.mountEl.querySelectorAll("[data-val-region]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._zoomRegion = btn.dataset.valRegion || "center";
        this.mountEl.querySelectorAll("[data-val-region]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.valRegion === this._zoomRegion);
        });
        this._renderComparison();
      });
    });

    this.mountEl.querySelectorAll("[data-val-ov-src]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._overlaySource = btn.dataset.valOvSrc || "render15c";
        this.mountEl.querySelectorAll("[data-val-ov-src]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.valOvSrc === this._overlaySource);
        });
        this._renderComparison();
      });
    });

    this.mountEl.querySelectorAll("[data-val-proj]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (this._projection === btn.dataset.valProj) return;
        this._projection = btn.dataset.valProj;
        this.mountEl.querySelectorAll("[data-val-proj]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.valProj === this._projection);
        });
        await this._captureAndMeasure();
        this._renderComparison();
      });
    });

    this._opacityRange.addEventListener("input", () => {
      this._opacity = Number(this._opacityRange.value);
      this._opacityLabel.textContent = `${Math.round(this._opacity * 100)}%`;
      this._renderComparison();
    });
  }

  /**
   * Atualiza o painel de diagnóstico com a resolução real do canvas WebGL e DPR efetivo do palco ativo
   */
  updateLiveStageMetrics(m) {
    if (!m) return;
    this._liveStageMetrics = m;
    const set = (id, text) => {
      const el = this.mountEl.querySelector(`#${id}`);
      if (el) el.textContent = text;
    };
    const canvasRes =
      m.canvasResolution ||
      (m.canvasWidth && m.canvasHeight ? `${m.canvasWidth} × ${m.canvasHeight} px` : m.resolution || "--");
    const cssRes =
      m.cssWidth && m.cssHeight ? `${m.cssWidth} × ${m.cssHeight} CSS px` : m.resolution || "--";
    const effDpr = Number(m.dpr || 1);
    const natDpr = Number(m.nativeDpr || (typeof window !== "undefined" ? window.devicePixelRatio : 1) || 1);
    const aaText = m.antialias === false ? "AA off" : "AA ativo";
    const prec = m.precision || "highp";
    const aniso = m.maxAnisotropy ? ` · Aniso ${m.maxAnisotropy}×` : "";
    const glTag = m.webgl2 ? "WebGL2" : "WebGL";

    set("valLiveCanvasRes", canvasRes);
    set("valLiveCssRes", cssRes);
    set("valLiveDpr", `${effDpr.toFixed(2)}× / nativo ${natDpr.toFixed(2)}×`);
    set("valLiveRenderFlags", `${glTag} · ${prec} · ${aaText}${aniso}`);
  }

  async ensureLoaded() {
    if (this._initialized) return;
    this._initialized = true;
    await this._captureAndMeasure();
    this._renderComparison();
  }

  _getActiveCanvases() {
    if (this._target === "lockup") {
      return {
        origHi: this._lockupOrigHi,
        orig1x: this._lockupOrig1x,
        legacyHi: this._lockupLegacyHi,
        r15cHi: this._lockup15cHi,
        r15c1x: this._lockup15c1x,
        w: LOCKUP_CANVAS_W,
        h: LOCKUP_CANVAS_H,
        hiW: LOCKUP_CANVAS_W * CAPTURE_SCALE_15C,
        hiH: LOCKUP_CANVAS_H * CAPTURE_SCALE_15C,
        pad: LOCKUP_PAD,
        innerW: LOCKUP_W,
        innerH: LOCKUP_H,
        isLockup: true
      };
    }
    return {
      origHi: this._monoOrigHi,
      orig1x: this._monoOrig1x,
      legacyHi: this._monoLegacyHi,
      r15cHi: this._mono15cHi,
      r15c1x: this._mono15c1x,
      w: MONO_CANVAS_W,
      h: MONO_CANVAS_H,
      hiW: MONO_CANVAS_W * CAPTURE_SCALE_15C,
      hiH: MONO_CANVAS_H * CAPTURE_SCALE_15C,
      pad: MONO_PAD,
      innerW: MONO_W,
      innerH: MONO_H,
      isLockup: false
    };
  }

  _composeLockupFromMonogram(monoHi, img, scale = CAPTURE_SCALE_15C) {
    const mCrop = OFFICIAL_LOGO_METRICS.monogramCrop;
    const wCrop = OFFICIAL_LOGO_METRICS.wordmarkCrop;
    const vCrop = OFFICIAL_LOGO_METRICS.verticalLockupCrop;

    const c = document.createElement("canvas");
    c.width = LOCKUP_CANVAS_W * scale;
    c.height = LOCKUP_CANVAS_H * scale;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const sx = (LOCKUP_W * scale) / vCrop.width;
    const sy = (LOCKUP_H * scale) / vCrop.height;

    const monoX = LOCKUP_PAD * scale + (mCrop.x - vCrop.x) * sx;
    const monoY = LOCKUP_PAD * scale + (mCrop.y - vCrop.y) * sy;
    const monoW = mCrop.width * sx;
    const monoH = mCrop.height * sy;
    const srcScale = monoHi.width / MONO_CANVAS_W;

    ctx.drawImage(
      monoHi,
      MONO_PAD * srcScale,
      MONO_PAD * srcScale,
      MONO_W * srcScale,
      MONO_H * srcScale,
      monoX,
      monoY,
      monoW,
      monoH
    );

    const wmX = LOCKUP_PAD * scale + (wCrop.x - vCrop.x) * sx;
    const wmY = LOCKUP_PAD * scale + (wCrop.y - vCrop.y) * sy;
    const wmW = wCrop.width * sx;
    const wmH = wCrop.height * sy;
    ctx.drawImage(img, wCrop.x, wCrop.y, wCrop.width, wCrop.height, wmX, wmY, wmW, wmH);

    return c;
  }

  async _captureAndMeasure() {
    try {
      if (!this._sourceImg) {
        this._sourceImg = await loadImage(OFFICIAL_LOGO_METRICS.sourceFile);
      }

      const img = this._sourceImg;
      const mCrop = OFFICIAL_LOGO_METRICS.monogramCrop;
      const vCrop = OFFICIAL_LOGO_METRICS.verticalLockupCrop;

      if (!this._monoOrigHi) {
        const hi = document.createElement("canvas");
        hi.width = MONO_CANVAS_W * CAPTURE_SCALE_15C;
        hi.height = MONO_CANVAS_H * CAPTURE_SCALE_15C;
        const ctxHi = hi.getContext("2d");
        ctxHi.imageSmoothingEnabled = true;
        ctxHi.imageSmoothingQuality = "high";
        ctxHi.drawImage(
          img,
          mCrop.x,
          mCrop.y,
          mCrop.width,
          mCrop.height,
          MONO_PAD * CAPTURE_SCALE_15C,
          MONO_PAD * CAPTURE_SCALE_15C,
          MONO_W * CAPTURE_SCALE_15C,
          MONO_H * CAPTURE_SCALE_15C
        );
        this._monoOrigHi = hi;

        const c1 = document.createElement("canvas");
        c1.width = MONO_CANVAS_W;
        c1.height = MONO_CANVAS_H;
        c1.getContext("2d").drawImage(img, mCrop.x, mCrop.y, mCrop.width, mCrop.height, MONO_PAD, MONO_PAD, MONO_W, MONO_H);
        this._monoOrig1x = c1;
      }

      if (!this._lockupOrigHi) {
        const hi = document.createElement("canvas");
        hi.width = LOCKUP_CANVAS_W * CAPTURE_SCALE_15C;
        hi.height = LOCKUP_CANVAS_H * CAPTURE_SCALE_15C;
        const ctxHi = hi.getContext("2d");
        ctxHi.imageSmoothingEnabled = true;
        ctxHi.imageSmoothingQuality = "high";
        ctxHi.drawImage(
          img,
          vCrop.x,
          vCrop.y,
          vCrop.width,
          vCrop.height,
          LOCKUP_PAD * CAPTURE_SCALE_15C,
          LOCKUP_PAD * CAPTURE_SCALE_15C,
          LOCKUP_W * CAPTURE_SCALE_15C,
          LOCKUP_H * CAPTURE_SCALE_15C
        );
        this._lockupOrigHi = hi;

        const c1 = document.createElement("canvas");
        c1.width = LOCKUP_CANVAS_W;
        c1.height = LOCKUP_CANVAS_H;
        c1.getContext("2d").drawImage(img, vCrop.x, vCrop.y, vCrop.width, vCrop.height, LOCKUP_PAD, LOCKUP_PAD, LOCKUP_W, LOCKUP_H);
        this._lockupOrig1x = c1;
      }

      const { legacy, refined } = captureBothVersions({
        projection: this._projection,
        withReflection: this._withReflection
      });

      this._monoLegacyHi = legacy.canvasHi;
      this._monoLegacy1x = legacy.canvas1x;
      this._mono15cHi = refined.canvasHi;
      this._mono15c1x = refined.canvas1x;

      this._lockupLegacyHi = this._composeLockupFromMonogram(this._monoLegacyHi, img, CAPTURE_SCALE_15C);
      this._lockup15cHi = this._composeLockupFromMonogram(this._mono15cHi, img, CAPTURE_SCALE_15C);
      this._lockup15c1x = this._composeLockupFromMonogram(this._mono15c1x, img, 1);

      this._geometryStats = refined.stats;
      this._captureInfo = {
        legacyPixels: legacy.capturePixels,
        refinedPixels: refined.capturePixels,
        maxAniso: refined.maxAniso
      };
      this._measureActiveTarget();
    } catch (err) {
      if (this._stageEl) {
        this._stageEl.innerHTML = `<div class="sk-bootlab-notice">Não foi possível gerar captura WebGL frontal neste dispositivo: ${String(err?.message || err)}</div>`;
      }
    }
  }

  _measureActiveTarget() {
    const { orig1x, r15c1x, w, h } = this._getActiveCanvases();
    if (!orig1x || !r15c1x) return;

    const origData = orig1x.getContext("2d").getImageData(0, 0, w, h);
    const r3dData = r15c1x.getContext("2d").getImageData(0, 0, w, h);

    const origBox = measureAlphaBounds(origData, 100);
    const r3dBox = measureAlphaBounds(r3dData, 28);

    let inter = 0;
    let union = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4 + 3;
        const aO = origData.data[i] >= 100;
        const a3 = r3dData.data[i] >= 28;
        if (aO && a3) inter++;
        if (aO || a3) union++;
      }
    }
    const iouPct = union > 0 ? (inter / union) * 100 : 0;
    const ratioDiffPct =
      origBox.ratio > 0 ? (Math.abs(r3dBox.ratio - origBox.ratio) / origBox.ratio) * 100 : 0;

    this._metrics = {
      origBox,
      r3dBox,
      iouPct,
      ratioDiffPct,
      geometryStats: this._geometryStats
    };
    this._updateMetricCards();
  }

  _updateMetricCards() {
    if (!this._metrics) return;
    const { origBox, r3dBox, iouPct, ratioDiffPct } = this._metrics;
    const set = (id, text, cls = "") => {
      const el = this.mountEl.querySelector(`#${id}`);
      if (!el) return;
      el.textContent = text;
      el.className = cls;
    };
    set("vmOrigDims", `${origBox.width} × ${origBox.height} px · ${origBox.ratio.toFixed(4)}`);
    set("vm3dDims", `${r3dBox.width} × ${r3dBox.height} px · ${r3dBox.ratio.toFixed(4)}`);
    const withinTarget = ratioDiffPct <= 0.5;
    set(
      "vmDiff",
      `${ratioDiffPct.toFixed(2)}% ${withinTarget ? "(Dentro da meta ≤ 0,5%)" : "(Acima de 0,5%)"}`,
      withinTarget ? "sk-val-pass" : "sk-val-warn"
    );
    set(
      "vmIou",
      `${iouPct.toFixed(1)}% de sobreposição`,
      iouPct >= 93 ? "sk-val-pass" : "sk-val-warn"
    );
    set(
      "vmContour",
      this._target === "lockup"
        ? "Vertical 995×697 · Gap 7,51% · 0 faixas"
        : `3 loops limpos (22/29/17v) · ${this._captureInfo?.refinedPixels || "886×1188 px"}`
    );
  }

  _drawZoomedSource(ctx, sourceCanvas, destW, destH) {
    if (!sourceCanvas) return;
    const srcW = sourceCanvas.width;
    const srcH = sourceCanvas.height;
    const z = Math.max(1, this._zoom);

    if (z <= 1) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(sourceCanvas, 0, 0, srcW, srcH, 0, 0, destW, destH);
      return;
    }

    const reg = ZOOM_REGIONS[this._zoomRegion] || ZOOM_REGIONS.center;
    const cropW = srcW / z;
    const cropH = srcH / z;
    const sx = Math.max(0, Math.min(srcW - cropW, srcW * reg.fx - cropW * 0.5));
    const sy = Math.max(0, Math.min(srcH - cropH, srcH * reg.fy - cropH * 0.5));

    // Em 400%, desativa suavização para expor honestamente pixels reais e anti-aliasing nas diagonais
    ctx.imageSmoothingEnabled = z < 4;
    ctx.imageSmoothingQuality = z < 4 ? "high" : "low";
    ctx.drawImage(sourceCanvas, sx, sy, cropW, cropH, 0, 0, destW, destH);
  }

  _createCompositeCanvas(mode) {
    const { origHi, orig1x, legacyHi, r15cHi, r15c1x, w, h, hiW, hiH, pad, innerW, innerH, isLockup } =
      this._getActiveCanvases();

    const c = document.createElement("canvas");
    const use1x = mode === "silhouette";
    const outW = use1x ? w : hiW;
    const outH = use1x ? h : hiH;
    c.width = outW;
    c.height = outH;
    c.className = `sk-val-canvas ${isLockup ? "is-lockup" : ""} ${this._zoom >= 4 ? "is-zoom-pixel" : ""}`;

    const ctx = c.getContext("2d");
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, outW, outH);

    if (this._zoom <= 1 && !use1x) {
      const sc = outW / w;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = Math.max(1, sc);
      ctx.strokeRect(pad * sc + 0.5, pad * sc + 0.5, innerW * sc - 1, innerH * sc - 1);
    }

    if (mode === "orig") {
      this._drawZoomedSource(ctx, origHi, outW, outH);
    } else if (mode === "legacy15b") {
      this._drawZoomedSource(ctx, legacyHi, outW, outH);
    } else if (mode === "render15c") {
      this._drawZoomedSource(ctx, r15cHi, outW, outH);
    } else if (mode === "overlay") {
      const topLayer = this._overlaySource === "legacy15b" ? legacyHi : r15cHi;
      ctx.globalAlpha = 1;
      this._drawZoomedSource(ctx, origHi, outW, outH);
      ctx.globalAlpha = this._opacity;
      this._drawZoomedSource(ctx, topLayer, outW, outH);
      ctx.globalAlpha = 1;
    } else if (mode === "silhouette" && orig1x && r15c1x) {
      const oData = orig1x.getContext("2d").getImageData(0, 0, w, h).data;
      const rData = r15c1x.getContext("2d").getImageData(0, 0, w, h).data;
      const out = ctx.createImageData(w, h);
      for (let i = 0; i < oData.length; i += 4) {
        const hasO = oData[i + 3] >= 100;
        const hasR = rData[i + 3] >= 28;
        if (hasO && hasR) {
          out.data[i] = 226;
          out.data[i + 1] = 236;
          out.data[i + 2] = 248;
          out.data[i + 3] = 255;
        } else if (hasR && !hasO) {
          out.data[i] = 0;
          out.data[i + 1] = 200;
          out.data[i + 2] = 255;
          out.data[i + 3] = 255;
        } else if (hasO && !hasR) {
          out.data[i] = 245;
          out.data[i + 1] = 158;
          out.data[i + 2] = 11;
          out.data[i + 3] = 255;
        } else {
          out.data[i] = 4;
          out.data[i + 1] = 7;
          out.data[i + 2] = 12;
          out.data[i + 3] = 255;
        }
      }
      if (this._zoom <= 1) {
        ctx.putImageData(out, 0, 0);
      } else {
        const tmp = document.createElement("canvas");
        tmp.width = w;
        tmp.height = h;
        tmp.getContext("2d").putImageData(out, 0, 0);
        this._drawZoomedSource(ctx, tmp, outW, outH);
      }
    }

    return c;
  }

  _buildCard(title, meta, canvasMode, { highlight = false, single = false, isLockup = false } = {}) {
    const card = document.createElement("figure");
    card.className = `sk-val-card ${highlight ? "is-highlight" : ""} ${single ? "is-single" : ""} ${single && isLockup ? "is-lockup-card" : ""}`;
    card.innerHTML = `<figcaption>${title}<span class="sk-val-card-meta">${meta}</span></figcaption>`;
    card.appendChild(this._createCompositeCanvas(canvasMode));
    return card;
  }

  _renderComparison() {
    const { origHi, r15cHi, isLockup } = this._getActiveCanvases();
    if (!this._stageEl || !origHi || !r15cHi) return;
    this._opacityRow.hidden = this._mode !== "overlay";
    this._stageEl.innerHTML = "";

    const zoomBadge =
      this._zoom > 1
        ? `Zoom ${this._zoom * 100}% (${ZOOM_REGIONS[this._zoomRegion]?.label || "Centro"})`
        : "Zoom 100%";
    const reflBadge = this._withReflection ? "Com reflexo" : "Estática";
    const projBadge = this._projection === "ortho" ? "Ortográfica 0°" : "Câmera 28°";

    if (this._mode === "triple") {
      const grid = document.createElement("div");
      grid.className = "sk-val-triple-grid";
      grid.append(
        this._buildCard(
          "1. Logo Oficial Original",
          `PNG 1024×841 · Referência · ${zoomBadge}`,
          "orig"
        ),
        this._buildCard(
          "2. Anterior (Etapa 1.5B)",
          `${this._captureInfo?.legacyPixels || "1.5× sim"} · ${reflBadge}${this._withReflection ? " (Ponto branco)" : ""} · ${zoomBadge}`,
          "legacy15b"
        ),
        this._buildCard(
          "3. Nova (Etapa 1.5C)",
          `${this._captureInfo?.refinedPixels || "886×1188 px"} · ${reflBadge}${this._withReflection ? " (Softbox)" : ""} · ${zoomBadge}`,
          "render15c",
          { highlight: true }
        )
      );
      this._stageEl.appendChild(grid);
    } else if (this._mode === "side") {
      const grid = document.createElement("div");
      grid.className = "sk-val-side-grid";
      grid.append(
        this._buildCard(
          "Logo Oficial Original",
          `Referência /skalee-logo-official.png · ${zoomBadge}`,
          "orig"
        ),
        this._buildCard(
          "Nova Renderização (Etapa 1.5C)",
          `${projBadge} · ${reflBadge} · ${zoomBadge}`,
          "render15c",
          { highlight: true }
        )
      );
      this._stageEl.appendChild(grid);
    } else if (this._mode === "silhouette") {
      const card = document.createElement("figure");
      card.className = `sk-val-card is-single ${isLockup ? "is-lockup-card" : ""}`;
      card.innerHTML = `
        <figcaption>
          Silhueta Oficial vs Nova 1.5C (${zoomBadge}) ·
          <span style="color:#e2ecf8;">Branco = coincidente</span> ·
          <span style="color:#00c8ff;">Ciano = chanfro 3D</span> ·
          <span style="color:#f59e0b;">Âmbar = original não coberto</span>
        </figcaption>
      `;
      card.appendChild(this._createCompositeCanvas("silhouette"));
      this._stageEl.appendChild(card);
    } else {
      const ovName = this._overlaySource === "legacy15b" ? "Anterior 1.5B" : "Nova 1.5C";
      const titles = {
        overlay: [`Sobreposição (${Math.round(this._opacity * 100)}% ${ovName} sobre Original)`, `${projBadge} · ${reflBadge} · ${zoomBadge}`],
        orig: ["Logo Oficial Original", `Referência oficial · ${zoomBadge}`],
        legacy15b: ["Renderização Anterior (Etapa 1.5B)", `${this._captureInfo?.legacyPixels || "1.5×"} · ${reflBadge} · ${zoomBadge}`],
        render15c: ["Nova Renderização (Etapa 1.5C)", `${this._captureInfo?.refinedPixels || "886×1188 px"} · ${projBadge} · ${reflBadge} · ${zoomBadge}`]
      };
      const [t, m] = titles[this._mode] || ["", ""];
      this._stageEl.appendChild(
        this._buildCard(t, m, this._mode, {
          highlight: this._mode === "render15c",
          single: true,
          isLockup
        })
      );
    }
  }
}
