/**
 * Shared Real-Time 3D WebGL Obsidian Black Glass Renderer (Raymarched Analytic SDF)
 *
 * Uses a SINGLE shared offscreen WebGL context for the entire application and blits
 * crisp frames onto each instance's 2D canvas — preventing WebGL context exhaustion
 * even when rendering 6+ live instances across desktop, mobile, and Android WebView.
 *
 * Visual Fidelity Targets (Slime negro com olhos ciano reference):
 * - Single smooth rounded obsidian dome body (100% smooth crown, gently flattened base)
 * - ZERO peaks, waves, mouths, limbs, eyebrows, or thick outlines
 * - Deep obsidian core (#030507 -> #080B10) with sweeping curved silver studio softbox
 *   highlights (#DDE5EB / #171B21), crisp optical Fresnel rim, and deep-teal (#004451)
 *   internal lower glass refraction
 * - Independent 3D luminous vertical capsule eyes (#00F5FF + #A5FFFF core) embedded inside
 *   the curved front glass with real parallax, smooth morphing (happy arc, thinking narrow,
 *   sleeping drowsy, natural blinks), and synchronized bloom
 * - Reactive diffused ground shadow adapting to float height, squash, and Light/Dark themes
 */

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;

varying vec2 vUv;

uniform vec2 uResolution;
uniform vec3 uScale;       // volume-preserving scaleX, scaleY, scaleZ
uniform vec2 uOffset;      // offsetX, offsetY (float + hop)
uniform vec3 uRot;         // rotX, rotY, rotZ
uniform vec2 uShadow;      // shadowScale, shadowAlpha
uniform vec2 uGaze;        // gazeX, gazeY (-1..1)
uniform vec4 uEyeShape;    // eyeOpen, eyeCurve, eyeWidth, eyeHeight
uniform float uEyeGlow;
uniform vec3 uEyeColor;
uniform vec3 uEyeCore;
uniform vec3 uRefractTint;
uniform float uTheme;      // 0.0 = dark mode, 1.0 = light mode
uniform float uCompact;    // 0.0 = standard framing, 1.0 = tight header/icon framing
uniform float uSsaa;       // 1.0 = 2x2 rotated-grid supersampling in-shader

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Polynomial smooth max for organic flattened base cushion
float smax(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(a, b, h) + k * h * (1.0 - h);
}

// Smooth ellipsoid approximation
float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 0.0001);
}

// Transform world point into Skalito local organic body space
vec3 toBodySpace(vec3 p) {
  vec3 q = p - vec3(uOffset.x, uOffset.y + 0.03, 0.0);
  // Apply 3D body rotation (Y yaw, X pitch, Z roll)
  q.xz = rot2(-uRot.y) * q.xz;
  q.yz = rot2(-uRot.x) * q.yz;
  q.xy = rot2(-uRot.z) * q.xy;
  // Apply squash & stretch anchored slightly toward the lower center of mass
  q.y += 0.16;
  q /= uScale;
  q.y -= 0.16;
  return q;
}

// Analytic 3D SDF for Skalito Black Glass Dome Slime
// Completely smooth dome crown, subtly plumper lower third, gently flattened base
float sdBody(vec3 p) {
  vec3 q = toBodySpace(p);

  // Smooth lower-body fullness matching the reference silhouette
  float tLow = smoothstep(0.50, -0.48, q.y);
  float rx = mix(0.76, 0.945, tLow);
  float rz = mix(0.72, 0.86, tLow);
  float ry = 0.72;

  vec3 domeP = q - vec3(0.0, 0.05, 0.0);
  float dDome = sdEllipsoid(domeP, vec3(rx, ry, rz));

  // Gently flattened organic base resting above shadow
  float dBase = (-0.515 - q.y);
  float d = smax(dDome, dBase, 0.215);

  // Lipschitz-safe scaling for smooth non-uniform deformation
  float minScale = min(uScale.x, min(uScale.y, uScale.z));
  return d * 0.74 * minScale;
}

vec3 calcNormal(vec3 p) {
  const float e = 0.0008;
  vec2 k = vec2(1.0, -1.0);
  return normalize(
    k.xyy * sdBody(p + k.xyy * e) +
    k.yyx * sdBody(p + k.yyx * e) +
    k.yxy * sdBody(p + k.yxy * e) +
    k.xxx * sdBody(p + k.xxx * e)
  );
}

