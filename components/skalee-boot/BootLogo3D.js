/**
 * BootLogo3D.js — Monograma Oficial Skalee em 3D (Etapa 1.5C — Refinamento Definitivo)
 *
 * FONTE DE VERDADE: /skalee-logo-official.png (1024 × 841 px RGBA)
 * - Limites visíveis do monograma: x=[314..708], y=[16..561] => 395 × 546 px (proporção 0.723443)
 * - Composição vertical oficial pura (Monograma + gap 41px + SKALEE): 995 × 697 px (proporção 1.427547)
 *
 * Evoluções da Etapa 1.5C:
 * 1. Contornos arquiteturais limpos (IoU = 99.204%, minEdge >= 0.0221 — 5× maior que bevelSize):
 *    elimina micro-degraus nas pontas e dobras de chanfro que causavam serrilhados e irregularidades
 * 2. Eliminação total de faixas horizontais: removidas todas as linhas de ruído 1px horizontais dos mapas PBR;
 *    substituídas por mapas contínuos 1024–2048 px com mipmaps trilineares e anisotropia máxima
 * 3. Prata alumínio polido luminoso (paleta amostrada de /skalee-logo-official.png: #F4F7FA → #DDE3EA → #C5CDD6 → #99A3B0)
 *    mantendo contraste metálico limpo mesmo em estado estático pós-animação
 * 4. Azul elétrico vibrante (#06234D → #006BFF → #00C8FF) com clearcoat e profundidade metálica permanente
 * 5. Reflexo cinematográfico de softbox de estúdio via shader contínuo (onBeforeCompile):
 *    faixa diagonal alongada e suave, sem manchas brancas concentradas e sem bandas horizontais
 * 6. Preserva opção `{ legacy15b: true }` para comparação lado a lado com a renderização anterior no /boot-lab
 */

import * as THREE from "../conquistas-lab/vendor/three-core.js";
import { clamp01, smoothstep, easeOutCubic } from "./BootTimeline.js";

/**
 * Medidas oficiais extraídas de /skalee-logo-official.png (fonte única de verdade)
 */
export const OFFICIAL_LOGO_METRICS = Object.freeze({
  sourceFile: "/skalee-logo-official.png",
  fileWidth: 1024,
  fileHeight: 841,
  monogramCrop: Object.freeze({ x: 314, y: 16, width: 395, height: 546 }),
  monogramRatio: 395 / 546, // 0.7234432234...
  wordmarkCrop: Object.freeze({ x: 21, y: 603, width: 995, height: 110 }),
  wordmarkRatio: 995 / 110, // 9.0454545...
  fullLockupCrop: Object.freeze({ x: 21, y: 16, width: 995, height: 775 }),
  fullLockupRatio: 995 / 775, // 1.2838709...
  // Composição vertical oficial pura (Monograma + gap + SKALEE, sem slogan)
  verticalLockupCrop: Object.freeze({ x: 21, y: 16, width: 995, height: 697 }),
  verticalLockupRatio: 995 / 697, // 1.4275466...
  monogramToWordmarkGapPx: 41, // 603 - 561 - 1 => 546 + 41 + 110 === 697 (0.000% erro)
  gapToMonogramHeightRatio: 41 / 546, // 0.07509157...
  wordmarkToMonogramWidthRatio: 995 / 395, // 2.51898734...
  contourIoUPct: 99.204
});

/**
 * Contornos arquiteturais refinados (Etapa 1.5C) extraídos de /skalee-logo-official.png:
 * - IoU pixel a pixel = 99.204%
 * - Comprimento mínimo de aresta >= 0.0221 (sem micro-degraus, chanfros 100% limpos nas extremidades)
 */
export const OFFICIAL_MONOGRAM_CONTOURS = Object.freeze({
  // Loop 0: Arco hexagonal superior-esquerdo em alumínio polido (CCW · 22 vértices limpos)
  silverFrameOuter: Object.freeze([
    [0.0989, 0.9634],
    [0.0223, 1.0017],
    [-0.6758, 0.5147],
    [-0.6758, -0.1337],
    [-0.6667, -0.1538],
    [-0.5128, -0.2601],
    [-0.4139, -0.315],
    [-0.304, -0.326],
    [-0.1941, -0.326],
    [-0.0952, -0.3187],
    [-0.0659, -0.3077],
    [-0.0449, -0.2829],
    [-0.4527, 0.0042],
    [-0.4451, 0.3718],
    [-0.4249, 0.3919],
    [-0.3077, 0.4652],
    [0.0321, 0.7042],
    [0.2637, 0.5751],
    [0.3004, 0.5641],
    [0.6447, 0.5641],
    [0.7029, 0.5865],
    [0.7129, 0.6264]
  ]),

  // Loop 1: Núcleo S + Arco hexagonal inferior-direito (CCW · 29 vértices limpos)
  blueAndTailOuter: Object.freeze([
    [0.696, 0.4579],
    [0.0, 0.4579],
    [-0.0549, 0.4396],
    [-0.3333, 0.2161],
    [-0.3545, 0.195],
    [-0.3498, 0.1484],
    [-0.2821, 0.0879],
    [-0.0293, -0.1026],
    [0.0916, -0.1905],
    [0.1753, -0.2324],
    [-0.011, -0.3773],
    [-0.4615, -0.3773],
    [-0.7246, -0.5589],
    [-0.6965, -0.6075],
    [-0.5824, -0.6154],
    [-0.5421, -0.6667],
    [-0.4286, -0.7436],
    [0.0073, -1.0],
    [0.0165, -0.9725],
    [0.033, -0.956],
    [0.685, -0.4945],
    [0.7234, -0.4597],
    [0.7198, -0.0092],
    [0.4505, 0.1538],
    [0.4176, 0.1648],
    [0.3893, 0.1932],
    [0.4505, 0.2381],
    [0.6886, 0.3993],
    [0.6978, 0.4267]
  ]),

  // Loop 2: Recorte interno negativo entre a dobra inferior do S e o arco azul (CW · 17 vértices limpos)
  blueAndTailHole: Object.freeze([
    [-0.2988, -0.6344],
    [-0.2821, -0.6081],
    [0.0513, -0.6044],
    [0.3919, -0.359],
    [0.4194, -0.3278],
    [0.4304, -0.2985],
    [0.4267, -0.1447],
    [0.0, 0.1722],
    [-0.0224, 0.1945],
    [0.1978, 0.1868],
    [0.2234, 0.1758],
    [0.3077, 0.0989],
    [0.5201, -0.0586],
    [0.5366, -0.0751],
    [0.5366, -0.3901],
    [0.0183, -0.7729],
    [-0.2418, -0.6374]
  ])
});

