/**
 * SkaleeBoot.js — Controlador Modular Reutilizável da Experiência de Inicialização Skalee (Etapa 1.5D)
 *
 * Arquitetura de renderizadores independentes por componente:
 * - logoRenderer: "official-2d" | "webgl-3d" | "auto"
 * - skalitoRenderer: "webgl" | "svg" | "auto" (prioriza WebGL Black Glass 3D original)
 * - trophyRenderer: "webgl-pbr" (isolado e preservado)
 * - graphicsQuality: "auto" (adaptativa) | "high" | "medium" | "low"
 * - reducedMotion: "auto" (sistema) | true | false
 *
 * Variantes disponíveis:
 * - "skalee_hybrid" (Padrão oficial): SKALEE OFICIAL — HÍBRIDO (5,0s · Logo Oficial 2D + Skalito WebGL Black Glass)
 * - "stage_1_5b": Etapa 1.5B — Abertura Completa + Skalito (5,0s)
 * - "metallic_reveal": SKALEE SIGNATURE — METALLIC REVEAL (4,2s · minimalista sem mascote)
 */

import {
  DEFAULT_BOOT_VARIANT,
  BOOT_VARIANTS,
  BOOT_SCENES,
  METALLIC_REVEAL_SCENES,
  getVariantConfig,
  getVariantScenes,
  getVariantDuration,
  resolveCinematicTime,
  getActiveScene,
  evaluateBootChannels
} from "./BootTimeline.js";
import {
  detectBootCapabilities,
  resolveQualityPreset,
  BootFpsTracker,
  scheduleAfterSoftwareDraw
} from "./BootPerformance.js";
import { OFFICIAL_LOGO_METRICS } from "./BootLogo3D.js";
import { BootScene3D } from "./BootScene.js";
import { BootFallbackStage } from "./BootFallback.js";
import { BootSkalitoStage } from "./BootSkalito.js";
import { BootAudioEngine, SOUND_PROPOSALS } from "./BootAudio.js";

export {
  DEFAULT_BOOT_VARIANT,
  BOOT_VARIANTS,
  BOOT_SCENES,
  METALLIC_REVEAL_SCENES,
  SOUND_PROPOSALS,
  detectBootCapabilities
};

let cachedOfficialWordmarkUrlPromise = null;
let cachedOfficialMonogramUrlPromise = null;

/**
 * Recorta a escrita oficial pura "SKALEE" (995 × 110 px, sem slogan) diretamente do arquivo oficial
 * /skalee-logo-official.png, garantindo 100% de fidelidade tipográfica e proporção exata (9,045:1).
 */
export function getOfficialWordmarkDataUrl() {
  if (cachedOfficialWordmarkUrlPromise) return cachedOfficialWordmarkUrlPromise;
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return Promise.resolve("/skalee-wordmark-login.png");
  }
  cachedOfficialWordmarkUrlPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const crop = OFFICIAL_LOGO_METRICS.wordmarkCrop;
        const c = document.createElement("canvas");
        c.width = crop.width;
        c.height = crop.height;
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, crop.width, crop.height);
        ctx.drawImage(
          img,
          crop.x,
          crop.y,
          crop.width,
          crop.height,
          0,
          0,
          crop.width,
          crop.height
        );
        resolve(c.toDataURL("image/png"));
      } catch {
        resolve("/skalee-wordmark-login.png");
      }
    };
    img.onerror = () => resolve("/skalee-wordmark-login.png");
    img.src = OFFICIAL_LOGO_METRICS.sourceFile;
  });
  return cachedOfficialWordmarkUrlPromise;
}

/**
 * Recorta o monograma oficial em alta resolução (395 × 546 px, zero margens) diretamente de
 * /skalee-logo-official.png para transição imperceptível no quadro final (Etapa 1.5C).
 */
export function getOfficialMonogramDataUrl() {
  if (cachedOfficialMonogramUrlPromise) return cachedOfficialMonogramUrlPromise;
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return Promise.resolve("/skalee-symbol-transparent.png");
  }
  cachedOfficialMonogramUrlPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const crop = OFFICIAL_LOGO_METRICS.monogramCrop;
        const c = document.createElement("canvas");
        c.width = crop.width;
        c.height = crop.height;
        const ctx = c.getContext("2d");
        ctx.clearRect(0, 0, crop.width, crop.height);
        ctx.drawImage(
          img,
          crop.x,
          crop.y,
          crop.width,
          crop.height,
          0,
          0,
          crop.width,
          crop.height
        );
        resolve(c.toDataURL("image/png"));
      } catch {
        resolve("/skalee-symbol-transparent.png");
      }
    };
    img.onerror = () => resolve("/skalee-symbol-transparent.png");
    img.src = OFFICIAL_LOGO_METRICS.sourceFile;
  });
  return cachedOfficialMonogramUrlPromise;
}

function normalizeBootVariant(v) {
  if (v === "metallic_reveal" || v === "stage_1_5b" || v === "skalee_hybrid") return v;
  return DEFAULT_BOOT_VARIANT;
}

