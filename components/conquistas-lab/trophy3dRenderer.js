/**
 * Skalee 3D Trophy Rendering Engine — Etapa 1.1 (Homologação Visual Premium)
 *
 * - UM ÚNICO contexto WebGL offscreen compartilhado para toda a galeria, cards de raridade,
 *   modal interativo e celebração de desbloqueio (zero contexto por card).
 * - Geometria e acabamento EXCLUSIVOS por raridade (nunca a mesma forma apenas recolorida):
 *     0 Bronze  -> Taça tradicional clássica em bronze escovado com alças curvas e detalhes em cobre.
 *     1 Prata   -> Taça tecnológica facetada com aletas laterais, prata polida e reflexos azulados.
 *     2 Ouro    -> Taça imperial imponente com asas ornamentais, coroa superior e ouro 24k refinado.
 *     3 Platina -> Escultura prismática exclusiva em platina branca, cristais 3D ciano, anéis orbitais e emblema S central.
 *     4 Secreto -> Monólito obsidiana enigmático suspenso com anel violeta e ? 3D (ou crista obsidiana revelada).
 * - Suporte a rotação por mouse e toque, zoom controlado (0.78x a 1.55x) e restauração suave da câmera.
 * - Fallback SVG exclusivo por raridade + modo simulado "Sem WebGL" para validação H26.
 */

import {
  getTrophyStudioEngine,
  getStudioQualityPresets,
  getStudioLightingPresets,
  UNLOCK_VISUAL_STATES,
  resolveUnlockVisualState
} from "./trophyStudioEngine.js";

const RARITY_CODE = {
  bronze: 0,
  prata: 1,
  ouro: 2,
  platina: 3,
  secreto: 4
};

export {
  getTrophyStudioEngine,
  getStudioQualityPresets,
  getStudioLightingPresets,
  UNLOCK_VISUAL_STATES,
  resolveUnlockVisualState
};