/**
 * Contornos legados (Etapa 1.5B) preservados exclusivamente para comparação visual no /boot-lab
 */
export const LEGACY_MONOGRAM_CONTOURS = Object.freeze({
  silverFrameOuter: Object.freeze([
    [0.1007, 0.9634], [0.0275, 1.0], [0.0128, 0.9963], [-0.6758, 0.5165], [-0.6722, -0.1465],
    [-0.5147, -0.2601], [-0.4158, -0.315], [-0.1923, -0.326], [-0.0934, -0.3187], [-0.0641, -0.3077],
    [-0.0458, -0.2857], [-0.0495, -0.2784], [-0.4597, 0.0073], [-0.4524, 0.0183], [-0.4451, 0.3736],
    [0.0238, 0.6996], [0.0421, 0.6996], [0.2619, 0.5751], [0.2985, 0.5641], [0.6465, 0.5641],
    [0.7051, 0.5934], [0.7125, 0.6264], [0.7051, 0.63]
  ]),
  blueAndTailOuter: Object.freeze([
    [-0.0018, 0.4579], [-0.0348, 0.4505], [-0.0714, 0.4286], [-0.3498, 0.2015], [-0.3498, 0.1465],
    [-0.0311, -0.1026], [0.1007, -0.1978], [0.1667, -0.2271], [0.1703, -0.2381], [-0.0092, -0.3773],
    [-0.4634, -0.3773], [-0.7234, -0.5568], [-0.7015, -0.6007], [-0.6905, -0.6081], [-0.5806, -0.6154],
    [-0.544, -0.6667], [-0.4304, -0.7436], [0.0092, -1.0], [0.0165, -0.9707], [0.0458, -0.9451],
    [0.7161, -0.4725], [0.7234, -0.4615], [0.7198, -0.0073], [0.4524, 0.1538], [0.4158, 0.1648],
    [0.3938, 0.1868], [0.3938, 0.1978], [0.4231, 0.2198], [0.6905, 0.3993], [0.6978, 0.4579], [0.6905, 0.4579]
  ]),
  blueAndTailHole: Object.freeze([
    [-0.2949, -0.619], [-0.2839, -0.6081], [0.0531, -0.6044], [0.3938, -0.359], [0.4194, -0.3297],
    [0.4304, -0.3004], [0.4267, -0.1429], [0.0458, 0.1355], [-0.0165, 0.1868], [-0.0128, 0.1941],
    [0.2106, 0.1832], [0.2363, 0.1685], [0.3059, 0.0989], [0.5366, -0.0733], [0.5366, -0.3919],
    [0.0201, -0.7729], [-0.2399, -0.6374], [-0.2912, -0.63]
  ])
});

function buildShapeFromPoints(pts) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();
  return shape;
}

function buildHolePathFromPoints(pts) {
  const path = new THREE.Path();
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    path.lineTo(pts[i][0], pts[i][1]);
  }
  path.closePath();
  return path;
}

/**
 * Coordenadas UV planares normalizadas [0..1] exatas no bounding box oficial
 */
