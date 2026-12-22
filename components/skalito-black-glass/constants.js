/**
 * Skalito Black Glass 3D — Official Art Direction Palette, States & App Event Mapping
 * Strict adherence to the approved Black Glass Obsidian identity.
 */

export const SKALITO_PALETTE = Object.freeze({
  obsidianBlack: "#030507",
  deepBlack: "#080B10",
  graphite: "#171B21",
  silverReflection: "#DDE5EB",
  cyanEyes: "#00F5FF",
  cyanCore: "#A5FFFF",
  deepTeal: "#004451",
  skaleeBlue: "#006BFF",
  alertAmber: "#FFB020",
  alertCore: "#FFE7A8",
  criticalRed: "#FF5252",
  criticalCore: "#FFC4C4"
});

export const SKALITO_STATES = Object.freeze([
  "idle",
  "curious",
  "thinking",
  "talking",
  "happy",
  "alert",
  "critical",
  "sleeping"
]);

export const LEGACY_STATE_ALIASES = Object.freeze({
  static: "idle",
  idle: "idle",
  curious: "curious",
  thinking: "thinking",
  talking: "talking",
  happy: "happy",
  alert: "alert",
  critical: "critical",
  sleeping: "sleeping",
  sleep: "sleeping"
});

export const VALID_LOOK_DIRECTIONS = Object.freeze({
  center: { x: 0, y: 0 },
  left: { x: -0.78, y: 0.02 },
  right: { x: 0.78, y: 0.02 },
  up: { x: 0, y: 0.68 },
  down: { x: 0, y: -0.62 },
  "top-left": { x: -0.68, y: 0.56 },
  "top-right": { x: 0.68, y: 0.56 },
  "bottom-left": { x: -0.68, y: -0.52 },
  "bottom-right": { x: 0.68, y: -0.52 }
});

/**
 * State expression presets — every emotion is expressed purely via
 * eye shape, eye color/luminance, glass refraction tint, and organic body posture.
 * Never adds mouth, nose, eyebrows, limbs, or accessories.
 */
