/**
 * BootTimeline.js — Roteiros Cinematográficos & Curvas de Animação (Skalee Boot Experience)
 *
 * Suporta três variantes comparáveis no /boot-lab:
 *
 * 1) "skalee_hybrid" — SKALEE OFICIAL — HÍBRIDO (Padrão · 5,0s · 6 cenas · Etapa 1.5D):
 *    Referência visual e temporal da Etapa 1.5B (5,0s · Logo oficial 2D de alta fidelidade +
 *    SKALEE + CRIAR. EVOLUIR. IMPACTAR. + CONTROLE DE VALIDADE + Skalito Black Glass WebGL 3D).
 *
 * 2) "stage_1_5b" — Etapa 1.5B — Abertura + Skalito (5,0s · 6 cenas · WebGL 3D ou selecionável)
 *
 * 3) "metallic_reveal" — SKALEE SIGNATURE — METALLIC REVEAL (4,2s · 5 cenas · minimalista sem mascote)
 */

export const DEFAULT_BOOT_VARIANT = "skalee_hybrid";

export const HYBRID_BOOT_DURATION = 2.4;
export const HYBRID_BOOT_REDUCED_DURATION = 0.95;

export const METALLIC_REVEAL_DURATION = 4.2;
export const METALLIC_REVEAL_REDUCED_DURATION = 1.25;

export const BOOT_FULL_DURATION = 5.0;
export const BOOT_REDUCED_DURATION = 1.35;

export const METALLIC_REVEAL_SCENES = Object.freeze([
  {
    id: "mr_01",
    code: "C01",
    name: "Surgimento",
    start: 0.0,
    end: 0.7,
    summary: "Tela preta absoluta; iluminação lateral azul revela lentamente a silhueta e os chanfros do monograma."
  },
  {
    id: "mr_02",
    code: "C02",
    name: "Revelação",
    start: 0.7,
    end: 1.8,
    summary: "Rotação 3D suave com desaceleração natural revelando acabamento metálico, profundidade e azul elétrico progressivo."
  },
  {
    id: "mr_03",
    code: "C03",
    name: "Polimento",
    start: 1.8,
    end: 2.5,
    summary: "Monograma frontal travado (0°); varredura luminosa diagonal cruza o metal com luminosidade azul extremamente discreta."
  },
  {
    id: "mr_04",
    code: "C04",
    name: "Assinatura",
    start: 2.5,
    end: 3.2,
    summary: "Escrita oficial SKALEE surge abaixo na proporção exata da marca, sincronizada ao acorde tecnológico."
  },
  {
    id: "mr_05",
    code: "C05",
    name: "Finalização",
    start: 3.2,
    end: 4.2,
    summary: "Permanência limpa da marca completa centralizada seguida de transição suave para o sistema, sem flashes."
  }
]);

export const BOOT_SCENES = Object.freeze([
  {
    id: "scene_01",
    code: "C01",
    name: "Escuridão",
    start: 0.0,
    end: 0.7,
    summary: "Tela preta absoluta, som grave iniciando suavemente e partículas microscópicas distantes."
  },
  {
    id: "scene_02",
    code: "C02",
    name: "Presença",
    start: 0.7,
    end: 1.5,
    summary: "Luz de recorte azul extremamente discreta revela as bordas metálicas do monograma enquanto a câmera se aproxima."
  },
  {
    id: "scene_03",
    code: "C03",
    name: "Revelação",
    start: 1.5,
    end: 2.8,
    summary: "Reflexo prateado percorre o símbolo completo, o azul elétrico intensifica e a câmera posiciona-se frontalmente."
  },
  {
    id: "scene_04",
    code: "C04",
    name: "Assinatura Skalee",
    start: 2.8,
    end: 3.8,
    summary: "Monograma oficial integral com reflexo de estúdio e revelação suave da escrita SKALEE sincronizada ao áudio."
  },
  {
    id: "scene_05",
    code: "C05",
    name: "Skalito",
    start: 3.8,
    end: 4.6,
    summary: "Olhos ciano luminosos surgem discretamente na base com piscada natural, mantendo a marca como protagonista."
  },
  {
    id: "scene_06",
    code: "C06",
    name: "Entrada",
    start: 4.6,
    end: 5.0,
    summary: "Dissolução cinematográfica suave para o aplicativo, sem flashes nem telas brancas."
  }
]);

