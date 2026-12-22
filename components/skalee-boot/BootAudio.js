/**
 * BootAudio.js — SKALEE SOUND IDENTITY (Sintetizador Procedural Cinematográfico + Exportação WAV)
 *
 * Composição 100% original via Web Audio API com 3 propostas distintas:
 *   01 — SKALEE ORIGIN    (Profunda, misteriosa, espacial e nostálgica)
 *   02 — SKALEE FUTURE    (Tecnológica, cristalina, moderna e elegante)
 *   03 — SKALEE SIGNATURE (Graves cinematográficos, energia digital e melodia memorável de 4 notas)
 *
 * Características:
 * - Mesmo grafo de síntese usado em reprodução ao vivo (AudioContext) e exportação WAV (OfflineAudioContext)
 * - Reverberação algorítmica estéreo de salão escuro gerada proceduralmente (zero arquivos externos)
 * - Controle dinâmico (DynamicsCompressor + soft limiter) sem distorção ou estalos
 * - Respeito rigoroso a políticas de autoplay (nunca força som no operacional; oferece "Iniciar com som")
 * - Persistência local da assinatura preferida e volume
 */

const STORAGE_KEY = "skalee_boot_sound_pref_v1";

export const SOUND_PROPOSALS = Object.freeze([
  {
    id: "metallic_reveal",
    number: "04",
    name: "METALLIC REVEAL",
    tagline: "Assinatura minimalista sincronizada aos 4,2s da Revelação Metálica",
    character: "Grave profundo suave (0–0,7s), varredura espacial estéreo no giro 3D (0,7–1,8s), reflexo metálico acetinado no polimento (1,8–2,5s), acorde tecnológico limpo na escrita SKALEE (2,5–3,2s) e dissolução natural.",
    motifNotes: "G4 → D5 → E5 (Cmaj9)",
    keySignature: "Cmaj9 · 4,2s",
    durationSec: 4.2
  },
  {
    id: "origin",
    number: "01",
    name: "SKALEE ORIGIN",
    tagline: "Profunda, misteriosa, espacial e nostálgica",
    character: "Pedal sub-grave em Ré Dórico, atmosfera analógica profunda, encaixes metálicos ressonantes e acorde espacial Dm9.",
    motifNotes: "A4 → C5 → E5 → D5",
    keySignature: "D Dorian / Dm9",
    durationSec: 5.0
  },
  {
    id: "future",
    number: "02",
    name: "SKALEE FUTURE",
    tagline: "Tecnológica, cristalina, moderna e elegante",
    character: "Harmônicos vítreos em Mi Maior 9, cliques magnéticos de titânio, arpejo cristalino estéreo e brilho limpo.",
    motifNotes: "F#5 → G#5 → B5 → E6",
    keySignature: "E Major 9",
    durationSec: 5.0
  },
  {
    id: "signature",
    number: "03",
    name: "SKALEE SIGNATURE",
    tagline: "Graves cinematográficos, energia digital e melodia exclusiva",
    character: "Assinatura híbrida em Dó Menor → Cadd9: impacto grave controlado, feixe harmônico ascendente e motivo icônico de 4 notas.",
    motifNotes: "G4 → C5 → D5 → G5",
    keySignature: "Cm9 → Cadd9",
    durationSec: 5.0
  }
]);

export function loadSoundPreferences() {
  const defaults = {
    proposal: "metallic_reveal",
    volume: 0.78,
    muted: false,
    // No ambiente operacional real, o áudio permanece desativado por padrão até escolha voluntária
    operationalAudioOptIn: false
  };
  if (typeof localStorage === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const validProposal = SOUND_PROPOSALS.some((p) => p.id === parsed.proposal) ? parsed.proposal : defaults.proposal;
    return {
      proposal: validProposal,
      volume: Number.isFinite(parsed.volume) ? Math.max(0, Math.min(1, parsed.volume)) : defaults.volume,
      muted: Boolean(parsed.muted),
      operationalAudioOptIn: Boolean(parsed.operationalAudioOptIn)
    };
  } catch {
    return defaults;
  }
}

export function saveSoundPreferences(partial) {
  const current = loadSoundPreferences();
  const next = { ...current, ...partial };
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignora erro de quota/modo privado
    }
  }
  return next;
}

/**
 * Gera Impulse Response estéreo procedural para reverberação espacial cinematográfica
 * (salão profundo e escuro com descorrelação estéreo e amortecimento natural de agudos)
 */
function createSpatialReverbImpulse(ctx, durationSec = 3.2, decay = 2.6, brightness = 0.62) {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * durationSec);
  const buffer = ctx.createBuffer(2, length, sr);

  // Semente determinística para reverberação sempre limpa e consistente (inclusive na exportação WAV)
  let seed = 0x51a1ee21;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    const alpha = Math.max(0.08, Math.min(0.85, brightness));
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Pré-delay suave de 28ms para clareza da frente sonora
      const env = i < sr * 0.028 ? (i / (sr * 0.028)) * 0.25 : Math.pow(1 - t, decay);
      const raw = nextRand() * env;
      // Amortecimento progressivo de altas frequências na cauda
      const damp = alpha * (1 - t * 0.65);
      lp = lp + damp * (raw - lp);
      data[i] = lp * 0.88;
    }
  }
  return buffer;
}

/**
 * Cria buffer de ruído rosa suave determinístico para texturas espaciais/ar
 */
function createPinkNoiseBuffer(ctx, durationSec = 2.5) {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const out = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let seed = 0x1337cafe;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return ((seed / 0xffffffff) * 2 - 1);
  };
  for (let i = 0; i < length; i++) {
    const white = rand();
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
    b6 = white * 0.115926;
  }
  return buffer;
}