function normalizeLogoRendererMode(mode, fallbackMode = "official-2d") {
  const v = String(mode || "").toLowerCase();
  if (v === "official-2d" || v === "webgl-3d" || v === "auto") return v;
  return fallbackMode;
}

function normalizeSkalitoRendererMode(mode, fallbackMode = "webgl") {
  const v = String(mode || "").toLowerCase();
  if (v === "webgl" || v === "svg" || v === "auto") return v;
  return fallbackMode;
}

export class SkaleeBoot {
  constructor(container, options = {}) {
    if (!container) {
      throw new Error("SkaleeBoot requer um elemento container válido.");
    }
    this.container = container;
    const variant = normalizeBootVariant(options.variant);
    const variantCfg = getVariantConfig(variant);

    const initialLogoRenderer = options.forceFallback
      ? "official-2d"
      : normalizeLogoRendererMode(options.logoRenderer, variantCfg.defaultLogoRenderer || "official-2d");
    const initialSkalitoRenderer = normalizeSkalitoRendererMode(
      options.skalitoRenderer,
      variantCfg.defaultSkalitoRenderer || "webgl"
    );

    this.options = {
      variant,
      productName: options.productName ?? "Controle de Validade",
      showProductLabel: options.showProductLabel !== false,
      mode: options.mode || "full",
      duration: options.duration ?? null,
      quality: options.quality || "auto",
      logoRenderer: initialLogoRenderer,
      skalitoRenderer: initialSkalitoRenderer,
      trophyRenderer: "webgl-pbr",
      audioEnabled: Boolean(options.audioEnabled),
      soundProposal: options.soundProposal || variantCfg.defaultSoundProposal,
      showMascot: options.showMascot !== false,
      allowSkip: options.allowSkip !== false,
      showSoundUnlockButton: options.showSoundUnlockButton !== false,
      forceFallback: initialLogoRenderer === "official-2d",
      reducedMotion: options.reducedMotion ?? "auto",
      simulateSlowLoad: Boolean(options.simulateSlowLoad),
      simulateError: Boolean(options.simulateError),
      loop: Boolean(options.loop),
      onComplete: options.onComplete || null,
      onSkip: options.onSkip || null,
      onRetry: options.onRetry || null,
      onStateChange: options.onStateChange || null,
      onAutoplayBlocked: options.onAutoplayBlocked || null
    };

    this.capabilities = detectBootCapabilities();
    this.qualityPreset = resolveQualityPreset(this.options.quality);
    this.fpsTracker = new BootFpsTracker();
    this.audio = options.audioEngine || new BootAudioEngine({
      proposal: this.options.soundProposal,
      enabled: this.options.audioEnabled
    });

    this._root = null;
    this._canvasHost = null;
    this._wordmarkEl = null;
    this._wordmarkClip = null;
    this._wordmarkImg = null;
    this._wordmarkSheen = null;
    this._productLabelEl = null;
    this._skalitoSlot = null;
    this._slowHintEl = null;
    this._errorCardEl = null;
    this._skipBtn = null;
    this._soundUnlockBtn = null;
    this._officialLockImg = null;
    this._officialWordmarkSrc = null;
    this._officialMonogramSrc = null;

    this._scene3d = null;
    this._fallback = null;
    this._skalito = null;
    this._activeRendererKind = "official-2d"; // "official-2d" | "webgl"

    this._playing = false;
    this._paused = false;
    this._completed = false;
    this._holdingSlowLoad = false;
    this._errorState = false;
    this._elapsed = 0;
    this._holdTime = 0;
    this._cinematicTime = 0;
    this._speed = 1.0;
    this._lastTickNow = 0;
    this._rafId = 0;
    this._softwareCancelRef = { cancelled: false, timerId: 0 };
    this._channels = {};
    this._resizeObserver = null;
    this._disposed = false;

    this._onTickBound = this._tick.bind(this);
    this._onKeyDownBound = this._handleKeyDown.bind(this);

    this._mountDom();
    this._applyVariantPresentation();
    this._initRenderer();
    this._bindResize();
    this._renderCurrentFrame();

    // Carrega o recorte oficial puro de SKALEE (sem slogan) e do monograma oficial (quadro final)
    getOfficialWordmarkDataUrl().then((url) => {
      if (this._disposed) return;
      this._officialWordmarkSrc = url;
      if (this.options.variant === "metallic_reveal" && this._wordmarkImg) {
        this._wordmarkImg.src = url;
      }
    });
    getOfficialMonogramDataUrl().then((url) => {
      if (this._disposed) return;
      this._officialMonogramSrc = url;
      if (this._officialLockImg) {
        this._officialLockImg.src = url;
      }
    });
  }

  _isReducedMotionActive() {
    if (this.options.reducedMotion === true) return true;
    if (this.options.reducedMotion === false) return false;
    return Boolean(this.capabilities.prefersReducedMotion);
  }

  _getFullDuration() {
    return getVariantConfig(this.options.variant).duration;
  }