export const HYBRID_BOOT_SCENES = Object.freeze([
  {
    id: "hb_01",
    code: "C01",
    name: "Despertar Rápido",
    start: 0.0,
    end: 0.52,
    summary: "Monograma oficial 2D surge imediatamente com brilho metálico e sem espera escura."
  },
  {
    id: "hb_02",
    code: "C02",
    name: "Assinatura Skalee",
    start: 0.52,
    end: 1.0,
    summary: "Escrita oficial SKALEE, slogan e CONTROLE DE VALIDADE revelam-se com varredura de estúdio."
  },
  {
    id: "hb_03",
    code: "C03",
    name: "Skalito 3D",
    start: 1.0,
    end: 2.02,
    summary: "Skalito Black Glass WebGL 3D desperta abaixo da marca com olhos ciano e piscada natural."
  },
  {
    id: "hb_04",
    code: "C04",
    name: "Transição Direta",
    start: 2.02,
    end: 2.4,
    summary: "Dissolução fluida diretamente para o aplicativo sem tela preta intermediária."
  }
]);

export const BOOT_VARIANTS = Object.freeze({
  skalee_hybrid: Object.freeze({
    id: "skalee_hybrid",
    name: "SKALEE OFICIAL — HÍBRIDO",
    shortName: "Skalee Oficial — Híbrido (2,4s)",
    description:
      "Configuração oficial híbrida ágil (2,4s): Logo Skalee 2D de alta fidelidade (Monograma + SKALEE + CRIAR. EVOLUIR. IMPACTAR. + CONTROLE DE VALIDADE) com Skalito Black Glass WebGL 3D e transição direta.",
    duration: HYBRID_BOOT_DURATION,
    reducedDuration: HYBRID_BOOT_REDUCED_DURATION,
    holdAnchorTime: 1.65,
    errorAnchorTime: 1.45,
    defaultSoundProposal: "signature",
    defaultLogoRenderer: "official-2d",
    defaultSkalitoRenderer: "webgl",
    scenes: HYBRID_BOOT_SCENES
  }),
  stage_1_5b: Object.freeze({
    id: "stage_1_5b",
    name: "Etapa 1.5B — Abertura Completa + Skalito",
    shortName: "Etapa 1.5B (5,0s)",
    description: "Versão completa 5,0s com partículas discretas e aparição do Skalito (renderizadores selecionáveis).",
    duration: BOOT_FULL_DURATION,
    reducedDuration: BOOT_REDUCED_DURATION,
    holdAnchorTime: 3.78,
    errorAnchorTime: 3.35,
    defaultSoundProposal: "signature",
    defaultLogoRenderer: "webgl-3d",
    defaultSkalitoRenderer: "webgl",
    scenes: BOOT_SCENES
  }),
  metallic_reveal: Object.freeze({
    id: "metallic_reveal",
    name: "SKALEE SIGNATURE — METALLIC REVEAL",
    shortName: "Metallic Reveal (4,2s)",
    description: "Revelação metálica minimalista em fundo preto absoluto com composição vertical oficial pura (Monograma + SKALEE).",
    duration: METALLIC_REVEAL_DURATION,
    reducedDuration: METALLIC_REVEAL_REDUCED_DURATION,
    holdAnchorTime: 3.35,
    errorAnchorTime: 2.95,
    defaultSoundProposal: "metallic_reveal",
    defaultLogoRenderer: "webgl-3d",
    defaultSkalitoRenderer: "webgl",
    scenes: METALLIC_REVEAL_SCENES
  })
});