// 2D distance to a single expressive capsule / happy arc / serene sleeping eyelid
float sdEyeSingle(vec2 p, float openAmt, float curveAmt, float wScale, float hScale) {
  float halfW = 0.068 * wScale;
  float halfH = max(0.009, 0.158 * hScale * openAmt);

  // Base capsule that compresses cleanly into a sleek horizontal slit during blinks (never a tiny dot)
  vec2 pc = p;
  float dCap;
  if (halfH >= halfW) {
    float segH = halfH - halfW;
    pc.y -= clamp(pc.y, -segH, segH);
    dCap = length(pc) - halfW;
  } else {
    float segW = max(0.0, halfW - halfH);
    pc.x -= clamp(pc.x, -segW, segW);
    dCap = length(pc) - max(0.011, halfH);
  }

  // Sleek upward joyful arch when curveAmt > 0 (HAPPY)
  if (curveAmt > 0.01) {
    float arcW = mix(halfW, 0.125 * wScale, curveAmt);
    float xSpan = arcW * 0.78;
    float bend = 0.088 * curveAmt;
    float xc = clamp(p.x, -xSpan, xSpan);
    float xn = xc / max(xSpan, 0.001);
    float archY = bend * (0.45 - 1.15 * xn * xn);
    float dArc = length(vec2(p.x - xc, p.y - archY)) - (0.037 * max(0.32, openAmt));
    return mix(dCap, dArc, smoothstep(0.0, 1.0, curveAmt));
  }

  // Serene curved closed eyelid when curveAmt < 0 (SLEEPING)
  if (curveAmt < -0.01) {
    float sleepAmt = clamp(-curveAmt, 0.0, 1.0);
    float arcW = mix(halfW, 0.122 * wScale, sleepAmt);
    float xSpan = arcW * 0.82;
    float bend = 0.056 * sleepAmt;
    float xc = clamp(p.x, -xSpan, xSpan);
    float xn = xc / max(xSpan, 0.001);
    float sleepY = -bend * (0.45 - 1.15 * xn * xn);
    float thickness = mix(0.024, 0.014, xn * xn);
    float dSleep = length(vec2(p.x - xc, p.y - sleepY)) - thickness;
    return mix(dCap, dSleep, smoothstep(0.0, 1.0, sleepAmt));
  }

  return dCap;
}

// Procedural curved studio reflection environment for deep smoked obsidian Liquid Glass
vec3 sampleStudioEnv(vec3 R, vec3 N, vec3 V, float theme, float compact) {
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  // Tight grazing Fresnel so the face & core stay deep jet-black obsidian
  float fresnel = pow(1.0 - ndv, 4.4);
  float sharpEdge = pow(1.0 - ndv, mix(9.2, 7.6, compact));
  float topBias = smoothstep(-0.35, 0.78, N.y);

  // 1. Sleek curved studio skylight highlight hugging the upper-right dome curve
  vec3 softboxDir1 = normalize(vec3(0.42, 0.76, 0.50));
  float sb1 = dot(R, softboxDir1);
  float archRibbon = smoothstep(0.77, 0.96, sb1) * smoothstep(0.08, 0.72, N.y);

  // Crisp glossy bent reflection ridge on the upper-right crown (matches reference)
  float ridgeDir = dot(N, normalize(vec3(0.46, 0.74, 0.48)));
  float ridgeHighlight = pow(max(0.0, ridgeDir), 32.0) * smoothstep(0.24, 0.84, N.y + 0.14);

  // 2. Very subtle dark graphite ceiling dome contour (never white fog)
  float domeArch = smoothstep(0.54, 0.96, R.y) * smoothstep(0.05, 0.75, R.z + 0.25);

  // 3. Delicate left-flank studio contour strip
  vec3 softboxDir2 = normalize(vec3(-0.82, 0.44, 0.36));
  float sb2 = smoothstep(0.81, 0.97, dot(R, softboxDir2));

  // 4. Subtle inner-wall hollow-glass caustic whisper
  vec3 Rinner = reflect(-V, normalize(vec3(-N.x, -N.y * 0.75, N.z)));
  float innerCaustic = smoothstep(0.83, 0.98, dot(Rinner, normalize(vec3(-0.32, -0.78, 0.54)))) * smoothstep(0.14, 0.62, ndv);

  // Official silver reflection #DDE5EB, crisp crystal glint, and deep graphite #171B21
  vec3 silver = vec3(0.867, 0.898, 0.922);
  vec3 crystalWhite = vec3(0.96, 0.985, 1.0);
  vec3 graphite = vec3(0.08, 0.10, 0.13);

  // Dark Mode: keep reflections razor-crisp and restrained so obsidian stays deep black
  // Compact header sizes get a subtle rim clarity boost so the glass outline reads cleanly
  float rimGain = mix(0.70, 0.74, theme) * (1.0 + 0.14 * compact);
  float softboxGain = mix(0.60, 0.92, theme) * (1.0 + 0.08 * compact);

  vec3 env = vec3(0.0);
  env += graphite * (domeArch * 0.24 + sb2 * 0.22);
  env += silver * (archRibbon * 0.36 * softboxGain);
  env += crystalWhite * (ridgeHighlight * 0.45 * softboxGain);
  env += silver * (sb2 * 0.16 * softboxGain);
  env += silver * (innerCaustic * 0.09 * softboxGain);
  env += silver * (fresnel * (0.20 + 0.52 * topBias) * rimGain);
  env += crystalWhite * (sharpEdge * (0.52 + 0.48 * topBias) * rimGain);

  // Tight wet-glass clearcoat specular glint
  vec3 keyLight1 = normalize(vec3(0.46, 0.84, 0.58));
  vec3 H1 = normalize(keyLight1 + V);
  float spec1 = pow(max(0.0, dot(N, H1)), 180.0);
  vec3 keyLight2 = normalize(vec3(-0.62, 0.68, 0.42));
  vec3 H2 = normalize(keyLight2 + V);
  float spec2 = pow(max(0.0, dot(N, H2)), 128.0);
  env += crystalWhite * (spec1 * 0.62 + spec2 * 0.16);

  return env;
}

