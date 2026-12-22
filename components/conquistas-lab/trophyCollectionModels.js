/**
 * Skalee Trophy Collection 3D — Modelos Oficiais PBR (Fase 1.3B)
 *
 * Contém a modelagem tridimensional real (Three.js PBR) para:
 * - Bronze  (taça clássica em bronze escovado, cobre, alças em espiral voluta, caneluras, S oficial)
 * - Prata   (taça futurista em prata polida, detalhes azul elétrico, duas asas metálicas afiadas, S oficial)
 * - Platina (grande cristal ciano multifacetado com profundidade interna, lâminas em platina branca,
 *            dois anéis orbitais inclinados, fragmentos flutuantes, S oficial com alto contraste)
 * - Secreto (cristal obsidiana-ametista flutuante multifacetado, anel de energia violeta, ? 3D luminoso,
 *            base hexagonal com friso violeta e monograma S oficial na face frontal da base)
 *
 * Também implementa os 4 estados visuais de desbloqueio (35% / 65% / 85% / 100% de saturação)
 * preservando integralmente o Troféu Ouro 1.3A quando desbloqueado.
 */

import * as THREE from "./vendor/three-core.js";

export const UNLOCK_VISUAL_STATES = {
  locked: {
    id: "locked",
    label: "Bloqueado (35%)",
    satFactor: 0.35,
    lightScale: 0.84,
    envFactor: 0.72,
    emissiveFactor: 0.20,
    floorGlowScale: 0.16,
    particlesScale: 0
  },
  progress: {
    id: "progress",
    label: "Em progresso (65%)",
    satFactor: 0.65,
    lightScale: 0.91,
    envFactor: 0.84,
    emissiveFactor: 0.44,
    floorGlowScale: 0.36,
    particlesScale: 0.18
  },
  near: {
    id: "near",
    label: "Próximo (85%)",
    satFactor: 0.85,
    lightScale: 0.96,
    envFactor: 0.93,
    emissiveFactor: 0.72,
    floorGlowScale: 0.64,
    particlesScale: 0.48
  },
  unlocked: {
    id: "unlocked",
    label: "Desbloqueado (100%)",
    satFactor: 1.0,
    lightScale: 1.0,
    envFactor: 1.0,
    emissiveFactor: 1.0,
    floorGlowScale: 1.0,
    particlesScale: 1.0
  }
};

/**
 * Resolve o estado visual de desbloqueio a partir de um objeto troféu ou opções explícitas.
 */
export function resolveUnlockVisualState(trophyOrOpts = {}) {
  if (typeof trophyOrOpts === "string" && UNLOCK_VISUAL_STATES[trophyOrOpts]) {
    return trophyOrOpts;
  }
  const explicit = trophyOrOpts?.unlockState;
  if (explicit && UNLOCK_VISUAL_STATES[explicit]) return explicit;
  if (trophyOrOpts?.unlocked === true || trophyOrOpts?.locked === false) return "unlocked";

  const current = Number(trophyOrOpts?.current || 0);
  const target = Number(trophyOrOpts?.target || 0);
  if (target > 0 && current > 0) {
    const pct = current / target;
    if (pct >= 0.7) return "near";
    return "progress";
  }
  return "locked";
}

/**
 * Aplica dessaturação progressiva controlada (35% / 65% / 85% / 100%) a um conjunto de materiais PBR,
 * mantendo reflexos metálicos, transparência de cristais e identidade visual da raridade reconhecíveis.
 */
export function applyUnlockVisualStateToMaterialSet(matSet, unlockState = "unlocked") {
  const cfg = UNLOCK_VISUAL_STATES[unlockState] || UNLOCK_VISUAL_STATES.unlocked;
  if (cfg.id === "unlocked") return matSet;

  const hsl = { h: 0, s: 0, l: 0 };
  const skipDarkKeys = new Set(["obsidian", "blackEnamel", "enamelShadow"]);

  for (const [key, mat] of Object.entries(matSet)) {
    if (!mat || !mat.isMaterial) continue;
    if (skipDarkKeys.has(key)) continue;

    if (mat.color && mat.color.isColor) {
      mat.color.getHSL(hsl);
      const nextS = hsl.s * cfg.satFactor;
      const nextL = Math.max(0.08, Math.min(0.92, hsl.l * cfg.lightScale));
      mat.color.setHSL(hsl.h, nextS, nextL);
    }

    if (mat.emissive && mat.emissive.isColor) {
      mat.emissive.getHSL(hsl);
      mat.emissive.setHSL(hsl.h, hsl.s * Math.max(0.45, cfg.satFactor), hsl.l);
      if (typeof mat.emissiveIntensity === "number") {
        mat.emissiveIntensity *= cfg.emissiveFactor;
      }
    }

    if (typeof mat.envMapIntensity === "number") {
      mat.envMapIntensity *= cfg.envFactor;
    }

    if (typeof mat.roughness === "number") {
      // Leve aumento controlado de rugosidade quando bloqueado sem matar reflexos metálicos
      const roughBoost = (1 - cfg.satFactor) * 0.14;
      mat.roughness = Math.min(0.48, mat.roughness + roughBoost);
    }

    if (mat.isLineBasicMaterial && typeof mat.opacity === "number") {
      mat.opacity = Math.max(0.18, mat.opacity * (0.38 + cfg.satFactor * 0.62));
    }
  }

  return matSet;
}

/**
 * Base Hexagonal Escalonada em Obsidiana (Padrão Oficial da Coleção)
 * Reutiliza exatamente as proporções aprovadas no Ouro 1.3A com frisos dedicados por raridade.
 */
export function buildStandardHexBaseWithTrim3D(mats, {
  brightKey = "trimBright",
  primaryKey = "trimPrimary",
  deepKey = "trimDeep",
  obsidianKey = "obsidian",
  emissiveTrimMat = null
} = {}) {
  const baseGroup = new THREE.Group();
  baseGroup.name = "StandardHexObsidianBase";

  const brightMat = mats[brightKey] || mats.goldBright;
  const primaryMat = mats[primaryKey] || mats.goldPrimary || brightMat;
  const deepMat = mats[deepKey] || mats.goldDeep || primaryMat;
  const obsMat = mats[obsidianKey] || mats.obsidian;

  const addHexTier = (rTop, rBot, h, yBottom, mat) => {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, 6, 1, false);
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
  y = addHexTier(0.84, 0.87, 0.052, y, emissiveTrimMat || brightMat);
  y = addHexTier(0.80, 0.84, 0.022, y, deepMat);
  y = addHexTier(0.68, 0.80, 0.34, y, obsMat);
  y = addHexTier(0.695, 0.695, 0.032, y, emissiveTrimMat || brightMat);
  y = addHexTier(0.635, 0.695, 0.030, y, primaryMat);
  y = addHexTier(0.56, 0.615, 0.072, y, obsMat);
  y = addHexTier(0.51, 0.565, 0.036, y, emissiveTrimMat || brightMat);

  baseGroup.userData.topY = y;
  return baseGroup;
}

/**
 * Calcula métricas reais de Bounding Box / Bounding Sphere / triângulos de um modelo completo,
 * permitindo margem extra declarada para animações (anéis orbitais, fragmentos flutuantes, levitação).
 */
export function finalizeModelBounds(
  root,
  { animPadX = 0.04, animPadY = 0.05, animPadBottom = 0, animPadZ = 0.04 } = {}
) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  box.min.x -= animPadX;
  box.max.x += animPadX;
  box.min.y = Math.min(0, box.min.y) - animPadBottom;
  box.max.y += animPadY;
  box.min.z -= animPadZ;
  box.max.z += animPadZ;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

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
 * Materiais compartilhados do Monograma Oficial Skalee (Prata metálica + Azul elétrico oficial)
 */