export function getVariantConfig(variant = DEFAULT_BOOT_VARIANT) {
  return BOOT_VARIANTS[variant] || BOOT_VARIANTS[DEFAULT_BOOT_VARIANT];
}

export function getVariantScenes(variant = DEFAULT_BOOT_VARIANT) {
  return getVariantConfig(variant).scenes;
}

export function getVariantDuration(variant = DEFAULT_BOOT_VARIANT, mode = "full") {
  const cfg = getVariantConfig(variant);
  return mode === "reduced" ? cfg.reducedDuration : cfg.duration;
}

export const clamp01 = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v);

export const lerp = (a, b, t) => a + (b - a) * t;

export const smoothstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

export const smootherstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const easeOutCubic = (t) => {
  const x = 1 - clamp01(t);
  return 1 - x * x * x;
};

export const easeInOutCubic = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export const easeOutQuart = (t) => {
  const x = 1 - clamp01(t);
  return 1 - x * x * x * x;
};

export const easeOutQuint = (t) => {
  const x = 1 - clamp01(t);
  return 1 - x * x * x * x * x;
};

export const easeInOutQuart = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};

export const easeOutExpo = (t) => {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
};

/**
 * Converte tempo real (segundos), modo ("full" | "reduced") e variante no tempo cinematográfico.
 */
export function resolveCinematicTime(
  elapsedSec,
  mode = "full",
  durationOverride = null,
  variant = DEFAULT_BOOT_VARIANT
) {
  const cfg = getVariantConfig(variant);
  const fullDur = cfg.duration;
  const isReduced = mode === "reduced";
  const targetDuration =
    Number.isFinite(durationOverride) && durationOverride > 0.4
      ? durationOverride
      : isReduced
        ? cfg.reducedDuration
        : fullDur;

  const progress = clamp01(elapsedSec / targetDuration);

  if (!isReduced) {
    return {
      elapsed: Math.min(elapsedSec, targetDuration),
      duration: targetDuration,
      progress,
      cinematicTime: progress * fullDur
    };
  }

  if (cfg.id === "metallic_reveal") {
    // Versão reduzida (1,25s): giro final rápido + polimento + SKALEE + saída limpa
    let cinematicTime = 1.25;
    if (progress < 0.36) {
      cinematicTime = lerp(1.25, 2.38, easeOutCubic(progress / 0.36));
    } else if (progress < 0.78) {
      cinematicTime = lerp(2.38, 3.45, (progress - 0.36) / 0.42);
    } else {
      cinematicTime = lerp(3.72, 4.20, (progress - 0.78) / 0.22);
    }
    return {
      elapsed: Math.min(elapsedSec, targetDuration),
      duration: targetDuration,
      progress,
      cinematicTime
    };
  }

  if (cfg.id === "skalee_hybrid") {
    // Modo reduzido Híbrido Oficial (0,95s): aparição imediata da marca + saída fluida direta
    let cinematicTime = 0.25;
    if (progress < 0.45) {
      cinematicTime = lerp(0.25, 0.96, easeOutCubic(progress / 0.45));
    } else if (progress < 0.72) {
      cinematicTime = lerp(0.96, 1.45, (progress - 0.45) / 0.27);
    } else {
      cinematicTime = lerp(2.02, HYBRID_BOOT_DURATION, (progress - 0.72) / 0.28);
    }
    return {
      elapsed: Math.min(elapsedSec, targetDuration),
      duration: targetDuration,
      progress,
      cinematicTime
    };
  }

  // Modo reduzido Etapa 1.5B (1,35s)
  let cinematicTime = 1.95;
  if (progress < 0.40) {
    cinematicTime = lerp(1.95, 2.82, easeOutCubic(progress / 0.40));
  } else if (progress < 0.78) {
    cinematicTime = lerp(2.82, 3.74, (progress - 0.40) / 0.38);
  } else {
    cinematicTime = lerp(4.58, 5.0, (progress - 0.78) / 0.22);
  }

  return {
    elapsed: Math.min(elapsedSec, targetDuration),
    duration: targetDuration,
    progress,
    cinematicTime
  };
}