function makePanner(ctx, panValue) {
  if (typeof ctx.createStereoPanner === "function") {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, panValue));
    return p;
  }
  const g = ctx.createGain();
  return g;
}

/**
 * Agenda uma voz de sintetizador atmosférico (pad quente com filtro e pan estéreo)
 */
function triggerSpacePad(ctx, dryBus, wetBus, {
  freq,
  start,
  peakAt,
  end,
  gain = 0.08,
  type = "sawtooth",
  detune = 0,
  pan = 0,
  cutoffStart = 280,
  cutoffPeak = 1400,
  cutoffEnd = 220,
  wetSend = 0.65
}) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.detune.setValueAtTime(detune, start);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.setValueAtTime(1.1, start);
  filter.frequency.setValueAtTime(cutoffStart, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffPeak), peakAt);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffEnd), end);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, peakAt);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  const panner = makePanner(ctx, pan);
  const wet = ctx.createGain();
  wet.gain.value = wetSend;

  osc.connect(filter);
  filter.connect(amp);
  amp.connect(panner);
  panner.connect(dryBus);
  panner.connect(wet);
  wet.connect(wetBus);

  osc.start(start);
  osc.stop(end + 0.04);
}

/**
 * Agenda uma nota cristalina / sino metálico FM suave (nunca estridente)
 */
function triggerCrystalBell(ctx, dryBus, wetBus, {
  freq,
  start,
  duration = 1.15,
  gain = 0.09,
  pan = 0,
  modRatio = 2.0,
  modIndex = 0.45,
  wetSend = 0.78
}) {
  const carrier = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const amp = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  const panner = makePanner(ctx, pan);
  const wet = ctx.createGain();
  wet.gain.value = wetSend;

  carrier.type = "sine";
  carrier.frequency.setValueAtTime(freq, start);

  mod.type = "sine";
  mod.frequency.setValueAtTime(freq * modRatio, start);

  modGain.gain.setValueAtTime(freq * modIndex, start);
  modGain.gain.exponentialRampToValueAtTime(0.01, start + Math.min(0.45, duration * 0.42));

  lp.type = "lowpass";
  lp.frequency.setValueAtTime(Math.min(7200, freq * 4.5), start);
  lp.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 1.4), start + duration);

  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.016);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(lp);
  lp.connect(amp);
  amp.connect(panner);
  panner.connect(dryBus);
  panner.connect(wet);
  wet.connect(wetBus);

  carrier.start(start);
  mod.start(start);
  carrier.stop(start + duration + 0.05);
  mod.stop(start + duration + 0.05);
}

/**
 * Agenda um encaixe metálico de precisão (Cena 03 — fragmentos se unindo)
 */
function triggerMetalLock(ctx, dryBus, wetBus, {
  baseFreq,
  start,
  gain = 0.06,
  pan = 0,
  duration = 0.28,
  wetSend = 0.55
}) {
  const ratios = [1.0, 2.38, 3.74];
  const panner = makePanner(ctx, pan);
  const wet = ctx.createGain();
  wet.gain.value = wetSend;
  panner.connect(dryBus);
  panner.connect(wet);
  wet.connect(wetBus);

  ratios.forEach((r, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx === 0 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(baseFreq * r * 0.94, start);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * r, start + 0.024);

    const g = ctx.createGain();
    const v = gain * (idx === 0 ? 0.72 : idx === 1 ? 0.36 : 0.22);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(v, start + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration * (idx === 0 ? 1 : 0.65));

    osc.connect(g);
    g.connect(panner);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  });
}

/**
 * Impacto grave cinematográfico controlado (Cena 04 — revelação da marca)
 */
function triggerCinemaImpact(ctx, dryBus, wetBus, {
  startFreq = 86,
  endFreq = 36.7,
  start,
  duration = 1.6,
  gain = 0.34,
  wetSend = 0.35
}) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(startFreq, start);
  osc.frequency.exponentialRampToValueAtTime(endFreq, start + 0.16);
  osc.frequency.exponentialRampToValueAtTime(endFreq * 0.96, start + duration);

  // Harmônico sutil de corpo quente
  const body = ctx.createOscillator();
  body.type = "triangle";
  body.frequency.setValueAtTime(endFreq * 2, start);

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(240, start);
  lp.frequency.exponentialRampToValueAtTime(95, start + duration);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.025);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(gain * 0.22, start);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

  const wet = ctx.createGain();
  wet.gain.value = wetSend;

  osc.connect(amp);
  body.connect(bodyGain);
  bodyGain.connect(lp);
  lp.connect(amp);
  amp.connect(dryBus);
  amp.connect(wet);
  wet.connect(wetBus);

  osc.start(start);
  body.start(start);
  osc.stop(start + duration + 0.05);
  body.stop(start + 0.6);
}

/**
 * Textura de vento/energia espacial filtrada em estéreo
 */
function triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
  start,
  peakAt,
  end,
  freqStart = 180,
  freqPeak = 1100,
  freqEnd = 240,
  q = 2.4,
  gain = 0.075,
  panStart = -0.35,
  panEnd = 0.35
}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.setValueAtTime(q, start);
  bp.frequency.setValueAtTime(freqStart, start);
  bp.frequency.exponentialRampToValueAtTime(freqPeak, peakAt);
  bp.frequency.exponentialRampToValueAtTime(freqEnd, end);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, peakAt);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  const panner = makePanner(ctx, panStart);
  if (panner.pan) {
    panner.pan.setValueAtTime(panStart, start);
    panner.pan.linearRampToValueAtTime(panEnd, end);
  }
  const wet = ctx.createGain();
  wet.gain.value = 0.72;

  src.connect(bp);
  bp.connect(amp);
  amp.connect(panner);
  panner.connect(dryBus);
  panner.connect(wet);
  wet.connect(wetBus);

  src.start(start);
  src.stop(end + 0.04);
}