const VERT_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;

  varying vec2 vUv;

  uniform vec2 uRes;
  uniform float uTime;
  uniform float uYaw;
  uniform float uPitch;
  uniform float uZoom;
  uniform float uRarity;       // 0 bronze, 1 prata, 2 ouro, 3 platina, 4 secreto
  uniform float uLocked;       // 0 unlocked, 1 locked
  uniform float uSecretHidden; // 1 hidden secret silhouette, 0 revealed
  uniform float uParticles;    // 0 off, 1 on

  mat2 rot(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  float sdRoundBox(vec3 p, vec3 b, float r) {
    vec3 q = abs(p) - b;
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
  }

  float sdCylinder(vec3 p, float h, float r) {
    vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h);
    return min(max(d.x, d.y), 0.0) + length(max(d, 0.0));
  }

  float sdOctahedron(vec3 p, float s) {
    p = abs(p);
    return (p.x + p.y + p.z - s) * 0.57735027;
  }

  float sdTorus(vec3 p, vec2 t) {
    vec2 q = vec2(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
  }

  float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - r;
  }

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  vec2 opU(vec2 a, vec2 b) {
    return a.x < b.x ? a : b;
  }

  // matId: 1 = metal principal, 2 = base escura/pedestal, 3 = detalhe secundário/cristal/ornamento
  vec2 mapScene(vec3 p) {
    p.yz = rot(uPitch) * p.yz;
    p.xz = rot(uYaw) * p.xz;

    // Enquadramento centralizado garantindo 0 recortes nas bordas
    p.y += 0.06;

    // --------------------------------------------------------
    // 0: BRONZE — Taça tradicional clássica + base escura + cobre
    // --------------------------------------------------------
    if (uRarity < 0.5) {
      vec3 bp = p - vec3(0.0, -0.74, 0.0);
      float base1 = sdCylinder(bp - vec3(0.0, -0.09, 0.0), 0.085, 0.44) - 0.022;
      float base2 = sdCylinder(bp - vec3(0.0, 0.03, 0.0), 0.055, 0.31) - 0.018;
      vec2 res = vec2(min(base1, base2), 2.0);

      // Anel de cobre no pedestal
      float collar = sdTorus(bp - vec3(0.0, 0.10, 0.0), vec2(0.26, 0.026));
      res = opU(res, vec2(collar, 3.0));

      // Haste torneada clássica
      vec3 sp = p - vec3(0.0, -0.42, 0.0);
      float stem = sdCylinder(sp, 0.21, 0.072 + 0.03 * cos(sp.y * 12.0));
      float knop = length(sp - vec3(0.0, 0.02, 0.0)) - 0.115;

      // Bojo clássico arredondado
      vec3 cp = p - vec3(0.0, 0.14, 0.0);
      float t = clamp((cp.y + 0.36) / 0.78, 0.0, 1.0);
      float rad = mix(0.14, 0.36, pow(t, 0.58)) + sin(t * 3.14159) * 0.055;
      float outerCup = sdCylinder(cp, 0.39, rad) - 0.026;
      float innerCup = sdCylinder(cp - vec3(0.0, 0.22, 0.0), 0.26, max(0.07, rad - 0.068));
      float cup = max(outerCup, -innerCup);

      float body = smin(smin(stem, knop, 0.05), cup, 0.07);
      res = opU(res, vec2(body, 1.0));

      // Alças curvas clássicas em cobre
      vec3 hp = vec3(abs(cp.x) - 0.36, cp.y - 0.02, cp.z);
      float hArc = sdTorus(vec3(hp.x, hp.z, hp.y * 0.80), vec2(0.145, 0.030));
      hArc = max(hArc, -hp.x - 0.04);
      float rim = sdTorus(cp - vec3(0.0, 0.39, 0.0), vec2(0.365, 0.024));
      res = opU(res, vec2(min(hArc, rim), 3.0));
      return res;
    }

    // --------------------------------------------------------
    // 1: PRATA — Taça tecnológica facetada com aletas e detalhes azulados
    // --------------------------------------------------------
    if (uRarity < 1.5) {
      // Pedestal chanfrado octogonal/tecnológico
      vec3 bp = p - vec3(0.0, -0.74, 0.0);
      float base1 = sdRoundBox(bp - vec3(0.0, -0.09, 0.0), vec3(0.39, 0.08, 0.32), 0.032);
      float base2 = sdRoundBox(bp - vec3(0.0, 0.03, 0.0), vec3(0.28, 0.05, 0.23), 0.026);
      vec2 res = vec2(min(base1, base2), 2.0);

      // Colar metálico luminoso
      float collar = sdRoundBox(bp - vec3(0.0, 0.105, 0.0), vec3(0.24, 0.022, 0.20), 0.015);
      res = opU(res, vec2(collar, 3.0));

      // Coluna dupla tecnológica
      vec3 sp = p - vec3(0.0, -0.40, 0.0);
      float pillar = sdRoundBox(sp, vec3(0.10, 0.22, 0.08), 0.028);

      // Taça arquitetônica afilada
      vec3 cp = p - vec3(0.0, 0.15, 0.0);
      float t = clamp((cp.y + 0.38) / 0.82, 0.0, 1.0);
      vec3 q = cp;
      q.x /= mix(0.62, 1.08, t);
      q.z /= mix(0.68, 0.96, t);
      float cupOuter = sdRoundBox(q, vec3(0.33, 0.40, 0.21), 0.055);
      float cupInner = sdRoundBox(q - vec3(0.0, 0.22, 0.0), vec3(0.24, 0.24, 0.14), 0.03);
      float cup = max(cupOuter, -cupInner);

      float body = smin(pillar, cup, 0.05);
      res = opU(res, vec2(body, 1.0));

      // Aletas laterais tecnológicas (identidade Prata)
      vec3 fp = vec3(abs(cp.x) - 0.39, cp.y - 0.04, cp.z);
      fp.xy = rot(-0.18) * fp.xy;
      float fin = sdRoundBox(fp, vec3(0.042, 0.32, 0.055), 0.018);
      float techRing = sdTorus(cp - vec3(0.0, -0.14, 0.0), vec2(0.28, 0.020));
      res = opU(res, vec2(min(fin, techRing), 3.0));
      return res;
    }

    // --------------------------------------------------------
    // 2: OURO — Taça imperial imponente, asas ornamentais e coroa
    // --------------------------------------------------------
    if (uRarity < 2.5) {
      // Base premium dupla com friso dourado
      vec3 bp = p - vec3(0.0, -0.76, 0.0);
      float baseLower = sdCylinder(bp - vec3(0.0, -0.09, 0.0), 0.09, 0.48) - 0.025;
      float baseUpper = sdCylinder(bp - vec3(0.0, 0.05, 0.0), 0.065, 0.35) - 0.02;
      vec2 res = vec2(min(baseLower, baseUpper), 2.0);

      float goldPlinthTrim = min(
        sdTorus(bp - vec3(0.0, -0.01, 0.0), vec2(0.45, 0.022)),
        sdTorus(bp - vec3(0.0, 0.13, 0.0), vec2(0.31, 0.026))
      );
      res = opU(res, vec2(goldPlinthTrim, 3.0));

      // Haste imperial estriada
      vec3 sp = p - vec3(0.0, -0.40, 0.0);
      float stem = sdCylinder(sp, 0.24, 0.085 + 0.028 * sin(sp.y * 16.0));
      float collarOrb = length(sp - vec3(0.0, 0.06, 0.0)) - 0.135;

      // Grande cálice imperial
      vec3 cp = p - vec3(0.0, 0.16, 0.0);
      float t = clamp((cp.y + 0.40) / 0.86, 0.0, 1.0);
      float rad = mix(0.15, 0.40, pow(t, 0.56)) + sin(t * 3.14159) * 0.065;
      float outerCup = sdCylinder(cp, 0.43, rad) - 0.028;
      float innerCup = sdCylinder(cp - vec3(0.0, 0.26, 0.0), 0.28, max(0.08, rad - 0.072));
      float cup = max(outerCup, -innerCup);

      float body = smin(smin(stem, collarOrb, 0.05), cup, 0.065);
      res = opU(res, vec2(body, 1.0));

      // Asas ornamentais estilizadas + coroa superior discreta
      vec3 wp = vec3(abs(cp.x) - 0.42, cp.y - 0.06, cp.z);
      float wingUpper = sdCapsule(wp, vec3(-0.04, 0.22, 0.0), vec3(0.13, 0.30, 0.0), 0.036);
      float wingSweep = sdCapsule(wp, vec3(0.13, 0.30, 0.0), vec3(0.02, -0.18, 0.0), 0.032);
      float wingBase  = sdCapsule(wp, vec3(0.02, -0.18, 0.0), vec3(-0.12, -0.22, 0.0), 0.028);
      float wings = smin(smin(wingUpper, wingSweep, 0.04), wingBase, 0.04);

      float crownRing = sdTorus(cp - vec3(0.0, 0.44, 0.0), vec2(0.405, 0.026));
      float topGem = sdOctahedron(cp - vec3(0.0, 0.56, 0.0), 0.105);
      res = opU(res, vec2(min(min(wings, crownRing), topGem), 3.0));
      return res;
    }

    // --------------------------------------------------------
    // 3: PLATINA — Escultura exclusiva em platina branca + cristais 3D ciano + energia orbital
    // --------------------------------------------------------
    if (uRarity < 3.5) {
      // Base esculpida escura com aro de energia ciano
      vec3 bp = p - vec3(0.0, -0.78, 0.0);
      float base1 = sdCylinder(bp - vec3(0.0, -0.08, 0.0), 0.08, 0.46) - 0.022;
      float base2 = sdCylinder(bp - vec3(0.0, 0.035, 0.0), 0.055, 0.32) - 0.018;
      vec2 res = vec2(min(base1, base2), 2.0);

      float energyCollar = sdTorus(bp - vec3(0.0, 0.11, 0.0), vec2(0.30, 0.024));
      res = opU(res, vec2(energyCollar, 3.0));

      // Pedestal fino e núcleo prismático central em Platina Branca
      vec3 cp = p - vec3(0.0, 0.10, 0.0);
      float stem = sdOctahedron(vec3(cp.x * 2.2, (cp.y + 0.52) * 0.9, cp.z * 2.2), 0.25);
      float coreDiamond = sdOctahedron(vec3(cp.x * 1.06, cp.y * 0.66, cp.z * 1.48), 0.56) - 0.024;
      // Moldura metálica em platina abraçando o núcleo
      vec3 f1 = vec3(abs(cp.x) - 0.38, cp.y, cp.z);
      float wingBlade = sdCapsule(f1, vec3(-0.08, -0.42, 0.0), vec3(0.12, 0.12, 0.0), 0.042);
      float wingTip = sdCapsule(f1, vec3(0.12, 0.12, 0.0), vec3(-0.04, 0.52, 0.0), 0.036);
      float platinumBody = smin(smin(stem, coreDiamond, 0.05), smin(wingBlade, wingTip, 0.04), 0.04);
      res = opU(res, vec2(platinumBody, 1.0));

      // Cristais 3D azul-ciano flutuantes + anéis orbitais prismáticos
      vec3 cTop = cp - vec3(0.0, 0.64 + sin(uTime * 1.6) * 0.025, 0.0);
      vec3 cSide = vec3(abs(cp.x) - 0.49, cp.y - (0.08 + cos(uTime * 1.3) * 0.03), cp.z - 0.04);
      float crystals = min(
        sdOctahedron(cTop * vec3(1.15, 0.62, 1.15), 0.16),
        sdOctahedron(cSide * vec3(1.35, 0.65, 1.35), 0.15)
      );

      vec3 r1 = cp;
      r1.xy = rot(0.38 + sin(uTime * 0.5) * 0.06) * r1.xy;
      vec3 r2 = cp;
      r2.xy = rot(-0.42 - sin(uTime * 0.5) * 0.06) * r2.xy;
      float rings = min(
        sdTorus(r1.xzy, vec2(0.54, 0.017)),
        sdTorus(r2.xzy, vec2(0.47, 0.014))
      );
      res = opU(res, vec2(min(crystals, rings), 3.0));
      return res;
    }

    // --------------------------------------------------------
    // 4: SECRETO — Monólito Obsidiana Enigmático + Energia Violeta
    // --------------------------------------------------------
    vec3 bp = p - vec3(0.0, -0.78, 0.0);
    float base1 = sdCylinder(bp - vec3(0.0, -0.08, 0.0), 0.08, 0.44) - 0.022;
    vec2 res = vec2(base1, 2.0);

    float violetRingBase = sdTorus(bp - vec3(0.0, 0.06, 0.0), vec2(0.34, 0.022));
    res = opU(res, vec2(violetRingBase, 3.0));

    float floatY = sin(uTime * 1.35) * 0.028;
    vec3 mp = p - vec3(0.0, 0.08 + floatY, 0.0);

    if (uSecretHidden > 0.5) {
      // Silhueta fechada misteriosa em lâmina obsidiana chanfrada
      vec3 q = mp;
      q.xz /= mix(0.82, 1.0, smoothstep(-0.58, 0.1, q.y));
      q.xz /= mix(1.0, 0.58, smoothstep(0.15, 0.68, q.y));
      float mono = sdRoundBox(q, vec3(0.32, 0.58, 0.13), 0.048);
      res = opU(res, vec2(mono, 1.0));

      vec3 rp = mp;
      rp.xy = rot(0.35 + sin(uTime * 0.7) * 0.05) * rp.xy;
      float ring = sdTorus(rp.xzy, vec2(0.54, 0.018));
      res = opU(res, vec2(ring, 3.0));
    } else {
      // Forma revelada: crista obsidiana aberta com gema violeta coroada
      vec3 q = mp;
      float shield = sdOctahedron(vec3(q.x * 1.15, q.y * 0.68, q.z * 1.75), 0.58) - 0.03;
      vec3 wingsP = vec3(abs(q.x) - 0.36, q.y - 0.04, q.z);
      float wing = sdCapsule(wingsP, vec3(-0.04, -0.34, 0.0), vec3(0.14, 0.34, 0.0), 0.042);
      res = opU(res, vec2(smin(shield, wing, 0.04), 1.0));

      float crownShard = sdOctahedron(mp - vec3(0.0, 0.62, 0.0), 0.14);
      vec3 rp = mp;
      rp.xy = rot(-0.35) * rp.xy;
      float halo = sdTorus(rp.xzy, vec2(0.52, 0.017));
      res = opU(res, vec2(min(crownShard, halo), 3.0));
    }

    return res;
  }

  vec3 calcNormal(vec3 p) {
    const float h = 0.0018;
    const vec2 k = vec2(1.0, -1.0);
    return normalize(
      k.xyy * mapScene(p + k.xyy * h).x +
      k.yyx * mapScene(p + k.yyx * h).x +
      k.yxy * mapScene(p + k.yxy * h).x +
      k.xxx * mapScene(p + k.xxx * h).x
    );
  }

  float calcAO(vec3 pos, vec3 nor) {
    float occ = 0.0;
    float sca = 1.0;
    for (int i = 0; i < 4; i++) {
      float h = 0.03 + 0.11 * float(i) / 3.0;
      float d = mapScene(pos + h * nor).x;
      occ += (h - d) * sca;
      sca *= 0.85;
    }
    return clamp(1.0 - 2.1 * occ, 0.28, 1.0);
  }

  vec3 sampleStudioEnv(vec3 r, float rarity) {
    float up = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 env = mix(vec3(0.04, 0.07, 0.13), vec3(0.18, 0.26, 0.39), up);

    float boxKey = smoothstep(0.60, 0.94, dot(r, normalize(vec3(0.54, 0.72, 0.44))));
    float boxRim = smoothstep(0.56, 0.92, dot(r, normalize(vec3(-0.74, 0.30, -0.44))));
    float band = exp(-pow(r.y * 4.4 - 0.38, 2.0)) * 0.55;

    vec3 keyTint = vec3(1.0, 0.97, 0.92);
    vec3 rimTint = vec3(0.24, 0.80, 1.0);

    if (rarity < 0.5) {
      keyTint = vec3(1.0, 0.83, 0.62);
      rimTint = vec3(0.88, 0.46, 0.22);
    } else if (rarity < 1.5) {
      keyTint = vec3(0.94, 0.97, 1.0);
      rimTint = vec3(0.28, 0.68, 1.0);
    } else if (rarity < 2.5) {
      keyTint = vec3(1.0, 0.92, 0.62);
      rimTint = vec3(1.0, 0.74, 0.22);
    } else if (rarity < 3.5) {
      keyTint = vec3(0.96, 0.99, 1.0);
      rimTint = vec3(0.0, 0.90, 1.0);
      float prism = sin(r.x * 7.5 + r.y * 5.2 + uTime * 0.8) * 0.5 + 0.5;
      env += mix(vec3(0.04, 0.46, 0.92), vec3(0.55, 0.96, 1.0), prism) * 0.34;
    } else {
      keyTint = vec3(0.72, 0.54, 1.0);
      rimTint = vec3(0.56, 0.22, 0.98);
      env *= 0.45;
    }

    env += keyTint * boxKey * 1.50;
    env += rimTint * boxRim * 1.18;
    env += mix(keyTint, rimTint, 0.5) * band * 0.42;
    return env;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);

    vec3 auraCol = vec3(0.0, 0.45, 1.0);
    if (uRarity < 0.5) auraCol = vec3(0.84, 0.46, 0.22);
    else if (uRarity < 1.5) auraCol = vec3(0.45, 0.75, 1.0);
    else if (uRarity < 2.5) auraCol = vec3(0.96, 0.76, 0.24);
    else if (uRarity < 3.5) auraCol = vec3(0.0, 0.86, 1.0);
    else auraCol = vec3(0.58, 0.28, 0.98);

    float auraStrength = uLocked > 0.5 ? 0.09 : (uRarity > 2.5 ? 0.34 : 0.22);
    float radialGlow = exp(-dot(uv - vec2(0.0, 0.02), uv - vec2(0.0, 0.02)) * 5.0);
    vec3 bgGlow = auraCol * radialGlow * auraStrength;

    // Grounded contact shadow ellipse
    vec2 shUv = (uv - vec2(0.0, -0.36)) * vec2(1.35, 5.2);
    float floorShadow = exp(-dot(shUv, shUv) * 2.8) * 0.48;

    // Camera distance calibrated with uZoom so base and top never clip on any aspect ratio
    float camZ = 3.38 / clamp(uZoom, 0.72, 1.65);
    vec3 ro = vec3(0.0, 0.01, camZ);
    vec3 rd = normalize(vec3(uv, -1.62));

    float t = 0.0;
    float matId = -1.0;
    bool hit = false;
    for (int i = 0; i < 68; i++) {
      vec3 p = ro + rd * t;
      vec2 h = mapScene(p);
      if (h.x < 0.0017) {
        hit = true;
        matId = h.y;
        break;
      }
      t += h.x * 0.90;
      if (t > 6.2) break;
    }

    vec3 col = bgGlow;
    float alpha = clamp(radialGlow * auraStrength * 1.15 + floorShadow * 0.74, 0.0, 0.76);

    if (hit) {
      vec3 p = ro + rd * t;
      vec3 n = calcNormal(p);
      vec3 v = -rd;
      vec3 r = reflect(-v, n);
      float ao = calcAO(p, n);

      vec3 baseColor = vec3(0.75);
      float metallic = 0.92;
      float rough = 0.20;
      vec3 emissive = vec3(0.0);

      if (matId > 1.5 && matId < 2.5) {
        baseColor = vec3(0.055, 0.085, 0.135);
        metallic = 0.48;
        rough = 0.36;
      } else if (uRarity < 0.5) {
        // Bronze escovado + detalhes em cobre
        baseColor = matId > 2.5 ? vec3(0.90, 0.50, 0.28) : vec3(0.70, 0.44, 0.25);
        float brush = sin(p.y * 96.0 + p.x * 14.0) * 0.032;
        baseColor += brush;
        metallic = 0.90;
        rough = 0.29;
      } else if (uRarity < 1.5) {
        // Prata polida + reflexo tecnológico azulado
        baseColor = matId > 2.5 ? vec3(0.72, 0.88, 1.0) : vec3(0.82, 0.86, 0.91);
        metallic = 0.96;
        rough = 0.14;
        if (matId > 2.5) emissive = vec3(0.0, 0.22, 0.45) * 0.22;
      } else if (uRarity < 2.5) {
        // Ouro metálico 24k
        baseColor = matId > 2.5 ? vec3(1.0, 0.88, 0.44) : vec3(0.94, 0.73, 0.24);
        metallic = 0.97;
        rough = 0.16;
      } else if (uRarity < 3.5) {
        // Platina branca + cristais azul-ciano
        if (matId > 2.5) {
          baseColor = vec3(0.32, 0.93, 1.0);
          metallic = 0.78;
          rough = 0.07;
          emissive = vec3(0.0, 0.58, 0.84) * 0.62;
        } else {
          baseColor = vec3(0.94, 0.97, 1.0);
          metallic = 0.97;
          rough = 0.10;
        }
      } else {
        // Obsidiana + energia violeta
        if (matId > 2.5) {
          baseColor = vec3(0.72, 0.48, 1.0);
          metallic = 0.82;
          rough = 0.14;
          emissive = vec3(0.54, 0.24, 0.98) * (uSecretHidden > 0.5 ? 0.72 : 0.92);
        } else {
          baseColor = vec3(0.07, 0.06, 0.12);
          metallic = 0.82;
          rough = 0.18;
        }
      }

      // Acabamento dessaturado controlado para bloqueados (exceto silhueta secreta que mantém obsidiana/violeta)
      if (uLocked > 0.5 && !(uRarity > 3.5 && uSecretHidden > 0.5)) {
        float lum = dot(baseColor, vec3(0.299, 0.587, 0.114));
        baseColor = mix(vec3(lum * 0.54), vec3(0.21, 0.25, 0.32), 0.56);
        metallic = 0.44;
        rough = 0.50;
        emissive *= 0.12;
      }

      vec3 keyDir = normalize(vec3(0.56, 0.75, 0.62));
      vec3 fillDir = normalize(vec3(-0.74, 0.28, 0.48));
      vec3 rimDir = normalize(vec3(-0.30, 0.55, -0.82));

      float diffKey = max(dot(n, keyDir), 0.0);
      float diffFill = max(dot(n, fillDir), 0.0);

      vec3 hKey = normalize(keyDir + v);
      vec3 hRim = normalize(rimDir + v);
      float specPow = mix(104.0, 20.0, rough);
      float specKey = pow(max(dot(n, hKey), 0.0), specPow);
      float specRim = pow(max(dot(n, hRim), 0.0), 28.0);

      float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.8);
      vec3 envRefl = sampleStudioEnv(r, uLocked > 0.5 ? 1.0 : uRarity);
      if (uLocked > 0.5 && !(uRarity > 3.5 && uSecretHidden > 0.5)) {
        float eLum = dot(envRefl, vec3(0.33));
        envRefl = vec3(eLum * 0.48);
      }

      vec3 diffuse = baseColor * (0.20 + diffKey * 0.86 + diffFill * 0.32) * (1.0 - metallic * 0.65);
      vec3 specTint = mix(vec3(1.0), baseColor, metallic);
      vec3 specular = specTint * (specKey * 1.18 + specRim * 0.50) + envRefl * specTint * (0.40 + fresnel * 0.62) * metallic;
      vec3 rimGlow = auraCol * fresnel * (uLocked > 0.5 ? 0.16 : 0.50);

      col = (diffuse + specular) * ao + rimGlow + emissive;
      col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
      col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.15));
      alpha = 1.0;
    }

    // Partículas discretas em Ouro, Platina e Secreto desbloqueado (quantidade reduzida em mobile via uParticles)
    if (uParticles > 0.25 && uLocked < 0.5 && uRarity > 1.5) {
      int maxSparks = uParticles < 0.75 ? 3 : 6;
      for (int i = 0; i < 6; i++) {
        if (i >= maxSparks) break;
        float fi = float(i);
        float ang = uTime * (0.52 + fi * 0.11) + fi * 1.08;
        vec2 pp = vec2(cos(ang) * (0.26 + mod(fi, 3.0) * 0.055), sin(ang * 0.82 + fi) * 0.25 + 0.05);
        float d = length(uv - pp);
        float spark = smoothstep(0.020, 0.002, d) * (0.45 + 0.55 * sin(uTime * 2.8 + fi * 2.1));
        vec3 spCol = uRarity > 3.5 ? vec3(0.76, 0.56, 1.0) : (uRarity > 2.5 ? vec3(0.55, 0.96, 1.0) : vec3(1.0, 0.86, 0.45));
        col += spCol * spark * 0.72;
        alpha = max(alpha, spark * 0.80);
      }
    }

    gl_FragColor = vec4(col, alpha);
  }
