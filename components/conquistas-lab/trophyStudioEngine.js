/**
 * Skalee Trophy Collection 3D — Motor PBR Profissional (Three.js Local)
 * Etapa 1.3A — Modelo Piloto Ouro
 *
 * Arquitetura:
 * - UM ÚNICO contexto WebGL (THREE.WebGLRenderer) offscreen compartilhado para toda a aplicação.
 * - Ambiente de estúdio de joalheria pré-filtrado via PMREMGenerator (softboxes quentes/frios + negative fill)
 *   para reflexos metálicos realistas sem aparência de plástico amarelo.
 * - Geometria 100% tridimensional real (LatheGeometry, ExtrudeGeometry chanfrada, penas individualizadas,
 *   gema facetada, escudo em esmalte preto, monograma oficial Skalee S hexagonal em alto-relevo bicolor,
 *   base hexagonal em obsidiana escalonada com frisos dourados).
 * - Enquadramento automático por Bounding Box / Bounding Sphere garantindo exibição integral com margem >= 8%
 *   em zoom 100% e durante toda a rotação de 360 graus.
 * - Níveis de detalhe (LOD: high | medium | low), cache de geometrias/materiais e descarte seguro de GPU.
 */

import * as THREE from "./vendor/three-core.js";
import {
  UNLOCK_VISUAL_STATES,
  resolveUnlockVisualState,
  applyUnlockVisualStateToMaterialSet,
  buildBronzeTrophyModel3D,
  buildSilverTrophyModel3D,
  buildPlatinumTrophyModel3D,
  buildSecretTrophyModel3D
} from "./trophyCollectionModels.js";

export { UNLOCK_VISUAL_STATES, resolveUnlockVisualState };

const LIGHTING_PRESETS = {
  standard: {
    id: "standard",
    label: "Estúdio Padrão",
    exposure: 1.14,
    hemi: 0.62,
    key: 2.55,
    fill: 1.05,
    rim: 1.95,
    emblem: 0.92
  },
  jewelry: {
    id: "jewelry",
    label: "Joalheria Alto Contraste",
    exposure: 1.24,
    hemi: 0.44,
    key: 3.05,
    fill: 0.82,
    rim: 2.45,
    emblem: 1.15
  },
  cool: {
    id: "cool",
    label: "Galeria Fria",
    exposure: 1.18,
    hemi: 0.72,
    key: 2.25,
    fill: 1.48,
    rim: 2.20,
    emblem: 1.05
  }
};

const RARITY_FX = {
  bronze: {
    particleHex: 0xf4b686,
    accentHex: 0xff9b54,
    accentIntensity: 1.15,
    accentPos: [0, 1.8, 1.45]
  },
  prata: {
    particleHex: 0xc2e0ff,
    accentHex: 0x008cff,
    accentIntensity: 1.35,
    accentPos: [0, 1.9, 1.35]
  },
  ouro: {
    particleHex: 0xffe49e,
    accentHex: 0xffd066,
    accentIntensity: 0.0, // Preserva 100% da iluminação aprovada do Piloto Ouro 1.3A
    accentPos: [0, 2.0, 1.5]
  },
  platina: {
    particleHex: 0x8ef5ff,
    accentHex: 0x00e1ff,
    accentIntensity: 3.1,
    accentPos: [0, 2.15, 0.75]
  },
  secreto: {
    particleHex: 0xd8b4fe,
    accentHex: 0xa855f7,
    accentIntensity: 2.8,
    accentPos: [0, 1.65, 0.85]
  }
};

const QUALITY_PRESETS = {
  high: {
    latheSegs: 48,
    bevelSegs: 3,
    curveSegs: 16,
    maxDprDesktop: 2.0,
    maxDprMobile: 1.5,
    particleScale: 1.0,
    shadows: true
  },
  medium: {
    latheSegs: 32,
    bevelSegs: 2,
    curveSegs: 12,
    maxDprDesktop: 1.5,
    maxDprMobile: 1.25,
    particleScale: 0.65,
    shadows: false
  },
  low: {
    latheSegs: 20,
    bevelSegs: 1,
    curveSegs: 8,
    maxDprDesktop: 1.15,
    maxDprMobile: 1.0,
    particleScale: 0.35,
    shadows: false
  }
};

