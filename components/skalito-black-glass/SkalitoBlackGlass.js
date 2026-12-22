/**
 * SkalitoBlackGlass — Modular Reusable Web Component (<skalito-black-glass>)
 *
 * - Real-time 3D WebGL obsidian glass rendering with automatic SVG vector fallback
 * - Centralized animation & physics controller (SkalitoMotionEngine)
 * - Automatic offscreen & tab-hidden pausing (IntersectionObserver + visibilitychange)
 * - Software-WebGL frame pacing & prefers-reduced-motion respect
 * - Zero memory leaks with deterministic dispose() on disconnect
 * - Public API compatible with existing SkalitoMascot contracts for seamless future integration
 */

import { SYSTEM_EVENT_MAP, normalizeState } from "./constants.js";
import { SkalitoMotionEngine } from "./physics.js";
import { sharedWebGLEngine } from "./webglRenderer.js";
import { SkalitoSvgRenderer } from "./svgRenderer.js";

const activeInstances = new Set();
let rafId = 0;
let lastFrameTime = 0;
let softwarePauseTimer = 0;

// FPS measurement for lab inspection (lightweight rolling window)
let fpsSampleCount = 0;
let fpsSampleStart = 0;
let currentFps = 60;

export function getSkalitoRenderMetrics() {
  return {
    fps: currentFps,
    activeCount: activeInstances.size,
    webglSupported: sharedWebGLEngine.supported,
    isSoftwareGl: sharedWebGLEngine.isSoftwareGl
  };
}

function scheduleLoop() {
  if (rafId || softwarePauseTimer || activeInstances.size === 0 || document.hidden) return;
  lastFrameTime = performance.now();
  fpsSampleStart = lastFrameTime;
  fpsSampleCount = 0;
  rafId = requestAnimationFrame(tickAll);
}

function stopLoopIfIdle() {
  if (activeInstances.size === 0 || document.hidden) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (softwarePauseTimer) {
      clearTimeout(softwarePauseTimer);
      softwarePauseTimer = 0;
    }
  }
}

function tickAll(now) {
  rafId = 0;
  if (document.hidden || activeInstances.size === 0) return;

  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  // Rolling FPS tracker
  fpsSampleCount++;
  const elapsed = now - fpsSampleStart;
  if (elapsed >= 500) {
    currentFps = Math.round((fpsSampleCount * 1000) / elapsed);
    fpsSampleCount = 0;
    fpsSampleStart = now;
  }

  let anySleepingOnly = true;
  let anyRendered = false;

  activeInstances.forEach((instance) => {
    if (!instance._isVisible || instance._paused) return;
    anyRendered = true;
    if (instance.engine.state !== "sleeping") {
      anySleepingOnly = false;
    }
    instance._tick(dt, now);
  });

  if (!anyRendered) return;

  // Reduced power pacing when software WebGL or all visible instances are sleeping
  if (sharedWebGLEngine.isSoftwareGl) {
    softwarePauseTimer = window.setTimeout(() => {
      softwarePauseTimer = 0;
      if (activeInstances.size > 0 && !document.hidden) {
        rafId = requestAnimationFrame(tickAll);
      }
    }, anySleepingOnly ? 120 : 48);
  } else if (anySleepingOnly) {
    // Low-power 24 FPS cadence while sleeping
    softwarePauseTimer = window.setTimeout(() => {
      softwarePauseTimer = 0;
      if (activeInstances.size > 0 && !document.hidden) {
        rafId = requestAnimationFrame(tickAll);
      }
    }, 36);
  } else {
    rafId = requestAnimationFrame(tickAll);
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopLoopIfIdle();
    } else if (activeInstances.size > 0) {
      scheduleLoop();
    }
  });
}

export class SkalitoBlackGlassElement extends HTMLElement {
  static get observedAttributes() {
    return ["state", "look", "size", "theme", "renderer", "interactive", "paused", "label", "autosleep"];
  }

  constructor() {
    super();
    this.engine = new SkalitoMotionEngine("idle");
    this._size = 220;
    this._themeMode = "auto"; // auto | dark | light
    this._themeValue = 0;     // 0 = dark, 1 = light
    this._rendererPref = "auto"; // auto | webgl | svg
    this._activeRenderer = "webgl";
    this._interactive = true;
    this._paused = false;
    this._isVisible = true;
    this._manualReducedMotion = null;

    this._stage = null;
    this._canvas = null;
    this._ctx2d = null;
    this._svgRenderer = null;
    this._io = null;
    this._unsubContext = null;
    this._mqReduced = null;

    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onGlobalPointerMove = this._handleGlobalPointerMove.bind(this);
    this._onReducedMotionChange = this._syncReducedMotion.bind(this);
  }