function createOfficialMonogramMaterials() {
  return {
    monogramSilver: new THREE.MeshPhysicalMaterial({
      color: 0xe6edf6,
      metalness: 0.96,
      roughness: 0.14,
      clearcoat: 0.35,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55
    }),
    monogramBlue: new THREE.MeshPhysicalMaterial({
      color: 0x0088ff,
      emissive: 0x0046c8,
      emissiveIntensity: 0.38,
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
    }),
    obsidian: new THREE.MeshPhysicalMaterial({
      color: 0x0b0f18,
      metalness: 0.18,
      roughness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25
    }),
    enamelShadow: new THREE.MeshBasicMaterial({ color: 0x03050a })
  };
}

/**
 * Constrói uma gema/cristal prismático multi-facetado customizado (não-indexado para facetas nítidas)
 * Usado como base do grande cristal Platina e do monólito Secreto.
 */
function createMultiFacetedCrystalGeometry({
  sides = 6,
  tiers = [],
  topApex = [0, 2.0, 0],
  bottomApex = [0, 0.0, 0]
}) {
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const rings = tiers.map((tier) => {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + (tier.phase || 0);
      const rx = tier.rx ?? tier.r;
      const rz = tier.rz ?? tier.r;
      const jitter = tier.radialScale ? tier.radialScale[i % tier.radialScale.length] : 1.0;
      const yShift = tier.yOffset ? tier.yOffset[i % tier.yOffset.length] : 0.0;
      pts.push([
        Math.cos(a) * rx * jitter + (tier.cx || 0),
        tier.y + yShift,
        Math.sin(a) * rz * jitter + (tier.cz || 0)
      ]);
    }
    return pts;
  });

  // Base inferior convergindo ao vértice inferior
  const firstRing = rings[0];
  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    pushTri(firstRing[n], firstRing[i], bottomApex);
  }

  // Facetas laterais entre camadas
  for (let t = 0; t < rings.length - 1; t++) {
    const lower = rings[t];
    const upper = rings[t + 1];
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      pushTri(lower[i], lower[n], upper[n]);
      pushTri(lower[i], upper[n], upper[i]);
    }
  }

  // Coroa superior convergindo ao ápice superior
  const lastRing = rings[rings.length - 1];
  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    pushTri(lastRing[i], lastRing[n], topApex);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/* ==========================================================================
   1. TROFÉU BRONZE (Fiel à referência — primeiro troféu da esquerda)
   ========================================================================== */