`;

export function isConstrainedMobileDevice() {
  if (typeof window === "undefined") return false;
  const narrow = window.innerWidth <= 768;
  const coarse = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  const lowCpu = typeof navigator !== "undefined" && navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4;
  const lowMem = typeof navigator !== "undefined" && typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 4;
  return narrow || coarse || lowCpu || lowMem;
}

class SharedTrophyWebGLEngine {
  constructor() {
    this.canvas = null;
    this.gl = null;
    this.program = null;
    this.uniforms = {};
    this.available = false;
    this.isSoftwareGl = false;
    this.forceSvgFallback = false;
    this.lastError = null;
    this.brandLogoImg = null;
    this.brandLogoReady = false;
    this.onLogoReadyCallbacks = new Set();
    this.init();
    this.preloadBrandMonogram();
  }

  onLogoReady(cb) {
    if (this.brandLogoReady) {
      cb();
      return () => {};
    }
    this.onLogoReadyCallbacks.add(cb);
    return () => this.onLogoReadyCallbacks.delete(cb);
  }

  preloadBrandMonogram() {
    if (typeof Image === "undefined") return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      this.brandLogoImg = img;
      this.brandLogoReady = true;
      this.onLogoReadyCallbacks.forEach((cb) => cb());
      this.onLogoReadyCallbacks.clear();
    };
    img.onerror = () => {
      this.brandLogoReady = false;
    };
    img.src = "/skalee-symbol-transparent.png";
  }

  setForceSvgFallback(enabled) {
    this.forceSvgFallback = Boolean(enabled);
  }

  isWebGLActive() {
    return this.available && !this.forceSvgFallback;
  }

  getDiagnostics() {
    const studio = getTrophyStudioEngine();
    return {
      available: this.available || studio.available,
      active: this.isWebGLActive(),
      isSoftwareGl: this.isSoftwareGl || studio.isSoftwareGl,
      forceSvgFallback: this.forceSvgFallback,
      brandLogoReady: this.brandLogoReady,
      lastError: this.lastError,
      studioPbr: studio.getDiagnostics()
    };
  }

  init() {
    if (typeof document === "undefined") return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 480;
      const gl =
        canvas.getContext("webgl", { alpha: true, antialias: true, preserveDrawingBuffer: true }) ||
        canvas.getContext("experimental-webgl", { alpha: true, antialias: true, preserveDrawingBuffer: true });
      if (!gl) {
        this.lastError = "WebGL não suportado pelo navegador.";
        return;
      }

      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      const rendererStr = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || "");
      this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);

      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.available = false;
      });
      canvas.addEventListener("webglcontextrestored", () => {
        this.init();
      });

      const vs = this.compile(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        this.lastError = gl.getProgramInfoLog(prog) || "Falha ao vincular programa WebGL.";
        return;
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.useProgram(prog);

      this.canvas = canvas;
      this.gl = gl;
      this.program = prog;
      this.uniforms = {
        uRes: gl.getUniformLocation(prog, "uRes"),
        uTime: gl.getUniformLocation(prog, "uTime"),
        uYaw: gl.getUniformLocation(prog, "uYaw"),
        uPitch: gl.getUniformLocation(prog, "uPitch"),
        uZoom: gl.getUniformLocation(prog, "uZoom"),
        uRarity: gl.getUniformLocation(prog, "uRarity"),
        uLocked: gl.getUniformLocation(prog, "uLocked"),
        uSecretHidden: gl.getUniformLocation(prog, "uSecretHidden"),
        uParticles: gl.getUniformLocation(prog, "uParticles")
      };
      this.available = true;
      this.lastError = null;
    } catch (err) {
      this.available = false;
      this.lastError = String(err?.message || err);
    }
  }

  compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      this.lastError = gl.getShaderInfoLog(sh) || "Erro de compilação de shader.";
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  renderToCanvas(targetCanvas, opts) {
    if (!this.isWebGLActive() || !this.gl || !targetCanvas) return false;
    const {
      rarity = "bronze",
      locked = false,
      secretHidden = false,
      yaw = 0.28,
      pitch = 0.08,
      zoom = 1.0,
      time = 0,
      particles = true
    } = opts;

    const w = targetCanvas.width;
    const h = targetCanvas.height;
    if (w <= 0 || h <= 0) return false;

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const gl = this.gl;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    const particleLevel =
      particles === false ? 0.0 : typeof particles === "number" ? particles : isConstrainedMobileDevice() ? 0.5 : 1.0;

    gl.uniform2f(this.uniforms.uRes, w, h);
    gl.uniform1f(this.uniforms.uTime, time);
    gl.uniform1f(this.uniforms.uYaw, yaw);
    gl.uniform1f(this.uniforms.uPitch, pitch);
    gl.uniform1f(this.uniforms.uZoom, zoom);
    gl.uniform1f(this.uniforms.uRarity, RARITY_CODE[rarity] ?? 0);
    gl.uniform1f(this.uniforms.uLocked, locked ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uSecretHidden, secretHidden ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uParticles, particleLevel);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.canvas, 0, 0, w, h);

    this.drawTrophyEmblemOverlay(ctx, w, h, { rarity, locked, secretHidden, yaw, pitch, zoom });
    return true;
  }

  drawTrophyEmblemOverlay(ctx, w, h, { rarity, locked, secretHidden, yaw, pitch, zoom = 1 }) {
    const normYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    const facing = Math.cos(normYaw);
    if (facing <= 0.15) return;

    ctx.save();
    const zScale = Math.max(0.75, Math.min(1.55, zoom));
    const cx = w * 0.5 + Math.sin(normYaw) * w * 0.055 * zScale;
    const cy = h * 0.425 - Math.sin(pitch) * h * 0.045 * zScale;
    const scaleX = Math.max(0.18, facing);

    ctx.translate(cx, cy);
    ctx.scale(scaleX * zScale, zScale);

    if (rarity === "secreto" && secretHidden) {
      const fontSize = Math.round(w * 0.23);
      ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(139, 92, 246, 0.88)";
      ctx.shadowBlur = w * 0.07;
      ctx.fillStyle = "rgba(216, 180, 254, 0.96)";
      ctx.fillText("?", 0, 2);
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1, w * 0.008);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.strokeText("?", 0, 2);
      ctx.restore();
      return;
    }

    const badgeSize = w * (rarity === "platina" ? 0.21 : 0.165);
    ctx.globalAlpha = locked ? 0.42 : rarity === "platina" ? 0.98 : 0.88;

    if (this.brandLogoReady && this.brandLogoImg) {
      if (locked) {
        ctx.filter = "grayscale(1) brightness(0.75) contrast(1.1)";
      } else if (rarity === "ouro") {
        ctx.filter = "sepia(0.85) saturate(2.3) hue-rotate(8deg) brightness(1.18)";
      } else if (rarity === "bronze") {
        ctx.filter = "sepia(0.95) saturate(1.75) hue-rotate(-14deg) brightness(1.06)";
      } else if (rarity === "platina") {
        ctx.filter = "brightness(1.28) drop-shadow(0 0 9px rgba(0, 217, 255, 0.78))";
      } else if (rarity === "secreto") {
        ctx.filter = "hue-rotate(55deg) saturate(1.9) brightness(1.18)";
      } else {
        ctx.filter = "saturate(0.32) brightness(1.25)";
      }
      ctx.drawImage(this.brandLogoImg, -badgeSize * 0.5, -badgeSize * 0.5, badgeSize, badgeSize);
      ctx.filter = "none";
    } else {
      const fontSize = Math.round(badgeSize * 0.85);
      ctx.font = `900 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = locked ? "#94a3b8" : "#ffffff";
      ctx.fillText("S", 0, 1);
    }

    ctx.restore();
  }
}