export const STATE_PRESETS = Object.freeze({
  idle: {
    id: "idle",
    label: "Idle",
    ptLabel: "Repouso",
    description: "Presença viva e serena com respiração orgânica, flutuação suave e piscadas naturais.",
    systemTrigger: "Estado base em espera",
    eyeColor: [0.0, 0.96, 1.0],        // #00F5FF
    eyeCore: [0.647, 1.0, 1.0],        // #A5FFFF
    refractTint: [0.0, 0.34, 0.42],    // #004451 enhanced
    eyeOpen: 1.0,
    eyeCurve: 0.0,
    eyeWidth: 1.0,
    eyeHeight: 1.0,
    eyeGlow: 1.0,
    gazeBiasX: 0.0,
    gazeBiasY: 0.0,
    breathPeriod: 4.1,
    breathAmp: 0.022,
    floatPeriod: 3.6,
    floatAmp: 0.036,
    tiltZ: 0.0,
    tiltX: 0.0,
    scaleBias: 1.0,
    pulseSpeed: 0.0,
    pulseAmp: 0.0,
    blinkEnabled: true
  },
  curious: {
    id: "curious",
    label: "Curious",
    ptLabel: "Curioso",
    description: "Inclinação corporal sutil, olhar atento acompanhando o foco e ligeira aproximação.",
    systemTrigger: "Leitura do código de barras / foco em campo",
    eyeColor: [0.0, 0.96, 1.0],
    eyeCore: [0.72, 1.0, 1.0],
    refractTint: [0.0, 0.42, 0.54],
    eyeOpen: 1.06,
    eyeCurve: 0.0,
    eyeWidth: 1.03,
    eyeHeight: 1.06,
    eyeGlow: 1.12,
    gazeBiasX: 0.0,
    gazeBiasY: 0.06,
    breathPeriod: 3.3,
    breathAmp: 0.024,
    floatPeriod: 3.1,
    floatAmp: 0.04,
    tiltZ: -0.095,
    tiltX: 0.075,
    scaleBias: 1.045,
    pulseSpeed: 0.0,
    pulseAmp: 0.0,
    blinkEnabled: true
  },
  thinking: {
    id: "thinking",
    label: "Thinking",
    ptLabel: "Analisando",
    description: "Olhos levemente estreitados voltados para cima com pulsação luminosa discreta.",
    systemTrigger: "Consulta de produto / validação",
    eyeColor: [0.05, 0.88, 1.0],
    eyeCore: [0.68, 0.98, 1.0],
    refractTint: [0.0, 0.36, 0.56],
    eyeOpen: 0.72,
    eyeCurve: 0.0,
    eyeWidth: 1.06,
    eyeHeight: 0.84,
    eyeGlow: 0.92,
    gazeBiasX: 0.22,
    gazeBiasY: 0.48,
    breathPeriod: 3.8,
    breathAmp: 0.018,
    floatPeriod: 4.0,
    floatAmp: 0.032,
    tiltZ: 0.055,
    tiltX: -0.045,
    scaleBias: 0.99,
    pulseSpeed: 2.3,
    pulseAmp: 0.16,
    blinkEnabled: true
  },
  talking: {
    id: "talking",
    label: "Talking",
    ptLabel: "Orientando",
    description: "Cadência corporal expressiva e movimentos oculares atentos, sem adicionar boca.",
    systemTrigger: "Tutorial guiado / orientações",
    eyeColor: [0.0, 0.96, 1.0],
    eyeCore: [0.7, 1.0, 1.0],
    refractTint: [0.0, 0.42, 0.58],
    eyeOpen: 1.02,
    eyeCurve: 0.12,
    eyeWidth: 1.02,
    eyeHeight: 1.02,
    eyeGlow: 1.1,
    gazeBiasX: 0.0,
    gazeBiasY: 0.04,
    breathPeriod: 2.9,
    breathAmp: 0.028,
    floatPeriod: 2.6,
    floatAmp: 0.044,
    tiltZ: 0.0,
    tiltX: 0.03,
    scaleBias: 1.015,
    pulseSpeed: 4.2,
    pulseAmp: 0.1,
    blinkEnabled: true
  },
  happy: {
    id: "happy",
    label: "Happy",
    ptLabel: "Feliz",
    description: "Olhos curvados em arco de alegria e salto gelatinoso com retorno amortecido.",
    systemTrigger: "Cadastro concluído / tarefa finalizada",
    eyeColor: [0.08, 0.98, 1.0],
    eyeCore: [0.78, 1.0, 1.0],
    refractTint: [0.0, 0.48, 0.56],
    eyeOpen: 1.0,
    eyeCurve: 1.0,
    eyeWidth: 1.16,
    eyeHeight: 0.88,
    eyeGlow: 1.24,
    gazeBiasX: 0.0,
    gazeBiasY: 0.12,
    breathPeriod: 3.1,
    breathAmp: 0.026,
    floatPeriod: 2.5,
    floatAmp: 0.052,
    tiltZ: 0.0,
    tiltX: 0.02,
    scaleBias: 1.03,
    pulseSpeed: 3.0,
    pulseAmp: 0.08,
    blinkEnabled: true
  },
  alert: {
    id: "alert",
    label: "Alert",
    ptLabel: "Atenção",
    description: "Olhos âmbar #FFB020 e postura erguida e atenta, sem movimentos agressivos.",
    systemTrigger: "Validade próxima (próximos dias)",
    eyeColor: [1.0, 0.69, 0.125],      // #FFB020
    eyeCore: [1.0, 0.92, 0.66],        // #FFEBA8
    refractTint: [0.38, 0.24, 0.04],   // subtle warm amber-obsidian bounce
    eyeOpen: 1.05,
    eyeCurve: 0.0,
    eyeWidth: 0.98,
    eyeHeight: 1.04,
    eyeGlow: 1.08,
    gazeBiasX: 0.0,
    gazeBiasY: 0.05,
    breathPeriod: 3.5,
    breathAmp: 0.016,
    floatPeriod: 3.8,
    floatAmp: 0.024,
    tiltZ: 0.0,
    tiltX: 0.04,
    scaleBias: 1.01,
    pulseSpeed: 1.6,
    pulseAmp: 0.09,
    blinkEnabled: true
  },
  critical: {
    id: "critical",
    label: "Critical",
    ptLabel: "Crítico",
    description: "Olhos vermelho suave #FF5252 com pulsação lenta e discreta, sem flashes.",
    systemTrigger: "Produtos vencidos / vencendo hoje",
    eyeColor: [1.0, 0.322, 0.322],     // #FF5252
    eyeCore: [1.0, 0.78, 0.78],        // #FFC7C7
    refractTint: [0.36, 0.08, 0.1],    // restrained deep crimson refraction
    eyeOpen: 0.94,
    eyeCurve: 0.0,
    eyeWidth: 1.0,
    eyeHeight: 0.96,
    eyeGlow: 1.02,
    gazeBiasX: 0.0,
    gazeBiasY: 0.0,
    breathPeriod: 4.4,
    breathAmp: 0.015,
    floatPeriod: 4.4,
    floatAmp: 0.018,
    tiltZ: 0.0,
    tiltX: 0.03,
    scaleBias: 1.0,
    pulseSpeed: 1.35,
    pulseAmp: 0.18,
    blinkEnabled: true
  },
  sleeping: {
    id: "sleeping",
    label: "Sleeping",
    ptLabel: "Repouso Profundo",
    description: "Olhos parcialmente fechados, respiração mais lenta e menor uso de processamento.",
    systemTrigger: "Inatividade prolongada (desperta ao toque)",
    eyeColor: [0.0, 0.80, 0.90],
    eyeCore: [0.54, 0.94, 0.98],
    refractTint: [0.0, 0.22, 0.28],
    eyeOpen: 0.34,
    eyeCurve: -1.0,
    eyeWidth: 1.12,
    eyeHeight: 0.82,
    eyeGlow: 0.56,
    gazeBiasX: 0.0,
    gazeBiasY: -0.14,
    breathPeriod: 5.4,
    breathAmp: 0.026,
    floatPeriod: 5.8,
    floatAmp: 0.014,
    tiltZ: 0.035,
    tiltX: -0.04,
    scaleBias: 0.98,
    pulseSpeed: 0.7,
    pulseAmp: 0.08,
    blinkEnabled: false
  }
});

/**
 * Real Controle de Validade system event mapping (Section 6)
 */
export const SYSTEM_EVENT_MAP = Object.freeze({
  app_enter: { state: "happy", impulse: "greet", label: "Entrada no aplicativo → Saudação" },
  product_saved: { state: "happy", impulse: "celebrate", label: "Cadastro concluído → Happy" },
  product_lookup: { state: "thinking", impulse: "focus", label: "Consulta de produto → Thinking" },
  barcode_scan: { state: "curious", impulse: "poke", label: "Leitura do código de barras → Curious" },
  expiry_soon: { state: "alert", impulse: "focus", label: "Validade próxima → Alert" },
  expiry_overdue: { state: "critical", impulse: "calm", label: "Produto vencido → Critical" },
  task_complete: { state: "happy", impulse: "celebrate", label: "Conclusão de tarefa → Happy" },
  tour_active: { state: "talking", impulse: "greet", label: "Tutorial → Talking e olhar" },
  inactivity: { state: "sleeping", impulse: "none", label: "Inatividade → Sleeping" }
});

export function normalizeState(input) {
  const key = String(input || "idle").trim().toLowerCase();
  return LEGACY_STATE_ALIASES[key] || "idle";
}