/**
 * Pequeno efeito digital cristalino amigável sincronizado com a piscada do Skalito (3.8s - 4.6s)
 */
function triggerSkalitoBlinkSignature(ctx, dryBus, wetBus, { t0, notes, gain = 0.075 }) {
  // Brilho suave de despertar (3.88s)
  triggerCrystalBell(ctx, dryBus, wetBus, {
    freq: notes[0],
    start: t0 + 3.88,
    duration: 0.42,
    gain: gain * 0.55,
    pan: -0.08,
    modRatio: 2.0,
    modIndex: 0.22,
    wetSend: 0.72
  });
  // Piscada cristalina amigável sincronizada em ~4.12s
  triggerCrystalBell(ctx, dryBus, wetBus, {
    freq: notes[1],
    start: t0 + 4.11,
    duration: 0.52,
    gain: gain * 0.85,
    pan: 0.06,
    modRatio: 2.0,
    modIndex: 0.16,
    wetSend: 0.78
  });
  triggerCrystalBell(ctx, dryBus, wetBus, {
    freq: notes[2],
    start: t0 + 4.20,
    duration: 0.64,
    gain: gain * 0.78,
    pan: 0.0,
    modRatio: 3.0,
    modIndex: 0.12,
    wetSend: 0.84
  });
}

/**
 * Partitura minimalista exclusiva de SKALEE SIGNATURE — METALLIC REVEAL (4,2s)
 * Sincronizada às 5 cenas, sem explosões ou exageros:
 *   0,0s – 0,7s | Surgimento:  grave profundo suave e controlado
 *   0,7s – 1,8s | Revelação:   som espacial fluido acompanhando o giro 3D
 *   1,8s – 2,5s | Polimento:   reflexo sonoro metálico sutil sincronizado à luz diagonal
 *   2,5s – 3,2s | Assinatura:  acorde tecnológico refinado e limpo na entrada de SKALEE
 *   3,2s – 4,2s | Finalização: dissolução suave até o silêncio natural
 */