let sharedEngine = null;

export function getSharedTrophyEngine() {
  if (!sharedEngine) {
    sharedEngine = new SharedTrophyWebGLEngine();
  }
  return sharedEngine;
}

/**
 * Fallback SVG exclusivo por raridade (para navegadores sem WebGL ou teste H26).
 * Fiel às 5 silhuetas da coleção oficial Skalee + estados progressivos 35% / 65% / 85% / 100%.
 */
export function buildFallbackTrophySvg(
  rarity = "bronze",
  { locked = false, unlockState = null, secretHidden = false } = {}
) {
  const uid = `fb-${rarity}-${Math.random().toString(36).slice(2, 6)}`;
  const state = unlockState || (locked ? "locked" : "unlocked");
  const filterMap = {
    unlocked: "",
    near: 'style="filter:saturate(0.85) brightness(0.95)"',
    progress: 'style="filter:saturate(0.65) brightness(0.88)"',
    locked: 'style="filter:saturate(0.35) brightness(0.80)"'
  };
  const filterStyle = filterMap[state] || "";

  const monogramSvg = (x = 60, y = 53, s = 1) => `
    <g transform="translate(${x},${y}) scale(${s})">
      <path d="M0,-12 L9,-7 L5,-5 L0,-8 L-7,-4 L-7,2 L-2,5 L-6,5 L-10,3 L-10,-6 Z" fill="#e2e8f0"/>
      <path d="M9,-4 L-2,-4 L-6,-1 L2,3 L6,1 L0,-2 L6,-2 Z" fill="#0088ff"/>
      <path d="M3,3 L-1,6 L-10,6 L-7,3 Z" fill="#cbd5e1"/>
      <path d="M4,-2 L10,2 L10,7 L0,13 L-8,8 L-4,8 L0,10 L7,6 L7,1 Z" fill="#0066eb"/>
    </g>
  `;

  if (rarity === "ouro") {
    // Fallback SVG fiel ao novo Troféu Ouro 1.3A (preservado integralmente)
    return `
      <svg viewBox="0 0 120 126" class="sk-cq-trophy-fallback-svg" ${filterStyle} aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="22" y1="14" x2="98" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#fff0a6"/>
            <stop offset="32%" stop-color="#efb83d"/>
            <stop offset="68%" stop-color="#c98515"/>
            <stop offset="100%" stop-color="#6b4104"/>
          </linearGradient>
          <linearGradient id="${uid}-blue" x1="50" y1="42" x2="70" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#00c8ff"/>
            <stop offset="100%" stop-color="#006bff"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="116" rx="34" ry="5.5" fill="rgba(0,0,0,0.48)"/>
        <polygon points="28,110 38,114 82,114 92,110 88,97 32,97" fill="#0b0f18" stroke="#efb83d" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="36,97 44,91 76,91 84,97" fill="#141b2b" stroke="#ffd56a" stroke-width="1.3"/>
        <path d="M46,91 C51,87 54,82 55,75 L65,75 C66,82 69,87 74,91 Z" fill="url(#${uid})" stroke="#fff0a6" stroke-width="0.9"/>
        <ellipse cx="60" cy="79" rx="9" ry="3.2" fill="#ffd56a"/>
        <path d="M35,64 C22,60 15,49 12,35 C18,38 22,42 26,47 C20,38 17,29 18,21 C23,27 28,34 32,42 C29,34 29,28 31,24 L37,40 Z" fill="url(#${uid})" stroke="#fff0a6" stroke-width="1" stroke-linejoin="round"/>
        <path d="M85,64 C98,60 105,49 108,35 C102,38 98,42 94,47 C100,38 103,29 102,21 C97,27 92,34 88,42 C91,34 91,28 89,24 L83,40 Z" fill="url(#${uid})" stroke="#fff0a6" stroke-width="1" stroke-linejoin="round"/>
        <path d="M34,32 H86 L80,64 C77,73 69,77 60,77 C51,77 43,73 40,64 Z" fill="url(#${uid})" stroke="#fff0a6" stroke-width="1.4"/>
        <path d="M35,32 C41,25 49,22 60,21 C71,22 79,25 85,32 Z" fill="url(#${uid})" stroke="#fff0a6" stroke-width="1.2"/>
        <polygon points="60,6 68,14 60,22 52,14" fill="#ffd56a" stroke="#fff9db" stroke-width="1.1"/>
        <polygon points="60,8 65,14 60,19 55,14" fill="#f59e0b" opacity="0.65"/>
        <path d="M44,37 Q60,34 76,37 L74,56 Q69,66 60,71 Q51,66 46,56 Z" fill="#060910" stroke="#ffd56a" stroke-width="2.2" stroke-linejoin="round"/>
        ${monogramSvg(60, 53, 1.0)}
      </svg>
    `;
  }

  if (rarity === "bronze") {
    return `
      <svg viewBox="0 0 120 126" class="sk-cq-trophy-fallback-svg" ${filterStyle} aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="28" y1="22" x2="92" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#f3b487"/>
            <stop offset="45%" stop-color="#c27245"/>
            <stop offset="100%" stop-color="#693315"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="116" rx="34" ry="5.5" fill="rgba(0,0,0,0.48)"/>
        <polygon points="28,110 38,114 82,114 92,110 88,97 32,97" fill="#0b0f18" stroke="#d98756" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="36,97 44,91 76,91 84,97" fill="#141b2b" stroke="#e8a374" stroke-width="1.2"/>
        <path d="M47,91 C53,86 55,81 56,74 H64 C65,81 67,86 73,91 Z" fill="url(#${uid})"/>
        <path d="M35,34 C17,24 14,48 27,59 C34,64 36,68 33,72" stroke="#e8a374" stroke-width="4.2" fill="none" stroke-linecap="round"/>
        <path d="M85,34 C103,24 106,48 93,59 C86,64 84,68 87,72" stroke="#e8a374" stroke-width="4.2" fill="none" stroke-linecap="round"/>
        <path d="M35,30 H85 L81,62 C79,72 70,78 60,78 C50,78 41,72 39,62 Z" fill="url(#${uid})" stroke="#f3b487" stroke-width="1.4"/>
        <line x1="39" y1="60" x2="81" y2="60" stroke="#f3b487" stroke-width="1.3" opacity="0.8"/>
        ${monogramSvg(60, 46, 0.92)}
      </svg>
    `;
  }

  if (rarity === "prata") {
    return `
      <svg viewBox="0 0 120 126" class="sk-cq-trophy-fallback-svg" ${filterStyle} aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="26" y1="18" x2="94" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#ffffff"/>
            <stop offset="42%" stop-color="#cfdbe8"/>
            <stop offset="100%" stop-color="#5d6f86"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="116" rx="34" ry="5.5" fill="rgba(0,0,0,0.48)"/>
        <polygon points="28,110 38,114 82,114 92,110 88,97 32,97" fill="#0b0f18" stroke="#e2ecf7" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="36,97 44,91 76,91 84,97" fill="#141b2b" stroke="#f8fbff" stroke-width="1.2"/>
        <path d="M47,91 L55,74 H65 L73,91 Z" fill="url(#${uid})"/>
        <polygon points="36,68 20,24 33,38 38,60" fill="url(#${uid})" stroke="#ffffff" stroke-width="1"/>
        <polygon points="84,68 100,24 87,38 82,60" fill="url(#${uid})" stroke="#ffffff" stroke-width="1"/>
        <polygon points="36,56 27,36 37,42" fill="#0084ff"/>
        <polygon points="84,56 93,36 83,42" fill="#0084ff"/>
        <polygon points="35,28 85,28 77,68 60,78 43,68" fill="url(#${uid})" stroke="#ffffff" stroke-width="1.4"/>
        ${monogramSvg(60, 49, 1.02)}
      </svg>
    `;
  }

  if (rarity === "platina") {
    return `
      <svg viewBox="0 0 120 126" class="sk-cq-trophy-fallback-svg" ${filterStyle} aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="40" y1="8" x2="80" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#c4fbff"/>
            <stop offset="40%" stop-color="#22d3ee"/>
            <stop offset="85%" stop-color="#0284c7"/>
            <stop offset="100%" stop-color="#0f3d7a"/>
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="116" rx="36" ry="6" fill="rgba(0,217,255,0.22)"/>
        <polygon points="28,110 38,114 82,114 92,110 88,97 32,97" fill="#0b0f18" stroke="#f1f5f9" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="36,97 44,91 76,91 84,97" fill="#141b2b" stroke="#ffffff" stroke-width="1.3"/>
        <path d="M46,91 C32,74 22,48 28,18 C34,38 40,56 49,76 Z" fill="#e2ecf7" stroke="#ffffff" stroke-width="1.1"/>
        <path d="M74,91 C88,74 98,48 92,18 C86,38 80,56 71,76 Z" fill="#e2ecf7" stroke="#ffffff" stroke-width="1.1"/>
        <polygon points="60,8 78,28 73,74 60,86 47,74 42,28" fill="url(#${uid})" stroke="#d8fcff" stroke-width="1.4"/>
        <polygon points="60,18 70,34 65,68 60,76 55,68 50,34" fill="#9cf7ff" opacity="0.45"/>
        <ellipse cx="60" cy="60" rx="36" ry="11" transform="rotate(-17 60 60)" stroke="#f8fafc" stroke-width="2" fill="none"/>
        <ellipse cx="60" cy="60" rx="38" ry="12" transform="rotate(15 60 60)" stroke="#7dd3fc" stroke-width="1.6" fill="none" opacity="0.85"/>
        <polygon points="36,20 40,12 44,20 40,26" fill="#7ef0ff"/>
        <polygon points="78,24 81,17 84,24 81,29" fill="#7ef0ff"/>
        <polygon points="60,34 71,40 71,56 60,62 49,56 49,40" fill="#050b18" opacity="0.86"/>
        ${monogramSvg(60, 48, 0.94)}
      </svg>
    `;
  }

  // Secreto
  return `
    <svg viewBox="0 0 120 126" class="sk-cq-trophy-fallback-svg" ${filterStyle} aria-hidden="true">
      <defs>
        <linearGradient id="${uid}" x1="42" y1="12" x2="78" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#3b0764"/>
          <stop offset="50%" stop-color="#140924"/>
          <stop offset="100%" stop-color="#581c87"/>
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="116" rx="35" ry="6" fill="rgba(168,85,247,0.28)"/>
      <circle cx="60" cy="50" r="30" stroke="#c084fc" stroke-width="2.2" fill="none" opacity="0.9"/>
      <polygon points="60,10 76,34 73,64 60,86 47,64 44,34" fill="url(#${uid})" stroke="#c084fc" stroke-width="1.6"/>
      <text x="60" y="58" text-anchor="middle" font-size="27" font-weight="800" fill="#f3e8ff">?</text>
      <polygon points="28,110 38,114 82,114 92,110 88,94 32,94" fill="#0b0f18" stroke="#c084fc" stroke-width="1.8" stroke-linejoin="round"/>
      ${monogramSvg(60, 104, 0.56)}
    </svg>
  `;
}