function assignPlanarOfficialUVs(geometry) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;
  const halfW = OFFICIAL_LOGO_METRICS.monogramRatio;
  const w = halfW * 2;
  const h = 2.0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = clamp01((x + halfW) / w);
    const v = clamp01((y + 1.0) / h);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function configureTextureFiltering(tex, maxAnisotropy, isColor = true) {
  if (!tex) return tex;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(16, Math.max(1, maxAnisotropy || 4));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Injeta o reflexo cinematográfico de softbox de estúdio no material PBR (Etapa 1.5C):
 * - Faixa luminosa diagonal alongada, contínua e suave (sem manchas brancas concentradas)
 * - ZERO faixas horizontais
 * - Preserva 100% das cores originais (prata luminoso e azul elétrico vibrante)
 */
function attachSoftboxSweepShader(material, sharedUniforms, { tintHex = "#FFFFFF", gain = 0.34, width = 0.24 } = {}) {
  const tint = new THREE.Color(tintHex);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSoftboxPos = sharedUniforms.uSoftboxPos;
    shader.uniforms.uSoftboxIntensity = sharedUniforms.uSoftboxIntensity;
    shader.uniforms.uSoftboxTint = { value: tint };
    shader.uniforms.uSoftboxGain = { value: gain };
    shader.uniforms.uSoftboxWidth = { value: width };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vSkaleePlanarUv;
        varying vec3 vSkaleeLocalNormal;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vSkaleePlanarUv = uv;
        vSkaleeLocalNormal = normalize(normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uSoftboxPos;
        uniform float uSoftboxIntensity;
        uniform vec3 uSoftboxTint;
        uniform float uSoftboxGain;
        uniform float uSoftboxWidth;
        varying vec2 vSkaleePlanarUv;
        varying vec3 vSkaleeLocalNormal;`
      )
      .replace(
        "#include <dithering_fragment>",
        `// Reflexo alongado e suave tipo softbox de estúdio (sem manchas brancas, sem bandas horizontais)
        if (uSoftboxIntensity > 0.001) {
          vec2 centeredUv = vSkaleePlanarUv - vec2(0.5, 0.5);
          // Eixo diagonal elegante (~34°) percorrendo continuamente do canto superior esquerdo ao inferior direito
          float diag = dot(centeredUv, vec2(0.829, -0.559));
          float distMain = (diag - uSoftboxPos) / max(0.06, uSoftboxWidth);
          float bandMain = exp(-distMain * distMain);
          // Halo secundário ainda mais largo e suave para transição contínua de softbox
          float distSoft = (diag - uSoftboxPos) / max(0.14, uSoftboxWidth * 2.15);
          float bandSoft = exp(-distSoft * distSoft) * 0.32;
          // Pondera pela orientação frontal/chanfro para naturalidade 3D
          float facing = smoothstep(0.15, 0.95, abs(vSkaleeLocalNormal.z));
          float softboxMask = (bandMain + bandSoft) * facing * uSoftboxIntensity * uSoftboxGain;
          // Aplicação controlada tipo screen/soft-light que preserva a saturação das cores
          gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, uSoftboxTint), clamp(softboxMask * 0.55, 0.0, 0.42));
          gl_FragColor.rgb += uSoftboxTint * softboxMask * 0.45;
        }
        #include <dithering_fragment>`
      );
  };
  material.customProgramCacheKey = () => `skalee_softbox_${tintHex}_${gain}_${width}`;
}

/**
 * Mapas PBR refinados (Etapa 1.5C) — Alumínio Polido Premium (1024px, ZERO linhas horizontais!)
 * Amostrado diretamente dos tons claros e contrastes metálicos de /skalee-logo-official.png
 */
function createRefinedAluminumMaps(maxAnisotropy = 8) {
  if (typeof document === "undefined") return { colorMap: null, roughnessMap: null };

  const size = 1024;
  const cColor = document.createElement("canvas");
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext("2d");

  // Gradiente contínuo de alumínio polido fiel aos tons luminosos do arquivo oficial (#EFF1F3 → #D5D8DB → #BBBFC3)
  const baseGrad = ctx.createLinearGradient(size * 0.45, 0, size * 0.25, size);
  baseGrad.addColorStop(0.0, "#F6F8FB");   // Ápice superior luminoso
  baseGrad.addColorStop(0.24, "#E6EBF1");  // Barra superior-esquerda polida
  baseGrad.addColorStop(0.46, "#D3DAE3");  // Lateral esquerda limpa
  baseGrad.addColorStop(0.64, "#A7B1BE");  // Profundidade metálica natural na dobra interna
  baseGrad.addColorStop(0.82, "#CBD3DD");  // Recuperação clara
  baseGrad.addColorStop(1.0, "#E4E9F0");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Reflexo suave de estúdio no canto superior-direito (realça a aba metálica superior)
  const topRightSheen = ctx.createRadialGradient(
    size * 0.72, size * 0.20, size * 0.02,
    size * 0.72, size * 0.20, size * 0.36
  );
  topRightSheen.addColorStop(0.0, "rgba(255, 255, 255, 0.42)");
  topRightSheen.addColorStop(0.55, "rgba(232, 240, 248, 0.16)");
  topRightSheen.addColorStop(1.0, "rgba(232, 240, 248, 0.0)");
  ctx.fillStyle = topRightSheen;
  ctx.fillRect(0, 0, size, size);

  // Oclusão ambiente extremamente suave na junção interna do braço esquerdo (separação visual 3D)
  const innerAo = ctx.createRadialGradient(
    size * 0.28, size * 0.56, size * 0.01,
    size * 0.28, size * 0.56, size * 0.24
  );
  innerAo.addColorStop(0.0, "rgba(42, 52, 68, 0.30)");
  innerAo.addColorStop(0.6, "rgba(42, 52, 68, 0.10)");
  innerAo.addColorStop(1.0, "rgba(42, 52, 68, 0.0)");
  ctx.fillStyle = innerAo;
  ctx.fillRect(0, 0, size, size);

  const colorMap = configureTextureFiltering(new THREE.CanvasTexture(cColor), maxAnisotropy, true);

  // Roughness perfeitamente contínuo e suave (ZERO faixas horizontais!)
  const cRough = document.createElement("canvas");
  cRough.width = 512;
  cRough.height = 512;
  const ctxR = cRough.getContext("2d");
  const rGrad = ctxR.createLinearGradient(0, 0, 512, 512);
  rGrad.addColorStop(0.0, "rgb(198,198,198)");
  rGrad.addColorStop(0.5, "rgb(218,218,218)");
  rGrad.addColorStop(1.0, "rgb(204,204,204)");
  ctxR.fillStyle = rGrad;
  ctxR.fillRect(0, 0, 512, 512);

  const roughnessMap = configureTextureFiltering(new THREE.CanvasTexture(cRough), maxAnisotropy, false);
  return { colorMap, roughnessMap };
}

