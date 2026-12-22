/**
 * BootSkalito.js — Orquestração Independente do Skalito Black Glass Original (WebGL Prioritário)
 *
 * Reutiliza integralmente o componente oficial <skalito-black-glass> sem modificá-lo:
 * - Prioriza WebGL Black Glass 3D (shader de vidro obsidiano, reflexos dinâmicos, olhos ciano
 *   luminosos, física gelatinosa, respiração, piscadas naturais, expressões, pequenos saltos e
 *   reação à interação) independentemente de a logo estar em Oficial 2D, qualidade econômica ou
 *   Reduced Motion
 * - SVG permanece exclusivamente como recurso de emergência quando o dispositivo realmente não
 *   suporta WebGL, quando ocorre falha de inicialização ou quando selecionado explicitamente no lab
 */

import "../skalito-black-glass/SkalitoBlackGlass.js";
import { clamp01 } from "./BootTimeline.js";

function normalizeSkalitoRendererMode(mode) {
  const v = String(mode || "webgl").toLowerCase();
  if (v === "svg") return "svg";
  if (v === "auto") return "auto";
  return "webgl";
}

export class BootSkalitoStage {
  constructor(container, { rendererMode = "webgl", forceSvg = false, reducedMotion = false } = {}) {
    this.container = container;
    this.rendererMode = forceSvg ? "svg" : normalizeSkalitoRendererMode(rendererMode);
    this.reducedMotion = Boolean(reducedMotion);

    this._root = null;
    this._eyesLayer = null;
    this._rimGlow = null;
    this._skalitoEl = null;
    this._blinkFired = false;
    this._hopFired = false;
    this._lastVisible = false;
    this._size = 96;

    this._build();
  }

  _build() {
    const wrap = document.createElement("div");
    wrap.className = "sk-boot-skalito-wrap";

    // Reflexo azul discreto de ambiente sob/ao redor do vidro obsidiano
    const rimGlow = document.createElement("div");
    rimGlow.className = "sk-boot-skalito-rim";
    rimGlow.setAttribute("aria-hidden", "true");
    wrap.appendChild(rimGlow);

    // Dois pequenos olhos luminosos ciano que emergem primeiro na escuridão (3,80s -> 4,02s)
    const eyesLayer = document.createElement("div");
    eyesLayer.className = "sk-boot-skalito-eyes-preview";
    eyesLayer.setAttribute("aria-hidden", "true");
    eyesLayer.innerHTML = `
      <span class="sk-boot-skalito-eye"></span>
      <span class="sk-boot-skalito-eye"></span>
    `;
    wrap.appendChild(eyesLayer);

    // Instância real do Skalito Black Glass original (WebGL 3D prioritário + reação à interação)
    const el = document.createElement("skalito-black-glass");
    el.className = "sk-boot-skalito-el";
    el.setAttribute("size", String(this._size));
    el.setAttribute("theme", "dark");
    el.setAttribute("state", "curious");
    el.setAttribute("look", "up");
    el.setAttribute("interactive", "true");
    el.setAttribute("paused", "true");
    el.setAttribute("renderer", this.rendererMode);
    el.setAttribute("label", "Skalito Black Glass na abertura Skalee");
    wrap.appendChild(el);

    this.container.appendChild(wrap);
    this._root = wrap;
    this._rimGlow = rimGlow;
    this._eyesLayer = eyesLayer;
    this._skalitoEl = el;

    if (typeof el.setReducedMotion === "function") {
      el.setReducedMotion(this.reducedMotion);
    }
  }

  resize(stageWidth, stageHeight) {
    if (!this._skalitoEl) return;
    const minDim = Math.min(stageWidth || 800, stageHeight || 600);
    const nextSize = Math.max(72, Math.min(122, Math.round(minDim * 0.18)));
    if (nextSize !== this._size) {
      this._size = nextSize;
      this._skalitoEl.setSize?.(nextSize);
    }
  }

  setRendererMode(mode) {
    this.rendererMode = normalizeSkalitoRendererMode(mode);
    if (this._skalitoEl) {
      this._skalitoEl.setRendererMode?.(this.rendererMode);
    }
  }

  // Compatibilidade legada (mantém independência quando false)
  setForceSvg(forceSvg) {
    this.setRendererMode(forceSvg ? "svg" : "webgl");
  }

