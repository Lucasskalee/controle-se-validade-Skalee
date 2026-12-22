/**
 * BootScene.js — Cena Cinematográfica Minimalista Three.js / WebGL (Etapa 1.5C)
 *
 * Refinamentos da Etapa 1.5C (preservando sequência, composição e áudio):
 * - Precisão highp nos shaders + DPR Retina nativo até 3.0× (iPhone 11 Pro Max: 1242×2688 px reais)
 * - Environment Map de estúdio de alto contraste com painéis softbox graduados contínuos
 *   (incluindo difusor frontal-superior suave que mantém o alumínio luminoso e o azul elétrico
 *   vibrante mesmo em estado estático pós-animação)
 * - Substituição do ponto branco intenso (PointLight 8.2) pelo reflexo contínuo de softbox
 *   de estúdio sem manchas brancas nem faixas horizontais
 * - Compensação exata da face frontal (frontFaceZ) na distância da câmera para alinhamento 0,00px
 *   entre o monograma 3D frontal e o arquivo oficial em alta resolução no quadro final
 */

import * as THREE from "../conquistas-lab/vendor/three-core.js";
import { createBootLogo3D, OFFICIAL_LOGO_METRICS } from "./BootLogo3D.js";
import { createBootUniverse } from "./BootParticles.js";
import { lerp, smootherstep, smoothstep, easeInOutCubic } from "./BootTimeline.js";

/**
 * Cria textura de softbox suave (bordas esfumaçadas sem recorte retangular duro)
 */