export function buildBronzeTrophyModel3D(
  sharedTextures,
  { quality = "high", unlockState = "unlocked", preset, buildOfficialSkaleeMonogram3D } = {}
) {
  const latheSegs = preset?.latheSegs || 48;
  const bevelSegs = preset?.bevelSegs || 2;
  const baseMats = createOfficialMonogramMaterials();
  if (sharedTextures?.obsidianMap) {
    baseMats.obsidian.map = sharedTextures.obsidianMap;
  }

  const mats = applyUnlockVisualStateToMaterialSet(
    {
      ...baseMats,
      trimPrimary: new THREE.MeshPhysicalMaterial({
        color: 0xc27245,
        metalness: 0.96,
        roughness: 0.22,
        roughnessMap: sharedTextures?.brushedRoughness || null,
        clearcoat: 0.24,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.44,
        side: THREE.DoubleSide
      }),
      trimBright: new THREE.MeshPhysicalMaterial({
        color: 0xe89e6e,
        metalness: 0.98,
        roughness: 0.14,
        clearcoat: 0.34,
        clearcoatRoughness: 0.10,
        envMapIntensity: 1.58,
        side: THREE.DoubleSide
      }),
      trimDeep: new THREE.MeshPhysicalMaterial({
        color: 0x7c3f1d,
        metalness: 0.92,
        roughness: 0.28,
        roughnessMap: sharedTextures?.brushedRoughness || null,
        envMapIntensity: 1.28,
        side: THREE.DoubleSide
      }),
      copperInterior: new THREE.MeshStandardMaterial({
        color: 0x4d2410,
        metalness: 0.85,
        roughness: 0.34,
        envMapIntensity: 1.0,
        side: THREE.DoubleSide
      })
    },
    unlockState
  );

  const root = new THREE.Group();
  root.name = `SkaleeBronzeTrophy3D_${quality}_${unlockState}`;

  // 1. Base Hexagonal Escalonada em Obsidiana com frisos em bronze/cobre
  const hexBase = buildStandardHexBaseWithTrim3D(mats);
  root.add(hexBase);
  const baseTopY = hexBase.userData.topY;

  // 2. Haste clássica torneada em bronze com nó central e anéis em cobre
  const stemProfile = [
    new THREE.Vector2(0.45, 0.0),
    new THREE.Vector2(0.47, 0.028),
    new THREE.Vector2(0.41, 0.068),
    new THREE.Vector2(0.32, 0.115),
    new THREE.Vector2(0.22, 0.18),
    new THREE.Vector2(0.155, 0.27),
    new THREE.Vector2(0.14, 0.36),
    new THREE.Vector2(0.22, 0.415),
    new THREE.Vector2(0.24, 0.455),
    new THREE.Vector2(0.19, 0.495),
    new THREE.Vector2(0.145, 0.545),
    new THREE.Vector2(0.21, 0.61),
    new THREE.Vector2(0.175, 0.665),
    new THREE.Vector2(0.24, 0.72)
  ];
  const stemGeo = new THREE.LatheGeometry(stemProfile, latheSegs);
  stemGeo.computeVertexNormals();
  const stemMesh = new THREE.Mesh(stemGeo, mats.trimPrimary);
  stemMesh.position.y = baseTopY;
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  root.add(stemMesh);

  const addRing = (r, tube, yPos, mat = mats.trimBright) => {
    const g = new THREE.TorusGeometry(r, tube, 12, latheSegs);
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.y = yPos;
    root.add(m);
  };
  addRing(0.44, 0.018, baseTopY + 0.03, mats.trimBright);
  addRing(0.23, 0.020, baseTopY + 0.455, mats.trimBright);
  addRing(0.205, 0.016, baseTopY + 0.61, mats.trimBright);

  // 3. Taça Clássica em Bronze Escovado com parede dupla real e cavidade interna
  const cupBaseY = baseTopY + 0.69;
  const cupProfile = [
    new THREE.Vector2(0.20, 0.0),
    new THREE.Vector2(0.36, 0.065),
    new THREE.Vector2(0.51, 0.175),
    new THREE.Vector2(0.61, 0.33),
    new THREE.Vector2(0.65, 0.48),
    new THREE.Vector2(0.67, 0.72),
    new THREE.Vector2(0.71, 0.96),
    new THREE.Vector2(0.76, 1.07),
    // Borda superior clássica enrolada
    new THREE.Vector2(0.81, 1.12),
    new THREE.Vector2(0.80, 1.175),
    new THREE.Vector2(0.73, 1.195),
    // Interior escavado real
    new THREE.Vector2(0.66, 1.14),
    new THREE.Vector2(0.60, 0.82),
    new THREE.Vector2(0.48, 0.38),
    new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.0, 0.11)
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, latheSegs);
  cupGeo.computeVertexNormals();
  const cupMesh = new THREE.Mesh(cupGeo, mats.trimPrimary);
  cupMesh.position.y = cupBaseY;
  cupMesh.castShadow = true;
  cupMesh.receiveShadow = true;
  root.add(cupMesh);

  // Anéis horizontais moldurados separando o bojo canelado inferior da parede lisa superior
  addRing(0.785, 0.028, cupBaseY + 1.145, mats.trimBright);
  addRing(0.725, 0.017, cupBaseY + 1.04, mats.trimDeep);
  addRing(0.658, 0.022, cupBaseY + 0.47, mats.trimBright);
  addRing(0.642, 0.016, cupBaseY + 0.425, mats.trimDeep);

  // 4. Relevos verticais (caneluras/gadrooning) esculpidos na parte inferior da taça (360°)
  const fluteCount = quality === "low" ? 14 : 22;
  const fluteGeo = new THREE.CapsuleGeometry(0.036, 0.27, 4, 8);
  for (let i = 0; i < fluteCount; i++) {
    const a = (i / fluteCount) * Math.PI * 2;
    const flute = new THREE.Mesh(fluteGeo, i % 2 === 0 ? mats.trimBright : mats.trimPrimary);
    const r = 0.54;
    flute.position.set(Math.sin(a) * r, cupBaseY + 0.25, Math.cos(a) * r);
    flute.lookAt(Math.sin(a) * 2.2, cupBaseY + 0.08, Math.cos(a) * 2.2);
    flute.rotation.x += 0.44;
    flute.castShadow = true;
    root.add(flute);
  }

  // 5. Duas Alças Curvas Ornamentais com Extremidades em Espiral (Volutas em Bronze/Cobre)
  const buildBronzeScrollHandle = (side) => {
    const hGroup = new THREE.Group();
    const s = side;

    // Curva principal em C/S com espiral superior e espiral inferior encostada no bojo canelado
    const mainCurve = new THREE.CatmullRomCurve3([
      // Espiral superior (enrolada para dentro acima da borda)
      new THREE.Vector3(0.84 * s, cupBaseY + 1.02, 0),
      new THREE.Vector3(0.92 * s, cupBaseY + 1.11, 0),
      new THREE.Vector3(1.04 * s, cupBaseY + 1.13, 0),
      new THREE.Vector3(1.14 * s, cupBaseY + 1.02, 0),
      new THREE.Vector3(1.13 * s, cupBaseY + 0.80, 0),
      new THREE.Vector3(1.01 * s, cupBaseY + 0.57, 0),
      new THREE.Vector3(0.84 * s, cupBaseY + 0.39, 0),
      // Espiral inferior encaixada junto às caneluras
      new THREE.Vector3(0.75 * s, cupBaseY + 0.27, 0),
      new THREE.Vector3(0.82 * s, cupBaseY + 0.20, 0),
      new THREE.Vector3(0.87 * s, cupBaseY + 0.25, 0)
    ]);
    const mainTubeGeo = new THREE.TubeGeometry(mainCurve, quality === "low" ? 28 : 42, 0.056, 12, false);
    const mainTube = new THREE.Mesh(mainTubeGeo, mats.trimPrimary);
    mainTube.castShadow = true;
    mainTube.receiveShadow = true;
    hGroup.add(mainTube);

    // Crista metálica chanfrada em cobre claro acompanhando o contorno externo da alça
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.88 * s, cupBaseY + 1.09, 0.015),
      new THREE.Vector3(1.06 * s, cupBaseY + 1.155, 0.015),
      new THREE.Vector3(1.175 * s, cupBaseY + 1.01, 0.015),
      new THREE.Vector3(1.155 * s, cupBaseY + 0.78, 0.015),
      new THREE.Vector3(1.02 * s, cupBaseY + 0.55, 0.015),
      new THREE.Vector3(0.82 * s, cupBaseY + 0.35, 0.015)
    ]);
    const crestGeo = new THREE.TubeGeometry(crestCurve, quality === "low" ? 20 : 30, 0.025, 8, false);
    hGroup.add(new THREE.Mesh(crestGeo, mats.trimBright));

    const crestBack = new THREE.Mesh(crestGeo.clone(), mats.trimBright);
    crestBack.position.z = -0.03;
    hGroup.add(crestBack);

    // Conexão estrutural da alça ao lábio superior da taça + botão esférico na espiral
    const attachCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.70 * s, cupBaseY + 1.04, 0),
      new THREE.Vector3(0.83 * s, cupBaseY + 1.04, 0),
      new THREE.Vector3(0.92 * s, cupBaseY + 1.00, 0)
    ]);
    hGroup.add(new THREE.Mesh(new THREE.TubeGeometry(attachCurve, 12, 0.044, 9, false), mats.trimDeep));

    const upperScrollCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), mats.trimBright);
    upperScrollCap.position.set(0.86 * s, cupBaseY + 1.00, 0);
    hGroup.add(upperScrollCap);

    const lowerScrollCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), mats.trimBright);
    lowerScrollCap.position.set(0.84 * s, cupBaseY + 0.25, 0);
    hGroup.add(lowerScrollCap);

    return hGroup;
  };
  root.add(buildBronzeScrollHandle(1));
  root.add(buildBronzeScrollHandle(-1));

  // 6. Monograma Oficial Skalee em alto-relevo centralizado no bojo frontal (inclinado +X acompanhando a abertura da taça)
  const monogramMount = new THREE.Group();
  const bronzePlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.20, 0.09, 6).rotateX(Math.PI / 2),
    mats.trimDeep
  );
  bronzePlinth.position.z = -0.042;
  monogramMount.add(bronzePlinth);

  const monogram = buildOfficialSkaleeMonogram3D(mats, { scale: 0.29, bevelSegs });
  monogramMount.add(monogram);
  monogramMount.position.set(0, cupBaseY + 0.76, 0.728);
  monogramMount.rotation.x = 0.135;
  root.add(monogramMount);

  // Ornamento traseiro discreto em cobre (garante riqueza na visão traseira 180°)
  const backMedal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.21, 0.04, 6).rotateX(Math.PI / 2),
    mats.trimBright
  );
  backMedal.position.set(0, cupBaseY + 0.76, -0.685);
  root.add(backMedal);

  return finalizeModelBounds(root, { animPadX: 0.05, animPadY: 0.05, animPadZ: 0.05 });
}

/* ==========================================================================
   2. TROFÉU PRATA (Fiel à referência — segundo troféu da esquerda)
   ========================================================================== */