function scheduleMetallicRevealScore(ctx, dryBus, wetBus, noiseBuffer, { t0 = 0, mode = "full" } = {}) {
  const isReduced = mode === "reduced";

  if (isReduced) {
    // Versão reduzida elegante (1,25s): shimmer metálico + acorde limpo + dissolução suave
    triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
      start: t0 + 0.04,
      peakAt: t0 + 0.34,
      end: t0 + 0.78,
      freqStart: 420,
      freqPeak: 1900,
      freqEnd: 520,
      q: 3.4,
      gain: 0.045,
      panStart: -0.35,
      panEnd: 0.35
    });
    const reducedChord = [130.81, 196.0, 293.66, 329.63, 493.88];
    reducedChord.forEach((freq, idx) => {
      triggerSpacePad(ctx, dryBus, wetBus, {
        freq,
        start: t0 + 0.28,
        peakAt: t0 + 0.56,
        end: t0 + 1.48,
        gain: idx === 0 ? 0.068 : 0.036,
        type: idx === 0 ? "sine" : "triangle",
        detune: idx % 2 === 0 ? -3.5 : 3.5,
        pan: (idx - 2) * 0.22,
        cutoffStart: 280,
        cutoffPeak: 1320,
        cutoffEnd: 180,
        wetSend: 0.74
      });
    });
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: 587.33,
      start: t0 + 0.34,
      duration: 0.65,
      gain: 0.062,
      pan: -0.1,
      modRatio: 2.0,
      modIndex: 0.18,
      wetSend: 0.8
    });
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: 659.25,
      start: t0 + 0.50,
      duration: 0.92,
      gain: 0.072,
      pan: 0.1,
      modRatio: 2.0,
      modIndex: 0.15,
      wetSend: 0.85
    });
    return;
  }

  /* =========================================================================
     CENA 01 (0,0s – 0,7s) | SURGIMENTO
     Grave profundo, limpo e extremamente suave nascendo do silêncio
     ========================================================================= */
  triggerSpacePad(ctx, dryBus, wetBus, {
    freq: 32.70, // C1 sub-grave sedoso
    start: t0 + 0.02,
    peakAt: t0 + 0.72,
    end: t0 + 2.55,
    gain: 0.185,
    type: "sine",
    pan: 0,
    cutoffStart: 62,
    cutoffPeak: 118,
    cutoffEnd: 58,
    wetSend: 0.18
  });
  triggerSpacePad(ctx, dryBus, wetBus, {
    freq: 65.41, // C2 corpo quente discreto
    start: t0 + 0.08,
    peakAt: t0 + 0.74,
    end: t0 + 2.48,
    gain: 0.068,
    type: "triangle",
    detune: -3,
    pan: -0.14,
    cutoffStart: 95,
    cutoffPeak: 240,
    cutoffEnd: 110,
    wetSend: 0.48
  });

  /* =========================================================================
     CENA 02 (0,7s – 1,8s) | REVELAÇÃO (GIRO 3D SUAVE)
     Som espacial fluido com movimento estéreo acompanhando a rotação
     ========================================================================= */
  triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
    start: t0 + 0.66,
    peakAt: t0 + 1.32,
    end: t0 + 1.98,
    freqStart: 180,
    freqPeak: 1180,
    freqEnd: 340,
    q: 2.8,
    gain: 0.048,
    panStart: -0.58,
    panEnd: 0.42
  });

  // Harmônicos espaciais quentes (C2, G2, D3) que abrem acompanhando a luz nas faces prateadas
  [98.0, 146.83, 246.94].forEach((freq, i) => {
    triggerSpacePad(ctx, dryBus, wetBus, {
      freq,
      start: t0 + 0.68 + i * 0.08,
      peakAt: t0 + 1.52,
      end: t0 + 2.68,
      gain: 0.036,
      type: "triangle",
      detune: i % 2 === 0 ? -4.5 : 4.5,
      pan: -0.34 + i * 0.34,
      cutoffStart: 190,
      cutoffPeak: 960,
      cutoffEnd: 240,
      wetSend: 0.76
    });
  });

  /* =========================================================================
     CENA 03 (1,8s – 2,5s) | POLIMENTO (VARREDURA LUMINOSA METÁLICA)
     Reflexo sonoro metálico sutil e preciso sincronizado ao brilho diagonal
     ========================================================================= */
  // Brilho de ar filtrado fino cruzando da esquerda para a direita (1,82s -> 2,48s)
  triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
    start: t0 + 1.80,
    peakAt: t0 + 2.14,
    end: t0 + 2.52,
    freqStart: 920,
    freqPeak: 3150,
    freqEnd: 1120,
    q: 4.6,
    gain: 0.032,
    panStart: -0.48,
    panEnd: 0.48
  });

  // Três micro-harmônicos metálicos acetinados (alumínio polido, zero estridência)
  const polishNotes = [
    { freq: 783.99, at: 1.84, pan: -0.32, gain: 0.034 }, // G5
    { freq: 1174.66, at: 2.02, pan: 0.0, gain: 0.042 },  // D6
    { freq: 1318.51, at: 2.20, pan: 0.30, gain: 0.036 }  // E6
  ];
  polishNotes.forEach((n) => {
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: n.freq,
      start: t0 + n.at,
      duration: 0.72,
      gain: n.gain,
      pan: n.pan,
      modRatio: 2.0,
      modIndex: 0.16,
      wetSend: 0.86
    });
  });

  /* =========================================================================
     CENA 04 (2,5s – 3,2s) | ASSINATURA (ESCRITA OFICIAL SKALEE)
     Acorde tecnológico refinado e limpo + motivo curto elegante (zero explosão)
     ========================================================================= */
  // Base sub-grave suave sustentando o acorde da marca
  triggerSpacePad(ctx, dryBus, wetBus, {
    freq: 65.41, // C2
    start: t0 + 2.48,
    peakAt: t0 + 2.74,
    end: t0 + 4.35,
    gain: 0.115,
    type: "sine",
    pan: 0,
    cutoffStart: 120,
    cutoffPeak: 260,
    cutoffEnd: 72,
    wetSend: 0.32
  });

  // Acorde Cmaj9 luminoso, espaçoso e luxuoso (C2, G2, D3, E3, B3, G4)
  const signatureChord = [130.81, 196.0, 293.66, 329.63, 493.88, 392.0];
  signatureChord.forEach((freq, idx) => {
    const spread = (idx / (signatureChord.length - 1)) * 2 - 1;
    triggerSpacePad(ctx, dryBus, wetBus, {
      freq,
      start: t0 + 2.49,
      peakAt: t0 + 2.84,
      end: t0 + 4.38,
      gain: idx === 0 ? 0.068 : 0.034,
      type: idx % 2 === 0 ? "triangle" : "sine",
      detune: idx % 2 === 0 ? -4 : 4,
      pan: spread * 0.56,
      cutoffStart: 320,
      cutoffPeak: 1480,
      cutoffEnd: 165,
      wetSend: 0.78
    });
  });

  // Assinatura melódica minimalista de 3 notas acompanhando a entrada de SKALEE
  const motif = [
    { freq: 392.0, at: 2.51, dur: 0.95, gain: 0.064, pan: -0.16 }, // G4
    { freq: 587.33, at: 2.72, dur: 1.05, gain: 0.072, pan: 0.0 },  // D5
    { freq: 659.25, at: 2.96, dur: 1.42, gain: 0.082, pan: 0.16 }  // E5
  ];
  motif.forEach((m) => {
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: m.freq,
      start: t0 + m.at,
      duration: m.dur,
      gain: m.gain,
      pan: m.pan,
      modRatio: 2.0,
      modIndex: 0.22,
      wetSend: 0.84
    });
  });

  /* =========================================================================
     CENA 05 (3,2s – 4,2s) | FINALIZAÇÃO
     Dissolução natural e limpa até o silêncio absoluto (zero cortes bruscos)
     ========================================================================= */
  triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
    start: t0 + 3.48,
    peakAt: t0 + 3.74,
    end: t0 + 4.28,
    freqStart: 420,
    freqPeak: 240,
    freqEnd: 95,
    q: 1.5,
    gain: 0.018,
    panStart: 0.08,
    panEnd: -0.08
  });
}

/**
 * Agenda a partitura completa de uma das propostas sonoras (ou versão reduzida)
 */