// Evaluates a single high-precision 3D sample (straight RGBA)
vec4 renderSample(vec2 uv, float pxSize) {
  // Camera framing: tighter framing on compact/header avatars so Skalito fills the slot crisply
  float fovScale = mix(0.92, 0.74, uCompact);
  vec3 ro = vec3(0.0, mix(0.08, 0.04, uCompact), 3.15);
  vec3 rd = normalize(vec3(uv * fovScale, -2.28));

  // 1. Reactive diffused ground shadow (always rendered smoothly beneath the base)
  vec2 shadowUv = (uv - vec2(uOffset.x * 0.68, mix(-0.685, -0.78, uCompact))) / vec2(0.76 * uShadow.x, 0.115 * uShadow.x);
  float shadowDist2 = dot(shadowUv, shadowUv);
  float shadowSoft = exp(-shadowDist2 * 1.95) * 0.58 + exp(-shadowDist2 * 5.2) * 0.38;
  shadowSoft = clamp(shadowSoft * uShadow.y, 0.0, 1.0);
  vec3 shadowCol = mix(vec3(0.004, 0.008, 0.014), vec3(0.06, 0.09, 0.14), uTheme);
  float shadowAlpha = shadowSoft * mix(0.62, 0.30, uTheme) * mix(1.0, 0.68, uCompact);

  vec4 outColor = vec4(shadowCol, shadowAlpha);

  // 2. Bounding-sphere accelerated high-precision 3D raymarching
  vec3 sphereC = vec3(uOffset.x, uOffset.y + 0.03, 0.0);
  vec3 oc = ro - sphereC;
  float b = dot(oc, rd);
  float c = dot(oc, oc) - 1.28 * 1.28;
  float disc = b * b - c;

  float t = 0.0;
  float minD = 10.0;
  float minDT = 0.0;
  bool hit = false;

  if (disc >= 0.0) {
    float sq = sqrt(disc);
    t = max(0.0, -b - sq);
    float tEnd = -b + sq;
    for (int i = 0; i < 64; i++) {
      vec3 p = ro + rd * t;
      float d = sdBody(p);
      if (d < minD) {
        minD = d;
        minDT = t;
      }
      if (d < 0.00038) {
        hit = true;
        break;
      }
      if (t > tEnd) break;
      t += d;
    }
  }

  if (hit) {
    vec3 p = ro + rd * t;
    vec3 N = calcNormal(p);
    vec3 V = -rd;
    vec3 R = reflect(-V, N);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float sharpEdge = pow(1.0 - ndv, 7.8);

    // True Deep Obsidian Black Glass base (#010204 core -> #06090F outer curved wall)
    vec3 obsidianCore = vec3(0.006, 0.010, 0.016);
    vec3 smokedWall = vec3(0.024, 0.034, 0.048);
    vec3 baseCol = mix(smokedWall, obsidianCore, smoothstep(0.08, 0.78, ndv));

    // Tight curved studio glass reflections + crisp optical Fresnel rim
    vec3 envRefl = sampleStudioEnv(R, N, V, uTheme, uCompact);

    // Deep-teal lower internal glass refraction (#004451 -> #008EA6)
    vec3 localP = toBodySpace(p);
    float lowerMask = smoothstep(0.04, -0.52, localP.y);
    float bottomRim = pow(1.0 - ndv, 2.2) * lowerMask;
    float lowerInnerBand = smoothstep(-0.20, -0.50, localP.y) * smoothstep(0.06, 0.78, 1.0 - ndv);
    float tealEnergy = (bottomRim * 0.95 + lowerInnerBand * 0.56) * (0.68 + 0.32 * uEyeGlow);
    vec3 tealGlow = uRefractTint * mix(1.32, 1.12, uTheme) * tealEnergy;
    vec3 lipCaustic = uEyeColor * 0.16 * pow(bottomRim, 1.7) * smoothstep(-0.30, -0.52, localP.y);

    // 3. Independent 3D Luminous Capsule Eyes suspended inside the curved smoked glass
    vec3 refrDir = normalize(mix(-V, -N, 0.26));
    vec3 eyeSpaceP = toBodySpace(p + refrDir * 0.115);

    float faceMask = smoothstep(-0.08, 0.34, localP.z);
    vec2 faceUv = eyeSpaceP.xy - vec2(uGaze.x * 0.165, -0.045 + uGaze.y * 0.115);

    float eyeSep = 0.285;
    float dLeft = sdEyeSingle(faceUv - vec2(-eyeSep, 0.0), uEyeShape.x, uEyeShape.y, uEyeShape.z, uEyeShape.w);
    float dRight = sdEyeSingle(faceUv - vec2(eyeSep, 0.0), uEyeShape.x, uEyeShape.y, uEyeShape.z, uEyeShape.w);
    float dEyes = min(dLeft, dRight);

    // Razor-crisp luminous capsule + controlled bloom (tighter on compact icons so eyes never blur together)
    float aa = max(0.0028, pxSize * mix(0.92, 0.62, uCompact));
    float eyeFill = 1.0 - smoothstep(-aa * 0.55, aa * 0.80, dEyes);
    float innerCore = 1.0 - smoothstep(-0.030, -0.002, dEyes);
    float tightGlow = exp(-max(0.0, dEyes) * mix(21.0, 26.0, uCompact)) * mix(0.76, 0.62, uCompact);
    float wideBloom = exp(-max(0.0, dEyes) * mix(5.6, 8.2, uCompact)) * mix(0.22, 0.12, uCompact);

    float bloomGain = mix(1.0, 0.80, uTheme) * uEyeGlow * faceMask;
    vec3 eyeLight = vec3(0.0);
    eyeLight += uEyeColor * (wideBloom * bloomGain);
    eyeLight += uEyeColor * (tightGlow * bloomGain);
    eyeLight += mix(uEyeColor, uEyeCore, innerCore * 0.84) * (eyeFill * (1.10 + 0.32 * uEyeGlow) * faceMask);

    vec3 glassGlaze = envRefl * 0.14 * eyeFill;

    // 4. Smoked Obsidian Glass Shading & Translucency (Straight Alpha — Zero Washout)
    vec3 bodyCol = baseCol + envRefl + tealGlow + lipCaustic + eyeLight + glassGlaze;
    bodyCol = bodyCol / (1.0 + bodyCol * 0.18);
    bodyCol = clamp(bodyCol, 0.0, 1.0);

    float thickness = pow(ndv, 0.76);
    float baseGlassAlpha = mix(mix(0.58, 0.76, thickness), mix(0.70, 0.86, thickness), uTheme);
    float reflEnergy = max(max(envRefl.r, envRefl.g), envRefl.b);
    float eyeEnergy = max(max(eyeLight.r, eyeLight.g), eyeLight.b);
    float bodyAlpha = clamp(
      baseGlassAlpha + reflEnergy * 0.34 + eyeEnergy * 0.42 + sharpEdge * 0.24 + eyeFill * 0.88 * faceMask,
      0.56,
      0.985
    );

    vec3 compRgb = bodyCol * bodyAlpha + outColor.rgb * (1.0 - bodyAlpha) * outColor.a;
    float compA = bodyAlpha + outColor.a * (1.0 - bodyAlpha);
    outColor = vec4(compRgb / max(compA, 0.0001), compA);
  } else if (minD < pxSize * 1.15) {
    float edgeCov = 1.0 - smoothstep(0.00038, pxSize * 0.90, minD);
    if (edgeCov > 0.001) {
      vec3 nearP = toBodySpace(ro + rd * minDT);
      float lowerEdge = smoothstep(0.0, -0.50, nearP.y);
      vec3 topEdgeCol = mix(vec3(0.58, 0.66, 0.74), vec3(0.16, 0.20, 0.26), uTheme);
      vec3 botEdgeCol = mix(uRefractTint * 1.15, vec3(0.08, 0.18, 0.24), uTheme);
      vec3 edgeCol = mix(topEdgeCol, botEdgeCol, lowerEdge);
      float a = edgeCov * 0.78;
      vec3 compRgb = edgeCol * a + outColor.rgb * (1.0 - a) * outColor.a;
      float compA = a + outColor.a * (1.0 - a);
      outColor = vec4(compRgb / max(compA, 0.0001), compA);
    }
  }

  return vec4(clamp(outColor.rgb, 0.0, 1.0), clamp(outColor.a, 0.0, 1.0));
}