  connectedCallback() {
    if (!this._stage) {
      this._buildDom();
    }
    this._syncAttributes();
    this._syncReducedMotion();
    this._bindObservers();

    activeInstances.add(this);
    this.renderNow();
    scheduleLoop();
  }

  disconnectedCallback() {
    this.dispose();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;
    if (name === "state") this.setState(newValue || "idle");
    if (name === "look") this.lookAt(newValue || "auto");
    if (name === "size") this.setSize(newValue || 220);
    if (name === "theme") this.setTheme(newValue || "auto");
    if (name === "renderer") this.setRendererMode(newValue || "auto");
    if (name === "interactive") this._interactive = newValue !== "false";
    if (name === "paused") this.setPaused(newValue !== null && newValue !== "false");
    if (name === "label" && this._stage) {
      this._stage.setAttribute("aria-label", newValue || "Skalito Black Glass");
    }
    if (name === "autosleep") {
      this.engine.setAutoSleepSeconds(Number(newValue) || 0);
    }
  }

  // Public Properties (backward-compatible with SkalitoMascot)
  get state() { return this.engine.state; }
  set state(v) { this.setState(v); }

  get size() { return this._size; }
  set size(v) { this.setSize(v); }

  get paused() { return this._paused; }
  set paused(v) { this.setPaused(v); }

  get activeRenderer() { return this._activeRenderer; }

  // Public Methods
  setState(nextState, options) {
    const resolved = this.engine.setState(normalizeState(nextState), options);
    this.dataset.state = resolved;
    this.dispatchEvent(new CustomEvent("skalito:statechange", { detail: { state: resolved } }));
    if (this._paused) this.renderNow();
    return resolved;
  }

  lookAt(directionOrPoint) {
    if (directionOrPoint && typeof directionOrPoint === "object") {
      this.engine.setPointerGaze(directionOrPoint.x || 0, directionOrPoint.y || 0, true);
    } else {
      this.engine.setLookDirection(directionOrPoint || "auto");
    }
    if (this._paused) this.renderNow();
  }

  lookAtElement(element) {
    if (!element || !this.isConnected) return;
    const myRect = this.getBoundingClientRect();
    const targetRect = element.getBoundingClientRect();
    const dx = (targetRect.left + targetRect.width / 2) - (myRect.left + myRect.width / 2);
    const dy = (myRect.top + myRect.height / 2) - (targetRect.top + targetRect.height / 2);
    const maxDist = Math.max(160, Math.min(window.innerWidth, window.innerHeight) * 0.45);
    this.engine.setPointerGaze(dx / maxDist, dy / maxDist, true);
  }

  setSize(sizePx) {
    const num = Number(sizePx);
    this._size = Number.isFinite(num) && num >= 20 ? num : 220;
    this.style.width = `${this._size}px`;
    this.style.height = `${this._size}px`;
    this._resizeCanvas();
    this.renderNow();
  }

  setTheme(mode) {
    const m = String(mode || "auto").toLowerCase();
    this._themeMode = m === "light" || m === "dark" ? m : "auto";
    this._updateResolvedTheme();
    this.renderNow();
  }

  setRendererMode(mode) {
    const m = String(mode || "auto").toLowerCase();
    this._rendererPref = m === "webgl" || m === "svg" ? m : "auto";
    this._resolveRenderer();
    this.renderNow();
  }

  setReducedMotion(overrideOrNull) {
    this._manualReducedMotion = overrideOrNull === null ? null : Boolean(overrideOrNull);
    this._syncReducedMotion();
    this.renderNow();
  }

  setPaused(isPaused) {
    this._paused = Boolean(isPaused);
    this.dataset.paused = String(this._paused);
    if (!this._paused) {
      scheduleLoop();
    }
  }

  blink() {
    this.engine.triggerBlink(false);
  }

  doubleBlink() {
    this.engine.triggerBlink(true);
  }

  tap(normX = 0, normY = 0) {
    this.engine.triggerTap(normX, normY);
    this.dispatchEvent(new CustomEvent("skalito:tap", { detail: { state: this.engine.state } }));
  }

  celebrate() {
    this.engine.triggerCelebrate();
  }

  wave() {
    this.engine.applyJellyImpulse(0.06, 0.03, 0.07);
    this.engine.triggerBlink(false);
  }