/**
 * Renderiza miniatura/card 3D em um canvas 2D usando o único contexto WebGL compartilhado (Three.js PBR),
 * mantendo o motor SDF legado exclusivamente para comparação lado a lado (forceLegacy: true)
 * e alternando perfeitamente para o SVG exclusivo por raridade quando WebGL não estiver ativo.
 */
export function renderTrophySnapshot(canvas, trophy, options = {}) {
  const engine = getSharedTrophyEngine();
  const studio = getTrophyStudioEngine();
  const parent = canvas?.parentElement;
  if (!canvas || !parent) return false;

  const rarity = trophy?.rarity || "ouro";
  const unlockState = options.unlockState || resolveUnlockVisualState(trophy);
  const useThreePbr = !options.forceLegacy && studio.available;
  const webglReady = !engine.forceSvgFallback && (useThreePbr ? studio.available : engine.available);

  const existingFallback = parent.querySelector(".sk-cq-trophy-fallback-svg");
  if (!webglReady) {
    canvas.hidden = true;
    if (existingFallback) existingFallback.remove();
    parent.insertAdjacentHTML(
      "beforeend",
      buildFallbackTrophySvg(rarity, {
        locked: unlockState !== "unlocked",
        unlockState,
        secretHidden: rarity === "secreto" && !trophy?.revealed && !trophy?.unlocked
      })
    );
    return false;
  }

  if (existingFallback) existingFallback.remove();
  canvas.hidden = false;

  const mobileConstrained = isConstrainedMobileDevice();
  const quality = options.quality || studio.getQuality();
  const lightingPreset = options.lightingPreset || studio.getLightingPreset();
  const qualityDprCap = quality === "low" ? 1.05 : quality === "medium" ? 1.4 : mobileConstrained ? 1.5 : 2;
  const maxDpr = engine.isSoftwareGl || studio.isSoftwareGl ? 1.2 : qualityDprCap;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const sizeW = options.width || options.size || 136;
  const sizeH = options.height || options.size || 136;
  const pxW = Math.round(sizeW * dpr);
  const pxH = Math.round(sizeH * dpr);
  if (canvas.width !== pxW || canvas.height !== pxH) {
    canvas.width = pxW;
    canvas.height = pxH;
  }

  if (useThreePbr) {
    return studio.renderTrophyToCanvas(rarity, canvas, {
      locked: unlockState !== "unlocked",
      unlockState,
      yaw: options.yaw ?? 0.14,
      pitch: options.pitch ?? 0.06,
      zoom: options.zoom ?? 1.0,
      time: options.time ?? 1.2,
      particles: options.particles === false ? false : mobileConstrained ? 0.5 : true,
      quality,
      lightingPreset,
      showFloorGlow: options.showFloorGlow !== false
    });
  }

  return engine.renderToCanvas(canvas, {
    rarity,
    locked: unlockState !== "unlocked",
    secretHidden: rarity === "secreto" && !trophy?.revealed && !trophy?.unlocked,
    yaw: options.yaw ?? 0.28,
    pitch: options.pitch ?? 0.08,
    zoom: options.zoom ?? 1.0,
    time: options.time ?? 1.2,
    particles: options.particles === false ? false : mobileConstrained ? 0.5 : true
  });
}