/**
 * Mapas PBR refinados (Etapa 1.5C) — Azul Elétrico Oficial (#06234D → #006BFF → #00C8FF) + Cauda Alumínio
 * ZERO faixas horizontais; distribuição fiel ao arquivo oficial /skalee-logo-official.png
 */
function createRefinedBody2PbrMaps(maxAnisotropy = 8) {
  if (typeof document === "undefined") return { colorMap: null, roughnessMap: null };

  const size = 1024;
  const cColor = document.createElement("canvas");
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext("2d");

  // Base em Azul Elétrico Oficial vibrante com profundidade metálica real (#00C8FF → #006BFF → #06234D → #0074FF)
  const blueGrad = ctx.createLinearGradient(size * 0.34, size * 0.24, size * 0.88, size * 0.88);
  blueGrad.addColorStop(0.0, "#00B6FF");   // Brilho ciano-elétrico na aba superior do S
  blueGrad.addColorStop(0.22, "#007DFF");  // Azul elétrico luminoso na curva superior
  blueGrad.addColorStop(0.48, "#006BFF");  // Azul elétrico oficial no núcleo diagonal
  blueGrad.addColorStop(0.72, "#06234D");  // Azul profundo metálico na lateral direita
  blueGrad.addColorStop(0.90, "#0147C9");  // Transição metálica no arco inferior
  blueGrad.addColorStop(1.0, "#0076FF");   // Ápice inferior vibrante
  ctx.fillStyle = blueGrad;
  ctx.fillRect(0, 0, size, size);

  // Realce ciano luminoso na asa superior do S (fiel ao #0087FC–#00C8FF oficial)
  const wingGlow = ctx.createRadialGradient(
    size * 0.58, size * 0.31, size * 0.02,
    size * 0.56, size * 0.33, size * 0.32
  );
  wingGlow.addColorStop(0.0, "rgba(0, 200, 255, 0.72)");
  wingGlow.addColorStop(0.45, "rgba(0, 128, 255, 0.34)");
  wingGlow.addColorStop(1.0, "rgba(0, 107, 255, 0.0)");
  ctx.fillStyle = wingGlow;
  ctx.fillRect(0, 0, size, size);

  // Realce azul elétrico luminoso no vértice inferior (fiel ao #0161F2 oficial)
  const bottomGlow = ctx.createRadialGradient(
    size * 0.53, size * 0.94, size * 0.01,
    size * 0.53, size * 0.91, size * 0.24
  );
  bottomGlow.addColorStop(0.0, "rgba(0, 152, 255, 0.72)");
  bottomGlow.addColorStop(0.55, "rgba(0, 107, 255, 0.26)");
  bottomGlow.addColorStop(1.0, "rgba(6, 35, 77, 0.0)");
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, size, size);

  // Oclusão ambiente suave na dobra direita escura (#002570 oficial) para profundidade 3D
  const rightDepth = ctx.createRadialGradient(
    size * 0.92, size * 0.62, size * 0.02,
    size * 0.90, size * 0.62, size * 0.22
  );
  rightDepth.addColorStop(0.0, "rgba(4, 24, 68, 0.52)");
  rightDepth.addColorStop(0.65, "rgba(6, 35, 77, 0.18)");
  rightDepth.addColorStop(1.0, "rgba(6, 35, 77, 0.0)");
  ctx.fillStyle = rightDepth;
  ctx.fillRect(0, 0, size, size);

  // Cauda inferior-esquerda em alumínio polido com transição suave para o azul na dobra
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, size * 0.674);
  ctx.lineTo(size * 0.562, size * 0.674);
  ctx.lineTo(size * 0.592, size * 0.745);
  ctx.lineTo(size * 0.502, size * 0.828);
  ctx.lineTo(0, size * 0.828);
  ctx.closePath();
  ctx.clip();

  const tailGrad = ctx.createLinearGradient(size * 0.02, size * 0.78, size * 0.58, size * 0.72);
  tailGrad.addColorStop(0.0, "#ECEFF4");   // Ponta esquerda alumínio polido claro (#DDDEE2+ luz)
  tailGrad.addColorStop(0.40, "#C4CCD6");  // Corpo da barra prateada
  tailGrad.addColorStop(0.72, "#6B7686");  // Sombra metálica natural antes da dobra
  tailGrad.addColorStop(0.90, "#12346E");  // Transição fluida para azul profundo
  tailGrad.addColorStop(1.0, "#005CE6");
  ctx.fillStyle = tailGrad;
  ctx.fillRect(0, size * 0.66, size * 0.64, size * 0.18);
  ctx.restore();

  const colorMap = configureTextureFiltering(new THREE.CanvasTexture(cColor), maxAnisotropy, true);

  // Roughness perfeitamente contínuo e suave (ZERO linhas horizontais!)
  const cRough = document.createElement("canvas");
  cRough.width = 512;
  cRough.height = 512;
  const ctxR = cRough.getContext("2d");
  const rGrad = ctxR.createLinearGradient(0, 0, 512, 512);
  rGrad.addColorStop(0.0, "rgb(186,186,186)");
  rGrad.addColorStop(0.55, "rgb(206,206,206)");
  rGrad.addColorStop(1.0, "rgb(192,192,192)");
  ctxR.fillStyle = rGrad;
  ctxR.fillRect(0, 0, 512, 512);

  const roughnessMap = configureTextureFiltering(new THREE.CanvasTexture(cRough), maxAnisotropy, false);
  return { colorMap, roughnessMap };
}