function createProceduralBrushedRoughnessMap() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#c8c8c8";
  ctx.fillRect(0, 0, 256, 256);

  // Micro-estrias horizontais sutis de metal polido/escovado
  for (let y = 0; y < 256; y++) {
    const v = 188 + Math.round(Math.sin(y * 0.73) * 14 + Math.cos(y * 2.1) * 10);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const w = 18 + (i % 44);
    const v = i % 2 === 0 ? 228 : 168;
    ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    ctx.fillRect(x, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function createProceduralObsidianMap() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#0b0f18");
  grad.addColorStop(0.5, "#111726");
  grad.addColorStop(1, "#070a11");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Veios minerais extremamente discretos de obsidiana polida
  ctx.strokeStyle = "rgba(180, 200, 235, 0.045)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    const sy = (i * 19) % 256;
    ctx.moveTo(0, sy);
    ctx.bezierCurveTo(80, sy + ((i % 3) - 1) * 26, 175, sy - ((i % 2) * 20), 256, (sy + 24) % 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
  g.addColorStop(0, "rgba(0, 0, 0, 0.72)");
  g.addColorStop(0.42, "rgba(2, 6, 14, 0.44)");
  g.addColorStop(0.72, "rgba(4, 10, 22, 0.14)");
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRarityFloorGlowTexture(rarity = "ouro") {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const stops = {
    bronze: ["rgba(232, 146, 86, 0.34)", "rgba(182, 92, 42, 0.16)", "rgba(0, 107, 255, 0.04)"],
    prata: ["rgba(186, 224, 255, 0.34)", "rgba(0, 128, 255, 0.17)", "rgba(0, 107, 255, 0.06)"],
    ouro: ["rgba(255, 206, 84, 0.36)", "rgba(218, 148, 32, 0.16)", "rgba(0, 107, 255, 0.05)"],
    platina: ["rgba(0, 232, 255, 0.44)", "rgba(0, 145, 255, 0.22)", "rgba(180, 245, 255, 0.07)"],
    secreto: ["rgba(168, 85, 247, 0.44)", "rgba(126, 34, 206, 0.22)", "rgba(76, 29, 149, 0.07)"]
  }[rarity] || ["rgba(255, 206, 84, 0.36)", "rgba(218, 148, 32, 0.16)", "rgba(0, 107, 255, 0.05)"];

  const g = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  g.addColorStop(0, stops[0]);
  g.addColorStop(0.45, stops[1]);
  g.addColorStop(0.78, stops[2]);
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSparkleTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, "rgba(255, 252, 230, 1)");
  g.addColorStop(0.28, "rgba(255, 214, 102, 0.85)");
  g.addColorStop(0.65, "rgba(239, 184, 61, 0.22)");
  g.addColorStop(1, "rgba(239, 184, 61, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Estúdio fotográfico de joalheria para PMREMGenerator.
 * Combina softboxes alongadas de alta luminância com painéis escuros (negative fill)
 * para produzir reflexos de ouro metálico autênticos (áreas claras, médias e escuras).
 */
function buildJewelryStudioEnvironmentScene() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x030712);

  // Domo escuro profundo com leve gradiente marinho-ouro no horizonte
  const domeGeo = new THREE.SphereGeometry(28, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({
    color: 0x071022,
    side: THREE.BackSide
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const addPanel = (w, h, colorHex, intensity, pos, lookAtPos = [0, 0, 0]) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAtPos[0], lookAtPos[1], lookAtPos[2]);
    envScene.add(mesh);
  };

  // Softbox principal superior direita (champanhe quente — cria faixas brilhantes nobres no ouro)
  addPanel(9.0, 14.0, 0xfff5dc, 5.2, [9.5, 8.5, 7.5], [0, 0.6, 0]);
  // Softbox vertical esquerda (branco-azulado suave — destaca prata e azul do monograma + contraste lateral)
  addPanel(6.5, 15.0, 0xdceeff, 3.8, [-10.5, 5.5, 6.0], [0, 0.8, 0]);
  // Faixa de teto (ilumina tampa dourada, diamante e ombros das asas)
  addPanel(14.0, 4.5, 0xfff8e7, 4.6, [0, 14.0, 2.0], [0, 0, 0]);
  // Kicker traseiro direito (recorta silhueta das penas das asas)
  addPanel(8.0, 12.0, 0xffd275, 4.2, [8.0, 6.0, -9.5], [0, 1.0, 0]);
  // Kicker traseiro esquerdo (recorte frio sutil)
  addPanel(7.5, 11.0, 0x99ccff, 3.0, [-8.5, 5.0, -9.0], [0, 1.0, 0]);
  // Linha de horizonte quente baixa (evita preto morto sob o bojo da taça)
  addPanel(20.0, 2.2, 0xe8a838, 1.75, [0, -2.5, 10.5], [0, 0.5, 0]);
  // Painéis escuros (negative fill) para criar sulcos escuros dramáticos nas curvas metálicas
  addPanel(7.0, 16.0, 0x02040a, 1.0, [2.2, 3.0, 9.8], [0, 0.8, 0]);
  addPanel(7.0, 16.0, 0x02040a, 1.0, [-4.8, 2.5, 9.6], [0, 0.8, 0]);

  return envScene;
}

/**
 * Monograma Oficial Skalee em 3D de Alto-Relevo
 * Preserva rigorosamente a geometria hexagonal do S oficial (skalee-logo-official.png):
 * - Arco hexagonal superior-esquerdo em prata metálica
 * - Núcleo S central/superior-direito em azul elétrico metálico
 * - Ponta inferior-esquerda do S em prata metálica
 * - Arco hexagonal inferior-direito em azul elétrico metálico
 */
export function buildOfficialSkaleeMonogram3D(mats, { scale = 1, bevelSegs = 2 } = {}) {
  const group = new THREE.Group();
  group.name = "SkaleeOfficialMonogram3D";

  const makeShape = (pts) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      s.lineTo(pts[i][0], pts[i][1]);
    }
    s.closePath();
    return s;
  };

  const extrudeOpts = {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.009,
    bevelSegments: bevelSegs,
    curveSegments: 6
  };

  // 1. Arco hexagonal superior-esquerdo (Prata Metálica)
  const topLeftSilverShape = makeShape([
    [0.0, 0.98],
    [0.72, 0.56],
    [0.54, 0.44],
    [0.24, 0.44],
    [0.0, 0.62],
    [-0.50, 0.33],
    [-0.50, -0.14],
    [-0.16, -0.35],
    [-0.44, -0.35],
    [-0.72, -0.18],
    [-0.72, 0.54]
  ]);

  // 2. Núcleo superior e diagonal do S (Azul Elétrico Metálico)
  const coreBlueShape = makeShape([
    [0.74, 0.36],
    [-0.04, 0.36],
    [-0.38, 0.14],
    [0.16, -0.22],
    [0.0, -0.34],
    [0.26, -0.34],
    [0.44, -0.16],
    [-0.06, 0.16],
    [0.44, 0.16]
  ]);

  // 3. Base inferior-esquerda do S (Prata Metálica em continuidade geométrica)
  const lowerLeftSilverTailShape = makeShape([
    [0.0, -0.34],
    [0.26, -0.34],
    [-0.02, -0.55],
    [-0.76, -0.55],
    [-0.48, -0.34]
  ]);

  // 4. Arco hexagonal inferior-direito (Azul Elétrico Metálico)
  const bottomRightBlueShape = makeShape([
    [0.26, 0.12],
    [0.72, -0.16],
    [0.72, -0.54],
    [0.0, -0.98],
    [-0.64, -0.60],
    [-0.34, -0.60],
    [0.0, -0.78],
    [0.52, -0.46],
    [0.52, -0.04],
    [0.16, 0.12]
  ]);

  const parts = [
    { shape: topLeftSilverShape, mat: mats.monogramSilver, z: 0.004 },
    { shape: coreBlueShape, mat: mats.monogramBlue, z: 0.012 },
    { shape: lowerLeftSilverTailShape, mat: mats.monogramSilver, z: 0.010 },
    { shape: bottomRightBlueShape, mat: mats.monogramBlueDark, z: 0.004 }
  ];

  for (const part of parts) {
    const geo = new THREE.ExtrudeGeometry(part.shape, extrudeOpts);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, part.mat);
    mesh.position.z = part.z;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Sombra de profundidade (base de alívio escura atrás do relevo metálico)
  const shadowPlateShape = makeShape([
    [0.0, 0.94],
    [0.70, 0.52],
    [0.70, -0.52],
    [0.0, -0.94],
    [-0.70, -0.52],
    [-0.70, 0.52]
  ]);
  const backingGeo = new THREE.ShapeGeometry(shadowPlateShape);
  const backingMesh = new THREE.Mesh(backingGeo, mats.enamelShadow);
  backingMesh.position.z = -0.002;
  group.add(backingMesh);

  group.scale.setScalar(scale);
  return group;
}

/**
 * Base Hexagonal Escalonada em Obsidiana (Padrão Oficial da Coleção — Seção 8)
 * Pivô ancorado em y = 0 (face inferior perfeitamente assentada no chão).
 */
export function buildStandardHexBase3D(mats) {
  const baseGroup = new THREE.Group();
  baseGroup.name = "StandardHexObsidianBase";

  const addHexTier = (rTop, rBot, h, yBottom, mat) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 6, 1, false);
    // Rotação de 30 graus (PI/6) deixa uma face plana voltada diretamente para a câmera (+Z), como na referência
    geo.rotateY(Math.PI / 6);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = yBottom + h * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    baseGroup.add(mesh);
    return yBottom + h;
  };

  let y = 0;
  // 1. Friso chanfrado metálico inferior (dourado polido)
  y = addHexTier(0.84, 0.87, 0.052, y, mats.goldBright);
  // 2. Degrau metálico sutil de transição
  y = addHexTier(0.80, 0.84, 0.022, y, mats.goldDeep);
  // 3. Bloco principal em obsidiana negra chanfrada
  y = addHexTier(0.68, 0.80, 0.34, y, mats.obsidian);
  // 4. Moldura superior metálica em contorno hexagonal chanfrado
  y = addHexTier(0.695, 0.695, 0.032, y, mats.goldBright);
  y = addHexTier(0.635, 0.695, 0.030, y, mats.goldPrimary);
  // 5. Sub-degrau superior em obsidiana negra
  y = addHexTier(0.56, 0.615, 0.072, y, mats.obsidian);
  // 6. Colar superior dourado hexagonal recebendo o pé da taça
  y = addHexTier(0.51, 0.565, 0.036, y, mats.goldBright);

  baseGroup.userData.topY = y;
  return baseGroup;
}

/**
 * Gema Diamante Dourado Facetado (Corte Brilhante com Coroa + Pavilhão + Núcleo Luminoso)
 */