/**
 * Controlador 3D Interativo (Modal de Inspeção, Celebração & Estúdio de Homologação)
 */
export class InteractiveTrophyStage {
  constructor(
    canvas,
    trophy,
    {
      animationsEnabled = true,
      autoRotate = true,
      particlesEnabled = true,
      quality = null,
      lightingPreset = null,
      unlockState = null,
      forceLegacy = false,
      size = 270,
      width = null,
      height = null,
      initialYaw = null,
      initialPitch = null,
      onZoomChange = null,
      onMetrics = null
    } = {}
  ) {
    this.canvas = canvas;
    this.trophy = trophy;
    this.animationsEnabled = animationsEnabled;
    this.autoRotate = autoRotate;
    this.particlesEnabled = particlesEnabled;
    this.quality = quality || getTrophyStudioEngine().getQuality();
    this.lightingPreset = lightingPreset || getTrophyStudioEngine().getLightingPreset();
    this.unlockState = unlockState || resolveUnlockVisualState(trophy);
    this.forceLegacy = Boolean(forceLegacy);
    this.size = size;
    this.width = width || size;
    this.height = height || size;
    this.onZoomChange = onZoomChange;
    this.onMetrics = onMetrics;

    const isPbr = !this.forceLegacy;
    this.defaultYaw = initialYaw ?? (isPbr ? 0.14 : 0.28);
    this.defaultPitch = initialPitch ?? (isPbr ? 0.06 : 0.08);
    this.defaultZoom = 1.0;

    this.yaw = this.defaultYaw;
    this.targetYaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.targetPitch = this.defaultPitch;
    this.zoom = this.defaultZoom;
    this.targetZoom = this.defaultZoom;

    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.activePointers = new Map();
    this.pinchStartDist = 0;
    this.pinchStartZoom = 1.0;

    this.rafId = 0;
    this.startTime = performance.now();
    this.destroyed = false;
    this.lastFrameTs = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.currentFps = 0;
    this.mobileConstrained = isConstrainedMobileDevice();

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onVisibilityChange = this.onVisibilityChange.bind(this);
    this.tick = this.tick.bind(this);

    this.bindEvents();
    this.renderFrame(performance.now());
    this.startLoop();
  }