function scheduleProposalScore(ctx, dryBus, wetBus, noiseBuffer, proposalId, { t0 = 0, mode = "full" } = {}) {
  if (proposalId === "metallic_reveal") {
    scheduleMetallicRevealScore(ctx, dryBus, wetBus, noiseBuffer, { t0, mode });
    return;
  }

  const isReduced = mode === "reduced";

  // Paletas harmônicas exclusivas de cada proposta
  const palettes = {
    origin: {
      // D Dorian / Dm9 — Profunda, misteriosa, espacial e nostálgica
      subRoot: 36.71,     // D1
      subFifth: 55.0,     // A1
      padLow: [73.42, 110.0, 146.83, 174.61], // D2, A2, D3, F3
      crystals: [587.33, 659.25, 880.0, 1046.5, 1318.5], // D5, E5, A5, C6, E6
      lockFreqs: [293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
      revealChord: [73.42, 110.0, 174.61, 261.63, 329.63, 440.0], // Dm9 amplo
      motif: [440.0, 523.25, 659.25, 587.33], // A4 -> C5 -> E5 -> D5 (nostálgica)
      skalitoNotes: [880.0, 1174.66, 1318.51],
      padType: "sawtooth",
      padCutoffPeak: 1120
    },
    future: {
      // E Major 9 — Tecnológica, cristalina, moderna e elegante
      subRoot: 41.2,      // E1
      subFifth: 61.74,    // B1
      padLow: [82.41, 123.47, 185.0, 207.65], // E2, B2, F#3, G#3
      crystals: [659.25, 739.99, 987.77, 1244.51, 1479.98], // E5, F#5, B5, D#6, F#6
      lockFreqs: [329.63, 369.99, 415.30, 493.88, 622.25, 659.25],
      revealChord: [82.41, 123.47, 185.0, 207.65, 311.13, 493.88], // Emaj9 cristalino
      motif: [739.99, 830.61, 987.77, 1318.51], // F#5 -> G#5 -> B5 -> E6
      skalitoNotes: [987.77, 1318.51, 1479.98],
      padType: "triangle",
      padCutoffPeak: 1850
    },
    signature: {
      // Cm9 -> Cadd9 — Cinematográfica, potente e icônica (assinatura exclusiva de 4 notas)
      subRoot: 32.70,     // C1
      subFifth: 49.00,    // G1
      padLow: [65.41, 98.0, 146.83, 155.56], // C2, G2, D3, Eb3
      crystals: [523.25, 587.33, 783.99, 932.33, 1174.66], // C5, D5, G5, Bb5, D6
      lockFreqs: [261.63, 293.66, 349.23, 392.0, 466.16, 523.25],
      revealChord: [65.41, 130.81, 196.0, 293.66, 392.0, 523.25], // Cadd9 monumental
      motif: [392.0, 523.25, 587.33, 783.99], // G4 -> C5 -> D5 -> G5 (memorável e marcante)
      skalitoNotes: [783.99, 1046.5, 1174.66],
      padType: "sawtooth",
      padCutoffPeak: 1480
    }
  };

  const p = palettes[proposalId] || palettes.signature;

  if (isReduced) {
    // Versão reduzida (1,35s) — encaixe rápido + impacto suave + acorde luminoso curto
    triggerMetalLock(ctx, dryBus, wetBus, { baseFreq: p.lockFreqs[2], start: t0 + 0.08, pan: -0.25, gain: 0.05 });
    triggerMetalLock(ctx, dryBus, wetBus, { baseFreq: p.lockFreqs[4], start: t0 + 0.22, pan: 0.25, gain: 0.065 });
    triggerCinemaImpact(ctx, dryBus, wetBus, {
      startFreq: p.subRoot * 2.2,
      endFreq: p.subRoot,
      start: t0 + 0.36,
      duration: 1.05,
      gain: 0.24
    });
    p.revealChord.slice(1, 5).forEach((f, idx) => {
      triggerSpacePad(ctx, dryBus, wetBus, {
        freq: f,
        start: t0 + 0.34,
        peakAt: t0 + 0.56,
        end: t0 + 1.55,
        gain: 0.048,
        type: p.padType,
        pan: (idx - 1.5) * 0.28,
        cutoffStart: 320,
        cutoffPeak: p.padCutoffPeak,
        cutoffEnd: 240,
        wetSend: 0.68
      });
    });
    // Versão condensada das 2 últimas notas do motivo da marca
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: p.motif[2],
      start: t0 + 0.40,
      duration: 0.68,
      gain: 0.075,
      pan: -0.12
    });
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: p.motif[3],
      start: t0 + 0.56,
      duration: 0.92,
      gain: 0.09,
      pan: 0.12
    });
    return;
  }

  if (mode === "hybrid_fast") {
    // Versão oficial ágil (2,4s): despertar imediato + acorde + 4 notas Skalee + brilho do Skalito
    triggerSpacePad(ctx, dryBus, wetBus, {
      freq: p.subRoot,
      start: t0 + 0.01,
      peakAt: t0 + 0.34,
      end: t0 + 1.45,
      gain: 0.20,
      type: "sine",
      pan: 0,
      cutoffStart: 95,
      cutoffPeak: 165,
      cutoffEnd: 65,
      wetSend: 0.25
    });
    triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
      start: t0 + 0.02,
      peakAt: t0 + 0.42,
      end: t0 + 1.10,
      freqStart: 180,
      freqPeak: proposalId === "future" ? 1350 : 920,
      freqEnd: 260,
      q: 2.0,
      gain: 0.048,
      panStart: -0.38,
      panEnd: 0.38
    });
    triggerMetalLock(ctx, dryBus, wetBus, { baseFreq: p.lockFreqs[2], start: t0 + 0.16, pan: -0.22, gain: 0.048 });
    triggerMetalLock(ctx, dryBus, wetBus, { baseFreq: p.lockFreqs[4], start: t0 + 0.32, pan: 0.22, gain: 0.056 });

    // Impacto + acorde amplo sincronizados à revelação da escrita SKALEE (0.48s)
    triggerCinemaImpact(ctx, dryBus, wetBus, {
      startFreq: p.subRoot * 2.4,
      endFreq: p.subRoot,
      start: t0 + 0.46,
      duration: 1.35,
      gain: 0.26
    });
    p.revealChord.forEach((f, idx) => {
      triggerSpacePad(ctx, dryBus, wetBus, {
        freq: f,
        start: t0 + 0.45 + idx * 0.018,
        peakAt: t0 + 0.78,
        end: t0 + 2.28,
        gain: idx < 2 ? 0.052 : 0.036,
        type: p.padType,
        pan: (idx - 2.5) * 0.22,
        cutoffStart: 300,
        cutoffPeak: p.padCutoffPeak,
        cutoffEnd: 210,
        wetSend: 0.72
      });
    });

    // Assinatura melódica de 4 notas (0.50s, 0.65s, 0.80s, 0.96s)
    const fastMotifOffsets = [0.50, 0.65, 0.80, 0.96];
    const fastMotifPans = [-0.20, -0.07, 0.07, 0.18];
    fastMotifOffsets.forEach((mo, idx) => {
      const isFinalNote = idx === 3;
      triggerCrystalBell(ctx, dryBus, wetBus, {
        freq: p.motif[idx],
        start: t0 + mo,
        duration: isFinalNote ? 1.15 : 0.68,
        gain: isFinalNote ? 0.098 : 0.076,
        pan: fastMotifPans[idx],
        modRatio: proposalId === "future" ? 3.0 : 2.0,
        modIndex: proposalId === "future" ? 0.26 : 0.34,
        wetSend: 0.80
      });
    });

    // Brilho cristalino sincronizado com a piscada do Skalito (~1.26s)
    p.skalitoNotes.forEach((f, idx) => {
      triggerCrystalBell(ctx, dryBus, wetBus, {
        freq: f,
        start: t0 + 1.24 + idx * 0.08,
        duration: 0.58,
        gain: 0.056,
        pan: (idx - 1) * 0.16,
        modRatio: 2.5,
        modIndex: 0.22,
        wetSend: 0.74
      });
    });
    return;
  }

  /* =========================================================================
     ATO 1: 0,0s – 0,6s | O DESPERTAR
     Grave profundo e suave + energia despertando + espaço surgindo
     ========================================================================= */
  triggerSpacePad(ctx, dryBus, wetBus, {
    freq: p.subRoot,
    start: t0 + 0.02,
    peakAt: t0 + 0.85,
    end: t0 + 2.85,
    gain: 0.22,
    type: "sine",
    pan: 0,
    cutoffStart: 85,
    cutoffPeak: 140,
    cutoffEnd: 65,
    wetSend: 0.24
  });
  triggerSpacePad(ctx, dryBus, wetBus, {
    freq: p.subRoot * 2,
    start: t0 + 0.05,
    peakAt: t0 + 0.78,
    end: t0 + 2.75,
    gain: 0.085,
    type: "triangle",
    detune: -4,
    pan: -0.15,
    cutoffStart: 120,
    cutoffPeak: 380,
    cutoffEnd: 140,
    wetSend: 0.52
  });
  triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
    start: t0 + 0.04,
    peakAt: t0 + 1.35,
    end: t0 + 2.8,
    freqStart: 140,
    freqPeak: proposalId === "future" ? 1350 : 880,
    freqEnd: 260,
    q: 2.2,
    gain: 0.055,
    panStart: -0.45,
    panEnd: 0.42
  });

  /* =========================================================================
     ATO 2: 0,6s – 1,6s | UNIVERSO DIGITAL
     Sintetizadores atmosféricos + pequenos cristais com movimento estéreo
     ========================================================================= */
  p.padLow.forEach((f, i) => {
    triggerSpacePad(ctx, dryBus, wetBus, {
      freq: f,
      start: t0 + 0.52 + i * 0.09,
      peakAt: t0 + 1.55,
      end: t0 + 3.05,
      gain: 0.042,
      type: p.padType,
      detune: (i % 2 === 0 ? -7 : 7),
      pan: (i - 1.5) * 0.36,
      cutoffStart: 220,
      cutoffPeak: p.padCutoffPeak * 0.72,
      cutoffEnd: 280,
      wetSend: 0.78
    });
  });

  const crystalTimes = [0.68, 0.88, 1.08, 1.28, 1.48];
  const crystalPans = [-0.68, 0.58, -0.42, 0.48, -0.18];
  crystalTimes.forEach((ct, i) => {
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: p.crystals[i % p.crystals.length],
      start: t0 + ct,
      duration: 0.95,
      gain: proposalId === "future" ? 0.056 : 0.042,
      pan: crystalPans[i],
      modRatio: proposalId === "origin" ? 1.5 : 2.0,
      modIndex: proposalId === "future" ? 0.32 : 0.45,
      wetSend: 0.86
    });
  });

  /* =========================================================================
     ATO 3: 1,6s – 2,8s | CONSTRUÇÃO DA MARCA
     Fragmentos metálicos se encaixando + feixe eletrônico ascendente
     ========================================================================= */
  const lockTimes = [1.66, 1.88, 2.09, 2.28, 2.45, 2.61];
  const lockPans = [-0.62, 0.56, -0.44, 0.38, -0.22, 0.16];
  lockTimes.forEach((lt, i) => {
    triggerMetalLock(ctx, dryBus, wetBus, {
      baseFreq: p.lockFreqs[i],
      start: t0 + lt,
      gain: 0.036 + i * 0.0085,
      pan: lockPans[i],
      duration: 0.24 + i * 0.03,
      wetSend: 0.62
    });
  });

  // Feixe eletrônico ascendente convergindo exatamente para 2,78s
  const riser = ctx.createOscillator();
  riser.type = proposalId === "future" ? "sine" : "triangle";
  riser.frequency.setValueAtTime(p.subFifth * 2, t0 + 1.65);
  riser.frequency.exponentialRampToValueAtTime(p.motif[0] * 2, t0 + 2.76);
  const riserFilter = ctx.createBiquadFilter();
  riserFilter.type = "bandpass";
  riserFilter.Q.value = 3.2;
  riserFilter.frequency.setValueAtTime(280, t0 + 1.65);
  riserFilter.frequency.exponentialRampToValueAtTime(2600, t0 + 2.76);
  const riserGain = ctx.createGain();
  riserGain.gain.setValueAtTime(0.0001, t0 + 1.65);
  riserGain.gain.exponentialRampToValueAtTime(0.085, t0 + 2.74);
  riserGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.86);
  const riserWet = ctx.createGain();
  riserWet.gain.value = 0.72;
  riser.connect(riserFilter);
  riserFilter.connect(riserGain);
  riserGain.connect(dryBus);
  riserGain.connect(riserWet);
  riserWet.connect(wetBus);
  riser.start(t0 + 1.65);
  riser.stop(t0 + 2.90);

  // Pulso eletrônico no encaixe final (2,76s)
  triggerCrystalBell(ctx, dryBus, wetBus, {
    freq: p.motif[3] * 2,
    start: t0 + 2.76,
    duration: 0.65,
    gain: 0.055,
    pan: 0,
    modRatio: 2.5,
    modIndex: 0.35,
    wetSend: 0.82
  });

  /* =========================================================================
     ATO 4: 2,8s – 3,8s | REVELAÇÃO DA LOGO
     Impacto grave controlado + acorde amplo + assinatura melódica de 4 notas
     ========================================================================= */
  triggerCinemaImpact(ctx, dryBus, wetBus, {
    startFreq: p.subRoot * 2.55,
    endFreq: p.subRoot,
    start: t0 + 2.78,
    duration: 2.05,
    gain: proposalId === "signature" ? 0.34 : proposalId === "origin" ? 0.30 : 0.25,
    wetSend: 0.36
  });

  // Acorde eletrônico amplo e harmonioso (dissolvendo suavemente em 4,6s -> 5,2s)
  p.revealChord.forEach((f, idx) => {
    const spread = p.revealChord.length > 1 ? (idx / (p.revealChord.length - 1)) * 2 - 1 : 0;
    triggerSpacePad(ctx, dryBus, wetBus, {
      freq: f,
      start: t0 + 2.79,
      peakAt: t0 + 3.16,
      end: t0 + 5.15,
      gain: idx === 0 ? 0.095 : 0.044,
      type: idx === 0 ? "triangle" : p.padType,
      detune: idx % 2 === 0 ? -5.5 : 5.5,
      pan: spread * 0.62,
      cutoffStart: 420,
      cutoffPeak: p.padCutoffPeak,
      cutoffEnd: 165,
      wetSend: 0.76
    });
  });

  // Assinatura melódica exclusiva de 4 notas da marca Skalee (2.86s, 3.06s, 3.28s, 3.52s)
  const motifOffsets = [2.85, 3.05, 3.26, 3.50];
  const motifPans = [-0.22, -0.08, 0.08, 0.18];
  motifOffsets.forEach((mo, idx) => {
    const isFinalNote = idx === 3;
    triggerCrystalBell(ctx, dryBus, wetBus, {
      freq: p.motif[idx],
      start: t0 + mo,
      duration: isFinalNote ? 1.55 : 0.92,
      gain: isFinalNote ? 0.105 : 0.082,
      pan: motifPans[idx],
      modRatio: proposalId === "origin" ? 2.0 : proposalId === "future" ? 3.0 : 2.0,
      modIndex: proposalId === "future" ? 0.28 : 0.36,
      wetSend: 0.84
    });
    // Dobra aveludada uma oitava abaixo para calor cinematográfico na assinatura
    if (proposalId === "signature" || proposalId === "origin") {
      triggerSpacePad(ctx, dryBus, wetBus, {
        freq: p.motif[idx] * 0.5,
        start: t0 + mo,
        peakAt: t0 + mo + 0.09,
        end: t0 + mo + (isFinalNote ? 1.45 : 0.68),
        gain: isFinalNote ? 0.055 : 0.036,
        type: "triangle",
        pan: -motifPans[idx] * 0.5,
        cutoffStart: 500,
        cutoffPeak: 1400,
        cutoffEnd: 260,
        wetSend: 0.70
      });
    }
  });

  /* =========================================================================
     ATO 5: 3,8s – 4,6s | APARIÇÃO DO SKALITO
     Efeito digital amigável e som cristalino sincronizado com a piscada (~4,12s)
     ========================================================================= */
  triggerSkalitoBlinkSignature(ctx, dryBus, wetBus, {
    t0,
    notes: p.skalitoNotes,
    gain: 0.072
  });

  /* =========================================================================
     ATO 6: 4,6s – 5,0s | ENTRADA NO SISTEMA
     Dissolução natural da reverberação e transição limpa para o silêncio
     ========================================================================= */
  triggerCosmicWash(ctx, noiseBuffer, dryBus, wetBus, {
    start: t0 + 4.42,
    peakAt: t0 + 4.68,
    end: t0 + 5.10,
    freqStart: 520,
    freqPeak: 310,
    freqEnd: 110,
    q: 1.6,
    gain: 0.028,
    panStart: 0.12,
    panEnd: -0.12
  });
}