function buildFacetedGoldDiamond3D(mats) {
  const gemGroup = new THREE.Group();
  gemGroup.name = "GoldCrownDiamond";

  const sides = 8;
  const rTable = 0.072;
  const rGirdle = 0.168;
  const yTop = 0.255;
  const yCrown = 0.135;
  const yGirdle = 0.105;
  const yBottom = 0.0;

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const ring = (r, y, phase = 0) => {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + phase;
      pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    return pts;
  };

  const topCenter = [0, yTop, 0];
  const botTip = [0, yBottom, 0];
  const tablePts = ring(rTable, yTop - 0.022, Math.PI / sides);
  const crownPts = ring(rGirdle * 0.94, yCrown, 0);
  const girdlePts = ring(rGirdle, yGirdle, 0);

  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    // Mesa superior facetada
    pushTri(topCenter, tablePts[n], tablePts[i]);
    // Facetas estrela / coroa superior
    pushTri(tablePts[i], tablePts[n], crownPts[n]);
    pushTri(tablePts[i], crownPts[n], crownPts[i]);
    // Cintura (girdle)
    pushTri(crownPts[i], crownPts[n], girdlePts[n]);
    pushTri(crownPts[i], girdlePts[n], girdlePts[i]);
    // Pavilhão inferior convergindo para o cálice
    pushTri(girdlePts[i], girdlePts[n], botTip);
  }

  const gemGeo = new THREE.BufferGeometry();
  gemGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  gemGeo.computeVertexNormals(); // Não indexado = facetas planas nítidas de lapidação!

  const gemMesh = new THREE.Mesh(gemGeo, mats.goldDiamond);
  gemMesh.castShadow = true;
  gemGroup.add(gemMesh);

  // Núcleo interno âmbar luminoso para profundidade óptica mesmo sem transmission multi-pass em mobile
  const coreGeo = new THREE.OctahedronGeometry(0.088, 0);
  coreGeo.scale(0.95, 1.25, 0.95);
  const coreMesh = new THREE.Mesh(coreGeo, mats.goldDiamondCore);
  coreMesh.position.y = 0.125;
  gemGroup.add(coreMesh);

  // Garras de engaste em ouro (collet de 4 pontas segurando o diamante)
  const prongGeo = new THREE.ConeGeometry(0.024, 0.11, 5);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const prong = new THREE.Mesh(prongGeo, mats.goldBright);
    prong.position.set(Math.cos(ang) * 0.105, 0.055, Math.sin(ang) * 0.105);
    prong.rotation.z = -Math.cos(ang) * 0.42;
    prong.rotation.x = Math.sin(ang) * 0.42;
    gemGroup.add(prong);
  }

  return gemGroup;
}

/**
 * Escudo Heráldico Frontal em Esmalte Preto + Contorno Dourado + Monograma Oficial Skalee 3D
 */
function buildHeraldicShield3D(mats, { bevelSegs = 2 } = {}) {
  const shieldGroup = new THREE.Group();
  shieldGroup.name = "GoldHeraldicShield";

  const makeShieldShape = (wScale = 1, hScale = 1) => {
    const s = new THREE.Shape();
    const w = 0.48 * wScale;
    const topY = 0.50 * hScale;
    const shoulderY = 0.43 * hScale;
    const midY = -0.05 * hScale;
    const botY = -0.56 * hScale;

    s.moveTo(0, topY);
    s.quadraticCurveTo(w * 0.56, topY - 0.015 * hScale, w, shoulderY);
    s.lineTo(w * 0.94, midY);
    s.quadraticCurveTo(w * 0.72, -0.39 * hScale, 0, botY);
    s.quadraticCurveTo(-w * 0.72, -0.39 * hScale, -w * 0.94, midY);
    s.lineTo(-w, shoulderY);
    s.quadraticCurveTo(-w * 0.56, topY - 0.015 * hScale, 0, topY);
    s.closePath();
    return s;
  };

  // Curva ligeiramente um ExtrudeGeometry em arco horizontal para abraçar o bojo da taça
  const bendGeometryOnCylinder = (geo, radius = 1.65) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const angle = x / radius;
      const nx = Math.sin(angle) * (radius + z);
      const nz = Math.cos(angle) * (radius + z) - radius;
      pos.setXYZ(i, nx, y, nz);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };

  // 1. Moldura externa dourada espessa e chanfrada
  const outerGeo = new THREE.ExtrudeGeometry(makeShieldShape(1.0, 1.0), {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.022,
    bevelSegments: bevelSegs,
    curveSegments: 14
  });
  bendGeometryOnCylinder(outerGeo, 1.48);
  const outerMesh = new THREE.Mesh(outerGeo, mats.goldBright);
  outerMesh.castShadow = true;
  outerMesh.receiveShadow = true;
  shieldGroup.add(outerMesh);

  // 2. Placa central em esmalte preto laqueado (piano black com clearcoat)
  const enamelGeo = new THREE.ExtrudeGeometry(makeShieldShape(0.84, 0.84), {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: Math.max(1, bevelSegs - 1),
    curveSegments: 14
  });
  bendGeometryOnCylinder(enamelGeo, 1.48);
  const enamelMesh = new THREE.Mesh(enamelGeo, mats.blackEnamel);
  enamelMesh.position.z = 0.032;
  enamelMesh.receiveShadow = true;
  shieldGroup.add(enamelMesh);

  // 3. Filete interno dourado sutil (moldura fina de joalheria)
  const innerRimShape = makeShieldShape(0.885, 0.885);
  const innerHole = makeShieldShape(0.835, 0.835);
  innerRimShape.holes.push(innerHole);
  const innerRimGeo = new THREE.ExtrudeGeometry(innerRimShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1,
    curveSegments: 14
  });
  bendGeometryOnCylinder(innerRimGeo, 1.48);
  const innerRimMesh = new THREE.Mesh(innerRimGeo, mats.goldDeep);
  innerRimMesh.position.z = 0.078;
  shieldGroup.add(innerRimMesh);

  // 4. Monograma Oficial Skalee 3D em alto-relevo centralizado no escudo
  const monogram = buildOfficialSkaleeMonogram3D(mats, { scale: 0.34, bevelSegs });
  monogram.position.set(0, 0.015, 0.105);
  shieldGroup.add(monogram);

  return shieldGroup;
}

/**
 * Asas Laterais Esculpidas com Penas Tridimensionais Individualizadas
 * Constrói uma asa com volume, arqueamento 3D, 3 camadas de penas chanfradas e voluta de encaixe.
 */
