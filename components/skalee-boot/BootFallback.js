/**
 * BootFallback.js — Renderizador Oficial 2D de Alta Fidelidade da Logo Skalee (Etapa 1.5D)
 *
 * Reutiliza exatamente o mecanismo visual aprovado na homologação no iPhone 11 Pro Max:
 * - Monograma oficial em alta nitidez (/skalee-symbol-transparent.png) preservando proporção,
 *   prata metálico e azul elétrico sem serrilhados ou distorção de malha
 * - Varredura metálica mascarada exatamente na silhueta do monograma (zero vazamento no fundo preto)
 * - Partículas microscópicas e névoa azul profunda da composição oficial 5,0s
 * - Opera de forma 100% independente do Skalito (não desativa WebGL do mascote)
 */

import { clamp01, smoothstep } from "./BootTimeline.js";
import { OFFICIAL_LOGO_METRICS } from "./BootLogo3D.js";

export class BootFallbackStage {
  constructor(container, { variant = "skalee_hybrid" } = {}) {
    this.container = container;
    this.variant = variant || "skalee_hybrid";
    this._root = null;
    this._mist = null;
    this._particles = null;
    this._logoBox = null;
    this._sweep = null;
    this._width = 360;
    this._height = 640;
    this._layout = null;
    this._build();
  }

  setVariant(variant) {
    this.variant = variant || "skalee_hybrid";
    this.resize(this._width, this._height);
  }

  _build() {
    const root = document.createElement("div");
    root.className = "sk-boot-fallback-stage";
    root.setAttribute("aria-hidden", "true");

    const stars = [];
    let seed = 0x918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 24; i++) {
      const x = (rand() * 92 + 4).toFixed(1);
      const y = (rand() * 88 + 6).toFixed(1);
      const sz = (1.2 + rand() * 1.8).toFixed(1);
      const op = (0.25 + rand() * 0.5).toFixed(2);
      stars.push(`<span class="sk-boot-fb-star" style="left:${x}%;top:${y}%;width:${sz}px;height:${sz}px;opacity:${op}"></span>`);
    }

    root.innerHTML = `
      <div class="sk-boot-fb-mist"></div>
      <div class="sk-boot-fb-particles">${stars.join("")}</div>
      <div class="sk-boot-fb-logo-wrap">
        <div class="sk-boot-fb-symbol-shell">
          <img
            src="/skalee-symbol-transparent.png"
            alt="Monograma oficial Skalee"
            class="sk-boot-fb-symbol-img"
            decoding="async"
          />
          <div class="sk-boot-fb-sweep-mask">
            <div class="sk-boot-fb-sweep"></div>
          </div>
        </div>
      </div>
    `;