function createSoftboxTexture(coreHex, midHex, edgeHex = "#000000") {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  g.addColorStop(0.0, coreHex);
  g.addColorStop(0.45, midHex);
  g.addColorStop(1.0, edgeHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Gera Environment Map de estúdio de joalheria/automotivo (Etapa 1.5C por padrão; `{ legacy15b: true }` para comparação)
 */
export function buildSkaleeStudioEnvMap(renderer, { legacy15b = false } = {}) {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(legacy15b ? "#010205" : "#080E18");

  const disposables = [];
  const addPanel = (colorHex, intensity, pos, rot, size, mapTex = null) => {
    const geo = new THREE.PlaneGeometry(size[0], size[1]);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      map: mapTex || null,
      transparent: Boolean(mapTex),
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
    disposables.push(geo, mat);
  };

  if (legacy15b) {
    addPanel("#FFFFFF", 4.2, [-3.2, 6.2, 7.6], [0.45, -0.32, -0.25], [7.8, 2.6]);
    addPanel("#E8F4FF", 3.4, [4.2, 4.4, 8.2], [0.30, 0.35, 0.22], [5.4, 1.8]);
    addPanel("#0084FF", 3.8, [8.2, 0.2, 4.5], [0, -Math.PI / 2.2, 0], [6.5, 5.2]);
    addPanel("#9CC8FF", 2.4, [-8.4, 1.4, 4.0], [0, Math.PI / 2.2, 0], [5.8, 4.8]);
    addPanel("#00C8FF", 2.8, [0, 0.5, -8.5], [0, 0, 0], [10.0, 3.2]);
    addPanel("#092A5E", 1.5, [0, -7.8, 3.5], [-Math.PI / 2, 0, 0], [11.0, 7.0]);
  } else {
    const whiteSilk = createSoftboxTexture("#FFFFFF", "#DCE6F2", "#141D2B");
    const coolSilver = createSoftboxTexture("#EEF5FF", "#B8CBE0", "#0C1524");
    const electricBlue = createSoftboxTexture("#3CC8FF", "#006BFF", "#06234D");
    const deepFloor = createSoftboxTexture("#0D3A80", "#06234D", "#030A18");
    [whiteSilk, coolSilver, electricBlue, deepFloor].forEach((t) => t && disposables.push(t));

    // Difusor frontal-superior amplo em seda de estúdio (mantém alumínio luminoso na face frontal 0°!)
    addPanel("#FFFFFF", 2.35, [-0.6, 2.2, 9.2], [0.16, -0.06, 0], [11.5, 8.2], whiteSilk);
    // Softbox principal superior-esquerdo branco frio (reflexo metálico claro nas diagonais)
    addPanel("#FFFFFF", 3.4, [-4.4, 5.4, 7.2], [0.42, -0.38, -0.22], [8.8, 4.0], whiteSilk);
    // Softbox superior-direito prata suave (equilíbrio metálico nas extremidades superiores)
    addPanel("#E8F2FF", 2.75, [4.8, 4.6, 7.6], [0.32, 0.36, 0.18], [7.2, 3.6], coolSilver);
    // Painel lateral esquerdo prata frio (realce nos chanfros esquerdos)
    addPanel("#D4E4F8", 2.3, [-8.6, 1.2, 3.8], [0, Math.PI / 2.2, 0], [7.4, 6.0], coolSilver);
    // Painel lateral direito azul elétrico + ciano (mantém o azul vibrante e metálico em repouso)
    addPanel("#28B2FF", 3.2, [8.4, 0.4, 4.2], [0, -Math.PI / 2.2, 0], [7.6, 6.2], electricBlue);
    // Rim traseiro ciano suave para recortar os chanfros 3D na silhueta
    addPanel("#00C8FF", 2.5, [0, 0.5, -8.5], [0, 0, 0], [11.0, 4.2], electricBlue);
    // Piso azul profundo #06234D para contraste metálico natural inferior
    addPanel("#124899", 1.85, [0, -7.8, 3.6], [-Math.PI / 2, 0, 0], [13.0, 9.0], deepFloor);
  }

  let renderTarget = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    renderTarget = pmrem.fromScene(envScene, legacy15b ? 0.032 : 0.022);
    pmrem.dispose();
  } catch {
    renderTarget = null;
  }

  disposables.forEach((d) => {
    try {
      d.dispose();
    } catch {
      // ignore
    }
  });

  return renderTarget;
}

export class BootScene3D {
  constructor(container, qualityPreset, { variant = "metallic_reveal", onContextLost, onContextRestored } = {}) {
    this.container = container;
    this.qualityPreset = qualityPreset;
    this.variant = variant;
    this.onContextLost = onContextLost;
    this.onContextRestored = onContextRestored;

    this.disposed = false;
    this.contextLost = false;
    this.aspect = 16 / 9;
    this.width = 1280;
    this.height = 720;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.envRenderTarget = null;
    this.logo = null;
    this.universe = null;
    this.lights = null;
    this.lastLayout = null;
    this.maxAnisotropy = 4;

    this._onLostBound = this._handleContextLost.bind(this);
    this._onRestoredBound = this._handleContextRestored.bind(this);

    this._init();
  }

  setVariant(variant) {
    this.variant =
      variant === "metallic_reveal"
        ? "metallic_reveal"
        : variant === "stage_1_5b"
          ? "stage_1_5b"
          : "skalee_hybrid";
    this.lastLayout = this.computeResponsiveLayout(this.width, this.height, this.variant);
  }

  _init() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.qualityPreset.effectiveAntialias,
      alpha: false,
      powerPreference: "high-performance",
      precision: this.qualityPreset.effectivePrecision || "highp",
      stencil: false,
      depth: true
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.setPixelRatio(this.qualityPreset.effectiveDpr);

    const canvas = this.renderer.domElement;
    canvas.className = "sk-boot-webgl-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.addEventListener("webglcontextlost", this._onLostBound, false);
    canvas.addEventListener("webglcontextrestored", this._onRestoredBound, false);
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#000000");
    this.scene.fog = new THREE.FogExp2("#000000", 0.018);

    // FOV contido (28°) reduz distorção perspectiva e preserva a geometria frontal oficial
    this.camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 60);
    this.camera.position.set(0, 0, 10.0);

    this.envRenderTarget = buildSkaleeStudioEnvMap(this.renderer, { legacy15b: false });
    if (this.envRenderTarget?.texture) {
      this.scene.environment = this.envRenderTarget.texture;
    }

    // Rig de iluminação cinematográfica de estúdio (prata luminoso + azul elétrico vibrante + zero hotspot branco)
    const hemi = new THREE.HemisphereLight("#EEF5FF", "#06234D", 0.0);

    const keyLight = new THREE.DirectionalLight("#F8FBFF", 0.0);
    keyLight.position.set(-2.2, 3.6, 6.8);

    const blueFill = new THREE.DirectionalLight("#007BFF", 0.0);
    blueFill.position.set(4.2, -1.0, 5.2);

    // Luzes de recorte traseiras/laterais (C01 Surgimento lateral azul + recorte discreto nos chanfros)
    const rimLeft = new THREE.PointLight("#00A8FF", 0.0, 14, 1.4);
    rimLeft.position.set(-2.4, 1.4, -1.6);

    const rimRight = new THREE.PointLight("#006BFF", 0.0, 14, 1.4);
    rimRight.position.set(2.4, -1.2, -1.6);

    // Acento suave nos chanfros durante varredura (intensidade controlada — sem mancha branca!)
    const sweepLight = new THREE.DirectionalLight("#E8F4FF", 0.0);
    sweepLight.position.set(-3.0, 2.4, 4.5);

    this.scene.add(hemi, keyLight, blueFill, rimLeft, rimRight, sweepLight);
    this.lights = { hemi, keyLight, blueFill, rimLeft, rimRight, sweepLight };

    this.maxAnisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy?.() || 4);
    this.logo = createBootLogo3D(this.qualityPreset, this.maxAnisotropy, { legacy15b: false });
    this.universe = createBootUniverse(this.qualityPreset);
    this.scene.add(this.universe.group, this.logo.group);

    this.resize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
  }

  _handleContextLost(ev) {
    ev.preventDefault();
    this.contextLost = true;
    this.onContextLost?.();
  }

  _handleContextRestored() {
    this.contextLost = false;
    this.onContextRestored?.();
  }

  /**
   * Resolve o enquadramento matemático tipo `contain` com compensação exata da face frontal (frontFaceZ),
   * garantindo alinhamento 0,00px entre o monograma 3D frontal e o arquivo oficial em alta resolução.
   */
  computeResponsiveLayout(width, height, variant = this.variant) {
    const w = Math.max(240, width || 360);
    const h = Math.max(240, height || 640);
    const aspect = w / h;
    const isPortrait = aspect < 0.85;
    const isMetallic = variant === "metallic_reveal";

    const monoRatio = OFFICIAL_LOGO_METRICS.monogramRatio; // 395 / 546 = 0.723443

    // Alvo de largura do conjunto completo da marca (monograma + escrita SKALEE)
    const targetEnsembleWidthFrac = isPortrait
      ? (isMetallic ? 0.62 : 0.60)
      : (isMetallic ? 0.31 : 0.30);
    const maxEnsembleWidthPx = w * targetEnsembleWidthFrac;

    const lockupWidthMultiplier = isMetallic
      ? OFFICIAL_LOGO_METRICS.wordmarkToMonogramWidthRatio // 995 / 395 = 2.518987
      : 2.08;
    const wordmarkAspect = isMetallic
      ? OFFICIAL_LOGO_METRICS.wordmarkRatio // 995 / 110 = 9.045455
      : 486 / 94;

    const maxTotalBrandHeightPx = h * (isMetallic ? (isPortrait ? 0.52 : 0.54) : (isPortrait ? 0.44 : 0.48));

    let wordmarkWidthPx = maxEnsembleWidthPx;
    let monogramWidthPx = wordmarkWidthPx / lockupWidthMultiplier;
    let monogramHeightPx = monogramWidthPx / monoRatio;

    const wordmarkHeightPxAtWidth = (wmW) => wmW / wordmarkAspect;
    const gapPxAtMonoH = (mH) =>
      isMetallic ? mH * OFFICIAL_LOGO_METRICS.gapToMonogramHeightRatio : Math.max(10, mH * 0.11);
    const totalH = monogramHeightPx + gapPxAtMonoH(monogramHeightPx) + wordmarkHeightPxAtWidth(wordmarkWidthPx);

    if (totalH > maxTotalBrandHeightPx) {
      const shrink = maxTotalBrandHeightPx / totalH;
      wordmarkWidthPx *= shrink;
      monogramWidthPx *= shrink;
      monogramHeightPx *= shrink;
    }

    const gapPx = gapPxAtMonoH(monogramHeightPx);
    const wordmarkHeightPx = wordmarkHeightPxAtWidth(wordmarkWidthPx);
    const ensembleHeightPx = monogramHeightPx + gapPx + wordmarkHeightPx;

    const verticalCenterBias = isMetallic ? 0.50 : 0.44;
    const ensembleTopPx = (h - ensembleHeightPx) * verticalCenterBias;
    const monogramCenterYPx = ensembleTopPx + monogramHeightPx * 0.5;
    const wordmarkTopPx = ensembleTopPx + monogramHeightPx + gapPx;

    // Compensa a posição Z da face frontal do monograma 3D para que a projeção frontal tenha exatamente monogramHeightPx
    const logoWorldH = this.logo?.bounds?.height || 2.0;
    const frontFaceZ = this.logo?.bounds?.frontFaceZ || 0.0;
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const visibleWorldHeight = (logoWorldH * h) / Math.max(40, monogramHeightPx);
    const fitDistance = visibleWorldHeight / (2 * Math.tan(vFovRad * 0.5)) + frontFaceZ;

    const centerDeltaPx = h * 0.5 - monogramCenterYPx;
    const worldOffsetY = (centerDeltaPx / h) * visibleWorldHeight;

    const logoWorldW = this.logo?.bounds?.width || logoWorldH * monoRatio;
    const projectedMonoWidthPx = (logoWorldW / visibleWorldHeight) * h;

    return {
      variant,
      width: w,
      height: h,
      aspect,
      isPortrait,
      fitDistance,
      frontFaceZ,
      worldOffsetY,
      monogramWidthPx: projectedMonoWidthPx,
      monogramHeightPx,
      monogramCenterYPx,
      wordmarkWidthPx,
      wordmarkHeightPx,
      wordmarkTopPx,
      ensembleTopPx,
      ensembleHeightPx,
      gapPx,
      ensembleWidthPct: (wordmarkWidthPx / w) * 100,
      monogramWidthPct: (projectedMonoWidthPx / w) * 100,
      projectedRatio: projectedMonoWidthPx / monogramHeightPx,
      lockupRatio: wordmarkWidthPx / ensembleHeightPx
    };
  }

  resize(width, height) {
    if (this.disposed || !this.renderer || !this.camera) return;
    const w = Math.max(240, Math.round(width || 320));
    const h = Math.max(240, Math.round(height || 480));
    this.width = w;
    this.height = h;
    this.aspect = w / h;

    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(this.qualityPreset.effectiveDpr);
    this.universe?.setPixelRatio(this.qualityPreset.effectiveDpr);
    this.lastLayout = this.computeResponsiveLayout(w, h, this.variant);
  }

  getLayoutSnapshot() {
    return this.lastLayout || this.computeResponsiveLayout(this.width, this.height, this.variant);
  }

  /**
   * Atualiza iluminação de estúdio refinada, câmera controlada e renderiza 1 frame
   */
  renderFrame(channels, cinematicTime, holdTime = 0, variant = this.variant) {
    if (this.disposed || this.contextLost || !this.renderer) return;

    const activeVariant = variant || this.variant || "metallic_reveal";
    if (!this.lastLayout || this.lastLayout.variant !== activeVariant) {
      this.lastLayout = this.computeResponsiveLayout(this.width, this.height, activeVariant);
    }
    const layout = this.lastLayout;
    const fitDist = layout.fitDistance;
    const baseY = -layout.worldOffsetY;

    if (activeVariant === "metallic_reveal") {
      this._renderMetallicRevealFrame(channels, cinematicTime, holdTime, layout, fitDist, baseY);
      return;
    }

    // Variante preservada Etapa 1.5B
    let camX = 0;
    let camY = baseY;
    let camZ = fitDist;

    if (channels.holding) {
      camX = Math.sin(holdTime * 0.45) * 0.06;
      camY = baseY + Math.cos(holdTime * 0.35) * 0.03;
      camZ = fitDist + Math.sin(holdTime * 0.55) * 0.08;
    } else if (cinematicTime < 1.5) {
      const p = easeInOutCubic(smoothstep(0.45, 1.5, cinematicTime));
      camZ = lerp(fitDist * 1.38, fitDist * 1.15, p);
      camX = lerp(-0.32, -0.14, p);
      camY = baseY + lerp(-0.10, -0.04, p);
    } else if (cinematicTime < 2.8) {
      const p = smootherstep(1.5, 2.75, cinematicTime);
      camZ = lerp(fitDist * 1.15, fitDist, p);
      camX = lerp(-0.14, 0.0, p);
      camY = baseY + lerp(-0.04, 0.0, p);
    } else if (cinematicTime < 4.58) {
      camZ = fitDist;
      camX = 0;
      camY = baseY - channels.compositionLift * 0.14;
    } else {
      const p = channels.exitProgress;
      camZ = lerp(fitDist, fitDist * 0.86, p);
      camX = 0;
      camY = baseY - channels.compositionLift * 0.14;
    }

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, camY, 0);

    const dim = 1.0 - channels.ambientDim * 0.24;
    const rev = channels.logoReveal;
    const pres = channels.presenceRim;

    this.scene.environmentIntensity = (0.04 + pres * 0.18 + rev * 1.05) * dim;
    this.lights.hemi.intensity = (pres * 0.14 + rev * 0.62) * dim;
    this.lights.keyLight.intensity = rev * 2.15 * dim;
    this.lights.blueFill.intensity = (pres * 0.28 + channels.blueEnergy * 2.25) * dim;

    const rimBoost = (pres * 2.4 + rev * 1.1) * dim;
    this.lights.rimLeft.intensity = rimBoost * 0.92;
    this.lights.rimRight.intensity = rimBoost * 1.08;
    this.lights.sweepLight.intensity = 0;

    if (this.universe?.group) this.universe.group.visible = true;
    this.universe.update(channels, cinematicTime, holdTime);
    this.logo.update(channels, cinematicTime, holdTime, "stage_1_5b");

    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Coreografia exclusiva de SKALEE SIGNATURE — METALLIC REVEAL (4,2s · Refinada na Etapa 1.5C)
   * Preserva integralmente a sequência de 5 cenas, proporção e composição vertical.
   */
  _renderMetallicRevealFrame(channels, cinematicTime, holdTime, layout, fitDist, baseY) {
    if (this.universe?.group) {
      this.universe.group.visible = false;
    }

    // 1. Câmera controlada com alinhamento exato à face frontal na saída (sem salto na transição final)
    const frontZ = layout.frontFaceZ || 0;
    const distFromFront = fitDist - frontZ;
    let camZ = fitDist;
    if (channels.holding) {
      camZ = fitDist;
    } else if (cinematicTime < 1.8) {
      const approach = smootherstep(0.0, 1.8, cinematicTime);
      camZ = frontZ + lerp(distFromFront * 1.09, distFromFront, approach);
    } else if (cinematicTime >= 3.72) {
      // Escala exatamente coerente com o exitScale (1 + 0.03 * exitProgress) do overlay oficial
      const exitScale = 1 + channels.exitProgress * 0.03;
      camZ = frontZ + distFromFront / exitScale;
    }

    this.camera.position.set(0, baseY, camZ);
    this.camera.lookAt(0, baseY, 0);

    // 2. Rig de iluminação cinematográfica de estúdio (prata luminoso + azul elétrico vibrante)
    const lateral = channels.lateralBlueReveal || 0;
    const rev = channels.logoReveal || 0;
    const blue = channels.blueEnergy || 0;
    const edge = channels.edgeGlow || 0;

    // Ambiente cresce suavemente de C01 (escuridão) para C02–C05 (estúdio luminoso permanente)
    this.scene.environmentIntensity = 0.015 + lateral * 0.10 + rev * 1.18;

    // Iluminação difusa de estúdio que preserva o prata claro e o azul vibrante mesmo pós-reflexo
    this.lights.hemi.intensity = lateral * 0.08 + rev * 0.68;
    this.lights.keyLight.intensity = rev * 2.10;
    this.lights.keyLight.position.set(
      lerp(-3.2, -2.0, channels.turnProgress ?? 1),
      lerp(2.8, 3.8, channels.turnProgress ?? 1),
      7.0
    );

    // Preenchimento azul elétrico vibrante (#006BFF / #00C8FF)
    this.lights.blueFill.intensity = lateral * 0.45 + blue * 2.35;
    this.lights.blueFill.position.set(4.0, -1.0, 5.4);

    // C01: luz lateral esquerda azul recorta a silhueta na escuridão; em C03–C05 destaca chanfros discretamente
    this.lights.rimLeft.color.set("#00A8FF");
    this.lights.rimLeft.position.set(lerp(-3.6, -2.5, rev), lerp(0.3, 1.4, rev), lerp(1.1, -1.5, rev));
    this.lights.rimLeft.intensity = lateral * 3.25 + edge * 1.45;

    this.lights.rimRight.color.set("#006BFF");
    this.lights.rimRight.position.set(2.5, -1.1, -1.5);
    this.lights.rimRight.intensity = lateral * 0.80 + edge * 1.35;

    // Acento direcional suave acompanhando a softbox (realça chanfros 3D sem criar ponto branco!)
    const pol = channels.polishSweep || 0;
    const trav = channels.silverTravel || 0;
    if (pol > 0.005 && pol < 0.995) {
      const env = Math.sin(pol * Math.PI);
      this.lights.sweepLight.color.set("#F4F9FF");
      this.lights.sweepLight.intensity = env * 1.35;
      this.lights.sweepLight.position.set(lerp(-4.5, 4.5, pol), lerp(3.5, -2.5, pol), 5.2);
    } else if (trav > 0.005 && trav < 0.995) {
      const env = Math.sin(trav * Math.PI);
      this.lights.sweepLight.color.set("#E6F4FF");
      this.lights.sweepLight.intensity = env * 0.95;
      this.lights.sweepLight.position.set(lerp(-4.2, 3.2, trav), lerp(3.0, -1.2, trav), 5.2);
    } else {
      this.lights.sweepLight.intensity = 0;
    }

    // 3. Atualiza geometria oficial 3D e shader contínuo de softbox
    this.logo.update(channels, cinematicTime, holdTime, "metallic_reveal");

    this.renderer.render(this.scene, this.camera);
  }

  getMetrics() {
    const info = this.renderer?.info;
    const logoStats = this.logo?.getStats?.() || { triangles: 0, parts: 2 };
    const layout = this.getLayoutSnapshot();
    const canvas = this.renderer?.domElement;
    return {
      renderer: "WebGL / Three.js PBR (highp)",
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? logoStats.triangles,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      logoParts: logoStats.parts,
      logoMeasuredRatio: logoStats.measuredRatio,
      logoOfficialRatio: logoStats.officialRatio,
      logoRatioDiffPct: logoStats.ratioDiffPct,
      ensembleWidthPct: Number(layout.ensembleWidthPct.toFixed(1)),
      cssWidth: this.width,
      cssHeight: this.height,
      canvasWidth: canvas?.width ?? Math.round(this.width * this.qualityPreset.effectiveDpr),
      canvasHeight: canvas?.height ?? Math.round(this.height * this.qualityPreset.effectiveDpr),
      resolution: `${this.width}×${this.height}`,
      canvasResolution: `${canvas?.width ?? 0}×${canvas?.height ?? 0}`,
      dpr: this.qualityPreset.effectiveDpr,
      nativeDpr: this.qualityPreset.nativeDpr || this.qualityPreset.effectiveDpr,
      antialias: this.qualityPreset.effectiveAntialias,
      precision: this.qualityPreset.effectivePrecision || "highp",
      maxAnisotropy: this.maxAnisotropy,
      webgl2: Boolean(this.qualityPreset.webgl2)
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    try {
      this.logo?.dispose();
      this.universe?.dispose();
      this.envRenderTarget?.dispose();
      if (this.renderer?.domElement) {
        this.renderer.domElement.removeEventListener("webglcontextlost", this._onLostBound);
        this.renderer.domElement.removeEventListener("webglcontextrestored", this._onRestoredBound);
        this.renderer.domElement.remove();
      }
      this.renderer?.dispose();
    } catch {
      // Descarte resiliente
    }
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
