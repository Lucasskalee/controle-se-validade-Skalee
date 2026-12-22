/**
 * BootPerformance.js — Qualidade Adaptativa, Detecção WebGL/Retina e Métricas Reais (Etapa 1.5C)
 *
 * - Permite devicePixelRatio nativo até 3.0× (Retina iPhone 11 Pro Max 414×896 → 1242×2688 px reais)
 *   aproveitando a leveza extrema da cena da abertura (apenas 2 malhas metálicas em Metallic Reveal)
 * - Detecta suporte real a WebGL2, MSAA (MAX_SAMPLES), highp fragment shader precision e anisotropia
 * - Não rebaixa dispositivos Retina capazes por ausência de navigator.deviceMemory no Safari iOS
 */

export const BOOT_QUALITY_PRESETS = Object.freeze({
  high: {
    id: "high",
    label: "Alta (Retina)",
    maxDpr: 3.0,
    bevelSegs: 4,
    curveSegs: 16,
    crystalCount: 44,
    shardCount: 56,
    particleCount: 240,
    antialias: true,
    envMapSize: 512,
    clearcoat: true,
    precision: "highp"
  },
  medium: {
    id: "medium",
    label: "Média",
    maxDpr: 2.5,
    bevelSegs: 3,
    curveSegs: 12,
    crystalCount: 28,
    shardCount: 36,
    particleCount: 150,
    antialias: true,
    envMapSize: 256,
    clearcoat: true,
    precision: "highp"
  },
  low: {
    id: "low",
    label: "Econômica",
    maxDpr: 1.5,
    bevelSegs: 2,
    curveSegs: 8,
    crystalCount: 16,
    shardCount: 20,
    particleCount: 80,
    antialias: true,
    envMapSize: 128,
    clearcoat: false,
    precision: "mediump"
  }
});

let cachedCapabilities = null;

/**
 * Inspeciona WebGL, precisão highp, MSAA, anisotropia e GPU real (nunca por User-Agent)
 */