/**
 * Codifica um AudioBuffer estéreo em arquivo WAV PCM 16-bit padrão
 */
function encodeAudioBufferToWav(audioBuffer) {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16 bits
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Controlador principal da Identidade Sonora Skalee
 */
export class BootAudioEngine {
  constructor(initialOpts = {}) {
    const prefs = loadSoundPreferences();
    this.proposal = initialOpts.proposal || prefs.proposal;
    this.volume = Number.isFinite(initialOpts.volume) ? initialOpts.volume : prefs.volume;
    this.muted = initialOpts.muted !== undefined ? Boolean(initialOpts.muted) : prefs.muted;
    this.enabled = initialOpts.enabled !== undefined ? Boolean(initialOpts.enabled) : false;

    this._ctx = null;
    this._masterGain = null;
    this._reverbBuffer = null;
    this._noiseBuffer = null;
    this._activeSessionGain = null;
    this._autoplayBlocked = false;
  }

  isSupported() {
    return typeof window !== "undefined" && Boolean(window.AudioContext || window.webkitAudioContext);
  }

  isAutoplayBlocked() {
    return this._autoplayBlocked || (this._ctx ? this._ctx.state === "suspended" : false);
  }

  async ensureUnlocked() {
    if (!this.isSupported()) return false;
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this._ctx = new AudioCtx();
      this._masterGain = this._ctx.createGain();
      this._masterGain.gain.value = this.muted ? 0 : this.volume;

      const compressor = this._ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.22;

      this._masterGain.connect(compressor);
      compressor.connect(this._ctx.destination);

      this._reverbBuffer = createSpatialReverbImpulse(this._ctx, 3.1, 2.5, 0.58);
      this._noiseBuffer = createPinkNoiseBuffer(this._ctx, 2.5);
    }

    if (this._ctx.state === "suspended") {
      try {
        await Promise.race([
          this._ctx.resume(),
          new Promise((resolve) => setTimeout(resolve, 140))
        ]);
      } catch {
        this._autoplayBlocked = true;
        return false;
      }
    }
    this._autoplayBlocked = this._ctx.state !== "running";
    return !this._autoplayBlocked;
  }

  setProposal(proposalId) {
    if (SOUND_PROPOSALS.some((p) => p.id === proposalId)) {
      this.proposal = proposalId;
      saveSoundPreferences({ proposal: proposalId });
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    saveSoundPreferences({ volume: this.volume });
    if (this._masterGain && this._ctx && !this.muted) {
      this._masterGain.gain.setTargetAtTime(this.volume, this._ctx.currentTime, 0.025);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    saveSoundPreferences({ muted: this.muted });
    if (this._masterGain && this._ctx) {
      this._masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this._ctx.currentTime, 0.025);
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stop();
    }
  }

  stop() {
    if (this._activeSessionGain && this._ctx) {
      try {
        const now = this._ctx.currentTime;
        this._activeSessionGain.gain.cancelScheduledValues(now);
        this._activeSessionGain.gain.setValueAtTime(this._activeSessionGain.gain.value, now);
        this._activeSessionGain.gain.linearRampToValueAtTime(0.0001, now + 0.09);
      } catch {
        // Ignora erro de desconexão
      }
      this._activeSessionGain = null;
    }
  }

  /**
   * Reproduz a proposta selecionada sincronizada com a abertura (ou preview avulso)
   */
  async play({ proposal = this.proposal, mode = "full", force = false } = {}) {
    if (!force && (!this.enabled || this.muted)) return false;
    const ok = await this.ensureUnlocked();
    if (!ok || !this._ctx || !this._masterGain) return false;

    this.stop();

    const ctx = this._ctx;
    const sessionGain = ctx.createGain();
    sessionGain.gain.setValueAtTime(1.45, ctx.currentTime);
    sessionGain.connect(this._masterGain);
    this._activeSessionGain = sessionGain;

    const dryBus = ctx.createGain();
    dryBus.gain.value = 1.05;
    dryBus.connect(sessionGain);

    const convolver = ctx.createConvolver();
    convolver.buffer = this._reverbBuffer;
    const wetBus = ctx.createGain();
    wetBus.gain.value = 0.68;
    wetBus.connect(convolver);
    convolver.connect(sessionGain);

    const t0 = ctx.currentTime + 0.03;
    scheduleProposalScore(ctx, dryBus, wetBus, this._noiseBuffer, proposal, { t0, mode });
    return true;
  }

  /**
   * Exporta uma das 3 propostas sonoras em arquivo WAV estéreo 44.1kHz 16-bit PCM
   */
  async exportWavBlob(proposalId = this.proposal, mode = "full") {
    const OfflineCtx = typeof window !== "undefined" && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    if (!OfflineCtx) {
      throw new Error("OfflineAudioContext não disponível neste navegador.");
    }
    const sampleRate = 44100;
    const isMetallic = proposalId === "metallic_reveal";
    const durationSec = mode === "reduced" ? 2.1 : isMetallic ? 5.0 : 6.0;
    const offline = new OfflineCtx(2, Math.floor(sampleRate * durationSec), sampleRate);

    const master = offline.createGain();
    master.gain.value = 1.32;

    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.22;

    master.connect(compressor);
    compressor.connect(offline.destination);

    const dryBus = offline.createGain();
    dryBus.gain.value = 1.05;
    dryBus.connect(master);

    const convolver = offline.createConvolver();
    convolver.buffer = createSpatialReverbImpulse(offline, 3.1, 2.5, 0.58);
    const wetBus = offline.createGain();
    wetBus.gain.value = 0.68;
    wetBus.connect(convolver);
    convolver.connect(master);

    const noiseBuffer = createPinkNoiseBuffer(offline, 2.5);
    scheduleProposalScore(offline, dryBus, wetBus, noiseBuffer, proposalId, { t0: 0.04, mode });

    const rendered = await offline.startRendering();
    return encodeAudioBufferToWav(rendered);
  }

  async downloadWav(proposalId = this.proposal, mode = "full") {
    const blob = await this.exportWavBlob(proposalId, mode);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `skalee-sound-${proposalId}${mode === "reduced" ? "-reduzida" : ""}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { filename: a.download, bytes: blob.size };
  }

  dispose() {
    this.stop();
    if (this._ctx) {
      try {
        this._ctx.close();
      } catch {
        // Ignora erro de encerramento
      }
      this._ctx = null;
      this._masterGain = null;
    }
  }
}
