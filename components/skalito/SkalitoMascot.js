/**
 * SkalitoMascot — Web Component oficial do Mascote SKALITO BLACK GLASS 3D
 *
 * Preserva integralmente as APIs públicas e contratos legados (<skalito-mascot>,
 * <skalito-animated> e spiritMascotMarkup) enquanto renderiza o novo motor
 * modular Black Glass 3D (WebGL SDF em tempo real + fallback vetorial SVG).
 */

import {
  SKALITO_STATES,
  SKALITO_PALETTE,
  STATE_PRESETS,
  SYSTEM_EVENT_MAP,
  normalizeState
} from "../skalito-black-glass/constants.js";
import "../skalito-black-glass/SkalitoBlackGlass.js";

const DEFAULT_STATE = "idle";
const DEFAULT_LOOK = "auto";
const DEFAULT_SIZE = 220;

export class SkalitoMascot extends HTMLElement {
  static get observedAttributes() {
    return ["state", "look", "size", "theme", "renderer", "debug", "paused", "label", "autosleep", "interactive"];
  }

  constructor() {
    super();
    this._state = DEFAULT_STATE;
    this._look = DEFAULT_LOOK;
    this._size = DEFAULT_SIZE;
    this._theme = "auto";
    this._renderer = "auto";
    this._debug = false;
    this._paused = false;
    this._inner = null;
  }

  connectedCallback() {
    if (!this._inner) {
      this.render();
    }
    this.syncAll();
  }