  setReducedMotion(reduced) {
    this.reducedMotion = Boolean(reduced);
    if (this._skalitoEl) {
      // Controla intensidade das animações preservando o renderizador WebGL 3D original
      this._skalitoEl.setReducedMotion?.(this.reducedMotion);
    }
  }

  getActiveRenderer() {
    if (!this._skalitoEl) return this.rendererMode === "svg" ? "svg" : "webgl";
    return this._skalitoEl.activeRenderer || (this.rendererMode === "svg" ? "svg" : "webgl");
  }

  getDiagnostics() {
    const active = this.getActiveRenderer();
    const fallbackUsed = this.rendererMode !== "svg" && active === "svg";
    return {
      mode: this.rendererMode,
      active,
      fallbackUsed,
      label:
        active === "webgl"
          ? "WebGL Black Glass 3D"
          : fallbackUsed
            ? "SVG de emergência (WebGL indisponível)"
            : "SVG de emergência (selecionado)"
    };
  }

  resetSequence() {
    this._blinkFired = false;
    this._hopFired = false;
    if (this._skalitoEl) {
      this._skalitoEl.setState?.("curious", { withImpulse: false });
      this._skalitoEl.lookAt?.("up");
    }
  }

  update(channels, { visible = true, paused = false } = {}) {
    if (!this._root || !this._skalitoEl) return;

    const eyesAlpha = visible ? clamp01(channels.skalitoEyesAlpha) : 0;
    const bodyAlpha = visible ? clamp01(channels.skalitoBodyAlpha) : 0;
    const anyVisible = eyesAlpha > 0.005 || bodyAlpha > 0.005;

    this._root.style.opacity = anyVisible ? "1" : "0";
    this._root.style.visibility = anyVisible ? "visible" : "hidden";

    if (!anyVisible) {
      if (this._lastVisible) {
        this._skalitoEl.setPaused?.(true);
        this._lastVisible = false;
      }
      return;
    }

    // Olhos ciano pré-emergência cedem lugar suavemente ao shader real do Skalito Black Glass
    const previewEyesOpacity = eyesAlpha * (1 - bodyAlpha * 0.94);
    this._eyesLayer.style.opacity = previewEyesOpacity.toFixed(3);
    this._eyesLayer.style.transform = `translate(-50%, -50%) scale(${(0.86 + eyesAlpha * 0.14).toFixed(3)})`;

    // Corpo 3D real do Skalito Black Glass + reflexo azul ambiente
    this._skalitoEl.style.opacity = bodyAlpha.toFixed(3);
    const scale = this.reducedMotion ? 1.0 : 0.88 + bodyAlpha * 0.12;
    const liftY = this.reducedMotion ? 0 : (1 - bodyAlpha) * 14;
    this._skalitoEl.style.transform = `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;

    this._rimGlow.style.opacity = (bodyAlpha * 0.78).toFixed(3);

    // Ativa loop interno do Skalito (respiração, reflexos, física gelatinosa) enquanto visível
    const shouldPauseSkalito = paused || bodyAlpha < 0.04;
    if (this._skalitoEl.paused !== shouldPauseSkalito) {
      this._skalitoEl.setPaused?.(shouldPauseSkalito);
    }
    if (!this._lastVisible && bodyAlpha >= 0.04) {
      this._skalitoEl.renderNow?.();
      this._lastVisible = true;
    }

    // Piscada natural + expressão amigável + pequeno salto gelatinoso sincronizado (~4,12s)
    if (channels.skalitoBlinkTrigger && !this._blinkFired && !paused) {
      this._blinkFired = true;
      this._skalitoEl.lookAt?.("center");
      this._skalitoEl.setState?.("happy", { withImpulse: !this.reducedMotion });
      this._skalitoEl.blink?.();
      if (!this.reducedMotion) {
        this._skalitoEl.wave?.();
      }
    } else if (!channels.skalitoBlinkTrigger && channels.skalitoBodyAlpha < 0.05) {
      this._blinkFired = false;
      this._hopFired = false;
    }
  }

  dispose() {
    if (this._skalitoEl) {
      try {
        this._skalitoEl.setPaused?.(true);
        this._skalitoEl.dispose?.();
      } catch {
        // Ignora erro de cleanup
      }
      this._skalitoEl = null;
    }
    this._root?.remove();
    this._root = null;
    this._eyesLayer = null;
    this._rimGlow = null;
  }
}