export function buildSilverTrophyModel3D(
  sharedTextures,
  { quality = "high", unlockState = "unlocked", preset, buildOfficialSkaleeMonogram3D } = {}
) {
  const latheSegs = preset?.latheSegs || 48;
  const bevelSegs = preset?.bevelSegs || 2;
  const baseMats = createOfficialMonogramMaterials();
  if (sharedTextures?.obsidianMap) {
    baseMats.obsidian.map = sharedTextures.obsidianMap;
  }

  const mats = applyUnlockVisualStateToMaterialSet(
    {
      ...baseMats,
      trimPrimary: new THREE.MeshPhysicalMaterial({
        color: 0xd5dfec,
        metalness: 0.98,
        roughness: 0.14,
        roughnessMap: sharedTextures?.brushedRoughness || null,
        clearcoat: 0.42,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.62,
        side: THREE.DoubleSide
      }),
      trimBright: new THREE.MeshPhysicalMaterial({
        color: 0xf4f8ff,
        metalness: 1.0,
        roughness: 0.08,
        clearcoat: 0.55,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.78,
        side: THREE.DoubleSide
      }),
      trimDeep: new THREE.MeshPhysicalMaterial({
        color: 0x7c8ca3,
        metalness: 0.94,
        roughness: 0.22,
        envMapIntensity: 1.35,
        side: THREE.DoubleSide
      }),
      electricBlueInlay: new THREE.MeshPhysicalMaterial({
        color: 0x007cff,
        emissive: 0x0044cc,
        emissiveIntensity: 0.72,
        metalness: 0.42,
        roughness: 0.09,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.85,
        flatShading: true
      }),
      cupInteriorDark: new THREE.MeshStandardMaterial({
        color: 0x162235,
        metalness: 0.75,
        roughness: 0.28,
        side: THREE.DoubleSide
      })
    },
    unlockState
  );

  const root = new THREE.Group();
  root.name = `SkaleeSilverTrophy3D_${quality}_${unlockState}`;

  // 1. Base Hexagonal Escalonada em Obsidiana com frisos em prata polida
  const hexBase = buildStandardHexBaseWithTrim3D(mats);
  root.add(hexBase);
  const baseTopY = hexBase.userData.topY;

  // 2. Haste tecnológica em prata escovada e cromo espelhado
  const stemProfile = [
    new THREE.Vector2(0.45, 0.0),
    new THREE.Vector2(0.46, 0.032),
    new THREE.Vector2(0.37, 0.085),
    new THREE.Vector2(0.25, 0.16),
    new THREE.Vector2(0.165, 0.28),
    new THREE.Vector2(0.145, 0.42),
    new THREE.Vector2(0.195, 0.54),
    new THREE.Vector2(0.28, 0.66)
  ];
  const stemGeo = new THREE.LatheGeometry(stemProfile, latheSegs);
  stemGeo.computeVertexNormals();
  const stemMesh = new THREE.Mesh(stemGeo, mats.trimPrimary);
  stemMesh.position.y = baseTopY;
  stemMesh.castShadow = true;
  stemMesh.receiveShadow = true;
  root.add(stemMesh);

  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.43, 0.018, 12, latheSegs).rotateX(Math.PI / 2),
    mats.trimBright
  );
  collarRing.position.y = baseTopY + 0.032;
  root.add(collarRing);

  const midSilverRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.018, 10, latheSegs).rotateX(Math.PI / 2),
    mats.trimBright
  );
  midSilverRing.position.y = baseTopY + 0.46;
  root.add(midSilverRing);

  // 3. Corpo de Taça Futurista em Prata Polida (perfil cônico refinado + borda chanfrada + cavidade real)
  const cupBaseY = baseTopY + 0.62;
  const cupProfile = [
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.32, 0.18),
    new THREE.Vector2(0.44, 0.44),
    new THREE.Vector2(0.55, 0.76),
    new THREE.Vector2(0.64, 1.12),
    new THREE.Vector2(0.71, 1.38),
    // Borda superior afiada tecnológica
    new THREE.Vector2(0.75, 1.44),
    new THREE.Vector2(0.71, 1.48),
    new THREE.Vector2(0.64, 1.44),
    // Cavidade interna
    new THREE.Vector2(0.56, 1.12),
    new THREE.Vector2(0.44, 0.64),
    new THREE.Vector2(0.26, 0.24),
    new THREE.Vector2(0.0, 0.18)
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, latheSegs);
  cupGeo.computeVertexNormals();
  const cupMesh = new THREE.Mesh(cupGeo, mats.trimPrimary);
  cupMesh.position.y = cupBaseY;
  cupMesh.castShadow = true;
  cupMesh.receiveShadow = true;
  root.add(cupMesh);

  // Borda superior espelhada + friso arquitetônico
  const topRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.024, 12, latheSegs).rotateX(Math.PI / 2),
    mats.trimBright
  );
  topRim.position.y = cupBaseY + 1.445;
  root.add(topRim);

  // 4. Duas Asas Laterais Metálicas Afiadas em Prata + Incrustações em Azul Elétrico (Fiel à referência!)
  const buildSilverBladeWing = (side) => {
    const group = new THREE.Group();

    // Lâmina externa alta e pontiaguda (curva ascendente geométrica)
    const outerBladeShape = new THREE.Shape();
    outerBladeShape.moveTo(0.0, 0.0);
    outerBladeShape.lineTo(0.18, 0.16);
    outerBladeShape.lineTo(0.46, 0.78);
    outerBladeShape.lineTo(0.56, 1.36);
    outerBladeShape.lineTo(0.36, 1.06);
    outerBladeShape.lineTo(0.24, 0.64);
    outerBladeShape.lineTo(0.04, 0.18);
    outerBladeShape.closePath();

    const outerGeo = new THREE.ExtrudeGeometry(outerBladeShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.026,
      bevelSize: 0.018,
      bevelSegments: bevelSegs
    });
    outerGeo.translate(0, 0, -0.042);

    // Enverga suavemente para trás dando volume 3D impecável em 360°
    const pos = outerGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      pos.setZ(i, z - Math.pow(Math.max(0, x), 1.4) * 0.24 - y * 0.04);
    }
    pos.needsUpdate = true;
    outerGeo.computeVertexNormals();

    const outerBlade = new THREE.Mesh(outerGeo, mats.trimBright);
    outerBlade.castShadow = true;
    outerBlade.receiveShadow = true;
    group.add(outerBlade);

    // Lâmina secundária frontal em degrau afiado (perfil duplo característico da referência!)
    const innerBladeShape = new THREE.Shape();
    innerBladeShape.moveTo(-0.04, 0.10);
    innerBladeShape.lineTo(0.14, 0.30);
    innerBladeShape.lineTo(0.38, 1.08);
    innerBladeShape.lineTo(0.48, 1.54);
    innerBladeShape.lineTo(0.26, 1.24);
    innerBladeShape.lineTo(0.10, 0.68);
    innerBladeShape.lineTo(-0.06, 0.24);
    innerBladeShape.closePath();

    const innerGeo = new THREE.ExtrudeGeometry(innerBladeShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.016,
      bevelSegments: bevelSegs
    });
    innerGeo.translate(0, 0, -0.045);
    const ipos = innerGeo.attributes.position;
    for (let i = 0; i < ipos.count; i++) {
      const x = ipos.getX(i);
      const z = ipos.getZ(i);
      ipos.setZ(i, z + 0.055 - Math.pow(Math.max(0, x), 1.35) * 0.16);
    }
    ipos.needsUpdate = true;
    innerGeo.computeVertexNormals();

    const innerBlade = new THREE.Mesh(innerGeo, mats.trimPrimary);
    innerBlade.castShadow = true;
    group.add(innerBlade);

    // Painel facetado azul elétrico luminoso embutido entre a taça e as lâminas de prata!
    const blueShape = new THREE.Shape();
    blueShape.moveTo(0.02, 0.26);
    blueShape.lineTo(0.18, 0.48);
    blueShape.lineTo(0.34, 1.12);
    blueShape.lineTo(0.22, 1.22);
    blueShape.lineTo(0.07, 0.72);
    blueShape.lineTo(-0.02, 0.36);
    blueShape.closePath();

    const blueGeo = new THREE.ExtrudeGeometry(blueShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.012,
      bevelSegments: 1
    });
    blueGeo.translate(0, 0, -0.055);
    const blueMesh = new THREE.Mesh(blueGeo, mats.electricBlueInlay);
    blueMesh.position.set(0.04, 0.02, 0.01);
    group.add(blueMesh);

    if (side < 0) {
      group.scale.x = -1;
    }
    return group;
  };

  const rightWing = buildSilverBladeWing(1);
  rightWing.position.set(0.45, cupBaseY + 0.08, 0.0);
  root.add(rightWing);

  const leftWing = buildSilverBladeWing(-1);
  leftWing.position.set(-0.45, cupBaseY + 0.08, 0.0);
  root.add(leftWing);

  // Costela traseira metálica central com filete azul elétrico (beleza 360°)
  const backSpine = new THREE.Mesh(
    new THREE.BoxGeometry(0.10, 0.92, 0.07),
    mats.trimBright
  );
  backSpine.position.set(0, cupBaseY + 0.80, -0.575);
  backSpine.rotation.x = -0.26;
  root.add(backSpine);

  const backBlueStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.74, 0.04),
    mats.electricBlueInlay
  );
  backBlueStrip.position.set(0, cupBaseY + 0.80, -0.605);
  backBlueStrip.rotation.x = -0.26;
  root.add(backBlueStrip);

  // 5. Monograma Oficial Skalee em alto-relevo destacado na face frontal da taça (inclinado +X seguindo o cone da taça)
  const silverMonogramMount = new THREE.Group();
  const silverPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 0.085, 6).rotateX(Math.PI / 2),
    mats.trimDeep
  );
  silverPlinth.position.z = -0.04;
  silverMonogramMount.add(silverPlinth);

  const monogram = buildOfficialSkaleeMonogram3D(mats, { scale: 0.36, bevelSegs });
  silverMonogramMount.add(monogram);
  silverMonogramMount.position.set(0, cupBaseY + 0.92, 0.625);
  silverMonogramMount.rotation.x = 0.278;
  root.add(silverMonogramMount);

  return finalizeModelBounds(root, { animPadX: 0.06, animPadY: 0.17, animPadBottom: 0.17, animPadZ: 0.06 });
}