export function getActiveScene(cinematicTime, variant = DEFAULT_BOOT_VARIANT) {
  const cfg = getVariantConfig(variant);
  const scenes = cfg.scenes;
  const t = Math.max(0, Math.min(cfg.duration, cinematicTime));
  for (let i = scenes.length - 1; i >= 0; i--) {
    if (t >= scenes[i].start) {
      const s = scenes[i];
      const span = Math.max(0.001, s.end - s.start);
      return {
        index: i,
        scene: s,
        localProgress: clamp01((t - s.start) / span)
      };
    }
  }
  return { index: 0, scene: scenes[0], localProgress: 0 };
}

/**
 * Avalia os canais cinematográficos para SKALEE SIGNATURE — METALLIC REVEAL (4,2s)
 */
function evaluateMetallicRevealChannels(cinematicTime, { holding = false, holdTime = 0 } = {}, out = {}) {
  const t = Math.max(0, Math.min(METALLIC_REVEAL_DURATION, cinematicTime));
  const breath = holding ? 0.5 + 0.5 * Math.sin(holdTime * 1.35) : 0;
  const exitFade = holding ? 1.0 : 1 - smootherstep(3.72, 4.20, t);

  out.variant = "metallic_reveal";

  // Fundo preto absoluto puro: ZERO partículas, névoa, bastões, cristais ou distrações
  out.particlePresence = 0;
  out.mistPresence = 0;
  out.skalitoEyesAlpha = 0;
  out.skalitoBodyAlpha = 0;
  out.skalitoBlinkTrigger = false;
  out.compositionLift = 0;
  out.ambientDim = 0;
  out.energyWave = 0;

  // C01 Surgimento (0.0s – 0.7s): luz lateral azul revela lentamente silhueta e bordas metálicas
  const lateralIn = smootherstep(0.04, 0.70, t);
  const lateralSettle = lerp(1.0, 0.28, smootherstep(0.75, 1.85, t));
  out.lateralBlueReveal = holding ? 0.24 : lateralIn * lateralSettle * exitFade;
  out.presenceRim = holding ? 0.35 + breath * 0.08 : lateralIn * exitFade;

  // C02 Revelação (0.7s – 1.8s): rotação 3D suave com desaceleração natural travando em 0° às 1,80s
  out.turnProgress = holding ? 1.0 : easeOutQuart(clamp01((t - 0.68) / 1.12));

  // Luz percorre as superfícies prateadas durante o giro (0.72s – 1.78s)
  out.silverTravel = holding ? 1.0 : clamp01((t - 0.72) / 1.06);

  // Revelação progressiva da iluminação metálica de estúdio
  const revealIn = smootherstep(0.62, 1.76, t);
  out.logoReveal = holding ? 1.0 : revealIn * exitFade;

  // Azul elétrico ganha profundidade e brilho progressivamente durante C02 e estabiliza em C03–C05
  out.blueEnergy = holding ? 0.94 + breath * 0.06 : smootherstep(0.76, 1.92, t) * exitFade;

  // C03 Polimento (1.8s – 2.5s): varredura luminosa diagonal nítida sobre o metal frontal travado (0°)
  out.polishSweep = holding ? 0.0 : clamp01((t - 1.82) / 0.66);

  // Luminosidade azul extremamente discreta nas bordas (nunca globo azul atrás!)
  const edgeIn = smootherstep(1.80, 2.32, t);
  out.edgeGlow = holding ? 0.32 + breath * 0.06 : edgeIn * 0.36 * exitFade;

  // C04 Assinatura (2.5s – 3.2s): escrita oficial SKALEE surge abaixo na proporção exata da marca
  const wmIn = smootherstep(2.50, 3.06, t);
  const wmExit = holding ? 1.0 : 1 - smootherstep(3.72, 4.18, t);
  out.wordmarkAlpha = holding ? 1.0 : wmIn * wmExit;
  out.wordmarkReveal = holding ? 1.0 : easeOutQuart(clamp01((t - 2.50) / 0.56));
  out.wordmarkSheen = holding ? 0.0 : clamp01((t - 2.64) / 0.54);

  // C04–C05 Quadro Final (Etapa 1.5C): transição imperceptível (2,84s–3,22s) do 3D frontal travado
  // para o arquivo oficial em alta resolução alinhado 1:1 (zero salto de posição ou escala)
  out.officialLockAlpha = holding ? 1.0 : smootherstep(2.84, 3.22, t);

  // C05 Finalização (3.2s – 4.2s): permanência limpa (3.20 – 3.72) + saída contínua sem flash (3.72 – 4.20)
  out.exitProgress = holding ? 0.0 : smootherstep(3.72, 4.20, t);
  out.stageOpacity = holding ? 1.0 : 1 - smootherstep(3.72, 4.20, t);

  out.breath = breath;
  out.holding = holding;

  // Compatibilidade com Fallback CSS/SVG e métricas compartilhadas
  out.revealSweep = out.silverTravel;
  out.studioSweep = out.polishSweep;
  out.coreEnergy = out.edgeGlow * 0.25;
  out.assemblyProgress = 1.0;
  out.lockPulseProgress = 0;
  out.lockFlash = 0;
  out.metallicSweep =
    out.polishSweep > 0.001 && out.polishSweep < 0.999 ? out.polishSweep : out.silverTravel;

  return out;
}