void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 baseUv = (vUv - 0.5) * 2.0;
  baseUv.x *= aspect;
  float pxSize = 2.0 / max(1.0, min(uResolution.x, uResolution.y));

  if (uSsaa > 0.5) {
    // 2x2 Rotated-Grid Supersampling (4x RGSS) in premultiplied alpha space
    // Gives studio-grade aliasing-free sharpness on header & small icon sizes
    vec2 du = vec2(pxSize * aspect, pxSize);
    vec4 s0 = renderSample(baseUv + du * vec2(-0.375, -0.125), pxSize * 0.65);
    vec4 s1 = renderSample(baseUv + du * vec2( 0.125, -0.375), pxSize * 0.65);
    vec4 s2 = renderSample(baseUv + du * vec2(-0.125,  0.375), pxSize * 0.65);
    vec4 s3 = renderSample(baseUv + du * vec2( 0.375,  0.125), pxSize * 0.65);

    vec3 premul = s0.rgb * s0.a + s1.rgb * s1.a + s2.rgb * s2.a + s3.rgb * s3.a;
    float alpha = (s0.a + s1.a + s2.a + s3.a) * 0.25;
    vec3 rgb = alpha > 0.0001 ? premul / (alpha * 4.0) : vec3(0.0);
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
  } else {
    gl_FragColor = renderSample(baseUv, pxSize);
  }
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("[SkalitoBlackGlass] Shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

class SharedSkalitoWebGLEngine {
  constructor() {
    this.canvas = null;
    this.gl = null;
    this.program = null;
    this.buffer = null;
    this.uniforms = null;
    this.isSoftwareGl = false;
    this.supported = false;
    this.contextLost = false;
    this.width = 0;
    this.height = 0;
    this.listeners = new Set();
    this._initialized = false;
  }

  ensureInit() {
    if (this._initialized) return this.supported && !this.contextLost;
    this._initialized = true;

    try {
      const canvas = document.createElement("canvas");
      const attrs = {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
      };
      const gl = canvas.getContext("webgl2", attrs) || canvas.getContext("webgl", attrs);
      if (!gl) {
        this.supported = false;
        return false;
      }

      // Detect software WebGL (SwiftShader, llvmpipe, WARP) for DPR & frame pacing discipline
      try {
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || "");
        this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch (_) {
        this.isSoftwareGl = false;
      }

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        this.supported = false;
        return false;
      }

      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn("[SkalitoBlackGlass] Program link error:", gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        this.supported = false;
        return false;
      }

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, "aPos");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.useProgram(program);

      this.canvas = canvas;
      this.gl = gl;
      this.program = program;
      this.buffer = buffer;
      this.uniforms = {
        uResolution: gl.getUniformLocation(program, "uResolution"),
        uScale: gl.getUniformLocation(program, "uScale"),
        uOffset: gl.getUniformLocation(program, "uOffset"),
        uRot: gl.getUniformLocation(program, "uRot"),
        uShadow: gl.getUniformLocation(program, "uShadow"),
        uGaze: gl.getUniformLocation(program, "uGaze"),
        uEyeShape: gl.getUniformLocation(program, "uEyeShape"),
        uEyeGlow: gl.getUniformLocation(program, "uEyeGlow"),
        uEyeColor: gl.getUniformLocation(program, "uEyeColor"),
        uEyeCore: gl.getUniformLocation(program, "uEyeCore"),
        uRefractTint: gl.getUniformLocation(program, "uRefractTint"),
        uTheme: gl.getUniformLocation(program, "uTheme"),
        uCompact: gl.getUniformLocation(program, "uCompact"),
        uSsaa: gl.getUniformLocation(program, "uSsaa")
      };

      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.listeners.forEach((cb) => cb("lost"));
      });

      canvas.addEventListener("webglcontextrestored", () => {
        this.contextLost = false;
        this._initialized = false;
        this.ensureInit();
        this.listeners.forEach((cb) => cb("restored"));
      });

      this.supported = true;
      return true;
    } catch (err) {
      console.warn("[SkalitoBlackGlass] WebGL init failed, using SVG fallback:", err);
      this.supported = false;
      return false;
    }
  }

  onContextEvent(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  getRecommendedDpr() {
    const rawDpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGl) return Math.min(Math.max(rawDpr, 1), 2);
    // Exact 2x supersampling on 1x desktop monitors (avoids >2x bilinear blur) and native up to 3x on HiDPI
    return rawDpr < 1.5 ? 2 : Math.min(rawDpr, 3);
  }

  /**
   * Renders one Skalito snapshot into the target 2D canvas context
   */
  renderToCanvas(targetCanvas, targetCtx, snapshot, themeValue, cssSize = 0) {
    if (!this.ensureInit()) return false;
    const gl = this.gl;
    const w = Math.max(48, Math.min(targetCanvas.width, 960));
    const h = Math.max(48, Math.min(targetCanvas.height, 960));

    if (this.width !== w || this.height !== h) {
      this.width = w;
      this.height = h;
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const displayPx = cssSize > 0 ? cssSize : w / Math.max(1, this.getRecommendedDpr());
    const compact = Math.max(0, Math.min(1, (92 - displayPx) / 36));
    const useSsaa = !this.isSoftwareGl && w <= 240 ? 1.0 : 0.0;

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    const u = this.uniforms;
    gl.uniform2f(u.uResolution, w, h);
    gl.uniform3f(u.uScale, snapshot.scaleX, snapshot.scaleY, snapshot.scaleZ);
    gl.uniform2f(u.uOffset, snapshot.offsetX, snapshot.offsetY);
    gl.uniform3f(u.uRot, snapshot.rotX, snapshot.rotY, snapshot.rotZ);
    gl.uniform2f(u.uShadow, snapshot.shadowScale, snapshot.shadowAlpha);
    gl.uniform2f(u.uGaze, snapshot.gazeX, snapshot.gazeY);
    gl.uniform4f(u.uEyeShape, snapshot.eyeOpen, snapshot.eyeCurve, snapshot.eyeWidth, snapshot.eyeHeight);
    gl.uniform1f(u.uEyeGlow, snapshot.eyeGlow);
    gl.uniform3f(u.uEyeColor, snapshot.eyeColor[0], snapshot.eyeColor[1], snapshot.eyeColor[2]);
    gl.uniform3f(u.uEyeCore, snapshot.eyeCore[0], snapshot.eyeCore[1], snapshot.eyeCore[2]);
    gl.uniform3f(u.uRefractTint, snapshot.refractTint[0], snapshot.refractTint[1], snapshot.refractTint[2]);
    gl.uniform1f(u.uTheme, themeValue);
    gl.uniform1f(u.uCompact, compact);
    gl.uniform1f(u.uSsaa, useSsaa);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = "high";
    targetCtx.drawImage(this.canvas, 0, 0, w, h, 0, 0, targetCanvas.width, targetCanvas.height);
    return true;
  }

  dispose() {
    if (!this.gl) return;
    if (this.buffer) this.gl.deleteBuffer(this.buffer);
    if (this.program) this.gl.deleteProgram(this.program);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.gl = null;
    this.program = null;
    this.buffer = null;
    this.canvas = null;
    this._initialized = false;
    this.supported = false;
  }
}

export const sharedWebGLEngine = new SharedSkalitoWebGLEngine();