/* ==========================================================================
   3. TROFÉU PLATINA (DESTAQUE MÁXIMO DA COLEÇÃO PRINCIPAL — FASE 1.3B)
   Grande cristal central azul-ciano multifacetado com profundidade interna,
   transparência controlada, reflexos prismáticos, estrutura em platina branca
   polida com hastes pontiagudas, dois anéis orbitais 3D inclinados e
   fragmentos de cristal flutuantes.
   ========================================================================== */
export function buildPlatinumTrophyModel3D(
  sharedTextures,
  { quality = "high", unlockState = "unlocked", preset, buildOfficialSkaleeMonogram3D } = {}
) {
  const latheSegs = preset?.latheSegs || 48;
  const bevelSegs = preset?.bevelSegs || 2;
  const baseMats = createOfficialMonogramMaterials();
  if (sharedTextures?.obsidianMap) {
    baseMats.obsidian.map = sharedTextures.obsidianMap;
  }

  const mats = applyUnlockVisualStateToMaterialSet(
    {
      ...baseMats,
      trimPrimary: new THREE.MeshPhysicalMaterial({
        color: 0xe6effa,
        metalness: 0.99,
        roughness: 0.11,
        roughnessMap: sharedTextures?.brushedRoughness || null,
        clearcoat: 0.58,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.78,
        side: THREE.DoubleSide
      }),
      trimBright: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 1.0,
        roughness: 0.06,
        clearcoat: 0.72,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.95,
        side: THREE.DoubleSide
      }),
      trimDeep: new THREE.MeshPhysicalMaterial({
        color: 0x9ab0cc,
        metalness: 0.95,
        roughness: 0.18,
        envMapIntensity: 1.48,
        side: THREE.DoubleSide
      }),
      // Camada externa do cristal azul-ciano: transparência controlada + iridescência prismática + facetas planas
      crystalOuter: new THREE.MeshPhysicalMaterial({
        color: 0x56e4ff,
        emissive: 0x0066ad,
        emissiveIntensity: 0.24,
        metalness: 0.12,
        roughness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        ior: 2.15,
        reflectivity: 1.0,
        iridescence: 0.92,
        iridescenceIOR: 1.42,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
        flatShading: true,
        envMapIntensity: 2.35
      }),
      // Camada intermediária refrativa (profundidade azul-safira/turquesa interna)
      crystalMid: new THREE.MeshPhysicalMaterial({
        color: 0x00b4ff,
        emissive: 0x0077d4,
        emissiveIntensity: 0.52,
        metalness: 0.18,
        roughness: 0.09,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        flatShading: true,
        envMapIntensity: 1.8
      }),
      // Núcleo interno ciano radiante (garante profundidade óptica real em 360°)
      crystalInnerCore: new THREE.MeshStandardMaterial({
        color: 0x8ef8ff,
        emissive: 0x00e1ff,
        emissiveIntensity: 1.35,
        metalness: 0.08,
        roughness: 0.14,
        flatShading: true
      }),
      // Veios internos prismáticos luminosos
      crystalVein: new THREE.MeshBasicMaterial({
        color: 0xb8f8ff,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      }),
      // Arestas prismáticas nítidas do cristal
      crystalEdge: new THREE.LineBasicMaterial({
        color: 0xd8fcff,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending
      }),
      // Fragmentos menores de cristal flutuantes
      shardCrystal: new THREE.MeshPhysicalMaterial({
        color: 0x7ef0ff,
        emissive: 0x00a2e8,
        emissiveIntensity: 0.62,
        metalness: 0.16,
        roughness: 0.06,
        clearcoat: 1.0,
        iridescence: 0.85,
        transparent: true,
        opacity: 0.86,
        flatShading: true,
        envMapIntensity: 2.1
      }),
      // Filamento ciano sutil nos anéis orbitais e soquete do cristal
      cyanEnergyRim: new THREE.MeshStandardMaterial({
        color: 0x9cf7ff,
        emissive: 0x00d9ff,
        emissiveIntensity: 1.45,
        metalness: 0.25,
        roughness: 0.12
      }),
      // Placa flutuante obsidiana atrás do S oficial para contraste impecável sobre o cristal ciano
      emblemContrastBacking: new THREE.MeshPhysicalMaterial({
        color: 0x050b18,
        metalness: 0.24,
        roughness: 0.16,
        clearcoat: 0.9,
        envMapIntensity: 1.2
      })
    },
    unlockState
  );

  const root = new THREE.Group();
  root.name = `SkaleePlatinumTrophy3D_${quality}_${unlockState}`;

  // 1. Base Hexagonal Escalonada em Obsidiana com frisos em Platina Branca Polida
  const hexBase = buildStandardHexBaseWithTrim3D(mats);
  root.add(hexBase);
  const baseTopY = hexBase.userData.topY;

  // 2. Pedestal Esculpido em Platina Branca Polida (transição fluida da base para as hastes)
  const cradleProfile = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.47, 0.032),
    new THREE.Vector2(0.40, 0.085),
    new THREE.Vector2(0.28, 0.16),
    new THREE.Vector2(0.22, 0.29),
    new THREE.Vector2(0.24, 0.44),
    new THREE.Vector2(0.35, 0.58),
    new THREE.Vector2(0.43, 0.68),
    new THREE.Vector2(0.36, 0.72),
    new THREE.Vector2(0.24, 0.62),
    new THREE.Vector2(0.0, 0.56)
  ];
  const cradleGeo = new THREE.LatheGeometry(cradleProfile, latheSegs);
  cradleGeo.computeVertexNormals();
  const cradleMesh = new THREE.Mesh(cradleGeo, mats.trimPrimary);
  cradleMesh.position.y = baseTopY;
  cradleMesh.castShadow = true;
  cradleMesh.receiveShadow = true;
  root.add(cradleMesh);

  // Colar brilhante na base + anel energético ciano sob a raiz do cristal
  const basePlatRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.020, 12, latheSegs).rotateX(Math.PI / 2),
    mats.trimBright
  );
  basePlatRing.position.y = baseTopY + 0.034;
  root.add(basePlatRing);

  const socketGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.022, 10, 32).rotateX(Math.PI / 2),
    mats.cyanEnergyRim
  );
  socketGlowRing.position.y = baseTopY + 0.60;
  root.add(socketGlowRing);

  // 3. Grande Cristal Central Azul-Ciano Multifacetado (4 camadas ópticas + arestas prismáticas)
  const crystalGroup = new THREE.Group();
  crystalGroup.position.set(0, baseTopY + 0.56, 0);

  const outerCrystalGeo = createMultiFacetedCrystalGeometry({
    sides: 8,
    bottomApex: [0, 0.02, 0],
    topApex: [0.06, 2.24, 0.02], // Ápice lapidado ligeiramente assimétrico como quartzo nobre na referência
    tiers: [
      {
        y: 0.38,
        rx: 0.34,
        rz: 0.28,
        phase: Math.PI / 8,
        radialScale: [1.0, 0.94, 1.06, 0.95, 1.0, 0.94, 1.04, 0.96]
      },
      {
        y: 1.08,
        rx: 0.56,
        rz: 0.44,
        phase: Math.PI / 8,
        radialScale: [1.06, 0.95, 1.02, 0.94, 1.04, 0.95, 1.02, 0.94],
        yOffset: [0.04, -0.02, 0.06, -0.01, 0.03, -0.03, 0.05, 0.0]
      },
      {
        y: 1.68,
        rx: 0.50,
        rz: 0.39,
        phase: Math.PI / 8,
        radialScale: [1.04, 0.92, 1.05, 0.92, 1.02, 0.94, 1.04, 0.92],
        yOffset: [0.08, 0.02, -0.04, -0.08, -0.05, 0.02, 0.06, 0.10]
      },
      {
        y: 2.02,
        rx: 0.24,
        rz: 0.20,
        cx: 0.04,
        phase: 0,
        yOffset: [0.05, 0.02, -0.03, -0.05, -0.02, 0.02, 0.04, 0.06]
      }
    ]
  });

  // 3a. Núcleo interno ciano luminoso (menor, cria profundidade óptica vibrante)
  const innerCoreGeo = outerCrystalGeo.clone();
  innerCoreGeo.scale(0.46, 0.72, 0.46);
  const innerCoreMesh = new THREE.Mesh(innerCoreGeo, mats.crystalInnerCore);
  innerCoreMesh.position.y = 0.28;
  innerCoreMesh.renderOrder = 1;
  crystalGroup.add(innerCoreMesh);

  // 3b. Planos internos refrativos em cruz (brilho prismático interno visível ao girar 360°)
  for (let i = 0; i < 3; i++) {
    const veinGeo = new THREE.PlaneGeometry(0.42, 1.48);
    const vein = new THREE.Mesh(veinGeo, mats.crystalVein);
    vein.position.set(0, 1.08, 0);
    vein.rotation.y = (i / 3) * Math.PI + 0.3;
    vein.rotation.z = (i - 1) * 0.10;
    vein.renderOrder = 2;
    crystalGroup.add(vein);
  }

  // 3c. Camada intermediária azul-turquesa rotacionada (cria múltiplas facetas internas!)
  const midCrystalGeo = outerCrystalGeo.clone();
  midCrystalGeo.scale(0.76, 0.87, 0.76);
  const midCrystalMesh = new THREE.Mesh(midCrystalGeo, mats.crystalMid);
  midCrystalMesh.position.y = 0.14;
  midCrystalMesh.rotation.y = 0.26;
  midCrystalMesh.renderOrder = 3;
  crystalGroup.add(midCrystalMesh);

  // 3d. Casca externa lapidada prismática + arestas luminosas nítidas
  const outerCrystalMesh = new THREE.Mesh(outerCrystalGeo, mats.crystalOuter);
  outerCrystalMesh.renderOrder = 4;
  crystalGroup.add(outerCrystalMesh);

  const edgeGeo = new THREE.EdgesGeometry(outerCrystalGeo, 11);
  const edgeLines = new THREE.LineSegments(edgeGeo, mats.crystalEdge);
  edgeLines.renderOrder = 5;
  crystalGroup.add(edgeLines);

  root.add(crystalGroup);
  root.userData.platinumCrystalCore = innerCoreMesh;

  // 4. Estrutura Externa em Platina Branca Polida — Duas Hastes Laterais Curvas e Pontiagudas (+ suporte traseiro)
  const buildPlatinumSideBlade = (side) => {
    const bGroup = new THREE.Group();

    // Haste principal em crescente curvo pontiagudo abraçando o cristal (fiel à referência!)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.04, 0.0);
    bladeShape.quadraticCurveTo(0.32, 0.28, 0.56, 0.82);
    bladeShape.quadraticCurveTo(0.74, 1.38, 0.42, 2.02); // Ponta alta curva e afiada
    bladeShape.quadraticCurveTo(0.56, 1.44, 0.40, 0.92);
    bladeShape.quadraticCurveTo(0.24, 0.46, -0.02, 0.16);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.022,
      bevelSegments: bevelSegs,
      curveSegments: 16
    });
    bladeGeo.translate(0, 0, -0.055);

    // Envergadura tridimensional real ao redor do cristal
    const pos = bladeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const sweepZ = -Math.sin((y / 2.02) * Math.PI) * 0.12 - Math.max(0, x) * 0.14;
      pos.setZ(i, z + sweepZ);
    }
    pos.needsUpdate = true;
    bladeGeo.computeVertexNormals();

    const mainBlade = new THREE.Mesh(bladeGeo, mats.trimBright);
    mainBlade.castShadow = true;
    mainBlade.receiveShadow = true;
    bGroup.add(mainBlade);

    // Garra metálica interna secundária mais próxima do cristal (cria camadas luxuosas de platina)
    const clawShape = new THREE.Shape();
    clawShape.moveTo(-0.02, 0.18);
    clawShape.quadraticCurveTo(0.22, 0.48, 0.34, 0.96);
    clawShape.quadraticCurveTo(0.38, 1.28, 0.24, 1.56);
    clawShape.quadraticCurveTo(0.28, 1.18, 0.18, 0.84);
    clawShape.quadraticCurveTo(0.10, 0.50, -0.05, 0.30);
    clawShape.closePath();

    const clawGeo = new THREE.ExtrudeGeometry(clawShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.020,
      bevelSize: 0.015,
      bevelSegments: Math.max(1, bevelSegs - 1),
      curveSegments: 14
    });
    clawGeo.translate(0, 0, -0.037);
    const clawMesh = new THREE.Mesh(clawGeo, mats.trimPrimary);
    clawMesh.position.set(0.02, 0.04, 0.12);
    clawMesh.rotation.y = -0.22;
    bGroup.add(clawMesh);

    if (side < 0) {
      bGroup.scale.x = -1;
    }
    return bGroup;
  };

  const platRightBlade = buildPlatinumSideBlade(1);
  platRightBlade.position.set(0.28, baseTopY + 0.36, 0.02);
  root.add(platRightBlade);

  const platLeftBlade = buildPlatinumSideBlade(-1);
  platLeftBlade.position.set(-0.28, baseTopY + 0.36, 0.02);
  root.add(platLeftBlade);

  // Espinha dorsal traseira em platina branca (elegância em visão traseira 180°)
  const rearSpineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, baseTopY + 0.44, -0.24),
    new THREE.Vector3(0, baseTopY + 0.96, -0.46),
    new THREE.Vector3(0, baseTopY + 1.62, -0.48),
    new THREE.Vector3(0, baseTopY + 2.18, -0.32)
  ]);
  const rearSpine = new THREE.Mesh(
    new THREE.TubeGeometry(rearSpineCurve, 22, 0.046, 10, false),
    mats.trimBright
  );
  root.add(rearSpine);

  // 5. Dois Anéis Orbitais Tridimensionais Inclinados em Platina Polida (animados em tempo real!)
  const ringPivot = new THREE.Group();
  ringPivot.position.set(0, baseTopY + 1.30, 0);

  const makeOrbitalRing = (radius, tube, tiltX, tiltY, tiltZ, spinSpeed) => {
    const holder = new THREE.Group();
    holder.rotation.set(tiltX, tiltY, tiltZ);

    const spinner = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(radius, tube, 14, quality === "low" ? 40 : 64);
    ringGeo.scale(1.06, 0.88, 1.0); // Ligeira elipse dinâmica como na referência
    const ringMesh = new THREE.Mesh(ringGeo, mats.trimBright);
    ringMesh.castShadow = true;
    spinner.add(ringMesh);

    // Filete ciano discreto na borda interna do anel orbital
    const innerFilamentGeo = new THREE.TorusGeometry(radius - tube * 1.15, tube * 0.34, 8, quality === "low" ? 32 : 48);
    innerFilamentGeo.scale(1.06, 0.88, 1.0);
    const filament = new THREE.Mesh(innerFilamentGeo, mats.cyanEnergyRim);
    spinner.add(filament);

    holder.add(spinner);
    holder.userData = { spinner, spinSpeed, baseTiltX: tiltX, baseTiltZ: tiltZ };
    return holder;
  };

  const orbitalRing1 = makeOrbitalRing(0.84, 0.025, 1.12, 0.16, 0.34, 0.42);
  const orbitalRing2 = makeOrbitalRing(0.92, 0.021, 1.24, -0.22, -0.30, -0.34);
  ringPivot.add(orbitalRing1, orbitalRing2);
  root.add(ringPivot);
  root.userData.orbitalRings = [orbitalRing1, orbitalRing2];

  // 6. Fragmentos Menores de Cristal Flutuando (9 cristais facetados ao redor da coroa e laterais)
  const shardSpecs = [
    { pos: [-0.46, baseTopY + 2.46, 0.16], sx: 0.075, sy: 0.16, rot: [0.2, 0.4, 0.25], phase: 0.0 },
    { pos: [-0.68, baseTopY + 2.04, 0.24], sx: 0.062, sy: 0.13, rot: [-0.15, 0.9, 0.32], phase: 1.1 },
    { pos: [0.56, baseTopY + 2.38, 0.12], sx: 0.070, sy: 0.15, rot: [0.18, -0.5, -0.28], phase: 2.2 },
    { pos: [0.74, baseTopY + 1.92, -0.10], sx: 0.056, sy: 0.12, rot: [-0.25, 0.6, -0.18], phase: 3.1 },
    { pos: [-0.88, baseTopY + 1.18, 0.32], sx: 0.064, sy: 0.14, rot: [0.12, 0.2, 0.42], phase: 4.0 },
    { pos: [0.84, baseTopY + 1.24, 0.28], sx: 0.058, sy: 0.125, rot: [-0.1, -0.7, -0.35], phase: 4.9 },
    { pos: [-0.28, baseTopY + 2.66, -0.18], sx: 0.052, sy: 0.115, rot: [0.3, 0.2, 0.14], phase: 5.7 },
    { pos: [0.34, baseTopY + 2.62, -0.22], sx: 0.048, sy: 0.105, rot: [-0.22, -0.4, -0.16], phase: 0.6 },
    { pos: [0.02, baseTopY + 2.12, -0.54], sx: 0.055, sy: 0.12, rot: [0.25, 1.1, 0.12], phase: 1.8 }
  ];

  const baseShardGeo = new THREE.OctahedronGeometry(1, 0);
  const shardEdgeGeo = new THREE.EdgesGeometry(baseShardGeo, 10);
  const floatingShards = [];
  const activeShards = quality === "low" ? shardSpecs.slice(0, 6) : shardSpecs;

  for (const sp of activeShards) {
    const shGroup = new THREE.Group();
    const shMesh = new THREE.Mesh(baseShardGeo, mats.shardCrystal);
    shMesh.scale.set(sp.sx, sp.sy, sp.sx * 0.85);
    shGroup.add(shMesh);

    const shEdges = new THREE.LineSegments(shardEdgeGeo, mats.crystalEdge);
    shEdges.scale.set(sp.sx, sp.sy, sp.sx * 0.85);
    shGroup.add(shEdges);

    shGroup.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
    shGroup.rotation.set(sp.rot[0], sp.rot[1], sp.rot[2]);
    shGroup.userData = {
      baseY: sp.pos[1],
      baseRotY: sp.rot[1],
      phase: sp.phase
    };
    root.add(shGroup);
    floatingShards.push(shGroup);
  }
  root.userData.floatingShards = floatingShards;

  // 7. Monograma Oficial Skalee em Alto-Relevo com Placa de Contraste Escura (máxima legibilidade sobre o cristal!)
  const emblemHolder = new THREE.Group();
  const backingShape = new THREE.Shape();
  const hexPts = [
    [0, 1.06],
    [0.80, 0.60],
    [0.80, -0.60],
    [0, -1.06],
    [-0.80, -0.60],
    [-0.80, 0.60]
  ];
  backingShape.moveTo(hexPts[0][0], hexPts[0][1]);
  for (let i = 1; i < hexPts.length; i++) backingShape.lineTo(hexPts[i][0], hexPts[i][1]);
  backingShape.closePath();

  const contrastPlateGeo = new THREE.ExtrudeGeometry(backingShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1
  });
  const contrastPlate = new THREE.Mesh(contrastPlateGeo, mats.emblemContrastBacking);
  contrastPlate.scale.setScalar(0.39);
  contrastPlate.position.z = -0.018;
  emblemHolder.add(contrastPlate);

  const monogram = buildOfficialSkaleeMonogram3D(mats, { scale: 0.37, bevelSegs });
  monogram.position.z = 0.012;
  emblemHolder.add(monogram);

  emblemHolder.position.set(0, baseTopY + 1.88, 0.485);
  emblemHolder.renderOrder = 6;
  root.add(emblemHolder);

  // Margem de animação garantida considerando anéis orbitais + flutuação dos fragmentos em zoom 100%
  return finalizeModelBounds(root, { animPadX: 0.12, animPadY: 0.11, animPadZ: 0.12 });
}