/**
 * Avalia os canais cinematográficos ágeis para SKALEE OFICIAL — HÍBRIDO (2,4s)
 * Elimina a espera escura no início e dissolve diretamente sobre o app na saída.
 */
function evaluateHybridBootChannels(cinematicTime, { holding = false, holdTime = 0, mode = "full" } = {}, out = {}) {
  const t = Math.max(0, Math.min(HYBRID_BOOT_DURATION, cinematicTime));
  const breath = holding ? 0.5 + 0.5 * Math.sin(holdTime * 1.6) : 0;

  out.variant = "skalee_hybrid";
  out.lateralBlueReveal = 0;
  out.turnProgress = 1.0;
  out.silverTravel = 0;
  out.polishSweep = 0;
  out.edgeGlow = 0;
  out.wordmarkSheen = 0;
  out.officialLockAlpha = 0;

  const exitFade = holding ? 1.0 : 1 - smootherstep(2.04, HYBRID_BOOT_DURATION, t);

  // Partículas e névoa azul despertam de imediato (0.00s – 0.32s)
  out.particlePresence = holding ? 0.38 + breath * 0.08 : smootherstep(0.0, 0.32, t) * 0.52 * exitFade;
  out.mistPresence = holding ? 0.56 + breath * 0.1 : smootherstep(0.0, 0.45, t) * exitFade;

  // Monograma já inicia visível e ganha nitidez total em ~0.48s (zero tela preta parada)
  out.presenceRim = holding ? 0.85 + breath * 0.12 : (0.32 + smootherstep(0.0, 0.28, t) * 0.68) * exitFade;
  out.logoReveal = holding ? 1.0 : (0.14 + smootherstep(0.02, 0.52, t) * 0.86) * exitFade;
  out.blueEnergy = holding ? 0.94 + breath * 0.06 : smootherstep(0.10, 0.62, t) * exitFade;

  // Varreduras metálicas rápidas sincronizadas
  out.revealSweep = clamp01((t - 0.16) / 0.56);
  out.studioSweep = clamp01((t - 0.62) / 0.52);
  out.energyWave = clamp01((t - 0.48) / 0.42);

  // Escrita oficial SKALEE + slogan + CONTROLE DE VALIDADE surge logo em seguida (0.46s – 0.92s)
  const wordmarkIn = smootherstep(0.46, 0.92, t);
  out.wordmarkAlpha = holding ? 1.0 : wordmarkIn * exitFade;
  out.wordmarkReveal = holding ? 1.0 : easeOutQuart(clamp01((t - 0.46) / 0.44));

  // Acomodação óptica suave para a entrada do Skalito WebGL 3D
  const skalitoShift = mode === "reduced" ? 0 : smootherstep(0.94, 1.24, t);
  out.compositionLift = holding ? 0.0 : skalitoShift;

  // Skalito WebGL Black Glass 3D (0.96s – 2.04s): olhos ciano, corpo 3D e piscada natural
  if (mode === "reduced") {
    out.skalitoEyesAlpha = 0;
    out.skalitoBodyAlpha = 0;
    out.skalitoBlinkTrigger = false;
  } else {
    out.skalitoEyesAlpha = smootherstep(0.96, 1.14, t) * exitFade;
    out.skalitoBodyAlpha = smootherstep(1.06, 1.32, t) * exitFade;
    out.skalitoBlinkTrigger = t >= 1.26 && t <= 1.48;
  }

  out.ambientDim = mode === "reduced" ? 0 : smootherstep(0.98, 1.26, t) * 0.55 * exitFade;

  // Saída fluida direta revelando o aplicativo (2.02s – 2.40s)
  out.exitProgress = holding ? 0 : smootherstep(2.02, HYBRID_BOOT_DURATION, t);
  out.stageOpacity = holding ? 1 : 1 - smootherstep(2.02, HYBRID_BOOT_DURATION, t);
  out.breath = breath;
  out.holding = holding;

  out.coreEnergy = out.presenceRim * 0.35;
  out.assemblyProgress = 1.0;
  out.lockPulseProgress = out.energyWave;
  out.lockFlash = Math.exp(-Math.pow((t - 0.52) / 0.12, 2)) * 0.42;
  out.metallicSweep = out.studioSweep > 0.001 && out.studioSweep < 0.999 ? out.studioSweep : out.revealSweep;

  return out;
}

