/**
 * Emblemas metálicos vetoriais exclusivos de alta definição para as 7 patentes simbólicas da Skalee.
 * Evoluem visualmente com escudos biselados, asas metálicas, coroas, cristais prismáticos,
 * estrelas e o monograma S oficial da Skalee.
 */

let seq = 0;
function uid(prefix) {
  seq += 1;
  return `${prefix}-${seq}`;
}

const SKALEE_S_PATH =
  "M37.9 25.1c-1.8-1.4-4.5-2.1-7.4-2.1-4.8 0-8.1 2.2-8.1 5.6 0 3.1 2.3 4.8 7.1 5.8l2.8.6c2.7.6 3.7 1.3 3.7 2.5 0 1.6-1.8 2.7-4.8 2.7-2.8 0-5.4-.9-7.4-2.5l-2.6 3.4c2.4 2.1 5.9 3.3 9.9 3.3 6 0 9.7-2.7 9.7-6.8 0-3.5-2.4-5.4-7.4-6.4l-2.8-.6c-2.3-.5-3.4-1.1-3.4-2.1 0-1.3 1.5-2.2 3.8-2.2 2.2 0 4.3.7 5.8 1.9l2.1-3.1z";

export function renderRankEmblemSvg(rankId, size = 54) {
  const g1 = uid("sk-rk-bg");
  const g2 = uid("sk-rk-rim");
  const g3 = uid("sk-rk-core");
  const g4 = uid("sk-rk-shine");

  const configs = {
    aprendiz: {
      bgA: "#1e293b",
      bgB: "#0b1220",
      rimA: "#cbd5e1",
      rimMid: "#94a3b8",
      rimB: "#475569",
      accent: "#e2e8f0",
      stars: 1,
      wings: false,
      crystals: false,
      crown: false,
      aura: "rgba(148, 163, 184, 0.20)"
    },
    conferente: {
      bgA: "#312016",
      bgB: "#120c08",
      rimA: "#f3bc89",
      rimMid: "#cd7f45",
      rimB: "#783c14",
      accent: "#fed7aa",
      stars: 2,
      wings: false,
      crystals: false,
      crown: false,
      aura: "rgba(205, 127, 69, 0.24)"
    },
    especialista: {
      bgA: "#0b2756",
      bgB: "#051024",
      rimA: "#7dd3fc",
      rimMid: "#006bff",
      rimB: "#073482",
      accent: "#bae6fd",
      stars: 3,
      wings: false,
      crystals: false,
      crown: false,
      aura: "rgba(0, 107, 255, 0.28)"
    },
    guardiao: {
      bgA: "#072c5c",
      bgB: "#041125",
      rimA: "#7cebff",
      rimMid: "#00c8ff",
      rimB: "#0055cc",
      accent: "#a5f3fc",
      stars: 3,
      wings: true,
      crystals: false,
      crown: false,
      aura: "rgba(0, 200, 255, 0.34)"
    },
    guardiao_elite: {
      bgA: "#0b3569",
      bgB: "#041328",
      rimA: "#e0f7ff",
      rimMid: "#00d9ff",
      rimB: "#006bff",
      accent: "#cffafe",
      stars: 4,
      wings: true,
      crystals: true,
      crown: false,
      aura: "rgba(0, 217, 255, 0.40)"
    },
    mestre_prevencao: {
      bgA: "#3a2909",
      bgB: "#130d02",
      rimA: "#fef08a",
      rimMid: "#e8b949",
      rimB: "#925e08",
      accent: "#fef9c3",
      stars: 5,
      wings: true,
      crystals: false,
      crown: true,
      aura: "rgba(232, 185, 73, 0.38)"
    },
    lenda_skalee: {
      bgA: "#14355c",
      bgB: "#060e1d",
      rimA: "#ffffff",
      rimMid: "#7cebff",
      rimB: "#006bff",
      accent: "#f0fdff",
      stars: 5,
      wings: true,
      crystals: true,
      crown: true,
      aura: "rgba(124, 235, 255, 0.46)"
    }
  };

  const c = configs[rankId] || configs.aprendiz;

  const wingMarkup = c.wings
    ? `
      <path d="M10 19L2.5 25.5L8.2 30.2L13 26.8L10 19Z" fill="url(#${g2})" opacity="0.9"/>
      <path d="M54 19L61.5 25.5L55.8 30.2L51 26.8L54 19Z" fill="url(#${g2})" opacity="0.9"/>
      <path d="M11 31.5L5 36.2L9.8 40.5L13.8 37.8L11 31.5Z" fill="url(#${g2})" opacity="0.62"/>
      <path d="M53 31.5L59 36.2L54.2 40.5L50.2 37.8L53 31.5Z" fill="url(#${g2})" opacity="0.62"/>
    `
    : "";

  const crystalMarkup = c.crystals
    ? `
      <polygon points="32,2.2 36.5,9.5 32,14.2 27.5,9.5" fill="${c.accent}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.6"/>
      <polygon points="14.5,12 18.2,16.5 14.5,20.8 11.2,16.5" fill="${c.accent}" opacity="0.78"/>
      <polygon points="49.5,12 52.8,16.5 49.5,20.8 45.8,16.5" fill="${c.accent}" opacity="0.78"/>
    `
    : "";

  const crownMarkup = c.crown
    ? `<path d="M21 13.5L24.8 7L32 11L39.2 7L43 13.5L39.5 15.5H24.5L21 13.5Z" fill="url(#${g2})" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.75" stroke-linejoin="round"/>`
    : "";

  const starPositions = {
    1: [32],
    2: [27.5, 36.5],
    3: [23.5, 32, 40.5],
    4: [20.5, 28, 36, 43.5],
    5: [18.5, 25.2, 32, 38.8, 45.5]
  }[c.stars] || [32];

  const starsMarkup = starPositions
    .map(
      (x) =>
        `<circle cx="${x}" cy="51.6" r="${c.stars >= 4 ? 1.55 : 1.75}" fill="${c.accent}" />`
    )
    .join("");

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="sk-cq-rank-svg">
      <defs>
        <radialGradient id="${g4}" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stop-color="${c.aura}"/>
          <stop offset="100%" stop-color="transparent"/>
        </radialGradient>
        <linearGradient id="${g1}" x1="12" y1="8" x2="52" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${c.bgA}"/>
          <stop offset="100%" stop-color="${c.bgB}"/>
        </linearGradient>
        <linearGradient id="${g2}" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${c.rimA}"/>
          <stop offset="48%" stop-color="${c.rimMid}"/>
          <stop offset="100%" stop-color="${c.rimB}"/>
        </linearGradient>
        <linearGradient id="${g3}" x1="20" y1="18" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="52%" stop-color="${c.accent}"/>
          <stop offset="100%" stop-color="${c.rimMid}"/>
        </linearGradient>
      </defs>
      <circle cx="32" cy="33" r="28" fill="url(#${g4})"/>
      ${wingMarkup}
      ${crownMarkup}
      <path d="M32 7.8L51.5 15.5V33.4C51.5 45.2 43.3 54 32 58.8C20.7 54 12.5 45.2 12.5 33.4V15.5L32 7.8Z" fill="url(#${g1})" stroke="url(#${g2})" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M32 12.2L47.2 18.2V32.8C47.2 42.3 40.7 49.6 32 53.7C23.3 49.6 16.8 42.3 16.8 32.8V18.2L32 12.2Z" stroke="${c.accent}" stroke-opacity="0.34" stroke-width="1.1"/>
      <path d="M16.8 18.8L32 12.8L47.2 18.8L32 24.4Z" fill="#ffffff" fill-opacity="0.08"/>
      <path d="${SKALEE_S_PATH}" fill="url(#${g3})"/>
      ${crystalMarkup}
      ${starsMarkup}
    </svg>
  `;
}