function buildSculptedWing3D(side, mats, { bevelSegs = 2, curveSegs = 12 } = {}) {
  const wingRoot = new THREE.Group();
  wingRoot.name = side > 0 ? "GoldWingRight" : "GoldWingLeft";

  // Cria uma pena individual esculpida com perfil afilado, curvatura orgânica e chanfro 3D
  const createFeatherMesh = (length, width, thickness, arch, material) => {
    const s = new THREE.Shape();
    s.moveTo(0, -width * 0.28);
    s.bezierCurveTo(
      length * 0.34,
      -width * 0.56 + arch * 0.12,
      length * 0.74,
      -width * 0.34 + arch * 0.65,
      length,
      arch
    );
    s.bezierCurveTo(
      length * 0.72,
      width * 0.42 + arch * 0.78,
      length * 0.30,
      width * 0.52 + arch * 0.24,
      0,
      width * 0.26
    );
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: thickness * 0.52,
      bevelSize: Math.min(width * 0.22, 0.022),
      bevelSegments: bevelSegs,
      curveSegments: Math.max(8, curveSegs - 2)
    });
    geo.translate(0, 0, -thickness * 0.5);

    // Enverga suavemente a pena ao longo de Z para dar volume real de asa vista de lado/cima/trás
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const t = Math.max(0, Math.min(1, px / Math.max(0.01, length)));
      // Leve recuo aerodinâmico (-Z) conforme a pena cresce + sulco sutil de nervura central
      const sweepZ = -Math.pow(t, 1.55) * length * 0.22;
      const ridgeBoost = (1 - Math.min(1, Math.abs(py - arch * t * 0.5) / (width * 0.55))) * thickness * 0.28;
      pos.setZ(i, pz + sweepZ + (pz >= 0 ? ridgeBoost : -ridgeBoost * 0.6));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // 1. Voluta estrutural / ombro dourado acoplado ao bojo da taça
  const shoulderCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, -0.44, 0.0),
    new THREE.Vector3(0.08, -0.34, 0.02),
    new THREE.Vector3(0.18, -0.05, 0.01),
    new THREE.Vector3(0.32, 0.34, -0.03),
    new THREE.Vector3(0.46, 0.68, -0.08)
  ]);
  const shoulderGeo = new THREE.TubeGeometry(shoulderCurve, 22, 0.058, 10, false);
  const shoulderMesh = new THREE.Mesh(shoulderGeo, mats.goldPrimary);
  shoulderMesh.castShadow = true;
  wingRoot.add(shoulderMesh);

  // Espiral ornamental inferior sob a raiz da asa (fiel à referência!)
  const scrollCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, -0.30, 0.02),
    new THREE.Vector3(0.10, -0.45, 0.02),
    new THREE.Vector3(0.06, -0.58, 0.01),
    new THREE.Vector3(-0.05, -0.54, 0.01)
  ]);
  const scrollGeo = new THREE.TubeGeometry(scrollCurve, 18, 0.034, 9, false);
  const scrollMesh = new THREE.Mesh(scrollGeo, mats.goldBright);
  wingRoot.add(scrollMesh);

  // 2. Camada Primária (8 grandes penas externas longas em leque ascendente)
  const primarySpecs = [
    { x: 0.26, y: 0.44, z: -0.04, len: 0.72, w: 0.135, th: 0.036, rotZ: 1.06, rotY: -0.18, arch: 0.16, mat: mats.goldBright },
    { x: 0.24, y: 0.33, z: -0.02, len: 0.70, w: 0.132, th: 0.034, rotZ: 0.88, rotY: -0.14, arch: 0.14, mat: mats.goldPrimary },
    { x: 0.21, y: 0.22, z: 0.0, len: 0.66, w: 0.128, th: 0.034, rotZ: 0.72, rotY: -0.11, arch: 0.12, mat: mats.goldBright },
    { x: 0.18, y: 0.11, z: 0.01, len: 0.60, w: 0.122, th: 0.032, rotZ: 0.56, rotY: -0.08, arch: 0.10, mat: mats.goldPrimary },
    { x: 0.15, y: 0.0, z: 0.015, len: 0.54, w: 0.115, th: 0.030, rotZ: 0.39, rotY: -0.06, arch: 0.08, mat: mats.goldBright },
    { x: 0.12, y: -0.10, z: 0.015, len: 0.47, w: 0.108, th: 0.028, rotZ: 0.21, rotY: -0.05, arch: 0.06, mat: mats.goldPrimary },
    { x: 0.10, y: -0.20, z: 0.01, len: 0.39, w: 0.098, th: 0.026, rotZ: 0.03, rotY: -0.04, arch: 0.04, mat: mats.goldDeep },
    { x: 0.08, y: -0.29, z: 0.005, len: 0.31, w: 0.088, th: 0.024, rotZ: -0.17, rotY: -0.03, arch: 0.02, mat: mats.goldPrimary }
  ];

  for (const f of primarySpecs) {
    const feather = createFeatherMesh(f.len, f.w, f.th, f.arch, f.mat);
    feather.position.set(f.x, f.y, f.z);
    feather.rotation.set(0.05, f.rotY, f.rotZ);
    wingRoot.add(feather);
  }

  // 3. Camada Secundária (6 penas intermediárias sobrepostas com relevo frontal e traseiro)
  const secondarySpecs = [
    { x: 0.16, y: 0.32, z: 0.032, len: 0.44, w: 0.112, th: 0.030, rotZ: 0.94, rotY: -0.06, arch: 0.09, mat: mats.goldDeep },
    { x: 0.14, y: 0.21, z: 0.040, len: 0.42, w: 0.108, th: 0.028, rotZ: 0.74, rotY: -0.04, arch: 0.08, mat: mats.goldBright },
    { x: 0.12, y: 0.10, z: 0.044, len: 0.39, w: 0.104, th: 0.028, rotZ: 0.54, rotY: -0.03, arch: 0.07, mat: mats.goldDeep },
    { x: 0.10, y: -0.01, z: 0.042, len: 0.35, w: 0.096, th: 0.026, rotZ: 0.34, rotY: -0.02, arch: 0.05, mat: mats.goldBright },
    { x: 0.08, y: -0.11, z: 0.036, len: 0.30, w: 0.090, th: 0.024, rotZ: 0.12, rotY: -0.01, arch: 0.04, mat: mats.goldDeep },
    { x: 0.06, y: -0.20, z: 0.028, len: 0.24, w: 0.082, th: 0.022, rotZ: -0.10, rotY: 0.0, arch: 0.02, mat: mats.goldPrimary }
  ];

  for (const f of secondarySpecs) {
    const frontFeather = createFeatherMesh(f.len, f.w, f.th, f.arch, f.mat);
    frontFeather.position.set(f.x, f.y, f.z);
    frontFeather.rotation.set(0.08, f.rotY, f.rotZ);
    wingRoot.add(frontFeather);

    // Contra-camada traseira para que a inspeção de 360° (costas do troféu) seja igualmente rica
    const backFeather = createFeatherMesh(f.len * 0.92, f.w * 0.95, f.th * 0.9, f.arch, f.mat);
    backFeather.position.set(f.x, f.y, -f.z - 0.02);
    backFeather.rotation.set(-0.08, -f.rotY - 0.16, f.rotZ);
    wingRoot.add(backFeather);
  }

  // 4. Penas coberturas internas junto ao ombro (acabamento orgânico de joalheria)
  const covertSpecs = [
    { x: 0.06, y: 0.18, z: 0.055, len: 0.25, w: 0.095, th: 0.024, rotZ: 0.72, arch: 0.05 },
    { x: 0.05, y: 0.05, z: 0.058, len: 0.23, w: 0.092, th: 0.024, rotZ: 0.45, arch: 0.04 },
    { x: 0.04, y: -0.08, z: 0.052, len: 0.20, w: 0.086, th: 0.022, rotZ: 0.15, arch: 0.03 }
  ];
  for (const c of covertSpecs) {
    const mesh = createFeatherMesh(c.len, c.w, c.th, c.arch, mats.goldBright);
    mesh.position.set(c.x, c.y, c.z);
    mesh.rotation.set(0.10, -0.04, c.rotZ);
    wingRoot.add(mesh);
  }

  // Espelhamento perfeito para a asa esquerda (sem inverter normais — escala X em grupo pai com lado duplo seguro)
  if (side < 0) {
    wingRoot.scale.x = -1;
    wingRoot.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material = obj.material;
      }
    });
  }

  return wingRoot;
}

/**
 * Cria o conjunto completo de materiais PBR calibrados para o Troféu Ouro 1.3A
 * Preserva 100% dos materiais originais quando desbloqueado e aplica os percentuais
 * artísticos 35% / 65% / 85% quando bloqueado ou em progresso.
 */