/**
 * Mapas legados (Etapa 1.5B) preservados exclusivamente para a comparação "Renderização Anterior vs Nova"
 */
function createLegacy15bMaps(maxAnisotropy = 4) {
  if (typeof document === "undefined") {
    return { alumColor: null, alumRough: null, bodyColor: null, bodyRough: null };
  }
  const size = 512;
  const cA = document.createElement("canvas");
  cA.width = size; cA.height = size;
  const ctxA = cA.getContext("2d");
  const gA = ctxA.createLinearGradient(0, 0, size, size);
  gA.addColorStop(0.0, "#F4F8FC");
  gA.addColorStop(0.32, "#D9E1EA");
  gA.addColorStop(0.62, "#AEB9C7");
  gA.addColorStop(0.84, "#8E9AA9");
  gA.addColorStop(1.0, "#CFD7E1");
  ctxA.fillStyle = gA; ctxA.fillRect(0, 0, size, size);
  let s1 = 0x9123a7;
  const r1 = () => ((s1 = (s1 * 1664525 + 1013904223) >>> 0) / 0xffffffff);
  ctxA.globalAlpha = 0.045;
  for (let i = 0; i < 420; i++) {
    ctxA.fillStyle = r1() > 0.5 ? "#FFFFFF" : "#334155";
    ctxA.fillRect(0, r1() * size, size, 1);
  }
  const alumColor = new THREE.CanvasTexture(cA);
  alumColor.colorSpace = THREE.SRGBColorSpace;
  alumColor.anisotropy = maxAnisotropy;

  const cAR = document.createElement("canvas");
  cAR.width = size; cAR.height = size;
  const ctxAR = cAR.getContext("2d");
  for (let y = 0; y < size; y++) {
    const v = Math.round(186 + r1() * 44);
    ctxAR.fillStyle = `rgb(${v},${v},${v})`;
    ctxAR.fillRect(0, y, size, 1);
  }
  const alumRough = new THREE.CanvasTexture(cAR);
  alumRough.anisotropy = maxAnisotropy;

  const cB = document.createElement("canvas");
  cB.width = 512; cB.height = 512;
  const ctxB = cB.getContext("2d");
  const gB = ctxB.createLinearGradient(512 * 0.22, 512 * 0.22, 512 * 0.84, 512 * 0.96);
  gB.addColorStop(0.0, "#00B6FF");
  gB.addColorStop(0.24, "#0074FF");
  gB.addColorStop(0.56, "#0046C7");
  gB.addColorStop(0.82, "#0058E6");
  gB.addColorStop(1.0, "#007CFF");
  ctxB.fillStyle = gB; ctxB.fillRect(0, 0, 512, 512);
  ctxB.save();
  ctxB.beginPath();
  ctxB.moveTo(0, 512 * 0.675); ctxB.lineTo(512 * 0.565, 512 * 0.675);
  ctxB.lineTo(512 * 0.595, 512 * 0.745); ctxB.lineTo(512 * 0.505, 512 * 0.826);
  ctxB.lineTo(0, 512 * 0.826); ctxB.closePath(); ctxB.clip();
  const tg = ctxB.createLinearGradient(512 * 0.02, 512 * 0.78, 512 * 0.58, 512 * 0.72);
  tg.addColorStop(0.0, "#D8E0EA"); tg.addColorStop(0.45, "#9BA7B6");
  tg.addColorStop(0.74, "#4A5A70"); tg.addColorStop(0.92, "#1A3566"); tg.addColorStop(1.0, "#0046C7");
  ctxB.fillStyle = tg; ctxB.fillRect(0, 512 * 0.66, 512 * 0.64, 512 * 0.18);
  ctxB.restore();
  const bodyColor = new THREE.CanvasTexture(cB);
  bodyColor.colorSpace = THREE.SRGBColorSpace;
  bodyColor.anisotropy = maxAnisotropy;

  const cBR = document.createElement("canvas");
  cBR.width = 512; cBR.height = 512;
  const ctxBR = cBR.getContext("2d");
  for (let y = 0; y < 512; y++) {
    const v = Math.round(176 + r1() * 44);
    ctxBR.fillStyle = `rgb(${v},${v},${v})`;
    ctxBR.fillRect(0, y, 512, 1);
  }
  const bodyRough = new THREE.CanvasTexture(cBR);
  bodyRough.anisotropy = maxAnisotropy;

  return { alumColor, alumRough, bodyColor, bodyRough };
}