/* ==========================================================================
   4. TROFÉU SECRETO (Fiel à referência — quinto troféu da esquerda)
   Cristal monolítico obsidiana-ametista multifacetado suspenso, anel de
   energia violeta luminoso, símbolo ? em 3D luminoso, base hexagonal com
   frisos violetas e monograma oficial Skalee na face frontal da base.
   ========================================================================== */
function build3DQuestionMark(coreMat, glowMat, bevelSegs = 2) {
  const qGroup = new THREE.Group();

  // Arco superior do ponto de interrogação (?) construído com proporções tipográficas nítidas
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.145, 0.155, 0),
    new THREE.Vector3(-0.12, 0.265, 0),
    new THREE.Vector3(0.0, 0.305, 0),
    new THREE.Vector3(0.13, 0.26, 0),
    new THREE.Vector3(0.15, 0.15, 0),
    new THREE.Vector3(0.095, 0.055, 0),
    new THREE.Vector3(0.015, -0.015, 0),
    new THREE.Vector3(0.0, -0.105, 0)
  ]);

  const hookGeo = new THREE.TubeGeometry(curve, 26, 0.044, 10, false);
  const hookMesh = new THREE.Mesh(hookGeo, coreMat);
  qGroup.add(hookMesh);

  // Extremidades arredondadas limpas
  const capStart = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), coreMat);
  capStart.position.set(-0.145, 0.155, 0);
  const capEnd = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), coreMat);
  capEnd.position.set(0.0, -0.105, 0);
  qGroup.add(capStart, capEnd);

  // Ponto inferior do ?
  const dotGeo = new THREE.SphereGeometry(0.052, 14, 12);
  dotGeo.scale(1.0, 1.0, 0.85);
  const dotMesh = new THREE.Mesh(dotGeo, coreMat);
  dotMesh.position.set(0.0, -0.235, 0);
  qGroup.add(dotMesh);

  // Halo suave violeta atrás do ? para efeito neon refinado sem borrar a leitura
  const glowHookGeo = new THREE.TubeGeometry(curve, 22, 0.068, 8, false);
  const glowHook = new THREE.Mesh(glowHookGeo, glowMat);
  glowHook.position.z = -0.012;
  const glowDot = new THREE.Mesh(new THREE.SphereGeometry(0.076, 12, 10), glowMat);
  glowDot.position.set(0.0, -0.235, -0.012);
  qGroup.add(glowHook, glowDot);

  return qGroup;
}