  bindEvents() {
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  getPinchDistance() {
    const pts = [...this.activePointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  }

  onPointerDown(e) {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.canvas.setPointerCapture?.(e.pointerId);

    if (this.activePointers.size === 1) {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    } else if (this.activePointers.size === 2) {
      this.dragging = false;
      this.pinchStartDist = Math.max(12, this.getPinchDistance());
      this.pinchStartZoom = this.targetZoom;
    }
  }

  onPointerMove(e) {
    if (!this.activePointers.has(e.pointerId)) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size >= 2) {
      const dist = this.getPinchDistance();
      if (this.pinchStartDist > 0 && dist > 0) {
        const scale = dist / this.pinchStartDist;
        this.setZoom(this.pinchStartZoom * scale);
      }
      return;
    }

    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.targetYaw += dx * 0.012;
    this.targetPitch = Math.max(-0.42, Math.min(0.58, this.targetPitch + dy * 0.009));
    if (!this.animationsEnabled) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.renderFrame(performance.now());
    }
  }

  onPointerUp(e) {
    if (e && this.activePointers.has(e.pointerId)) {
      this.activePointers.delete(e.pointerId);
    }
    if (this.activePointers.size === 1) {
      const [remaining] = this.activePointers.values();
      this.dragging = true;
      this.lastX = remaining.x;
      this.lastY = remaining.y;
      this.pinchStartDist = 0;
    } else if (this.activePointers.size === 0) {
      this.dragging = false;
      this.pinchStartDist = 0;
    }
  }