function createGoldMaterialSet(sharedTextures, { locked = false, unlockState = null } = {}) {
  const state = unlockState || (locked ? "locked" : "unlocked");
  const mats = {
    // Material inicial sugerido na direção artística: Metalness 1.0, Roughness 0.16, Cor base #EFB83D
    goldPrimary: new THREE.MeshPhysicalMaterial({
      color: 0xefb83d,
      metalness: 1.0,
      roughness: 0.16,
      roughnessMap: sharedTextures?.brushedRoughness || null,
      clearcoat: 0.22,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.48,
      side: THREE.DoubleSide
    }),
    // Ouro champanhe polido (frisos, bordas, penas em destaque, garras do diamante)
    goldBright: new THREE.MeshPhysicalMaterial({
      color: 0xffd56a,
      metalness: 1.0,
      roughness: 0.12,
      clearcoat: 0.32,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.62,
      side: THREE.DoubleSide
    }),
    // Ouro âmbar profundo (sulcos, contra-penas, chanfros de contraste)
    goldDeep: new THREE.MeshPhysicalMaterial({
      color: 0xc9891d,
      metalness: 1.0,
      roughness: 0.22,
      roughnessMap: sharedTextures?.brushedRoughness || null,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide
    }),
    // Base hexagonal em obsidiana negra polida
    obsidian: new THREE.MeshPhysicalMaterial({
      color: 0x0b0f18,
      map: sharedTextures?.obsidianMap || null,
      metalness: 0.18,
      roughness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25
    }),
    // Escudo frontal em esmalte preto laqueado profundo
    blackEnamel: new THREE.MeshPhysicalMaterial({
      color: 0x060910,
      metalness: 0.14,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.35
    }),
    enamelShadow: new THREE.MeshBasicMaterial({ color: 0x03050a }),
    // Diamante dourado facetado no topo
    goldDiamond: new THREE.MeshPhysicalMaterial({
      color: 0xffd24c,
      emissive: 0x995200,
      emissiveIntensity: 0.34,
      metalness: 0.28,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 2.1,
      reflectivity: 1.0,
      envMapIntensity: 2.2,
      flatShading: true
    }),
    goldDiamondCore: new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0.72
    }),
    // Monograma oficial Skalee — Prata metálica + Azul elétrico oficial
    monogramSilver: new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55
    }),
    monogramBlue: new THREE.MeshPhysicalMaterial({
      color: 0x0088ff,
      emissive: 0x0046c8,
      emissiveIntensity: 0.36,
      metalness: 0.78,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.55
    }),
    monogramBlueDark: new THREE.MeshPhysicalMaterial({
      color: 0x0066eb,
      emissive: 0x002d96,
      emissiveIntensity: 0.28,
      metalness: 0.84,
      roughness: 0.16,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.48
    })
  };
  return applyUnlockVisualStateToMaterialSet(mats, state);
}

/**
 * Montagem Completa do Modelo Piloto Ouro (Fase 1.3A — Preservado Integralmente)
 * Pivô ancorado em y = 0 na face inferior da base hexagonal.
 */
function buildGoldTrophyModel3D(sharedTextures, { quality = "high", locked = false, unlockState = null } = {}) {
  const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
  const resolvedState = unlockState || (locked ? "locked" : "unlocked");
  const mats = createGoldMaterialSet(sharedTextures, { unlockState: resolvedState });
  const root = new THREE.Group();
  root.name = `SkaleeGoldTrophy3D_${quality}_${resolvedState}`;

  // 1. Base Hexagonal Escalonada em Obsidiana com frisos dourados
  const hexBase = buildStandardHexBase3D(mats);
  root.add(hexBase);
  const baseTopY = hexBase.userData.topY; // ~0.584

  // 2. Pé ornamental e Haste Dourada Trabalhada (LatheGeometry com anéis torneados e nó central)
  const stemProfile = [
    new THREE.Vector2(0.47, 0.0),
    new THREE.Vector2(0.49, 0.03),
    new THREE.Vector2(0.45, 0.065),
    new THREE.Vector2(0.39, 0.095),
    new THREE.Vector2(0.36, 0.125),
    new THREE.Vector2(0.28, 0.175),
    new THREE.Vector2(0.20, 0.24),
    new THREE.Vector2(0.155, 0.34),
    new THREE.Vector2(0.145, 0.43),
    // Colar ornamental inferior do nó
    new THREE.Vector2(0.22, 0.475),
    new THREE.Vector2(0.255, 0.515),
    new THREE.Vector2(0.215, 0.555),
    // Nó central (knop) trabalhado
    new THREE.Vector2(0.175, 0.59),
    new THREE.Vector2(0.25, 0.64),
    new THREE.Vector2(0.185, 0.69),
    // Pescoço superior conectando ao cálice
    new THREE.Vector2(0.155, 0.74),
    new THREE.Vector2(0.21, 0.79)
  ];
  const stemGeo = new THREE.LatheGeometry(stemProfile, preset.latheSegs);
  stemGeo.computeVertexNormals();
  const stemMesh = new THREE.Mesh(stemGeo, mats.goldPrimary);
  stemMesh.position.y = baseTopY;
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  root.add(stemMesh);

  // Frisos metálicos polidos de destaque na haste (cria alternância clara/escura de joalheria)
  const addStemRing = (radius, tube, yOffset, mat = mats.goldBright) => {
    const rGeo = new THREE.TorusGeometry(radius, tube, 12, preset.latheSegs);
    rGeo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(rGeo, mat);
    mesh.position.y = baseTopY + yOffset;
    root.add(mesh);
  };
  addStemRing(0.46, 0.020, 0.035, mats.goldBright);
  addStemRing(0.37, 0.017, 0.115, mats.goldBright);
  addStemRing(0.245, 0.022, 0.515, mats.goldBright);
  addStemRing(0.235, 0.018, 0.640, mats.goldBright);

  // 3. Grande Taça Dourada Imponente (LatheGeometry com parede externa + cavidade interna real)
  const cupBaseY = baseTopY + 0.76; // ~1.344
  const cupProfile = [
    // Fundo externo
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.32, 0.07),
    new THREE.Vector2(0.46, 0.19),
    new THREE.Vector2(0.56, 0.36),
    new THREE.Vector2(0.64, 0.58),
    new THREE.Vector2(0.70, 0.84),
    new THREE.Vector2(0.75, 1.07),
    // Borda moldurada imperial (lábio superior)
    new THREE.Vector2(0.81, 1.13),
    new THREE.Vector2(0.815, 1.185),
    new THREE.Vector2(0.76, 1.215),
    // Cavidade interna real (para inspeção superior/3D)
    new THREE.Vector2(0.68, 1.18),
    new THREE.Vector2(0.62, 0.90),
    new THREE.Vector2(0.48, 0.42),
    new THREE.Vector2(0.26, 0.15),
    new THREE.Vector2(0.0, 0.12)
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, preset.latheSegs);
  cupGeo.computeVertexNormals();
  const cupMesh = new THREE.Mesh(cupGeo, mats.goldPrimary);
  cupMesh.position.y = cupBaseY;
  cupMesh.castShadow = true;
  cupMesh.receiveShadow = true;
  root.add(cupMesh);

  // Molduras horizontais polidas na borda e cintura da taça
  const rimTorusGeo = new THREE.TorusGeometry(0.79, 0.032, 14, preset.latheSegs);
  rimTorusGeo.rotateX(Math.PI / 2);
  const rimTorus = new THREE.Mesh(rimTorusGeo, mats.goldBright);
  rimTorus.position.y = cupBaseY + 1.155;
  root.add(rimTorus);

  const subRimTorusGeo = new THREE.TorusGeometry(0.735, 0.020, 12, preset.latheSegs);
  subRimTorusGeo.rotateX(Math.PI / 2);
  const subRimTorus = new THREE.Mesh(subRimTorusGeo, mats.goldDeep);
  subRimTorus.position.y = cupBaseY + 1.055;
  root.add(subRimTorus);

  // Detalhes geométricos/caneluras verticais esculpidas na porção inferior do bojo (360°)
  const fluteCount = quality === "low" ? 12 : 18;
  const fluteGeo = new THREE.CapsuleGeometry(0.030, 0.24, 4, 8);
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    const flute = new THREE.Mesh(fluteGeo, i % 2 === 0 ? mats.goldBright : mats.goldDeep);
    const r = 0.47;
    flute.position.set(Math.sin(a) * r, cupBaseY + 0.24, Math.cos(a) * r);
    flute.lookAt(Math.sin(a) * 2.0, cupBaseY + 0.10, Math.cos(a) * 2.0);
    flute.rotation.x += 0.42;
    root.add(flute);
  }

  // Placa heráldica ornamental traseira sutil (garante beleza em visão 180° traseira!)
  const backCrestShape = new THREE.Shape();
  backCrestShape.moveTo(0, 0.34);
  backCrestShape.quadraticCurveTo(0.24, 0.30, 0.28, 0.18);
  backCrestShape.lineTo(0.22, -0.14);
  backCrestShape.quadraticCurveTo(0.14, -0.32, 0, -0.38);
  backCrestShape.quadraticCurveTo(-0.14, -0.32, -0.22, -0.14);
  backCrestShape.lineTo(-0.28, 0.18);
  backCrestShape.quadraticCurveTo(-0.24, 0.30, 0, 0.34);
  const backCrestGeo = new THREE.ExtrudeGeometry(backCrestShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  const backCrest = new THREE.Mesh(backCrestGeo, mats.goldBright);
  backCrest.position.set(0, cupBaseY + 0.65, -0.645);
  backCrest.rotation.y = Math.PI;
  root.add(backCrest);

  // 4. Tampa Superior Dourada + Diamante Dourado Facetado no Topo
  const lidBaseY = cupBaseY + 1.15;
  const lidProfile = [
    new THREE.Vector2(0.75, 0.0),
    new THREE.Vector2(0.71, 0.045),
    new THREE.Vector2(0.60, 0.095),
    new THREE.Vector2(0.44, 0.165),
    new THREE.Vector2(0.29, 0.245),
    new THREE.Vector2(0.20, 0.31),
    new THREE.Vector2(0.15, 0.35),
    new THREE.Vector2(0.20, 0.39),
    new THREE.Vector2(0.14, 0.435),
    new THREE.Vector2(0.085, 0.465),
    new THREE.Vector2(0.0, 0.475)
  ];
  const lidGeo = new THREE.LatheGeometry(lidProfile, preset.latheSegs);
  lidGeo.computeVertexNormals();
  const lidMesh = new THREE.Mesh(lidGeo, mats.goldPrimary);
  lidMesh.position.y = lidBaseY;
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  root.add(lidMesh);

  // Anéis polidos na tampa dourada
  const lidCollar1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.66, 0.022, 10, preset.latheSegs).rotateX(Math.PI / 2),
    mats.goldBright
  );
  lidCollar1.position.y = lidBaseY + 0.055;
  root.add(lidCollar1);

  const lidCollar2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.195, 0.022, 10, preset.latheSegs).rotateX(Math.PI / 2),
    mats.goldBright
  );
  lidCollar2.position.y = lidBaseY + 0.388;
  root.add(lidCollar2);

  // Diamante dourado facetado coroado no ápice
  const diamond = buildFacetedGoldDiamond3D(mats);
  diamond.position.y = lidBaseY + 0.45;
  root.add(diamond);
  root.userData.diamondGroup = diamond;

  // 5. Escudo Frontal em Esmalte Preto + Contorno Dourado + Monograma Oficial Skalee 3D
  const shield = buildHeraldicShield3D(mats, { bevelSegs: preset.bevelSegs });
  shield.position.set(0, cupBaseY + 0.65, 0.675);
  shield.rotation.x = -0.10; // Acompanha suavemente a inclinação cônica frontal da taça
  root.add(shield);

  // 6. Duas Grandes Asas Laterais Esculpidas com Penas Individualizadas
  const rightWing = buildSculptedWing3D(1, mats, {
    bevelSegs: preset.bevelSegs,
    curveSegs: preset.curveSegs
  });
  rightWing.position.set(0.60, cupBaseY + 0.56, -0.02);
  rightWing.rotation.y = -0.14;
  root.add(rightWing);

  const leftWing = buildSculptedWing3D(-1, mats, {
    bevelSegs: preset.bevelSegs,
    curveSegs: preset.curveSegs
  });
  leftWing.position.set(-0.60, cupBaseY + 0.56, -0.02);
  leftWing.rotation.y = 0.14;
  root.add(leftWing);

  // Calcular métricas reais de Bounding Box / Bounding Sphere para enquadramento automático (Seção 10)
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Raio da esfera envolvente a partir do centro vertical exato (garante 0 cortes em rotação 360° + inclinação!)
  const sphere = new THREE.Sphere();
  box.getBoundingSphere(sphere);

  let triCount = 0;
  let meshCount = 0;
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      meshCount += 1;
      const idx = obj.geometry.index;
      triCount += idx ? idx.count / 3 : (obj.geometry.attributes.position?.count || 0) / 3;
    }
  });

  root.userData.bounds = {
    box,
    size,
    center,
    sphereCenter: sphere.center.clone(),
    sphereRadius: sphere.radius,
    triangleCount: Math.round(triCount),
    meshCount
  };

  return root;
}