  point() {
    this.engine.applyJellyImpulse(0.045, 0.015, -0.05);
  }

  wake() {
    const st = this.engine.wake();
    this.dataset.state = st;
    this.dispatchEvent(new CustomEvent("skalito:statechange", { detail: { state: st } }));
    return st;
  }

  /**
   * Maps real Controle de Validade events directly to Skalito states & impulses
   */
  triggerSystemEvent(eventKey) {
    const mapping = SYSTEM_EVENT_MAP[eventKey];
    if (!mapping) return null;
    this.setState(mapping.state, { withImpulse: false });
    if (mapping.impulse === "celebrate") this.celebrate();
    else if (mapping.impulse === "greet") this.wave();
    else if (mapping.impulse === "poke") this.engine.applyJellyImpulse(0.06, 0.02, -0.05);
    else if (mapping.impulse === "focus") this.engine.applyJellyImpulse(0.04, 0.01, 0);
    return mapping;
  }

  renderNow() {
    if (!this._stage) return;
    this._updateResolvedTheme();
    const snapshot = this.engine.step(0.016);
    this._drawSnapshot(snapshot);
  }

  dispose() {
    activeInstances.delete(this);
    stopLoopIfIdle();

    if (this._io) {
      this._io.disconnect();
      this._io = null;
    }
    if (this._themeObserver) {
      this._themeObserver.disconnect();
      this._themeObserver = null;
    }
    if (this._unsubContext) {
      this._unsubContext();
      this._unsubContext = null;
    }
    if (this._mqReduced) {
      this._mqReduced.removeEventListener?.("change", this._onReducedMotionChange);
      this._mqReduced = null;
    }
    if (this._stage) {
      this._stage.removeEventListener("pointerdown", this._onPointerDown);
    }
    window.removeEventListener("pointermove", this._onGlobalPointerMove);

    if (this._svgRenderer) {
      this._svgRenderer.dispose();
      this._svgRenderer = null;
    }
    this._canvas = null;
    this._ctx2d = null;
    this._stage = null;
  }

  // Internal lifecycle & rendering
  _buildDom() {
    this.style.display = "inline-block";
    this.style.position = "relative";
    this.style.userSelect = "none";
    this.style.webkitTapHighlightColor = "transparent";
    this.style.touchAction = "manipulation";

    const stage = document.createElement("div");
    stage.className = "skalito-bg-stage";
    stage.setAttribute("role", "img");
    stage.setAttribute("aria-label", this.getAttribute("label") || "Skalito Black Glass");
    stage.style.position = "relative";
    stage.style.width = "100%";
    stage.style.height = "100%";
    stage.style.cursor = "pointer";

    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    stage.appendChild(canvas);

    this.innerHTML = "";
    this.appendChild(stage);

    this._stage = stage;
    this._canvas = canvas;
    this._ctx2d = canvas.getContext("2d", { alpha: true });
    this._svgRenderer = new SkalitoSvgRenderer(stage);

    stage.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointermove", this._onGlobalPointerMove, { passive: true });
  }

  _syncAttributes() {
    this._interactive = this.getAttribute("interactive") !== "false";
    this.setSize(this.getAttribute("size") || this._size);
    this.setTheme(this.getAttribute("theme") || this._themeMode);
    this.setRendererMode(this.getAttribute("renderer") || this._rendererPref);
    this.setState(this.getAttribute("state") || this.engine.state, { withImpulse: false });
    if (this.hasAttribute("look")) {
      this.lookAt(this.getAttribute("look"));
    }
    if (this.hasAttribute("autosleep")) {
      this.engine.setAutoSleepSeconds(Number(this.getAttribute("autosleep")) || 0);
    }
    this.setPaused(this.hasAttribute("paused") && this.getAttribute("paused") !== "false");
  }