/**
 * Avalia todos os canais cinematográficos sem alocações por frame.
 */
export function evaluateBootChannels(
  cinematicTime,
  { holding = false, holdTime = 0, mode = "full", variant = DEFAULT_BOOT_VARIANT } = {},
  out = {}
) {
  if (variant === "metallic_reveal") {
    return evaluateMetallicRevealChannels(cinematicTime, { holding, holdTime, mode }, out);
  }
  if (variant === "skalee_hybrid") {
    return evaluateHybridBootChannels(cinematicTime, { holding, holdTime, mode }, out);
  }

  const t = Math.max(0, Math.min(BOOT_FULL_DURATION, cinematicTime));
  const breath = holding ? 0.5 + 0.5 * Math.sin(holdTime * 1.45) : 0;

  out.variant = "stage_1_5b";
  out.lateralBlueReveal = 0;
  out.turnProgress = 1.0;
  out.silverTravel = 0;
  out.polishSweep = 0;
  out.edgeGlow = 0;
  out.wordmarkSheen = 0;
  out.officialLockAlpha = 0;

  // C01 Escuridão (0.0 – 0.7s): partículas microscópicas distantes quase imperceptíveis
  const dustAwaken = smootherstep(0.18, 0.95, t);
  const dustHold = lerp(0.55, 0.38, smootherstep(2.8, 3.8, t));
  const dustExit = 1 - smootherstep(4.60, 4.98, t);
  out.particlePresence = holding ? 0.36 + breath * 0.08 : dustAwaken * dustHold * dustExit;

  // Névoa azul extremamente sutil no fundo profundo
  const mistIn = smootherstep(0.65, 2.20, t);
  const mistOut = 1 - smootherstep(4.55, 4.98, t);
  out.mistPresence = holding ? 0.55 + breath * 0.10 : mistIn * mistOut;

  // C02 Presença (0.7 – 1.5s): luz de recorte azul muito discreta revela bordas do monograma
  const rimIn = smootherstep(0.68, 1.45, t);
  const rimExit = 1 - smootherstep(4.62, 5.0, t);
  out.presenceRim = holding ? 0.82 + breath * 0.14 : rimIn * rimExit;

  // C03 Revelação (1.5 – 2.8s): iluminação principal revela progressivamente prata & azul elétrico
  const revealIn = smootherstep(1.48, 2.74, t);
  const revealExit = 1 - smootherstep(4.64, 5.0, t);
  out.logoReveal = holding ? 1.0 : revealIn * revealExit;

  // Intensidade progressiva do azul elétrico a partir de 1.75s
  out.blueEnergy = holding ? 0.92 + breath * 0.08 : smootherstep(1.70, 2.85, t) * revealExit;

  // C03 Primeiro reflexo prateado percorrendo a superfície (1.55s – 2.55s)
  out.revealSweep = clamp01((t - 1.55) / 0.98);

  // C04 Segundo reflexo de estúdio percorrendo o acabamento metálico (2.82s – 3.68s)
  out.studioSweep = clamp01((t - 2.82) / 0.86);

  // Onda de energia extremamente discreta no início da assinatura (2.78s – 3.45s)
  out.energyWave = clamp01((t - 2.78) / 0.68);

  // C04 Escrita oficial SKALEE surge suavemente abaixo (2.88s – 3.48s)
  const wordmarkIn = smootherstep(2.88, 3.48, t);
  const wordmarkExit = 1 - smootherstep(4.60, 4.96, t);
  out.wordmarkAlpha = holding ? 1.0 : wordmarkIn * wordmarkExit;
  out.wordmarkReveal = holding ? 1.0 : easeOutQuart(clamp01((t - 2.88) / 0.58));

  // Leve acomodação óptica quando o Skalito surge (mantendo a marca como protagonista)
  const skalitoShift = mode === "reduced" ? 0 : smootherstep(3.75, 4.18, t);
  out.compositionLift = holding ? 0.0 : skalitoShift;

  // C05 Skalito (3.80s – 4.60s): olhos ciano discretos e piscada natural
  if (mode === "reduced") {
    out.skalitoEyesAlpha = 0;
    out.skalitoBodyAlpha = 0;
    out.skalitoBlinkTrigger = false;
  } else {
    const skExit = 1 - smootherstep(4.62, 4.96, t);
    out.skalitoEyesAlpha = smootherstep(3.80, 4.04, t) * skExit;
    out.skalitoBodyAlpha = smootherstep(3.98, 4.28, t) * skExit;
    out.skalitoBlinkTrigger = t >= 4.12 && t <= 4.32;
  }

  // Diminuição muito discreta na luz ambiente em C05 para realçar os olhos ciano sem apagar a logo
  out.ambientDim = mode === "reduced" ? 0 : smootherstep(3.78, 4.15, t) * (1 - smootherstep(4.60, 4.95, t));

  // C06 Entrada (4.60s – 5.00s): dissolução cinematográfica suave sem flash
  out.exitProgress = holding ? 0 : smootherstep(4.58, 5.0, t);
  out.stageOpacity = holding ? 1 : 1 - smootherstep(4.60, 5.0, t);
  out.breath = breath;
  out.holding = holding;

  // Aliases de compatibilidade para fallback CSS/SVG
  out.coreEnergy = out.presenceRim * 0.35;
  out.assemblyProgress = 1.0;
  out.lockPulseProgress = out.energyWave;
  out.lockFlash = Math.exp(-Math.pow((t - 2.84) / 0.16, 2)) * 0.45;
  out.metallicSweep = out.studioSweep > 0.001 && out.studioSweep < 0.999 ? out.studioSweep : out.revealSweep;

  return out;
}