export function buildSecretTrophyModel3D(
  sharedTextures,
  { quality = "high", unlockState = "unlocked", preset, buildOfficialSkaleeMonogram3D } = {}
) {
  const bevelSegs = preset?.bevelSegs || 2;
  const baseMats = createOfficialMonogramMaterials();
  if (sharedTextures?.obsidianMap) {
    baseMats.obsidian.map = sharedTextures.obsidianMap;
  }

  const mats = applyUnlockVisualStateToMaterialSet(
    {
      ...baseMats,
      trimPrimary: new THREE.MeshPhysicalMaterial({
        color: 0x7e3af2,
        emissive: 0x581c87,
        emissiveIntensity: 0.55,
        metalness: 0.78,
        roughness: 0.18,
        clearcoat: 0.75,
        envMapIntensity: 1.5
      }),
      trimBright: new THREE.MeshPhysicalMaterial({
        color: 0xc084fc,
        emissive: 0x9333ea,
        emissiveIntensity: 0.92,
        metalness: 0.65,
        roughness: 0.14,
        clearcoat: 0.9,
        envMapIntensity: 1.75
      }),
      trimDeep: new THREE.MeshPhysicalMaterial({
        color: 0x2e1065,
        metalness: 0.84,
        roughness: 0.26,
        envMapIntensity: 1.25
      }),
      // Monólito cristalino obsidiana-ametista com facetas planas afiadas e iridescência violeta
      obsidianCrystalOuter: new THREE.MeshPhysicalMaterial({
        color: 0x160a2b,
        emissive: 0x3b0764,
        emissiveIntensity: 0.34,
        metalness: 0.24,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 0.78,
        iridescenceIOR: 1.48,
        transparent: true,
        opacity: 0.88,
        flatShading: true,
        envMapIntensity: 1.95
      }),
      obsidianCrystalCore: new THREE.MeshStandardMaterial({
        color: 0x9333ea,
        emissive: 0x7e22ce,
        emissiveIntensity: 1.15,
        metalness: 0.1,
        roughness: 0.2,
        flatShading: true
      }),
      violetFacetEdges: new THREE.LineBasicMaterial({
        color: 0xd8b4fe,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending
      }),
      violetHaloCore: new THREE.MeshStandardMaterial({
        color: 0xf5e8ff,
        emissive: 0xc084fc,
        emissiveIntensity: 2.0,
        metalness: 0.1,
        roughness: 0.1
      }),
      violetHaloGlow: new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      questionCore: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xe9d5ff,
        emissiveIntensity: 1.85,
        metalness: 0.05,
        roughness: 0.12
      }),
      questionGlow: new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    },
    unlockState
  );

  const root = new THREE.Group();
  root.name = `SkaleeSecretTrophy3D_${quality}_${unlockState}`;

  // 1. Base Hexagonal Escalonada em Obsidiana com frisos metálicos violeta luminosos
  const hexBase = buildStandardHexBaseWithTrim3D(mats);
  root.add(hexBase);
  const baseTopY = hexBase.userData.topY;

  // Emissor de energia violeta no topo da base (projeta o brilho sob a ponta inferior do cristal suspenso)
  const emitterDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.024, 6).rotateY(Math.PI / 6),
    mats.trimBright
  );
  emitterDisc.position.y = baseTopY + 0.012;
  root.add(emitterDisc);

  const emitterGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.34, 24).rotateX(-Math.PI / 2),
    mats.violetHaloGlow
  );
  emitterGlow.position.y = baseTopY + 0.032;
  root.add(emitterGlow);

  // 2. Monograma Oficial Skalee montado diretamente na face frontal inclinada da base hexagonal (FIEL À REFERÊNCIA!)
  const baseMonogram = buildOfficialSkaleeMonogram3D(mats, { scale: 0.20, bevelSegs });
  // A face frontal do bloco principal em obsidiana vai de y=0.074 (r=0.80) até y=0.414 (r=0.68)
  // Apótema (distância do centro à face plana frontal) = r * cos(30°) = r * 0.866
  // No meio (y=0.244), r=0.74 -> apótema = 0.641; inclinação da face = atan2(0.12*0.866, 0.34) ≈ 0.296 rad
  baseMonogram.position.set(0, 0.245, 0.652);
  baseMonogram.rotation.x = -0.295;
  root.add(baseMonogram);

  // 3. Grupo flutuante: Grande Cristal Obsidiana-Ametista Multifacetado + Anel de Energia Violeta + ? 3D
  const floatGroup = new THREE.Group();
  floatGroup.position.set(0, baseTopY + 0.14, 0);

  // Cristal principal duplamente pontiagudo e altamente facetado (fiel à silhueta da referência!)
  const secretCrystalGeo = createMultiFacetedCrystalGeometry({
    sides: 7,
    bottomApex: [0, 0.0, 0],
    topApex: [0.02, 2.26, 0.0],
    tiers: [
      {
        y: 0.56,
        rx: 0.34,
        rz: 0.27,
        phase: 0.2,
        radialScale: [1.05, 0.92, 1.04, 0.95, 1.06, 0.90, 1.0]
      },
      {
        y: 1.12,
        rx: 0.52,
        rz: 0.39,
        phase: 0.2,
        radialScale: [1.08, 0.94, 1.02, 0.92, 1.05, 0.94, 1.02],
        yOffset: [0.04, -0.04, 0.05, -0.02, 0.06, -0.04, 0.02]
      },
      {
        y: 1.66,
        rx: 0.42,
        rz: 0.33,
        phase: 0.42,
        radialScale: [1.02, 0.95, 1.06, 0.91, 1.04, 0.93, 1.02],
        yOffset: [-0.03, 0.05, -0.02, 0.06, -0.04, 0.04, 0.0]
      }
    ]
  });

  // Núcleo interno ametista radiante
  const innerAmethystGeo = secretCrystalGeo.clone();
  innerAmethystGeo.scale(0.45, 0.72, 0.45);
  const innerAmethyst = new THREE.Mesh(innerAmethystGeo, mats.obsidianCrystalCore);
  innerAmethyst.position.y = 0.30;
  floatGroup.add(innerAmethyst);

  // Casca externa obsidiana-ametista facetada + arestas violetas luminosas
  const outerSecretMesh = new THREE.Mesh(secretCrystalGeo, mats.obsidianCrystalOuter);
  outerSecretMesh.castShadow = true;
  floatGroup.add(outerSecretMesh);

  const secretEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(secretCrystalGeo, 11),
    mats.violetFacetEdges
  );
  floatGroup.add(secretEdges);

  // 4. Anel Luminoso Violeta envolvendo o cristal (fiel ao halo circular da referência!)
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 1.24, -0.04);

  const haloCore = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.018, 12, quality === "low" ? 44 : 68),
    mats.violetHaloCore
  );
  haloGroup.add(haloCore);

  const haloAura = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.044, 10, quality === "low" ? 36 : 56),
    mats.violetHaloGlow
  );
  haloGroup.add(haloAura);

  floatGroup.add(haloGroup);
  root.userData.secretHalo = haloGroup;

  // 5. Símbolo ? em 3D Luminoso na face frontal do cristal (e verso sutil)
  const qFront = build3DQuestionMark(mats.questionCore, mats.questionGlow, bevelSegs);
  qFront.position.set(0, 1.18, 0.415);
  floatGroup.add(qFront);

  const qBack = build3DQuestionMark(mats.questionCore, mats.questionGlow, bevelSegs);
  qBack.position.set(0, 1.18, -0.415);
  qBack.rotation.y = Math.PI;
  qBack.scale.setScalar(0.86);
  floatGroup.add(qBack);

  root.add(floatGroup);
  root.userData.secretFloatGroup = floatGroup;
  root.userData.secretFloatBaseY = baseTopY + 0.14;

  // Margem de animação garantida considerando levitação vertical + anel violeta + inclinação 3/4 em zoom 100%
  return finalizeModelBounds(root, { animPadX: 0.09, animPadY: 0.19, animPadBottom: 0.19, animPadZ: 0.09 });
}