  _mountDom() {
    const root = document.createElement("div");
    root.className = "sk-boot-root";
    root.setAttribute("role", "region");
    root.setAttribute("aria-label", "Abertura cinematográfica Skalee");

    root.innerHTML = `
      <div class="sk-boot-stage-layer">
        <div class="sk-boot-canvas-host"></div>

        <div class="sk-boot-brand-overlay" aria-hidden="true">
          <img
            src="/skalee-symbol-transparent.png"
            alt=""
            class="sk-boot-official-lock-img"
            decoding="async"
          />
          <div class="sk-boot-wordmark-box">
            <div class="sk-boot-wordmark-clip">
              <img
                src="/skalee-wordmark-login.png"
                alt="SKALEE"
                class="sk-boot-wordmark-img"
                decoding="async"
              />
              <span class="sk-boot-wordmark-sheen"></span>
            </div>
            <span class="sk-boot-product-label">${this._escapeHtml(this.options.productName)}</span>
          </div>
          <div class="sk-boot-skalito-slot"></div>
        </div>

        <div class="sk-boot-slow-hint" hidden aria-live="polite">
          <span class="sk-boot-slow-dot" aria-hidden="true"></span>
          <span>Preparando seu ambiente Skalee...</span>
        </div>

        <div class="sk-boot-actions-top">
          <button type="button" class="sk-boot-pill-btn sk-boot-sound-unlock" hidden aria-label="Iniciar abertura com som">
            Iniciar com som
          </button>
          <button type="button" class="sk-boot-pill-btn sk-boot-skip-btn" ${this.options.allowSkip ? "" : "hidden"} aria-label="Pular abertura">
            Pular
          </button>
        </div>

        <div class="sk-boot-error-backdrop" hidden role="alertdialog" aria-modal="true" aria-labelledby="skBootErrTitle">
          <div class="sk-boot-error-card">
            <img src="/skalee-symbol-transparent.png" alt="Skalee" class="sk-boot-error-symbol" />
            <h2 id="skBootErrTitle" class="sk-boot-error-title">Não foi possível concluir a inicialização</h2>
            <p class="sk-boot-error-desc">
              A conexão ou o carregamento inicial demorou mais do que o esperado. Seus dados locais permanecem preservados.
            </p>
            <div class="sk-boot-error-actions">
              <button type="button" class="sk-boot-retry-btn">Tentar novamente</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.container.innerHTML = "";
    this.container.appendChild(root);

    this._root = root;
    this._stageLayer = root.querySelector(".sk-boot-stage-layer");
    this._canvasHost = root.querySelector(".sk-boot-canvas-host");
    this._officialLockImg = root.querySelector(".sk-boot-official-lock-img");
    this._wordmarkEl = root.querySelector(".sk-boot-wordmark-box");
    this._wordmarkClip = root.querySelector(".sk-boot-wordmark-clip");
    this._wordmarkImg = root.querySelector(".sk-boot-wordmark-img");
    this._wordmarkSheen = root.querySelector(".sk-boot-wordmark-sheen");
    this._productLabelEl = root.querySelector(".sk-boot-product-label");
    this._skalitoSlot = root.querySelector(".sk-boot-skalito-slot");
    this._slowHintEl = root.querySelector(".sk-boot-slow-hint");
    this._errorCardEl = root.querySelector(".sk-boot-error-backdrop");
    this._skipBtn = root.querySelector(".sk-boot-skip-btn");
    this._soundUnlockBtn = root.querySelector(".sk-boot-sound-unlock");
    this._retryBtn = root.querySelector(".sk-boot-retry-btn");

    this._skipBtn?.addEventListener("click", () => this.skip());
    this._retryBtn?.addEventListener("click", () => this._handleRetry());
    this._soundUnlockBtn?.addEventListener("click", async () => {
      this.audio.setEnabled(true);
      this.audio.setMuted(false);
      await this.audio.ensureUnlocked();
      this._soundUnlockBtn.hidden = true;
      this.restart({ withAudio: true });
    });

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", this._onKeyDownBound);
    }
  }

  _applyVariantPresentation() {
    const isMetallic = this.options.variant === "metallic_reveal";
    if (this._root) {
      this._root.dataset.bootVariant = this.options.variant;
    }
    if (this._wordmarkImg) {
      if (isMetallic) {
        if (this._officialWordmarkSrc) {
          this._wordmarkImg.src = this._officialWordmarkSrc;
        }
        this._wordmarkImg.classList.add("is-official-pure");
      } else {
        this._wordmarkImg.src = "/skalee-wordmark-login.png";
        this._wordmarkImg.classList.remove("is-official-pure");
      }
    }
    // No Metallic Reveal: ZERO textos adicionais (sem subtítulo de produto, sem slogan, sem mascote)
    if (this._productLabelEl) {
      this._productLabelEl.hidden = isMetallic || !this.options.showProductLabel || !this.options.productName;
    }
    if (this._skalitoSlot) {
      this._skalitoSlot.hidden = isMetallic || !this.options.showMascot;
    }
  }

  _escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  _resolveLogoUseWebGL() {
    const mode = this.options.logoRenderer;
    if (mode === "official-2d") return false;
    if (mode === "webgl-3d") return Boolean(this.capabilities.webglAvailable);
    // Modo "auto": no Híbrido Oficial usa Logo Oficial 2D; demais variantes usam WebGL 3D quando disponível
    if (this.options.variant === "skalee_hybrid") return false;
    return Boolean(this.capabilities.webglAvailable);
  }

  _initLogoRenderer() {
    this._disposeRendererOnly();

    const shouldUseWebGL = this._resolveLogoUseWebGL();

    if (shouldUseWebGL) {
      try {
        this._scene3d = new BootScene3D(this._canvasHost, this.qualityPreset, {
          variant: this.options.variant,
          onContextLost: () => {
            this._switchLogoToOfficial2dRuntime();
          },
          onContextRestored: () => {
            this._renderCurrentFrame();
          }
        });
        this._activeRendererKind = "webgl";
      } catch {
        this._scene3d = null;
        this._fallback = new BootFallbackStage(this._canvasHost, { variant: this.options.variant });
        this._activeRendererKind = "official-2d";
      }
    } else {
      this._fallback = new BootFallbackStage(this._canvasHost, { variant: this.options.variant });
      this._activeRendererKind = "official-2d";
    }
  }

  _initSkalitoRenderer() {
    if (!this.options.showMascot || !this._skalitoSlot) return;
    if (!this._skalito) {
      // INDEPENDÊNCIA GARANTIDA: Skalito usa seu próprio modo ("webgl" | "svg" | "auto"),
      // nunca sendo rebaixado para SVG por causa da logo 2D, qualidade econômica ou Reduced Motion.
      this._skalito = new BootSkalitoStage(this._skalitoSlot, {
        rendererMode: this.options.skalitoRenderer,
        reducedMotion: this._isReducedMotionActive()
      });
    } else {
      this._skalito.setRendererMode(this.options.skalitoRenderer);
      this._skalito.setReducedMotion(this._isReducedMotionActive());
    }
  }

  _initRenderer() {
    this._initLogoRenderer();
    this._initSkalitoRenderer();

    this._handleResize();
    requestAnimationFrame(() => {
      if (!this._disposed) this._handleResize();
    });
  }

  _switchLogoToOfficial2dRuntime() {
    if (this._disposed || this._activeRendererKind === "official-2d") return;
    if (this._scene3d) {
      this._scene3d.dispose();
      this._scene3d = null;
    }
    this._fallback = new BootFallbackStage(this._canvasHost, { variant: this.options.variant });
    this._activeRendererKind = "official-2d";
    // Não força Skalito para SVG: <skalito-black-glass> gerencia seu próprio contexto WebGL independentemente
    this._handleResize();
    this._emitState();
  }

  _disposeRendererOnly() {
    if (this._scene3d) {
      this._scene3d.dispose();
      this._scene3d = null;
    }
    if (this._fallback) {
      this._fallback.dispose();
      this._fallback = null;
    }
  }

  _bindResize() {
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(() => this._handleResize());
      this._resizeObserver.observe(this.container);
    }
  }

  _applyOpticalLayout() {
    const layout =
      this._activeRendererKind === "webgl" && this._scene3d
        ? this._scene3d.getLayoutSnapshot()
        : this._fallback?.getLayoutSnapshot();
    if (!layout) return;

    const isMetallic = this.options.variant === "metallic_reveal";

    if (this._officialLockImg) {
      this._officialLockImg.hidden = !isMetallic;
      if (isMetallic) {
        this._officialLockImg.style.top = `${layout.monogramCenterYPx.toFixed(2)}px`;
        this._officialLockImg.style.width = `${layout.monogramWidthPx.toFixed(2)}px`;
        this._officialLockImg.style.height = `${layout.monogramHeightPx.toFixed(2)}px`;
      }
    }

    if (this._wordmarkEl && this._wordmarkImg) {
      this._wordmarkEl.style.top = `${layout.wordmarkTopPx.toFixed(2)}px`;
      this._wordmarkImg.style.width = `${layout.wordmarkWidthPx.toFixed(2)}px`;
      this._wordmarkImg.style.height = isMetallic ? `${layout.wordmarkHeightPx.toFixed(2)}px` : "auto";
    }

    if (this._skalitoSlot && !isMetallic) {
      const renderedWordmarkBoxH =
        this._wordmarkEl?.offsetHeight ||
        (layout.wordmarkWidthPx / (560 / 170) + (this.options.showProductLabel ? 24 : 0));
      const baseGap = Math.max(20, layout.height * 0.036);
      const skalitoTop = layout.wordmarkTopPx + renderedWordmarkBoxH + baseGap;
      const maxTop = layout.height - 104;
      this._skalitoSlot.style.top = `${Math.min(skalitoTop, maxTop).toFixed(1)}px`;
    }
  }

  _handleResize() {
    if (this._disposed || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.round(rect.width) || this.container.clientWidth || window.innerWidth;
    const h = Math.round(rect.height) || this.container.clientHeight || window.innerHeight;
    this._scene3d?.resize(w, h);
    this._fallback?.resize(w, h);
    this._skalito?.resize(w, h);
    this._applyOpticalLayout();
    this._renderCurrentFrame();
  }

  _handleKeyDown(ev) {
    if (!this._playing || this._disposed || !this.options.allowSkip) return;
    if (ev.key === "Escape" && !this._errorState) {
      this.skip();
    }
  }

  _handleRetry() {
    this._errorState = false;
    this.options.simulateError = false;
    if (this._errorCardEl) this._errorCardEl.hidden = true;
    this.options.onRetry?.();
    this.restart();
  }

  _stopLoop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    this._softwareCancelRef.cancelled = true;
    if (this._softwareCancelRef.timerId) {
      clearTimeout(this._softwareCancelRef.timerId);
      this._softwareCancelRef.timerId = 0;
    }
  }

  _scheduleNextTick() {
    if (this._disposed || !this._playing || this._paused) return;
    if (this._activeRendererKind === "webgl" && this.qualityPreset.isSoftwareGl && this._scene3d?.renderer) {
      this._softwareCancelRef = { cancelled: false, timerId: 0 };
      scheduleAfterSoftwareDraw(this._scene3d.renderer, () => {
        if (!this._disposed && this._playing && !this._paused) {
          this._tick(performance.now());
        }
      }, this._softwareCancelRef);
    } else {
      this._rafId = requestAnimationFrame(this._onTickBound);
    }
  }

  setVariant(variant, { applyDefaults = false } = {}) {
    const next = normalizeBootVariant(variant);
    const cfg = getVariantConfig(next);
    const variantChanged = this.options.variant !== next;
    this.options.variant = next;

    let rendererChanged = false;
    if (applyDefaults) {
      const nextLogo = cfg.defaultLogoRenderer || "official-2d";
      const nextSkalito = cfg.defaultSkalitoRenderer || "webgl";
      if (this.options.logoRenderer !== nextLogo) {
        this.options.logoRenderer = nextLogo;
        this.options.forceFallback = nextLogo === "official-2d";
        rendererChanged = true;
      }
      if (this.options.skalitoRenderer !== nextSkalito) {
        this.options.skalitoRenderer = nextSkalito;
        this._skalito?.setRendererMode(nextSkalito);
      }
    } else if (this.options.logoRenderer === "auto") {
      // No modo auto, alternar entre skalee_hybrid e variantes WebGL reavalia o renderizador da logo
      rendererChanged = true;
    }

    if (!variantChanged && !rendererChanged) return;

    this._applyVariantPresentation();
    if (rendererChanged) {
      this._initLogoRenderer();
      this._handleResize();
    } else {
      this._scene3d?.setVariant(next);
      this._fallback?.setVariant(next);
      this._applyOpticalLayout();
    }
    this._elapsed = 0;
    this._cinematicTime = 0;
    this._renderCurrentFrame();
    this._emitState();
  }

  async play({ mode = this.options.mode, withAudio = null } = {}) {
    if (this._disposed) return;

    if (mode === "background_return") {
      this.options.mode = "background_return";
      this._completed = true;
      this._playing = false;
      this._stageLayer.style.opacity = "0";
      this._emitState();
      this.options.onComplete?.({ skipped: false, reason: "background_return" });
      return;
    }

    this.options.mode = mode;
    this._stopLoop();

    this._elapsed = 0;
    this._holdTime = 0;
    this._cinematicTime = 0;
    this._completed = false;
    this._holdingSlowLoad = false;
    this._errorState = false;
    this._paused = false;
    this._playing = true;
    this.fpsTracker.reset();
    this._skalito?.resetSequence();

    if (this._errorCardEl) this._errorCardEl.hidden = true;
    if (this._slowHintEl) this._slowHintEl.hidden = true;
    if (this._skipBtn) this._skipBtn.hidden = !this.options.allowSkip;
    if (this._stageLayer) {
      this._stageLayer.style.opacity = "1";
      this._stageLayer.style.pointerEvents = "auto";
    }

    const shouldPlayAudio = withAudio !== null ? Boolean(withAudio) : (this.audio.enabled && !this.audio.muted);

    this._lastTickNow = performance.now();
    this._renderCurrentFrame();
    this._emitState();
    this._scheduleNextTick();

    if (shouldPlayAudio) {
      const audioMode =
        this.options.mode === "reduced"
          ? "reduced"
          : this.options.variant === "skalee_hybrid"
            ? "hybrid_fast"
            : "full";
      const ok = await this.audio.play({
        proposal: this.audio.proposal,
        mode: audioMode
      });
      if (!ok && this.audio.isAutoplayBlocked()) {
        if (this._soundUnlockBtn && this.options.showSoundUnlockButton) {
          this._soundUnlockBtn.hidden = false;
        }
        this.options.onAutoplayBlocked?.();
      } else if (this._soundUnlockBtn) {
        this._soundUnlockBtn.hidden = true;
      }
    } else {
      this.audio.stop();
      if (this._soundUnlockBtn) this._soundUnlockBtn.hidden = true;
    }
  }

  restart(opts = {}) {
    return this.play({ mode: this.options.mode, ...opts });
  }

  pause() {
    if (!this._playing || this._paused) return;
    this._paused = true;
    this._stopLoop();
    this.audio.stop();
    this._renderCurrentFrame();
    this._emitState();
  }

  resume() {
    if (this._disposed) return;
    if (!this._playing && this._completed) {
      this.restart();
      return;
    }
    this._paused = false;
    this._playing = true;
    this._lastTickNow = performance.now();
    this._emitState();
    this._scheduleNextTick();
  }

  togglePause() {
    if (this._paused) this.resume();
    else this.pause();
  }

  skip() {
    if (this._disposed || this._completed) return;
    this._stopLoop();
    this.audio.stop();
    this._playing = false;
    this._paused = false;
    this._holdingSlowLoad = false;
    this._completed = true;
    this._elapsed = this.getTargetDuration();
    this._cinematicTime = this._getFullDuration();
    if (this._slowHintEl) this._slowHintEl.hidden = true;
    if (this._stageLayer) {
      this._stageLayer.style.opacity = "0";
      this._stageLayer.style.pointerEvents = "none";
    }
    this._skalito?.update({ skalitoEyesAlpha: 0, skalitoBodyAlpha: 0 }, { visible: false, paused: true });
    this._emitState();
    this.options.onSkip?.();
    this.options.onComplete?.({ skipped: true, reason: "user_skip" });
  }

  seekTo(cinematicSec) {
    const fullDur = this._getFullDuration();
    const clamped = Math.max(0, Math.min(fullDur, Number(cinematicSec) || 0));
    this._completed = false;
    this._holdingSlowLoad = false;
    this._errorState = false;
    if (this._errorCardEl) this._errorCardEl.hidden = true;
    if (this._slowHintEl) this._slowHintEl.hidden = true;
    if (this._stageLayer) {
      this._stageLayer.style.pointerEvents = "auto";
    }

    const dur = this.getTargetDuration();
    this._elapsed = (clamped / fullDur) * dur;
    this._cinematicTime = clamped;
    this._skalito?.resetSequence();
    this._renderCurrentFrame();
    this._emitState();
  }

  jumpToScene(sceneIndex) {
    const scenes = getVariantScenes(this.options.variant);
    const idx = Math.max(0, Math.min(scenes.length - 1, Number(sceneIndex) || 0));
    const scene = scenes[idx];
    const previewTime = Math.min(scene.end - 0.05, scene.start + (scene.end - scene.start) * 0.45);
    this.options.mode = "full";
    this.seekTo(previewTime);
  }

  setSpeed(rate) {
    this._speed = Math.max(0.2, Math.min(2.5, Number(rate) || 1.0));
    this._emitState();
  }

  setQuality(quality) {
    this.options.quality = quality || "auto";
    this.qualityPreset = resolveQualityPreset(this.options.quality);
    // Qualidade gráfica ajusta apenas a logo 3D quando ativa — nunca rebaixa o Skalito para SVG
    if (this._activeRendererKind === "webgl") {
      this._initLogoRenderer();
      this._handleResize();
    }
    this._renderCurrentFrame();
    this._emitState();
  }

  setLogoRenderer(mode) {
    const next = normalizeLogoRendererMode(mode, "official-2d");
    this.options.logoRenderer = next;
    this.options.forceFallback = next === "official-2d";
    this._initLogoRenderer();
    this._handleResize();
    this._renderCurrentFrame();
    this._emitState();
  }

  setSkalitoRenderer(mode) {
    const next = normalizeSkalitoRendererMode(mode, "webgl");
    this.options.skalitoRenderer = next;
    this._initSkalitoRenderer();
    this._renderCurrentFrame();
    this._emitState();
  }

  applyOfficialHybridPreset() {
    this.options.variant = "skalee_hybrid";
    this.options.logoRenderer = "official-2d";
    this.options.forceFallback = true;
    this.options.skalitoRenderer = "webgl";
    this.options.quality = "auto";
    this.options.reducedMotion = "auto";
    this.qualityPreset = resolveQualityPreset("auto");
    this._applyVariantPresentation();
    this._initRenderer();
    this._renderCurrentFrame();
    this._emitState();
  }

  // Compatibilidade legada: afeta exclusivamente a logo, mantendo Skalito WebGL independente
  setForceFallback(force) {
    this.setLogoRenderer(force ? "official-2d" : "webgl-3d");
  }

  setReducedMotion(mode) {
    this.options.reducedMotion = mode;
    this._skalito?.setReducedMotion(this._isReducedMotionActive());
    this._renderCurrentFrame();
    this._emitState();
  }

  setSimulateSlowLoad(enabled) {
    this.options.simulateSlowLoad = Boolean(enabled);
    if (!this.options.simulateSlowLoad && this._holdingSlowLoad) {
      this.notifyAppReady();
    }
    this._emitState();
  }

  setSimulateError(enabled) {
    this.options.simulateError = Boolean(enabled);
    if (this.options.simulateError) {
      this._triggerErrorState();
    } else if (this._errorState) {
      this._errorState = false;
      if (this._errorCardEl) this._errorCardEl.hidden = true;
      this._emitState();
    }
  }

  setLoop(enabled) {
    this.options.loop = Boolean(enabled);
    this._emitState();
  }

  notifyAppReady() {
    this.options.simulateSlowLoad = false;
    if (this._holdingSlowLoad) {
      this._holdingSlowLoad = false;
      if (this._slowHintEl) this._slowHintEl.hidden = true;
      const cfg = getVariantConfig(this.options.variant);
      const dur = this.getTargetDuration();
      this._elapsed = ((cfg.holdAnchorTime + 0.04) / cfg.duration) * dur;
      this._lastTickNow = performance.now();
      this._emitState();
    }
  }

  _triggerErrorState() {
    this._errorState = true;
    this._holdingSlowLoad = false;
    this._playing = false;
    this._paused = false;
    this._stopLoop();
    this.audio.stop();
    if (this._slowHintEl) this._slowHintEl.hidden = true;
    if (this._errorCardEl) this._errorCardEl.hidden = false;
    this._emitState();
  }

  getTargetDuration() {
    if (Number.isFinite(this.options.duration) && this.options.duration > 0.4) {
      return this.options.duration;
    }
    return getVariantDuration(this.options.variant, this.options.mode);
  }

  _tick(now) {
    this._rafId = 0;
    if (this._disposed || !this._playing || this._paused) return;

    this.fpsTracker.sample(now);
    const dt = Math.min(0.06, Math.max(0.001, (now - this._lastTickNow) / 1000));
    this._lastTickNow = now;

    if (this._holdingSlowLoad) {
      this._holdTime += dt * this._speed;
      this._renderCurrentFrame();
      this._emitState();
      this._scheduleNextTick();
      return;
    }

    const dur = this.getTargetDuration();
    this._elapsed += dt * this._speed;

    const mapped = resolveCinematicTime(
      this._elapsed,
      this.options.mode,
      this.options.duration,
      this.options.variant
    );
    this._cinematicTime = mapped.cinematicTime;

    const cfg = getVariantConfig(this.options.variant);

    if (this.options.simulateError && this._cinematicTime >= cfg.errorAnchorTime) {
      this._triggerErrorState();
      return;
    }

    if (this.options.simulateSlowLoad && this._cinematicTime >= cfg.holdAnchorTime) {
      this._holdingSlowLoad = true;
      this._cinematicTime = cfg.holdAnchorTime;
      this._holdTime = 0;
      if (this._slowHintEl) this._slowHintEl.hidden = false;
      this._renderCurrentFrame();
      this._emitState();
      this._scheduleNextTick();
      return;
    }

    this._renderCurrentFrame();

    if (this._elapsed >= dur) {
      if (this.options.loop) {
        this.restart();
        return;
      }
      this._playing = false;
      this._completed = true;
      this._stopLoop();
      if (this._stageLayer) {
        this._stageLayer.style.pointerEvents = "none";
      }
      this._emitState();
      this.options.onComplete?.({ skipped: false, reason: "finished" });
      return;
    }

    this._emitState();
    this._scheduleNextTick();
  }

  _renderCurrentFrame() {
    if (this._disposed) return;

    const variant = this.options.variant;
    const isMetallic = variant === "metallic_reveal";

    const ch = evaluateBootChannels(
      this._cinematicTime,
      {
        holding: this._holdingSlowLoad,
        holdTime: this._holdTime,
        mode: this.options.mode,
        variant
      },
      this._channels
    );

    const reducedMotion = this._isReducedMotionActive();

    if (this._activeRendererKind === "webgl" && this._scene3d) {
      this._scene3d.renderFrame(ch, this._cinematicTime, this._holdTime, variant);
    } else if (this._fallback) {
      this._fallback.renderFrame(ch, this._cinematicTime, { reducedMotion, variant });
    }

    // Transição imperceptível para o monograma oficial em alta resolução no quadro final (Etapa 1.5C)
    if (this._officialLockImg) {
      if (isMetallic && this._activeRendererKind === "webgl") {
        const lockAlpha = ch.officialLockAlpha || 0;
        const exitScale = 1 + ch.exitProgress * 0.03;
        this._officialLockImg.style.opacity = lockAlpha.toFixed(3);
        this._officialLockImg.style.transform = `translate3d(-50%, -50%, 0) scale(${exitScale.toFixed(4)})`;
      } else {
        this._officialLockImg.style.opacity = "0";
      }
    }

    // Revelação da escrita oficial SKALEE (sincronizada opticamente abaixo do monograma 3D)
    if (this._wordmarkEl && this._wordmarkClip) {
      const alpha = ch.wordmarkAlpha;
      const reveal = ch.wordmarkReveal;
      const lift = isMetallic ? 0 : ch.compositionLift * 14;
      const riseY = reducedMotion ? 0 : (1 - reveal) * (isMetallic ? 7 : 10);
      const exitScale = 1 + ch.exitProgress * (isMetallic ? 0.03 : 0.06);

      this._wordmarkEl.style.opacity = alpha.toFixed(3);
      this._wordmarkEl.style.transform = `translate3d(-50%, ${(riseY - lift).toFixed(1)}px, 0) scale(${exitScale.toFixed(3)})`;

      if (isMetallic) {
        // Revelação limpa de dentro para fora / opacidade elegante preservando nitidez metálica
        this._wordmarkClip.style.clipPath = "none";
      } else {
        const insetRight = Math.max(0, (1 - reveal) * 100);
        this._wordmarkClip.style.clipPath = `inset(0 ${insetRight.toFixed(1)}% 0 0)`;
      }

      if (this._wordmarkSheen) {
        const sw = isMetallic ? ch.wordmarkSheen : ch.studioSweep;
        const sheenOp = reducedMotion ? 0 : Math.sin(Math.max(0, Math.min(1, sw)) * Math.PI) * (isMetallic ? 0.44 : 0.52);
        this._wordmarkSheen.style.opacity = sheenOp.toFixed(3);
        this._wordmarkSheen.style.transform = `translateX(${(-120 + sw * 240).toFixed(1)}%) skewX(-24deg)`;
      }
    }

    // Skalito apenas na variante preservada Etapa 1.5B (ZERO personagens no Metallic Reveal)
    this._skalito?.update(ch, {
      visible: !isMetallic && this.options.showMascot && this.options.mode !== "reduced",
      paused: this._paused
    });

    // Dissolução cinematográfica suave diretamente sobre o aplicativo (sem tela preta final)
    if (this._stageLayer) {
      this._stageLayer.style.opacity = ch.stageOpacity.toFixed(3);
    }
    if (this.container) {
      this.container.classList.toggle("is-exiting", ch.exitProgress > 0.12);
    }
  }

  _emitState() {
    this.options.onStateChange?.(this.getMetrics());
  }

  getMetrics() {
    const variant = this.options.variant;
    const cfg = getVariantConfig(variant);
    const activeScene = getActiveScene(this._cinematicTime, variant);
    const renderMetrics =
      this._activeRendererKind === "webgl" && this._scene3d
        ? this._scene3d.getMetrics()
        : this._fallback?.getMetrics() || {};
    const fps = this.fpsTracker.getSnapshot();
    const isMetallic = variant === "metallic_reveal";
    const skalitoDiag = this._skalito?.getDiagnostics?.() || {
      mode: this.options.skalitoRenderer,
      active: this.options.skalitoRenderer === "svg" ? "svg" : "webgl",
      fallbackUsed: false,
      label: this.options.skalitoRenderer === "svg" ? "SVG de emergência" : "WebGL Black Glass 3D"
    };
    const logoActiveCode = this._activeRendererKind === "webgl" ? "webgl-3d" : "official-2d";
    const logoActiveLabel =
      logoActiveCode === "webgl-3d"
        ? "WebGL 3D (Three.js PBR)"
        : "Oficial 2D (Alta Fidelidade)";

    return {
      variant,
      variantName: cfg.name,
      variantFullDuration: cfg.duration,
      playing: this._playing,
      paused: this._paused,
      completed: this._completed,
      holdingSlowLoad: this._holdingSlowLoad,
      errorState: this._errorState,
      mode: this.options.mode,
      elapsed: Number(this._elapsed.toFixed(2)),
      duration: Number(this.getTargetDuration().toFixed(2)),
      cinematicTime: Number(this._cinematicTime.toFixed(2)),
      speed: this._speed,
      sceneIndex: activeScene.index,
      scene: activeScene.scene,
      quality: this.qualityPreset.id,
      qualityMode: this.options.quality,
      qualityLabel: this.qualityPreset.label,
      isSoftwareGl: this.qualityPreset.isSoftwareGl,
      gpuRenderer: this.capabilities.gpuRenderer,
      rendererKind: this._activeRendererKind,
      logoRendererMode: this.options.logoRenderer,
      logoRendererActive: logoActiveCode,
      logoRendererLabel: logoActiveLabel,
      skalitoRendererMode: skalitoDiag.mode,
      skalitoRendererActive: isMetallic ? "inactive" : skalitoDiag.active,
      skalitoRendererLabel: isMetallic ? "Inativo (Metallic Reveal)" : skalitoDiag.label,
      skalitoFallbackUsed: Boolean(skalitoDiag.fallbackUsed),
      trophyRendererActive: this.options.trophyRenderer,
      renderConfig: {
        logoRenderer: this.options.logoRenderer,
        skalitoRenderer: this.options.skalitoRenderer,
        trophyRenderer: this.options.trophyRenderer,
        graphicsQuality: this.options.quality === "auto" ? "adaptive" : this.options.quality,
        reducedMotion: this.options.reducedMotion === "auto" ? "system" : this.options.reducedMotion
      },
      reducedMotionMode: this.options.reducedMotion,
      reducedMotion: this._isReducedMotionActive(),
      audioEnabled: this.audio.enabled,
      audioMuted: this.audio.muted,
      audioProposal: this.audio.proposal,
      audioVolume: this.audio.volume,
      autoplayBlocked: this.audio.isAutoplayBlocked(),
      fps: fps.fps,
      avgFrameMs: fps.avgFrameMs,
      minFps: fps.minFps,
      fpsMeasured: fps.measured,
      ...renderMetrics
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._stopLoop();
    if (typeof window !== "undefined") {
      window.removeEventListener("keydown", this._onKeyDownBound);
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._disposeRendererOnly();
    this._skalito?.dispose();
    this._skalito = null;
    if (!this.options.audioEngine) {
      this.audio?.dispose();
    } else {
      this.audio?.stop();
    }
    this._root?.remove();
    this._root = null;
  }
}