  onWheel(e) {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    this.adjustZoom(delta);
  }

  onVisibilityChange() {
    if (this.destroyed) return;
    if (document.hidden) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    } else if (!this.rafId) {
      this.startLoop();
    }
  }

  adjustZoom(delta) {
    this.setZoom(this.targetZoom + delta);
  }

  setZoom(nextZoom) {
    this.targetZoom = Math.max(0.78, Math.min(1.52, Number(nextZoom) || 1.0));
    this.onZoomChange?.(this.targetZoom);
    if (!this.animationsEnabled) {
      this.zoom = this.targetZoom;
      this.renderFrame(performance.now());
    }
  }

  setViewPreset(preset) {
    // Normaliza o ângulo atual para a transição mais curta até o preset escolhido
    const baseTurn = Math.round(this.yaw / (Math.PI * 2)) * Math.PI * 2;
    if (preset === "front") {
      this.targetYaw = baseTurn + 0.0;
      this.targetPitch = 0.06;
    } else if (preset === "side") {
      this.targetYaw = baseTurn + Math.PI * 0.5;
      this.targetPitch = 0.06;
    } else if (preset === "back") {
      this.targetYaw = baseTurn + Math.PI;
      this.targetPitch = 0.06;
    } else if (preset === "top") {
      this.targetYaw = baseTurn + 0.36;
      this.targetPitch = 0.44;
    }
    if (!this.animationsEnabled) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.renderFrame(performance.now());
    }
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
  }

  setParticlesEnabled(enabled) {
    this.particlesEnabled = Boolean(enabled);
    if (!this.animationsEnabled) {
      this.renderFrame(performance.now());
    }
  }

  setQuality(quality) {
    this.quality = quality;
    getTrophyStudioEngine().setQuality(quality);
    if (!this.animationsEnabled) {
      this.renderFrame(performance.now());
    }
  }

  setLightingPreset(lightingPreset) {
    this.lightingPreset = lightingPreset;
    getTrophyStudioEngine().setLightingPreset(lightingPreset);
    if (!this.animationsEnabled) {
      this.renderFrame(performance.now());
    }
  }

  setUnlockState(unlockState) {
    this.unlockState = unlockState;
    if (!this.animationsEnabled) {
      this.renderFrame(performance.now());
    }
  }

  resetView() {
    this.targetYaw = this.defaultYaw;
    this.targetPitch = this.defaultPitch;
    this.targetZoom = this.defaultZoom;
    this.onZoomChange?.(this.targetZoom);
    if (!this.animationsEnabled) {
      this.yaw = this.defaultYaw;
      this.pitch = this.defaultPitch;
      this.zoom = this.defaultZoom;
      this.renderFrame(performance.now());
    }
  }

  setAnimationsEnabled(enabled) {
    this.animationsEnabled = enabled;
    if (enabled && !this.rafId && !this.destroyed) {
      this.startLoop();
    } else if (!enabled) {
      this.renderFrame(performance.now());
    }
  }

  renderFrame(now) {
    const t = this.animationsEnabled ? (now - this.startTime) * 0.001 : 0;
    renderTrophySnapshot(this.canvas, this.trophy, {
      size: this.size,
      width: this.width,
      height: this.height,
      yaw: this.yaw,
      pitch: this.pitch,
      zoom: this.zoom,
      time: t,
      particles: this.particlesEnabled && this.animationsEnabled ? (this.mobileConstrained ? 0.5 : true) : false,
      quality: this.quality,
      lightingPreset: this.lightingPreset,
      unlockState: this.unlockState,
      forceLegacy: this.forceLegacy
    });
  }

  startLoop() {
    if (this.destroyed || document.hidden) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!this.animationsEnabled || reduced || !getSharedTrophyEngine().isWebGLActive()) {
      this.renderFrame(performance.now());
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  }

  tick(now) {
    if (this.destroyed || document.hidden) {
      this.rafId = 0;
      return;
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!this.animationsEnabled || reduced || !getSharedTrophyEngine().isWebGLActive()) {
      this.rafId = 0;
      this.renderFrame(now);
      return;
    }

    // Economia de bateria em dispositivos móveis quando o usuário não está arrastando (~30 FPS ociosos, 60 FPS durante gesto)
    const interacting = this.dragging || this.activePointers.size > 0;
    const minInterval = this.mobileConstrained && !interacting ? 32 : 0;
    if (minInterval > 0 && now - this.lastFrameTs < minInterval) {
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    const dt = this.lastFrameTs > 0 ? Math.min(0.08, (now - this.lastFrameTs) * 0.001) : 0.016;
    this.lastFrameTs = now;

    if (!interacting && this.autoRotate) {
      this.targetYaw += dt * 0.34;
    }

    const damp = 1 - Math.exp(-10.5 * dt);
    this.yaw += (this.targetYaw - this.yaw) * damp;
    this.pitch += (this.targetPitch - this.pitch) * damp;
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-12 * dt));
    this.renderFrame(now);

    if (this.onMetrics) {
      this.fpsFrames += 1;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.75) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
        const studioDiag = getTrophyStudioEngine().getDiagnostics();
        this.onMetrics({
          fps: this.currentFps,
          renderMs: studioDiag.lastRenderMs,
          framing: studioDiag.framing
        });
      }
    }

    this.rafId = requestAnimationFrame(this.tick);
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.activePointers.clear();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
  }
}