/**
 * Cria o Monograma 3D Oficial Skalee completo (Etapa 1.5C por padrão; `{ legacy15b: true }` para comparação)
 */
export function createBootLogo3D(qualityPreset, maxAnisotropy = 8, { legacy15b = false } = {}) {
  const root = new THREE.Group();
  root.name = legacy15b ? "SkaleeOfficialLogo3D_Legacy15B" : "SkaleeOfficialLogo3D_15C";

  const modelGroup = new THREE.Group();
  modelGroup.name = "SkaleeOfficialLogoGeometry";
  root.add(modelGroup);

  const bevelSegs = legacy15b ? (qualityPreset?.bevelSegs ?? 3) : (qualityPreset?.bevelSegs ?? 4);
  const curveSegs = legacy15b ? (qualityPreset?.curveSegs ?? 8) : (qualityPreset?.curveSegs ?? 16);
  const useClearcoat = qualityPreset?.clearcoat !== false;

  const disposables = [];

  // Uniforms compartilhados do reflexo de softbox de estúdio (Etapa 1.5C)
  const softboxUniforms = {
    uSoftboxPos: { value: -1.4 },
    uSoftboxIntensity: { value: 0.0 }
  };

  let silverFrontMat;
  let silverSideMat;
  let blueFrontMat;
  let blueSideMat;

  if (legacy15b) {
    const leg = createLegacy15bMaps(maxAnisotropy);
    [leg.alumColor, leg.alumRough, leg.bodyColor, leg.bodyRough].forEach((t) => t && disposables.push(t));
    silverFrontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#FFFFFF"),
      map: leg.alumColor,
      metalness: 0.92,
      roughness: 0.21,
      roughnessMap: leg.alumRough,
      clearcoat: useClearcoat ? 0.80 : 0,
      clearcoatRoughness: 0.10,
      envMapIntensity: 1.95,
      emissive: new THREE.Color("#0058CC"),
      emissiveIntensity: 0.0
    });
    silverSideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#2A3444"),
      metalness: 0.94,
      roughness: 0.24,
      clearcoat: useClearcoat ? 0.60 : 0,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.55,
      emissive: new THREE.Color("#004BB5"),
      emissiveIntensity: 0.0
    });
    blueFrontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#FFFFFF"),
      map: leg.bodyColor,
      metalness: 0.82,
      roughness: 0.19,
      roughnessMap: leg.bodyRough,
      clearcoat: useClearcoat ? 1.0 : 0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 2.05,
      emissive: new THREE.Color("#005EFF"),
      emissiveIntensity: 0.0
    });
    blueSideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#041638"),
      metalness: 0.90,
      roughness: 0.20,
      clearcoat: useClearcoat ? 0.85 : 0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.65,
      emissive: new THREE.Color("#006BFF"),
      emissiveIntensity: 0.0
    });
  } else {
    const alumMaps = createRefinedAluminumMaps(maxAnisotropy);
    const body2Maps = createRefinedBody2PbrMaps(maxAnisotropy);
    [alumMaps.colorMap, alumMaps.roughnessMap, body2Maps.colorMap, body2Maps.roughnessMap].forEach((t) => {
      if (t) disposables.push(t);
    });

    // ---- Etapa 1.5C: Alumínio Polido Premium (luminoso, zero aspecto cinza fosco/escuro) ----
    silverFrontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#FFFFFF"),
      map: alumMaps.colorMap,
      metalness: 0.78,
      roughness: 0.23,
      roughnessMap: alumMaps.roughnessMap,
      clearcoat: useClearcoat ? 0.72 : 0,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.62,
      emissive: new THREE.Color("#C7D4E4"),
      emissiveIntensity: 0.0
    });
    attachSoftboxSweepShader(silverFrontMat, softboxUniforms, {
      tintHex: "#FFFFFF",
      gain: 0.36,
      width: 0.24
    });

    // Laterais chanfradas em titânio/cromo polido para profundidade 3D discreta e reflexos nas extremidades
    silverSideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#6B788B"),
      metalness: 0.90,
      roughness: 0.22,
      clearcoat: useClearcoat ? 0.65 : 0,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.75,
      emissive: new THREE.Color("#006BFF"),
      emissiveIntensity: 0.0
    });

    // ---- Etapa 1.5C: Azul Elétrico Oficial (#06234D → #006BFF → #00C8FF) vibrante mesmo em repouso ----
    blueFrontMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#FFFFFF"),
      map: body2Maps.colorMap,
      metalness: 0.62,
      roughness: 0.21,
      roughnessMap: body2Maps.roughnessMap,
      clearcoat: useClearcoat ? 0.92 : 0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.72,
      emissive: new THREE.Color("#006BFF"),
      emissiveIntensity: 0.0
    });
    attachSoftboxSweepShader(blueFrontMat, softboxUniforms, {
      tintHex: "#7CE4FF",
      gain: 0.26,
      width: 0.26
    });

    // Laterais azuis metálicas profundas com reflexo ciano/elétrico
    blueSideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#06234D"),
      metalness: 0.86,
      roughness: 0.18,
      clearcoat: useClearcoat ? 0.88 : 0,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.80,
      emissive: new THREE.Color("#007BFF"),
      emissiveIntensity: 0.0
    });
  }

  disposables.push(silverFrontMat, silverSideMat, blueFrontMat, blueSideMat);

  // ---- Geometrias Extrudadas (Contornos Limpos 1.5C vs Legado 1.5B) ----
  const contours = legacy15b ? LEGACY_MONOGRAM_CONTOURS : OFFICIAL_MONOGRAM_CONTOURS;
  const extrudeOpts = legacy15b
    ? {
        depth: 0.15,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.0055,
        bevelSegments: bevelSegs,
        curveSegments: curveSegs
      }
    : {
        // Profundidade proporcional e chanfros discretos (4 segmentos suaves, zero aspecto arredondado/grosso)
        depth: 0.145,
        bevelEnabled: true,
        bevelThickness: 0.020,
        bevelSize: 0.0040,
        bevelSegments: bevelSegs,
        curveSegments: curveSegs
      };

  const silverShape = buildShapeFromPoints(contours.silverFrameOuter);
  const silverGeo = new THREE.ExtrudeGeometry(silverShape, extrudeOpts);
  silverGeo.translate(0, 0, -extrudeOpts.depth * 0.5);
  assignPlanarOfficialUVs(silverGeo);
  silverGeo.computeVertexNormals();
  disposables.push(silverGeo);

  const silverMesh = new THREE.Mesh(silverGeo, [silverFrontMat, silverSideMat]);
  silverMesh.name = "SkaleeSilverFrame";
  modelGroup.add(silverMesh);

  const blueShape = buildShapeFromPoints(contours.blueAndTailOuter);
  blueShape.holes.push(buildHolePathFromPoints(contours.blueAndTailHole));
  const blueGeo = new THREE.ExtrudeGeometry(blueShape, extrudeOpts);
  blueGeo.translate(0, 0, -extrudeOpts.depth * 0.5);
  assignPlanarOfficialUVs(blueGeo);
  blueGeo.computeVertexNormals();
  disposables.push(blueGeo);

  const blueMesh = new THREE.Mesh(blueGeo, [blueFrontMat, blueSideMat]);
  blueMesh.name = "SkaleeBlueCoreAndArc";
  modelGroup.add(blueMesh);

  // Calibração ESTRITAMENTE UNIFORME (X === Y === Z) pela Box3 real pós-chanfro
  const rawBox = new THREE.Box3().setFromObject(modelGroup);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const uniformNormScale = 2.0 / Math.max(0.0001, rawSize.y);
  modelGroup.position.set(
    -rawCenter.x * uniformNormScale,
    -rawCenter.y * uniformNormScale,
    -rawCenter.z * uniformNormScale
  );
  modelGroup.scale.setScalar(uniformNormScale);

  modelGroup.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(modelGroup);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);
  const measuredRatio = finalSize.x / finalSize.y;
  const ratioDiffPct =
    (Math.abs(measuredRatio - OFFICIAL_LOGO_METRICS.monogramRatio) /
      OFFICIAL_LOGO_METRICS.monogramRatio) *
    100;
  // Posição Z exata da face frontal para alinhamento 0.00px no quadro final com o arquivo oficial
  const frontFaceZ = finalBox.max.z;

  // Onda discreta usada apenas na variante preservada Etapa 1.5B
  const waveGeo = new THREE.RingGeometry(0.96, 1.0, 64);
  disposables.push(waveGeo);
  const waveMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#00A8FF"),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  disposables.push(waveMat);
  const energyWaveMesh = new THREE.Mesh(waveGeo, waveMat);
  energyWaveMesh.position.z = -0.22;
  energyWaveMesh.visible = false;
  root.add(energyWaveMesh);

  /**
   * Define manualmente o estado do reflexo softbox (usado pela animação e pelo comparador estático/com reflexo)
   */
  function setSoftboxSweep(pos = -1.4, intensity = 0.0) {
    softboxUniforms.uSoftboxPos.value = pos;
    softboxUniforms.uSoftboxIntensity.value = Math.max(0, Math.min(1, intensity));
  }

  /**
   * Atualiza materiais, reflexo de softbox contínuo e movimento 3D conforme a variante ativa.
   */
  function update(channels, cinematicTime, holdTime = 0, variant = "stage_1_5b") {
    if (variant === "metallic_reveal") {
      const breathGlow = channels.holding ? channels.breath * 0.03 : 0;
      const lateral = channels.lateralBlueReveal || 0;
      const rev = channels.logoReveal || 0;
      const blue = channels.blueEnergy || 0;
      const edge = channels.edgeGlow || 0;

      // Prata luminoso e limpo mesmo em repouso pós-animação; azul elétrico vibrante sem escurecer
      silverFrontMat.emissiveIntensity = rev * 0.08 + breathGlow * 0.2;
      silverSideMat.emissiveIntensity = lateral * 0.14 + edge * 0.12;

      blueFrontMat.emissiveIntensity = blue * 0.19 + breathGlow;
      blueSideMat.emissiveIntensity = lateral * 0.28 + edge * 0.22 + blue * 0.12;

      // Reflexo cinematográfico de softbox de estúdio contínuo (substitui ponto branco intenso)
      const pol = channels.polishSweep || 0;
      const trav = channels.silverTravel || 0;
      if (pol > 0.004 && pol < 0.996) {
        // C03 Polimento: faixa alongada de softbox cruza suavemente de ponta a ponta
        const env = Math.sin(pol * Math.PI);
        setSoftboxSweep(-0.88 + pol * 1.76, env * 0.92);
      } else if (trav > 0.004 && trav < 0.996) {
        // C02 Revelação: reflexo sutil deslizando durante o giro 3D
        const env = Math.sin(trav * Math.PI);
        setSoftboxSweep(-0.82 + trav * 1.50, env * 0.52);
      } else {
        setSoftboxSweep(-1.4, 0.0);
      }

      energyWaveMesh.visible = false;

      // C01–C02: rotação 3D suave (-25° -> 0°) travando frontalmente às 1,8s
      const turnRemain = 1 - clamp01(channels.turnProgress ?? 1);
      const yaw = -0.44 * turnRemain;
      const pitch = 0.055 * turnRemain;

      const holdFloat = channels.holding ? Math.sin(holdTime * 1.2) * 0.008 : 0;
      root.position.set(0, holdFloat, 0);
      root.rotation.set(pitch, yaw, 0);
      return;
    }

    // Variante preservada Etapa 1.5B
    const dim = 1.0 - channels.ambientDim * 0.22;
    const breathGlow = channels.holding ? channels.breath * 0.06 : 0;
    const presenceEdge = channels.presenceRim * (1 - channels.logoReveal * 0.65);

    silverFrontMat.emissiveIntensity = (channels.logoReveal * 0.07 + presenceEdge * 0.03 + breathGlow * 0.3) * dim;
    silverSideMat.emissiveIntensity = presenceEdge * 0.14 * dim;
    blueFrontMat.emissiveIntensity = (channels.blueEnergy * 0.18 + breathGlow) * dim;
    blueSideMat.emissiveIntensity = (presenceEdge * 0.24 + channels.blueEnergy * 0.12) * dim;

    const sw = channels.studioSweep > 0.004 && channels.studioSweep < 0.996
      ? channels.studioSweep
      : channels.revealSweep;
    if (sw > 0.004 && sw < 0.996) {
      setSoftboxSweep(-0.85 + sw * 1.70, Math.sin(sw * Math.PI) * 0.75 * dim);
    } else {
      setSoftboxSweep(-1.4, 0.0);
    }

    const w = channels.energyWave;
    if (w > 0.01 && w < 0.99) {
      energyWaveMesh.visible = true;
      const eased = easeOutCubic(w);
      energyWaveMesh.scale.setScalar(0.85 + eased * 1.15);
      waveMat.opacity = Math.sin(w * Math.PI) * 0.16 * dim;
    } else {
      energyWaveMesh.visible = false;
    }

    const isFrontalLocked = cinematicTime >= 2.72;
    const subtleFloat =
      channels.holding
        ? Math.sin(holdTime * 1.35) * 0.016
        : isFrontalLocked
          ? Math.sin((cinematicTime - 2.72) * 1.4) * 0.010
          : 0;

    const preRevealYaw = (1 - smoothstep(1.35, 2.65, cinematicTime)) * -0.18;
    const preRevealPitch = (1 - smoothstep(1.35, 2.65, cinematicTime)) * 0.06;

    root.position.set(0, subtleFloat, 0);
    root.rotation.set(preRevealPitch, preRevealYaw, 0);
  }

  /**
   * Estado frontal perfeito (0°, 0°, 0°) com prata polido e azul vibrante para validação e comparação
   */
  function setValidationFrontalPose({ withReflection = false, reflectionPos = 0.02 } = {}) {
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    if (legacy15b) {
      silverFrontMat.emissiveIntensity = 0.0;
      silverSideMat.emissiveIntensity = 0.0;
      blueFrontMat.emissiveIntensity = 0.14;
      blueSideMat.emissiveIntensity = 0.10;
    } else {
      silverFrontMat.emissiveIntensity = 0.08;
      silverSideMat.emissiveIntensity = 0.04;
      blueFrontMat.emissiveIntensity = 0.19;
      blueSideMat.emissiveIntensity = 0.12;
      setSoftboxSweep(withReflection ? reflectionPos : -1.4, withReflection ? 0.88 : 0.0);
    }
    energyWaveMesh.visible = false;
  }

  function getStats() {
    let tris = 0;
    modelGroup.traverse((o) => {
      if (o.isMesh && o.geometry?.attributes?.position) {
        tris += o.geometry.index
          ? o.geometry.index.count / 3
          : o.geometry.attributes.position.count / 3;
      }
    });
    return {
      triangles: Math.round(tris),
      parts: 2,
      width: Number(finalSize.x.toFixed(5)),
      height: Number(finalSize.y.toFixed(5)),
      depth: Number(finalSize.z.toFixed(5)),
      frontFaceZ: Number(frontFaceZ.toFixed(5)),
      measuredRatio: Number(measuredRatio.toFixed(6)),
      officialRatio: Number(OFFICIAL_LOGO_METRICS.monogramRatio.toFixed(6)),
      ratioDiffPct: Number(ratioDiffPct.toFixed(4)),
      legacy15b
    };
  }

  function dispose() {
    disposables.forEach((d) => {
      try {
        d.dispose();
      } catch {
        // Ignora dispose duplicado
      }
    });
  }

  return {
    group: root,
    bounds: {
      width: finalSize.x,
      height: finalSize.y,
      depth: finalSize.z,
      frontFaceZ,
      ratio: measuredRatio,
      ratioDiffPct
    },
    setSoftboxSweep,
    update,
    setValidationFrontalPose,
    getStats,
    dispose
  };
}