export function detectBootCapabilities() {
  if (cachedCapabilities) return cachedCapabilities;

  const nativeDpr = typeof window !== "undefined" ? Math.max(1, Number(window.devicePixelRatio) || 1) : 1;

  const result = {
    webglAvailable: false,
    webgl2: false,
    isSoftwareGl: false,
    gpuRenderer: "Indisponível",
    nativeDpr,
    highpSupported: false,
    maxSamples: 0,
    maxAnisotropy: 4,
    deviceMemory: typeof navigator !== "undefined" ? Number(navigator.deviceMemory || 0) : 0,
    hardwareConcurrency: typeof navigator !== "undefined" ? Number(navigator.hardwareConcurrency || 4) : 4,
    prefersReducedMotion:
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    recommendedQuality: "high"
  };

  if (typeof document !== "undefined") {
    try {
      const probe = document.createElement("canvas");
      const gl2 = probe.getContext("webgl2", {
        antialias: true,
        powerPreference: "high-performance",
        failIfMajorPerformanceCaveat: false
      });
      const gl = gl2 || probe.getContext("webgl", {
        antialias: true,
        failIfMajorPerformanceCaveat: false
      });
      if (gl) {
        result.webglAvailable = true;
        result.webgl2 = Boolean(gl2);
        const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
        const param = debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || "WebGL");
        result.gpuRenderer = gpu;
        result.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

        // Verifica suporte real a precisão highp no fragment shader
        try {
          const highp = gl.getShaderPrecisionFormat?.(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
          result.highpSupported = Boolean(highp && highp.precision > 0);
        } catch {
          result.highpSupported = false;
        }

        // Verifica amostras MSAA (WebGL2)
        if (gl2) {
          try {
            result.maxSamples = Number(gl2.getParameter(gl2.MAX_SAMPLES) || 0);
          } catch {
            result.maxSamples = 0;
          }
        }

        // Verifica anisotropia máxima
        try {
          const anisoExt =
            gl.getExtension("EXT_texture_filter_anisotropic") ||
            gl.getExtension("MOZ_EXT_texture_filter_anisotropic") ||
            gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
          if (anisoExt) {
            result.maxAnisotropy = Math.min(16, Number(gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4));
          }
        } catch {
          result.maxAnisotropy = 4;
        }

        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    } catch {
      result.webglAvailable = false;
    }
  }

  // Resolução automática privilegiando nitidez Retina na cena leve da abertura (2 malhas)
  if (!result.webglAvailable || result.isSoftwareGl) {
    result.recommendedQuality = "low";
  } else if (
    (result.deviceMemory > 0 && result.deviceMemory <= 2) ||
    (result.hardwareConcurrency > 0 && result.hardwareConcurrency <= 2)
  ) {
    result.recommendedQuality = "medium";
  } else {
    result.recommendedQuality = "high";
  }

  cachedCapabilities = result;
  return result;
}

export function resolveQualityPreset(requested = "auto") {
  const caps = detectBootCapabilities();
  const key = requested === "auto" || !BOOT_QUALITY_PRESETS[requested] ? caps.recommendedQuality : requested;
  const preset = BOOT_QUALITY_PRESETS[key] || BOOT_QUALITY_PRESETS.high;
  const nativeDpr = typeof window !== "undefined" ? Math.max(1, Number(window.devicePixelRatio) || 1) : 1;
  return {
    ...preset,
    nativeDpr,
    effectiveDpr: caps.isSoftwareGl ? 1 : Math.min(nativeDpr, preset.maxDpr),
    effectiveAntialias: caps.isSoftwareGl ? false : preset.antialias,
    effectivePrecision: caps.highpSupported ? preset.precision : "mediump",
    maxSamples: caps.maxSamples,
    maxAnisotropy: caps.maxAnisotropy,
    webgl2: caps.webgl2,
    isSoftwareGl: caps.isSoftwareGl
  };
}

/**
 * Medidor leve de FPS e tempo médio de frame (sem alocações por tick)
 */
export class BootFpsTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this._frames = 0;
    this._windowStart = 0;
    this._lastNow = 0;
    this._frameMsAccum = 0;
    this.fps = 0;
    this.avgFrameMs = 0;
    this.minFps = 0;
    this.sampleCount = 0;
  }

  sample(now) {
    if (!this._windowStart) {
      this._windowStart = now;
      this._lastNow = now;
      return;
    }
    const dtMs = Math.max(0.1, now - this._lastNow);
    this._lastNow = now;
    this._frames += 1;
    this._frameMsAccum += dtMs;

    const elapsed = now - this._windowStart;
    if (elapsed >= 350) {
      const measured = Math.round((this._frames * 1000) / elapsed);
      this.fps = measured;
      this.avgFrameMs = Number((this._frameMsAccum / this._frames).toFixed(1));
      this.sampleCount += 1;
      this.minFps = this.minFps === 0 ? measured : Math.min(this.minFps, measured);
      this._frames = 0;
      this._frameMsAccum = 0;
      this._windowStart = now;
    }
  }

  getSnapshot() {
    return {
      fps: this.fps,
      avgFrameMs: this.avgFrameMs,
      minFps: this.minFps,
      measured: this.sampleCount > 0
    };
  }
}

/**
 * Pacing seguro em Software WebGL (evita travar a thread principal durante renderização em CPU)
 */
export function scheduleAfterSoftwareDraw(renderer, callback, cancelRef) {
  try {
    const gl = renderer?.getContext?.();
    if (gl && typeof gl.fenceSync === "function") {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (cancelRef.cancelled) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          cancelRef.timerId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          cancelRef.timerId = window.setTimeout(callback, 42);
        }
      };
      cancelRef.timerId = window.setTimeout(poll, 6);
      return;
    }
  } catch {
    // Fallback limpo
  }
  cancelRef.timerId = window.setTimeout(callback, 48);
}