  _bindObservers() {
    if (typeof IntersectionObserver !== "undefined") {
      this._io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this._isVisible = Boolean(entry && entry.isIntersecting);
          if (this._isVisible && !this._paused) {
            scheduleLoop();
          }
        },
        { threshold: 0.02 }
      );
      this._io.observe(this);
    }

    if (typeof MutationObserver !== "undefined" && document.documentElement) {
      this._themeObserver = new MutationObserver(() => {
        if (this._themeMode === "auto") {
          this._updateResolvedTheme();
          if (this._paused) this.renderNow();
        }
      });
      this._themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"]
      });
    }

    if (typeof window.matchMedia === "function") {
      this._mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      this._mqReduced.addEventListener?.("change", this._onReducedMotionChange);
    }

    this._unsubContext = sharedWebGLEngine.onContextEvent(() => {
      this._resolveRenderer();
      this.renderNow();
    });
  }

  _syncReducedMotion() {
    const sysReduced = Boolean(this._mqReduced && this._mqReduced.matches);
    const active = this._manualReducedMotion !== null ? this._manualReducedMotion : sysReduced;
    this.engine.setReducedMotion(active);
  }

  _updateResolvedTheme() {
    if (this._themeMode === "light") {
      this._themeValue = 1.0;
    } else if (this._themeMode === "dark") {
      this._themeValue = 0.0;
    } else {
      const htmlTheme = document.documentElement.getAttribute("data-theme") || "";
      this._themeValue = htmlTheme === "light" ? 1.0 : 0.0;
    }
  }

  _resolveRenderer() {
    if (!this._canvas || !this._svgRenderer) return;
    let useWebGL = false;
    if (this._rendererPref === "webgl") {
      useWebGL = sharedWebGLEngine.ensureInit();
    } else if (this._rendererPref === "svg") {
      useWebGL = false;
    } else {
      // Auto mode: real-time 3D WebGL when available, seamless SVG fallback otherwise
      useWebGL = sharedWebGLEngine.ensureInit();
    }

    this._activeRenderer = useWebGL ? "webgl" : "svg";
    this.dataset.renderer = this._activeRenderer;
    this._canvas.style.display = useWebGL ? "block" : "none";
    this._svgRenderer.setVisible(!useWebGL);
    if (useWebGL) {
      this._resizeCanvas();
    }
  }

  _resizeCanvas() {
    if (!this._canvas) return;
    const dpr = sharedWebGLEngine.getRecommendedDpr();
    const cssSize = Math.max(this._size, Math.round(this.clientWidth || 0), Math.round(this.clientHeight || 0));
    const px = Math.max(48, Math.min(Math.round(cssSize * dpr), 960));
    if (this._canvas.width !== px || this._canvas.height !== px) {
      this._canvas.width = px;
      this._canvas.height = px;
    }
  }

  _handlePointerDown(event) {
    if (!this._interactive) return;
    const rect = this.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = (0.5 - (event.clientY - rect.top) / Math.max(1, rect.height)) * 2;
    this.engine.setPointerGaze(nx * 0.8, ny * 0.8, true);
    this.tap(nx, ny);
  }

  _handleGlobalPointerMove(event) {
    if (!this._interactive || !this._isVisible || this._paused) return;
    if (this.engine.gazeMode !== "auto" || this.engine.state === "sleeping") return;
    const rect = this.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = event.clientX - cx;
    const dy = cy - event.clientY; // +Y up
    const dist = Math.hypot(dx, dy);

    // Subtle attentive radius proportional to viewport
    const maxRadius = Math.max(260, Math.min(window.innerWidth, window.innerHeight) * 0.55);
    if (dist <= maxRadius * 1.65) {
      const nx = Math.max(-1, Math.min(1, dx / (maxRadius * 0.65)));
      const ny = Math.max(-1, Math.min(1, dy / (maxRadius * 0.65)));
      this.engine.setPointerGaze(nx, ny, true);
    }
  }

  _tick(dt) {
    this._updateResolvedTheme();
    const snapshot = this.engine.step(dt);
    this._drawSnapshot(snapshot);
  }

  _drawSnapshot(snapshot) {
    if (this._activeRenderer === "webgl" && this._canvas && this._ctx2d) {
      const cssSize = Math.max(this._size, Math.round(this.clientWidth || 0), Math.round(this.clientHeight || 0));
      const ok = sharedWebGLEngine.renderToCanvas(this._canvas, this._ctx2d, snapshot, this._themeValue, cssSize);
      if (!ok) {
        // Automatic seamless fallback to SVG if WebGL fails mid-session
        this._activeRenderer = "svg";
        this.dataset.renderer = "svg";
        this._canvas.style.display = "none";
        this._svgRenderer?.setVisible(true);
        this._svgRenderer?.render(snapshot, this._themeValue);
      }
    } else if (this._svgRenderer) {
      this._svgRenderer.render(snapshot, this._themeValue);
    }
  }
}

if (typeof customElements !== "undefined" && !customElements.get("skalito-black-glass")) {
  customElements.define("skalito-black-glass", SkalitoBlackGlassElement);
}

export * from "./constants.js";