/**
 * Partículas douradas discretas e controladas em 3D (toggleáveis)
 */
function buildGoldParticles3D(sparkleTexture, count = 22) {
  const geo = new THREE.BufferGeometry();
  const basePos = new Float32Array(count * 3);
  const pos = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.45;
    const radius = 0.95 + (i % 5) * 0.14;
    const y = 0.45 + ((i * 0.37) % 2.65);
    basePos[i * 3] = Math.cos(ang) * radius;
    basePos[i * 3 + 1] = y;
    basePos[i * 3 + 2] = Math.sin(ang) * radius;
    pos[i * 3] = basePos[i * 3];
    pos[i * 3 + 1] = basePos[i * 3 + 1];
    pos[i * 3 + 2] = basePos[i * 3 + 2];
    phases[i] = i * 1.13;
  }

  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: sparkleTexture,
    color: 0xffe49e,
    size: 0.13,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });

  const points = new THREE.Points(geo, mat);
  points.userData = { basePos, phases, count };
  return points;
}

/**
 * Motor Compartilhado Three.js PBR para a Coleção Oficial Skalee 3D
 * Mantém UM único WebGLRenderer offscreen e faz blit rápido para qualquer canvas 2D alvo.
 */
class SharedThreeTrophyStudioEngine {
  constructor() {
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.pmremTarget = null;
    this.available = false;
    this.isSoftwareGl = false;
    this.rendererString = "";
    this.lastError = null;
    this.quality = "high";
    this.lightingPreset = "standard";
    this.studioLights = null;
    this.rarityAccentLight = null;
    this.sharedTextures = {};
    this.floorGlowTextures = {};
    this.modelCache = new Map();
    this.activeRig = null;
    this.turntable = null;
    this.particlesObj = null;
    this.contactShadowMesh = null;
    this.floorGlowMesh = null;
    this.lastRenderMs = 0;
    this.lastFraming = null;

    this.init();
  }

