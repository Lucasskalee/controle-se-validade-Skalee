/**
 * BootParticles.js — Atmosfera Minimalista de Profundidade Infinita (Skalee Boot Experience 1.5B)
 *
 * Direção artística revisada:
 * - ZERO objetos aleatórios (removidos completamente bastões, cilindros, prismas, diamantes e barras metálicas)
 * - Fundo preto absoluto (#000000) com névoa azul profunda extremamente sutil
 * - Partículas microscópicas e pontos de luz distantes com deriva quase imperceptível
 * - Zero objetos atravessando a câmera — silêncio visual e expectativa tecnológica
 */

import * as THREE from "../conquistas-lab/vendor/three-core.js";

const _color = new THREE.Color();

function createDeterministicRng(seedInit = 0x51a1ee15) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function createBootUniverse(qualityPreset) {
  const root = new THREE.Group();
  root.name = "SkaleeMinimalAtmosphere";
  const disposables = [];
  const rand = createDeterministicRng(0x202615b);

  // Quantidade controlada de partículas microscópicas distantes
  const baseCount = qualityPreset?.particleCount ?? 150;
  const particleCount = Math.max(48, Math.min(180, Math.round(baseCount * 0.75)));

  /* =========================================================================
     1. NÉVOA AZUL EXTREMAMENTE SUTIL NO FUNDO PROFUNDO (SEM FOCO LUMINOSO ATRÁS DA LOGO)
     ========================================================================= */
  const mistGeo = new THREE.PlaneGeometry(24, 16);
  disposables.push(mistGeo);

  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uDeepBlue: { value: new THREE.Color("#06234D") },
      uElectric: { value: new THREE.Color("#0048B8") }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uDeepBlue;
      uniform vec3 uElectric;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        // Névoa atmosférica ampla e difusa nas bordas/profundidade, nunca um holofote atrás do símbolo
        vec2 shifted = p + vec2(sin(uTime * 0.14) * 0.08, cos(uTime * 0.11) * 0.05);
        float d = length(shifted * vec2(0.85, 1.15));
        float softMist = exp(-d * d * 1.45) * 0.14;
        float vignette = 1.0 - smoothstep(0.65, 1.25, d);
        vec3 col = mix(uDeepBlue, uElectric, exp(-d * 1.8) * 0.35);
        gl_FragColor = vec4(col, softMist * vignette * uOpacity);
      }
    `
  });
  disposables.push(mistMat);

  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.position.set(0, 0, -9.5);
  root.add(mistMesh);

  /* =========================================================================
     2. PARTÍCULAS MICROSCÓPICAS & PONTOS DE LUZ DISTANTES
        (Sempre em profundidade segura, jamais atravessando a lente da câmera)
     ========================================================================= */
  const positions = new Float32Array(particleCount * 3);
  const scales = new Float32Array(particleCount);
  const phases = new Float32Array(particleCount);
  const colors = new Float32Array(particleCount * 3);

  for (let i = 0; i < particleCount; i++) {
    // Distribuição esférica profunda atrás e ao redor da composição (z entre -16 e -1.5)
    const theta = rand() * Math.PI * 2;
    const radius = 1.65 + Math.pow(rand(), 0.78) * 8.2;
    const ySpread = (rand() - 0.5) * 8.6;
    const zSpread = -16.0 + rand() * 14.2;

    positions[i * 3] = Math.cos(theta) * radius;
    positions[i * 3 + 1] = ySpread;
    positions[i * 3 + 2] = zSpread;

    // Pontos finos e microscópicos (jamais bolhas grandes)
    scales[i] = 0.42 + rand() * 0.88;
    phases[i] = rand() * Math.PI * 2;

    const pick = rand();
    if (pick < 0.45) _color.set("#7EC8FF");
    else if (pick < 0.78) _color.set("#2878E8");
    else _color.set("#C7D4E4");
    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  dustGeo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
  dustGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  dustGeo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  disposables.push(dustGeo);

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(2, qualityPreset?.effectiveDpr || 1) }
    },
    vertexShader: `
      attribute float aScale;
      attribute float aPhase;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      uniform float uPixelRatio;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.22 + aPhase) * 0.08;
        p.y += cos(uTime * 0.19 + aPhase * 1.2) * 0.07;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = max(3.5, -mvPosition.z);
        gl_PointSize = clamp((15.0 * aScale * uPixelRatio) / dist, 1.2, 4.6);
        vColor = aColor;
        vTwinkle = 0.45 + 0.55 * sin(uTime * 1.15 + aPhase * 2.1);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uOpacity;

      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float soft = exp(-d * d * 24.0);
        gl_FragColor = vec4(vColor, soft * vTwinkle * uOpacity);
      }
    `
  });
  disposables.push(dustMat);

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  root.add(dustPoints);

  function update(channels, cinematicTime, holdTime = 0) {
    const t = channels.holding ? 3.5 + holdTime : cinematicTime;
    const dim = 1.0 - channels.ambientDim * 0.35;

    mistMat.uniforms.uTime.value = t;
    mistMat.uniforms.uOpacity.value = channels.mistPresence * dim;
    mistMesh.visible = mistMat.uniforms.uOpacity.value > 0.002;

    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uOpacity.value = channels.particlePresence * dim;
    dustPoints.visible = dustMat.uniforms.uOpacity.value > 0.002;
  }

  function setPixelRatio(dpr) {
    dustMat.uniforms.uPixelRatio.value = Math.min(2, dpr || 1);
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
    update,
    setPixelRatio,
    dispose
  };
}