  disconnectedCallback() {
    if (this._inner && typeof this._inner.dispose === "function") {
      this._inner.dispose();
    }
    this._inner = null;
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue) return;
    if (name === "state") this.setState(newValue || DEFAULT_STATE);
    if (name === "look") this.lookAt(newValue || DEFAULT_LOOK);
    if (name === "size") this.setSize(newValue || DEFAULT_SIZE);
    if (name === "theme") this.setTheme(newValue || "auto");
    if (name === "renderer") this.setRendererMode(newValue || "auto");
    if (name === "debug") this.setDebug(newValue !== null && newValue !== "false");
    if (name === "paused") this.setPaused(newValue !== null && newValue !== "false");
    if (name === "label" && this._inner) {
      this._inner.setAttribute("label", newValue || "Skalito Black Glass");
    }
    if (name === "autosleep" && this._inner) {
      this._inner.setAttribute("autosleep", newValue || "0");
    }
    if (name === "interactive" && this._inner) {
      this._inner.setAttribute("interactive", newValue ?? "true");
    }
  }

  get state() { return this._state; }
  set state(value) { this.setState(value); }

  get look() { return this._look; }
  set look(value) { this.lookAt(value); }

  get size() { return this._size; }
  set size(value) { this.setSize(value); }

  get debug() { return this._debug; }
  set debug(value) { this.setDebug(value); }

  get paused() { return this._paused; }
  set paused(value) { this.setPaused(value); }

  setState(nextState) {
    const raw = String(nextState || "").toLowerCase();
    const resolved = normalizeState(raw);
    this._state = resolved;
    this.dataset.state = resolved;

    if (this._inner) {
      if (raw === "static") {
        this._inner.setState("idle", { withImpulse: false });
        this._inner.setReducedMotion(true);
      } else {
        this._inner.setReducedMotion(null);
        this._inner.setState(resolved);
      }
    }
    return resolved;
  }

  lookAt(directionOrPoint) {
    this._look = typeof directionOrPoint === "string" ? directionOrPoint.toLowerCase() : "point";
    this.dataset.look = this._look;
    this._inner?.lookAt(directionOrPoint);
  }

  lookAtElement(element) {
    this._inner?.lookAtElement(element);
  }

  setSize(sizeValue) {
    const num = Number(sizeValue);
    const validNum = Number.isFinite(num) && num >= 20 ? num : DEFAULT_SIZE;
    this._size = validNum;
    this.style.setProperty("--sk-skalito-size", `${validNum}px`);
    this._inner?.setSize(validNum);
  }

  setTheme(themeMode) {
    this._theme = String(themeMode || "auto").toLowerCase();
    this._inner?.setTheme(this._theme);
  }

  setRendererMode(mode) {
    this._renderer = String(mode || "auto").toLowerCase();
    this._inner?.setRendererMode(this._renderer);
  }

  setDebug(isDebug) {
    this._debug = Boolean(isDebug);
    this.classList.toggle("skalito-debug-mode", this._debug);
  }

  setPaused(isPaused) {
    this._paused = Boolean(isPaused);
    this.classList.toggle("skalito-paused", this._paused);
    this._inner?.setPaused(this._paused);
  }

  triggerEvent(eventName) {
    if (this._paused || !this._inner) return;
    const evt = String(eventName || "").toLowerCase();
    if (evt === "blink") this._inner.blink();
    else if (evt === "doubleblink") this._inner.doubleBlink();
    else if (evt === "wave" || evt === "sparkle") this._inner.wave();
    else if (evt === "point") this._inner.point();
    else if (evt === "celebrate" || evt === "wings" || evt === "flap") this._inner.celebrate();
    else if (evt === "tap") this._inner.tap(0, 0);
  }

  wave() { this.triggerEvent("wave"); }
  blink() { this.triggerEvent("blink"); }
  doubleBlink() { this.triggerEvent("doubleblink"); }
  flapWings() { this.triggerEvent("celebrate"); }
  point() { this.triggerEvent("point"); }
  celebrate() { this.triggerEvent("celebrate"); }
  tap(nx = 0, ny = 0) { this._inner?.tap(nx, ny); }
  wake() { return this._inner?.wake(); }
  triggerSystemEvent(eventKey) { return this._inner?.triggerSystemEvent(eventKey); }

  reset() {
    this.setState(DEFAULT_STATE);
    this.lookAt(DEFAULT_LOOK);
    this.setSize(DEFAULT_SIZE);
  }

  syncAll() {
    this.setSize(this.getAttribute("size") || this._size);
    this.setTheme(this.getAttribute("theme") || this._theme);
    this.setRendererMode(this.getAttribute("renderer") || this._renderer);
    this.setState(this.getAttribute("state") || this._state);
    if (this.hasAttribute("look")) {
      this.lookAt(this.getAttribute("look"));
    }
    this.setDebug(this.hasAttribute("debug") ? this.getAttribute("debug") !== "false" : this._debug);
    this.setPaused(this.hasAttribute("paused") ? this.getAttribute("paused") !== "false" : this._paused);
  }

  render() {
    const label = this.getAttribute("label") || "Skalito Black Glass";
    const autosleep = this.getAttribute("autosleep") || "0";
    const interactive = this.getAttribute("interactive") ?? "true";

    this.innerHTML = "";
    const el = document.createElement("skalito-black-glass");
    el.setAttribute("size", String(this._size));
    el.setAttribute("state", this._state);
    el.setAttribute("theme", this._theme);
    el.setAttribute("renderer", this._renderer);
    el.setAttribute("label", label);
    el.setAttribute("autosleep", autosleep);
    el.setAttribute("interactive", interactive);
    this.appendChild(el);
    this._inner = el;
  }
}

export { SkalitoMascot as SkalitoMascotElement };
export { SKALITO_STATES, SKALITO_PALETTE, STATE_PRESETS, SYSTEM_EVENT_MAP };

if (typeof customElements !== "undefined" && !customElements.get("skalito-mascot")) {
  customElements.define("skalito-mascot", SkalitoMascot);
  customElements.define("skalito-animated", class extends SkalitoMascot {});
}

/**
 * Gera a marcação oficial do Skalito Black Glass 3D para o Tour e o Prompt do Cabeçalho.
 * Preserva a assinatura spiritMascotMarkup(label, options) usada no sistema.
 */
export function spiritMascotMarkup(label = "Skalito", options = {}) {
  const size = Number(options.size) || 148;
  const state = normalizeState(options.state || "idle");
  const autosleep = Number(options.autosleep) || 0;
  const interactive = options.interactive === false ? "false" : "true";
  const safeLabel = String(label || "Skalito").replace(/"/g, "&quot;");

  return `
    <div class="mascot is-floating skalito-tour-mascot skalito-black-glass-host" role="img" aria-label="${safeLabel}">
      <skalito-black-glass
        size="${size}"
        state="${state}"
        theme="auto"
        autosleep="${autosleep}"
        interactive="${interactive}"
        label="${safeLabel}">
      </skalito-black-glass>
    </div>
  `;
}