  init() {
    if (typeof document === "undefined") return;
    try {
      // Probe leve para detectar software WebGL (SwiftShader / llvmpipe)
      const probeCanvas = document.createElement("canvas");
      const probeGl =
        probeCanvas.getContext("webgl2") ||
        probeCanvas.getContext("webgl") ||
        probeCanvas.getContext("experimental-webgl");
      if (!probeGl) {
        this.lastError = "WebGL indisponível no navegador.";
        return;
      }
      const dbg = probeGl.getExtension("WEBGL_debug_renderer_info");
      this.rendererString = String(
        probeGl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : probeGl.RENDERER) || ""
      );
      this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(this.rendererString);
      probeGl.getExtension("WEBGL_lose_context")?.loseContext();

      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !this.isSoftwareGl,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = !this.isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.available = false;
      });
      renderer.domElement.addEventListener("webglcontextrestored", () => {
        this.dispose();
        this.init();
      });

      const scene = new THREE.Scene();

      // Environment Map pré-filtrado de estúdio de joalheria (PMREM)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = buildJewelryStudioEnvironmentScene();
      this.pmremTarget = pmrem.fromScene(envScene, 0.032);
      scene.environment = this.pmremTarget.texture;
      pmrem.dispose();
      envScene.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          obj.material?.dispose();
        }
      });

      // Rig de iluminação fotográfica de estúdio (3 pontos + kicker frontal do emblema)
      const hemi = new THREE.HemisphereLight(0xbcd8ff, 0x261a08, 0.62);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff4da, 2.55);
      keyLight.position.set(4.6, 6.4, 5.2);
      if (!this.isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 18;
        keyLight.shadow.camera.left = -2.6;
        keyLight.shadow.camera.right = 2.6;
        keyLight.shadow.camera.top = 3.6;
        keyLight.shadow.camera.bottom = -1.2;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x9ec5ff, 1.05);
      fillLight.position.set(-5.2, 3.2, 4.0);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffd67a, 1.95);
      rimLight.position.set(1.2, 4.8, -5.8);
      scene.add(rimLight);

      const emblemAccent = new THREE.DirectionalLight(0xd9f2ff, 0.92);
      emblemAccent.position.set(-0.6, 2.0, 6.2);
      scene.add(emblemAccent);

      // Luz pontual dedicada de raridade (iluminação interna ciano do Platina / violeta do Secreto / zero no Ouro)
      const rarityAccentLight = new THREE.PointLight(0x00e1ff, 0, 5.8, 1.8);
      rarityAccentLight.position.set(0, 2.0, 0.9);
      scene.add(rarityAccentLight);

      this.studioLights = { hemi, keyLight, fillLight, rimLight, emblemAccent };
      this.rarityAccentLight = rarityAccentLight;

      // Texturas procedurais compartilhadas
      this.floorGlowTextures = {
        bronze: createRarityFloorGlowTexture("bronze"),
        prata: createRarityFloorGlowTexture("prata"),
        ouro: createRarityFloorGlowTexture("ouro"),
        platina: createRarityFloorGlowTexture("platina"),
        secreto: createRarityFloorGlowTexture("secreto")
      };

      this.sharedTextures = {
        brushedRoughness: createProceduralBrushedRoughnessMap(),
        obsidianMap: createProceduralObsidianMap(),
        contactShadow: createContactShadowTexture(),
        goldFloorGlow: this.floorGlowTextures.ouro,
        sparkle: createSparkleTexture()
      };

      // Palco giratório (turntable) onde o modelo atual é montado
      this.turntable = new THREE.Group();
      scene.add(this.turntable);

      // Sombra de contato + reflexo sutil no piso sob a base hexagonal
      const shadowGeo = new THREE.PlaneGeometry(2.35, 2.35);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.sharedTextures.contactShadow,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      this.contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      this.contactShadowMesh.position.y = -0.008;
      scene.add(this.contactShadowMesh);

      const glowGeo = new THREE.PlaneGeometry(2.9, 2.9);
      glowGeo.rotateX(-Math.PI / 2);
      const glowMat = new THREE.MeshBasicMaterial({
        map: this.floorGlowTextures.ouro,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.floorGlowMesh = new THREE.Mesh(glowGeo, glowMat);
      this.floorGlowMesh.position.y = -0.014;
      scene.add(this.floorGlowMesh);

      // Partículas controladas
      this.particlesObj = buildGoldParticles3D(this.sharedTextures.sparkle, 22);
      scene.add(this.particlesObj);

      this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 45);
      this.renderer = renderer;
      this.scene = scene;
      this.available = true;
      this.lastError = null;
    } catch (err) {
      this.available = false;
      this.lastError = String(err?.message || err);
    }
  }

  setQuality(quality) {
    if (QUALITY_PRESETS[quality]) {
      this.quality = quality;
    }
  }

  getQuality() {
    return this.quality;
  }

  setLightingPreset(presetId) {
    if (LIGHTING_PRESETS[presetId]) {
      this.lightingPreset = presetId;
    }
  }

  getLightingPreset() {
    return this.lightingPreset;
  }

  applyLightingPreset(presetId = this.lightingPreset) {
    const p = LIGHTING_PRESETS[presetId] || LIGHTING_PRESETS.standard;
    if (this.renderer) {
      this.renderer.toneMappingExposure = p.exposure;
    }
    if (this.studioLights) {
      this.studioLights.hemi.intensity = p.hemi;
      this.studioLights.keyLight.intensity = p.key;
      this.studioLights.fillLight.intensity = p.fill;
      this.studioLights.rimLight.intensity = p.rim;
      this.studioLights.emblemAccent.intensity = p.emblem;
    }
  }

  getOrBuildModel(rarity = "ouro", quality = this.quality, unlockState = "unlocked") {
    const r = RARITY_FX[rarity] ? rarity : "ouro";
    const q = QUALITY_PRESETS[quality] ? quality : this.quality;
    const state = UNLOCK_VISUAL_STATES[unlockState] ? unlockState : "unlocked";
    const key = `${r}:${q}:${state}`;

    if (!this.modelCache.has(key)) {
      const preset = QUALITY_PRESETS[q] || QUALITY_PRESETS.high;
      let model;
      if (r === "ouro") {
        model = buildGoldTrophyModel3D(this.sharedTextures, { quality: q, unlockState: state });
      } else if (r === "bronze") {
        model = buildBronzeTrophyModel3D(this.sharedTextures, {
          quality: q,
          unlockState: state,
          preset,
          buildOfficialSkaleeMonogram3D
        });
      } else if (r === "prata") {
        model = buildSilverTrophyModel3D(this.sharedTextures, {
          quality: q,
          unlockState: state,
          preset,
          buildOfficialSkaleeMonogram3D
        });
      } else if (r === "platina") {
        model = buildPlatinumTrophyModel3D(this.sharedTextures, {
          quality: q,
          unlockState: state,
          preset,
          buildOfficialSkaleeMonogram3D
        });
      } else {
        model = buildSecretTrophyModel3D(this.sharedTextures, {
          quality: q,
          unlockState: state,
          preset,
          buildOfficialSkaleeMonogram3D
        });
      }
      this.modelCache.set(key, model);
    }
    return this.modelCache.get(key);
  }

  getOrBuildGoldModel(quality, locked) {
    return this.getOrBuildModel("ouro", quality, locked ? "locked" : "unlocked");
  }

  /**
   * Cálculo automático de enquadramento (Seção 10):
   * Usa Bounding Box + Bounding Sphere real do modelo completo (incluindo anéis orbitais,
   * cristais flutuantes, asas, alças e margem de animação) garantindo >= 8% de margem livre
   * em zoom 100% durante toda a rotação de 360°.
   */
  applyAutoFraming(model, aspect, { yaw = 0, pitch = 0.06, zoom = 1.0, margin = 0.095 } = {}) {
    const bounds = model.userData.bounds;
    if (!bounds) return;

    const animPad = 0.04;
    const targetY = bounds.center.y;
    const halfH = bounds.size.y * 0.5 + animPad;
    const maxHorizRadius = Math.hypot(bounds.size.x * 0.5, bounds.size.z * 0.5) + animPad;
    const fullSphereRadius = bounds.sphereRadius + animPad;

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * Math.max(0.45, aspect));

    const distV = (halfH / Math.tan(vFovRad * 0.5)) * (1 + margin * 2.1);
    const distH = (maxHorizRadius / Math.tan(hFovRad * 0.5)) * (1 + margin * 2.0);
    const distSphere = (fullSphereRadius / Math.sin(Math.min(vFovRad, hFovRad) * 0.5)) * (1 + margin * 0.45);
    const baseDistance = Math.max(distV, distH, distSphere * 0.90);

    const safeZoom = Math.max(0.75, Math.min(1.65, zoom));
    const camDist = baseDistance / safeZoom;
    const safePitch = Math.max(-0.42, Math.min(0.62, pitch));

    const camY = targetY + Math.sin(safePitch) * camDist;
    const camZ = Math.cos(safePitch) * camDist;

    this.camera.aspect = aspect;
    this.camera.position.set(0, camY, camZ);
    this.camera.lookAt(0, targetY, 0);
    this.camera.updateProjectionMatrix();

    this.turntable.rotation.set(0, yaw, 0);

    this.lastFraming = {
      width: Number(bounds.size.x.toFixed(3)),
      height: Number(bounds.size.y.toFixed(3)),
      depth: Number(bounds.size.z.toFixed(3)),
      sphereRadius: Number(bounds.sphereRadius.toFixed(3)),
      baseDistance: Number(baseDistance.toFixed(3)),
      marginPct: Math.round(margin * 100),
      triangles: bounds.triangleCount,
      meshes: bounds.meshCount
    };
  }

  renderTrophyToCanvas(rarity, targetCanvas, opts = {}) {
    if (!this.available || !this.renderer || !targetCanvas) return false;

    const t0 = performance.now();
    const safeRarity = RARITY_FX[rarity] ? rarity : "ouro";
    const {
      locked = false,
      unlockState = null,
      yaw = 0.0,
      pitch = 0.06,
      zoom = 1.0,
      time = 0,
      particles = true,
      quality = this.quality,
      lightingPreset = this.lightingPreset,
      showFloorGlow = true
    } = opts;

    const resolvedState = unlockState || (locked ? "locked" : "unlocked");
    const stateCfg = UNLOCK_VISUAL_STATES[resolvedState] || UNLOCK_VISUAL_STATES.unlocked;

    const w = targetCanvas.width;
    const h = targetCanvas.height;
    if (w <= 0 || h <= 0) return false;

    const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && preset.shadows;
    this.applyLightingPreset(lightingPreset);

    if (this.renderer.domElement.width !== w || this.renderer.domElement.height !== h) {
      this.renderer.setSize(w, h, false);
    }

    const model = this.getOrBuildModel(safeRarity, quality, resolvedState);
    if (this.activeRig !== model) {
      if (this.activeRig) this.turntable.remove(this.activeRig);
      this.turntable.add(model);
      this.activeRig = model;
    }

    // Luz pontual sutil dedicada da raridade (0 no Ouro 1.3A para preservar sua iluminação aprovada!)
    const fx = RARITY_FX[safeRarity];
    if (this.rarityAccentLight) {
      this.rarityAccentLight.color.setHex(fx.accentHex);
      this.rarityAccentLight.position.set(fx.accentPos[0], fx.accentPos[1], fx.accentPos[2]);
      const pulse = safeRarity === "platina" || safeRarity === "secreto" ? 0.92 + Math.sin(time * 2.1) * 0.12 : 1.0;
      this.rarityAccentLight.intensity = fx.accentIntensity * stateCfg.emissiveFactor * pulse;
    }

    // Animações dedicadas por raridade (suaves e dentro do envelope de bounding box!)
    if (model.userData.diamondGroup) {
      model.userData.diamondGroup.rotation.y = time * 0.45;
    }
    if (model.userData.orbitalRings) {
      for (const ring of model.userData.orbitalRings) {
        const { spinner, spinSpeed, baseTiltX, baseTiltZ } = ring.userData;
        if (spinner) spinner.rotation.z = time * spinSpeed;
        ring.rotation.x = baseTiltX + Math.sin(time * 0.7) * 0.04;
        ring.rotation.z = baseTiltZ + Math.cos(time * 0.55) * 0.03;
      }
    }
    if (model.userData.floatingShards) {
      for (const sh of model.userData.floatingShards) {
        const { baseY, baseRotY, phase } = sh.userData;
        sh.position.y = baseY + Math.sin(time * 1.45 + phase) * 0.042;
        sh.rotation.y = baseRotY + time * 0.48;
      }
    }
    if (model.userData.secretFloatGroup) {
      model.userData.secretFloatGroup.position.y =
        model.userData.secretFloatBaseY + Math.sin(time * 1.35) * 0.045;
    }
    if (model.userData.secretHalo) {
      model.userData.secretHalo.rotation.y = Math.sin(time * 0.65) * 0.12;
      model.userData.secretHalo.rotation.z = Math.cos(time * 0.5) * 0.05;
    }

    // Sombra de contato & reflexo de piso calibrado por raridade e estado de desbloqueio
    if (this.floorGlowMesh) {
      const floorTex = this.floorGlowTextures[safeRarity] || this.floorGlowTextures.ouro;
      if (this.floorGlowMesh.material.map !== floorTex) {
        this.floorGlowMesh.material.map = floorTex;
        this.floorGlowMesh.material.needsUpdate = true;
      }
      const glowScale = stateCfg.floorGlowScale;
      this.floorGlowMesh.visible = showFloorGlow && glowScale > 0.02;
      this.floorGlowMesh.material.opacity = (0.52 + Math.sin(time * 1.4) * 0.08) * glowScale;
    }

    // Partículas controladas por raridade e estado de desbloqueio
    const showParticles = Boolean(particles) && stateCfg.particlesScale > 0.02;
    if (this.particlesObj) {
      this.particlesObj.visible = showParticles;
      if (showParticles) {
        this.particlesObj.material.color.setHex(fx.particleHex);
        const { basePos, phases, count } = this.particlesObj.userData;
        const activeRatio =
          (typeof particles === "number" ? particles : preset.particleScale) * stateCfg.particlesScale;
        const drawCount = Math.max(3, Math.round(count * Math.min(1, activeRatio)));
        this.particlesObj.geometry.setDrawRange(0, drawCount);
        const attr = this.particlesObj.geometry.attributes.position;
        for (let i = 0; i < drawCount; i++) {
          const ph = phases[i];
          const bx = basePos[i * 3];
          const by = basePos[i * 3 + 1];
          const bz = basePos[i * 3 + 2];
          const rot = time * 0.16;
          const rx = bx * Math.cos(rot) - bz * Math.sin(rot);
          const rz = bx * Math.sin(rot) + bz * Math.cos(rot);
          attr.setXYZ(i, rx, by + Math.sin(time * 1.1 + ph) * 0.07, rz);
        }
        attr.needsUpdate = true;
        this.particlesObj.material.opacity = (0.56 + Math.sin(time * 2.0) * 0.14) * stateCfg.particlesScale;
      }
    }

    const aspect = w / Math.max(1, h);
    this.applyAutoFraming(model, aspect, { yaw, pitch, zoom, margin: 0.095 });

    this.renderer.render(this.scene, this.camera);

    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.renderer.domElement, 0, 0, w, h);

    this.lastRenderMs = performance.now() - t0;
    return true;
  }

  renderGoldToCanvas(targetCanvas, opts = {}) {
    return this.renderTrophyToCanvas("ouro", targetCanvas, opts);
  }

  getDiagnostics() {
    return {
      engine: "Three.js PBR Studio (Coleção Oficial 1.3B)",
      available: this.available,
      isSoftwareGl: this.isSoftwareGl,
      rendererString: this.rendererString,
      quality: this.quality,
      lightingPreset: this.lightingPreset,
      cachedModels: this.modelCache.size,
      lastRenderMs: Number(this.lastRenderMs.toFixed(2)),
      framing: this.lastFraming,
      lastError: this.lastError
    };
  }

  dispose() {
    for (const model of this.modelCache.values()) {
      model.traverse((obj) => {
        if (obj.isMesh || obj.isLineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }
    this.modelCache.clear();
    Object.values(this.floorGlowTextures).forEach((t) => t?.dispose());
    this.floorGlowTextures = {};
    Object.values(this.sharedTextures).forEach((t) => t?.dispose());
    this.sharedTextures = {};
    this.pmremTarget?.dispose();
    this.pmremTarget = null;
    this.renderer?.dispose();
    this.renderer = null;
    this.available = false;
  }
}

let sharedStudioEngine = null;

export function getTrophyStudioEngine() {
  if (!sharedStudioEngine) {
    sharedStudioEngine = new SharedThreeTrophyStudioEngine();
  }
  return sharedStudioEngine;
}

export function getStudioQualityPresets() {
  return Object.keys(QUALITY_PRESETS);
}

export function getStudioLightingPresets() {
  return Object.values(LIGHTING_PRESETS);
}