    this.container.appendChild(root);
    this._root = root;
    this._mist = root.querySelector(".sk-boot-fb-mist");
    this._particles = root.querySelector(".sk-boot-fb-particles");
    this._logoBox = root.querySelector(".sk-boot-fb-logo-wrap");
    this._sweep = root.querySelector(".sk-boot-fb-sweep");
    this.resize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
  }

  computeResponsiveLayout(width, height, variant = this.variant) {
    const w = Math.max(240, width || 360);
    const h = Math.max(240, height || 640);
    const aspect = w / h;
    const isPortrait = aspect < 0.85;
    const isMetallic = variant === "metallic_reveal";
    const targetEnsembleWidthFrac = isPortrait
      ? (isMetallic ? 0.62 : 0.60)
      : (isMetallic ? 0.31 : 0.30);
    const lockupWidthMultiplier = isMetallic
      ? OFFICIAL_LOGO_METRICS.wordmarkToMonogramWidthRatio
      : 2.08;
    const monoRatio = OFFICIAL_LOGO_METRICS.monogramRatio;
    const wordmarkAspect = isMetallic ? OFFICIAL_LOGO_METRICS.wordmarkRatio : 560 / 170;
    const maxTotalBrandHeightPx = h * (isMetallic ? (isPortrait ? 0.52 : 0.54) : (isPortrait ? 0.44 : 0.48));

    let wordmarkWidthPx = w * targetEnsembleWidthFrac;
    let monogramWidthPx = wordmarkWidthPx / lockupWidthMultiplier;
    let monogramHeightPx = monogramWidthPx / monoRatio;

    const gapPxAt = (mH) =>
      isMetallic ? mH * OFFICIAL_LOGO_METRICS.gapToMonogramHeightRatio : Math.max(10, mH * 0.11);
    const totalH = monogramHeightPx + gapPxAt(monogramHeightPx) + wordmarkWidthPx / wordmarkAspect;
    if (totalH > maxTotalBrandHeightPx) {
      const shrink = maxTotalBrandHeightPx / totalH;
      wordmarkWidthPx *= shrink;
      monogramWidthPx *= shrink;
      monogramHeightPx *= shrink;
    }

    const gapPx = gapPxAt(monogramHeightPx);
    const wordmarkHeightPx = wordmarkWidthPx / wordmarkAspect;
    const ensembleHeightPx = monogramHeightPx + gapPx + wordmarkHeightPx;
    const ensembleTopPx = (h - ensembleHeightPx) * (isMetallic ? 0.50 : 0.42);
    const monogramCenterYPx = ensembleTopPx + monogramHeightPx * 0.5;
    const wordmarkTopPx = ensembleTopPx + monogramHeightPx + gapPx;

    return {
      variant,
      width: w,
      height: h,
      aspect,
      isPortrait,
      monogramWidthPx,
      monogramHeightPx,
      monogramCenterYPx,
      wordmarkWidthPx,
      wordmarkHeightPx,
      wordmarkTopPx,
      ensembleTopPx,
      ensembleHeightPx,
      gapPx,
      ensembleWidthPct: (wordmarkWidthPx / w) * 100,
      monogramWidthPct: (monogramWidthPx / w) * 100,
      projectedRatio: monogramWidthPx / monogramHeightPx,
      lockupRatio: wordmarkWidthPx / ensembleHeightPx
    };
  }

  resize(width, height) {
    this._width = Math.max(240, Math.round(width || 360));
    this._height = Math.max(240, Math.round(height || 640));
    this._layout = this.computeResponsiveLayout(this._width, this._height, this.variant);
    if (this._logoBox && this._layout) {
      this._logoBox.style.width = `${this._layout.monogramWidthPx.toFixed(1)}px`;
      this._logoBox.style.height = `${this._layout.monogramHeightPx.toFixed(1)}px`;
      this._logoBox.style.top = `${this._layout.monogramCenterYPx.toFixed(1)}px`;
    }
  }

  getLayoutSnapshot() {
    return this._layout || this.computeResponsiveLayout(this._width, this._height, this.variant);
  }

  renderFrame(channels, cinematicTime, { reducedMotion = false, variant = this.variant } = {}) {
    if (!this._root) return;
    const isMetallic = variant === "metallic_reveal";

    const dim = 1 - (channels.ambientDim || 0) * 0.25;
    if (this._mist) {
      this._mist.style.opacity = isMetallic ? "0" : (channels.mistPresence * 0.65 * dim).toFixed(3);
    }
    if (this._particles) {
      this._particles.style.opacity = isMetallic
        ? "0"
        : (channels.particlePresence * (reducedMotion ? 0.45 : 0.72)).toFixed(3);
    }

    const logoAlpha = reducedMotion
      ? clamp01(0.3 + smoothstep(0.0, 0.28, cinematicTime) * 0.7) * (channels.stageOpacity ?? 1)
      : isMetallic
        ? clamp01((channels.lateralBlueReveal || 0) * 0.45 + (channels.logoReveal || 0) * 0.78)
        : clamp01(channels.presenceRim * 0.35 + channels.logoReveal * 0.85);

    const scale = reducedMotion
      ? 1.0
      : isMetallic
        ? 0.96 + (channels.turnProgress ?? 1) * 0.04 + channels.exitProgress * 0.03
        : 0.95 + clamp01(channels.logoReveal) * 0.05 + channels.exitProgress * 0.05;
    const liftPx = isMetallic ? 0 : -channels.compositionLift * (reducedMotion ? 10 : 18);

    this._logoBox.style.opacity = (logoAlpha * dim).toFixed(3);
    this._logoBox.style.transform = `translate(-50%, calc(-50% + ${liftPx.toFixed(1)}px)) scale(${scale.toFixed(3)})`;

    if (this._sweep) {
      const sw = isMetallic ? channels.polishSweep || channels.silverTravel : channels.metallicSweep;
      const swAlpha = reducedMotion ? 0 : Math.sin(clamp01(sw) * Math.PI) * 0.56;
      const xPct = -130 + sw * 260;
      this._sweep.style.opacity = swAlpha.toFixed(3);
      this._sweep.style.transform = `translateX(${xPct.toFixed(1)}%) skewX(-24deg)`;
    }
  }

  getMetrics() {
    const layout = this.getLayoutSnapshot();
    const nativeDpr = typeof window !== "undefined" ? Number(window.devicePixelRatio || 1) : 1;
    const physW = Math.round(this._width * nativeDpr);
    const physH = Math.round(this._height * nativeDpr);
    return {
      renderer: "Oficial 2D (Alta Fidelidade)",
      drawCalls: 0,
      triangles: 0,
      geometries: 0,
      textures: 1,
      logoParts: 1,
      logoMeasuredRatio: Number(OFFICIAL_LOGO_METRICS.monogramRatio.toFixed(6)),
      logoOfficialRatio: Number(OFFICIAL_LOGO_METRICS.monogramRatio.toFixed(6)),
      logoRatioDiffPct: 0,
      ensembleWidthPct: Number(layout.ensembleWidthPct.toFixed(1)),
      cssWidth: this._width,
      cssHeight: this._height,
      canvasWidth: physW,
      canvasHeight: physH,
      resolution: `${this._width}×${this._height}`,
      canvasResolution: `${physW}×${physH} px (Retina 2D)`,
      dpr: Number(nativeDpr.toFixed(2)),
      nativeDpr: Number(nativeDpr.toFixed(2)),
      antialias: true,
      precision: "2D nativo",
      maxAnisotropy: 0,
      webgl2: false
    };
  }

  dispose() {
    this._root?.remove();
    this._root = null;
  }
}
