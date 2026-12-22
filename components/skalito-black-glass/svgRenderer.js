/**
 * SkalitoSvgRenderer — High-Craft Procedural Multi-Layer Vector SVG Black Glass Renderer
 *
 * Used automatically when:
 * - WebGL is unavailable or context is lost
 * - Explicitly selected in the Animation Lab for side-by-side comparison
 *
 * Zero static PNGs. Every layer (ground shadow, obsidian glass dome, silver studio
 * softbox highlight, Fresnel rim, deep-teal lower refraction, and independent morphable
 * glowing capsule eyes) is driven live by SkalitoMotionEngine.
 */

let svgInstanceCounter = 0;

function rgbToHex(rgb) {
  const r = Math.round(Math.max(0, Math.min(1, rgb[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, rgb[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, rgb[2])) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

export class SkalitoSvgRenderer {
  constructor(container) {
    this.uid = `skbg-${++svgInstanceCounter}`;
    this.container = container;
    this.root = null;
    this.els = {};
    this._mount();
  }

  _mount() {
    const id = this.uid;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("shape-rendering", "geometricPrecision");
    svg.setAttribute("aria-hidden", "true");
    svg.style.display = "block";
    svg.style.overflow = "visible";

    // Smooth dome-slime path: 100% rounded smooth crown, gently flattened wide base
    const bodyPathD =
      "M 120 40 C 172 40 202 82 204 134 C 206 168 184 186 120 186 C 56 186 34 168 36 134 C 38 82 68 40 120 40 Z";

    svg.innerHTML = `
      <defs>
        <radialGradient id="${id}-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#04070d" stop-opacity="0.72" class="skbg-sh-s0"/>
          <stop offset="55%" stop-color="#04070d" stop-opacity="0.34" class="skbg-sh-s1"/>
          <stop offset="100%" stop-color="#04070d" stop-opacity="0"/>
        </radialGradient>

        <radialGradient id="${id}-obsidian" cx="46%" cy="40%" r="64%">
          <stop offset="0%" stop-color="#0E1218" stop-opacity="0.78"/>
          <stop offset="38%" stop-color="#06080C" stop-opacity="0.80"/>
          <stop offset="78%" stop-color="#020305" stop-opacity="0.68"/>
          <stop offset="100%" stop-color="#09111A" stop-opacity="0.58"/>
        </radialGradient>

        <linearGradient id="${id}-softbox" x1="22%" y1="4%" x2="88%" y2="62%">
          <stop offset="0%" stop-color="#DDE5EB" stop-opacity="0.52"/>
          <stop offset="40%" stop-color="#DDE5EB" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#DDE5EB" stop-opacity="0"/>
        </linearGradient>

        <linearGradient id="${id}-left-rim" x1="0%" y1="18%" x2="55%" y2="76%">
          <stop offset="0%" stop-color="#DDE5EB" stop-opacity="0.28"/>
          <stop offset="45%" stop-color="#171B21" stop-opacity="0.10"/>
          <stop offset="100%" stop-color="#030507" stop-opacity="0"/>
        </linearGradient>

        <radialGradient id="${id}-teal-refract" cx="50%" cy="96%" r="62%">
          <stop offset="0%" stop-color="#007085" stop-opacity="0.62" class="skbg-refract-s0"/>
          <stop offset="52%" stop-color="#004451" stop-opacity="0.32" class="skbg-refract-s1"/>
          <stop offset="100%" stop-color="#004451" stop-opacity="0"/>
        </radialGradient>

        <linearGradient id="${id}-fresnel-stroke" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stop-color="#DDE5EB" stop-opacity="0.68"/>
          <stop offset="46%" stop-color="#DDE5EB" stop-opacity="0.22"/>
          <stop offset="82%" stop-color="#008099" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#00D9FF" stop-opacity="0.36"/>
        </linearGradient>

        <filter id="${id}-eye-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4.0" result="blur1"/>
          <feGaussianBlur stdDeviation="1.5" result="blur2"/>
          <feMerge>
            <feMergeNode in="blur1"/>
            <feMergeNode in="blur2"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>

        <clipPath id="${id}-body-clip">
          <path d="${bodyPathD}"/>
        </clipPath>
      </defs>

      <!-- Reactive Ground Shadow -->
      <ellipse class="skbg-shadow" cx="120" cy="204" rx="70" ry="12" fill="url(#${id}-shadow)"/>

      <!-- Animated Semi-Transparent Reflective Obsidian Glass Body Group -->
      <g class="skbg-body-group">
        <!-- Main Smoked Obsidian Translucent Volume -->
        <path d="${bodyPathD}" fill="url(#${id}-obsidian)"/>

        <!-- Internal Glass Reflections & Lower Deep-Teal Refraction (clipped to smooth dome) -->
        <g clip-path="url(#${id}-body-clip)">
          <!-- Lower Internal Deep-Teal Refraction Crescent -->
          <ellipse class="skbg-refract" cx="120" cy="182" rx="86" ry="34" fill="url(#${id}-teal-refract)"/>

          <!-- Sweeping Studio Softbox Highlight (Upper Dome & Top-Right Curve) -->
          <path class="skbg-softbox"
                d="M 56 96 C 66 56 96 44 128 45 C 166 47 188 74 194 114 C 181 80 156 59 124 56 C 92 54 70 70 56 96 Z"
                fill="url(#${id}-softbox)"/>

          <!-- Tight Wet-Glass Specular Crest -->
          <path d="M 122 46 C 150 48 172 62 182 84 C 169 66 149 55 122 51 Z"
                fill="#EEF5FA" fill-opacity="0.36"/>

          <!-- Secondary Left Contour Reflection -->
          <path d="M 41 132 C 42 94 58 64 84 52 C 64 70 50 96 47 134 Z"
                fill="url(#${id}-left-rim)"/>
        </g>

        <!-- Crisp Thin Optical Fresnel Rim -->
        <path class="skbg-rim" d="${bodyPathD}" fill="none" stroke="url(#${id}-fresnel-stroke)" stroke-width="1.55"/>

        <!-- Independent Luminous Eyes Layer -->
        <g class="skbg-eyes-group" filter="url(#${id}-eye-glow)">
          <!-- Neutral / Narrow / Sleep Capsules -->
          <g class="skbg-eyes-capsule">
            <rect class="skbg-eye-left-outer" x="85" y="102" width="18" height="38" rx="9" fill="#00F5FF"/>
            <rect class="skbg-eye-left-core"  x="89" y="106" width="10" height="30" rx="5" fill="#A5FFFF"/>
            <rect class="skbg-eye-right-outer" x="137" y="102" width="18" height="38" rx="9" fill="#00F5FF"/>
            <rect class="skbg-eye-right-core"  x="141" y="106" width="10" height="30" rx="5" fill="#A5FFFF"/>
          </g>
          <!-- Curved Joyful Arc Eyes (HAPPY state) -->
          <g class="skbg-eyes-happy" opacity="0">
            <path class="skbg-arc-left-outer" d="M 81 124 Q 94 106 107 124" fill="none" stroke="#00F5FF" stroke-width="11" stroke-linecap="round"/>
            <path class="skbg-arc-left-core"  d="M 83 123 Q 94 109 105 123" fill="none" stroke="#A5FFFF" stroke-width="5.2" stroke-linecap="round"/>
            <path class="skbg-arc-right-outer" d="M 133 124 Q 146 106 159 124" fill="none" stroke="#00F5FF" stroke-width="11" stroke-linecap="round"/>
            <path class="skbg-arc-right-core"  d="M 135 123 Q 146 109 157 123" fill="none" stroke="#A5FFFF" stroke-width="5.2" stroke-linecap="round"/>
          </g>
          <!-- Serene Curved Closed Eyelids (SLEEPING state) -->
          <g class="skbg-eyes-sleep" opacity="0">
            <path class="skbg-sleep-left-outer" d="M 80 120 Q 94 133 108 120" fill="none" stroke="#00CCE6" stroke-width="6.4" stroke-linecap="round"/>
            <path class="skbg-sleep-left-core"  d="M 82 120 Q 94 131 106 120" fill="none" stroke="#8AF0FA" stroke-width="2.8" stroke-linecap="round"/>
            <path class="skbg-sleep-right-outer" d="M 132 120 Q 146 133 160 120" fill="none" stroke="#00CCE6" stroke-width="6.4" stroke-linecap="round"/>
            <path class="skbg-sleep-right-core"  d="M 134 120 Q 146 131 158 120" fill="none" stroke="#8AF0FA" stroke-width="2.8" stroke-linecap="round"/>
          </g>
        </g>
      </g>
    `;

    this.root = svg;
    this.els = {
      shadow: svg.querySelector(".skbg-shadow"),
      shS0: svg.querySelector(".skbg-sh-s0"),
      shS1: svg.querySelector(".skbg-sh-s1"),
      bodyGroup: svg.querySelector(".skbg-body-group"),
      softbox: svg.querySelector(".skbg-softbox"),
      rim: svg.querySelector(".skbg-rim"),
      refractS0: svg.querySelector(".skbg-refract-s0"),
      refractS1: svg.querySelector(".skbg-refract-s1"),
      eyesGroup: svg.querySelector(".skbg-eyes-group"),
      capsuleGroup: svg.querySelector(".skbg-eyes-capsule"),
      happyGroup: svg.querySelector(".skbg-eyes-happy"),
      sleepGroup: svg.querySelector(".skbg-eyes-sleep"),
      leftOuter: svg.querySelector(".skbg-eye-left-outer"),
      leftCore: svg.querySelector(".skbg-eye-left-core"),
      rightOuter: svg.querySelector(".skbg-eye-right-outer"),
      rightCore: svg.querySelector(".skbg-eye-right-core"),
      arcLeftOuter: svg.querySelector(".skbg-arc-left-outer"),
      arcLeftCore: svg.querySelector(".skbg-arc-left-core"),
      arcRightOuter: svg.querySelector(".skbg-arc-right-outer"),
      arcRightCore: svg.querySelector(".skbg-arc-right-core"),
      sleepLeftOuter: svg.querySelector(".skbg-sleep-left-outer"),
      sleepLeftCore: svg.querySelector(".skbg-sleep-left-core"),
      sleepRightOuter: svg.querySelector(".skbg-sleep-right-outer"),
      sleepRightCore: svg.querySelector(".skbg-sleep-right-core")
    };

    this.container.appendChild(svg);
  }

  render(snapshot, themeValue) {
    if (!this.root) return;
    const e = this.els;

    // 1. Reactive ground shadow
    const shRx = (70 * snapshot.shadowScale).toFixed(2);
    const shRy = (11.5 * snapshot.shadowScale).toFixed(2);
    const shCx = (120 + snapshot.offsetX * 65).toFixed(2);
    e.shadow.setAttribute("cx", shCx);
    e.shadow.setAttribute("rx", shRx);
    e.shadow.setAttribute("ry", shRy);
    const baseShOp = themeValue > 0.5 ? 0.34 : 0.68;
    e.shadow.setAttribute("opacity", (baseShOp * snapshot.shadowAlpha).toFixed(3));

    // 2. Body transform (bottom-anchored organic breathing, float, tilt, squash & stretch)
    const tx = (snapshot.offsetX * 72).toFixed(2);
    const ty = (-snapshot.offsetY * 95).toFixed(2);
    const rotDeg = (-snapshot.rotZ * 57.2958).toFixed(2);
    const sx = snapshot.scaleX.toFixed(4);
    const sy = snapshot.scaleY.toFixed(4);
    e.bodyGroup.setAttribute(
      "transform",
      `translate(120, 146) translate(${tx}, ${ty}) rotate(${rotDeg}) scale(${sx}, ${sy}) translate(-120, -146)`
    );

    // Subtle specular shift with body motion
    const reflShiftX = (-snapshot.rotY * 22 + snapshot.rotZ * 14).toFixed(2);
    const reflShiftY = (snapshot.rotX * 16).toFixed(2);
    e.softbox.setAttribute("transform", `translate(${reflShiftX}, ${reflShiftY})`);
    e.rim.setAttribute("stroke-opacity", themeValue > 0.5 ? "0.62" : "0.92");

    // 3. Refraction tint
    const refColor = rgbToHex(snapshot.refractTint);
    e.refractS0.setAttribute("stop-color", refColor);
    e.refractS1.setAttribute("stop-color", refColor);

    // 4. Independent Eyes (clamped gaze, color, blink compression, happy & sleeping curved arcs)
    const eyeHex = rgbToHex(snapshot.eyeColor);
    const coreHex = rgbToHex(snapshot.eyeCore);
    const gx = (snapshot.gazeX * 17).toFixed(2);
    const gy = (-snapshot.gazeY * 12).toFixed(2);
    e.eyesGroup.setAttribute("transform", `translate(${gx}, ${gy})`);
    e.eyesGroup.setAttribute("opacity", Math.max(0.32, Math.min(1, snapshot.eyeGlow)).toFixed(3));

    const happyBlend = Math.max(0, Math.min(1, snapshot.eyeCurve));
    const sleepBlend = Math.max(0, Math.min(1, -snapshot.eyeCurve));
    const capsuleBlend = Math.max(0, 1 - happyBlend - sleepBlend);

    e.capsuleGroup.setAttribute("opacity", capsuleBlend.toFixed(3));
    e.happyGroup.setAttribute("opacity", happyBlend.toFixed(3));
    e.sleepGroup.setAttribute("opacity", sleepBlend.toFixed(3));

    if (capsuleBlend > 0.02) {
      const w = 18 * snapshot.eyeWidth;
      const h = Math.max(3.2, 38 * snapshot.eyeHeight * snapshot.eyeOpen);
      const r = Math.min(w * 0.5, h * 0.5);
      const cy = 121;
      const lx = 94 - w * 0.5;
      const rx = 146 - w * 0.5;
      const y = cy - h * 0.5;

      const cw = w * 0.58;
      const ch = Math.max(1.8, h - 7);
      const cr = Math.min(cw * 0.5, ch * 0.5);

      e.leftOuter.setAttribute("x", lx.toFixed(2));
      e.leftOuter.setAttribute("y", y.toFixed(2));
      e.leftOuter.setAttribute("width", w.toFixed(2));
      e.leftOuter.setAttribute("height", h.toFixed(2));
      e.leftOuter.setAttribute("rx", r.toFixed(2));
      e.leftOuter.setAttribute("fill", eyeHex);

      e.rightOuter.setAttribute("x", rx.toFixed(2));
      e.rightOuter.setAttribute("y", y.toFixed(2));
      e.rightOuter.setAttribute("width", w.toFixed(2));
      e.rightOuter.setAttribute("height", h.toFixed(2));
      e.rightOuter.setAttribute("rx", r.toFixed(2));
      e.rightOuter.setAttribute("fill", eyeHex);

      e.leftCore.setAttribute("x", (94 - cw * 0.5).toFixed(2));
      e.leftCore.setAttribute("y", (cy - ch * 0.5).toFixed(2));
      e.leftCore.setAttribute("width", cw.toFixed(2));
      e.leftCore.setAttribute("height", ch.toFixed(2));
      e.leftCore.setAttribute("rx", cr.toFixed(2));
      e.leftCore.setAttribute("fill", coreHex);

      e.rightCore.setAttribute("x", (146 - cw * 0.5).toFixed(2));
      e.rightCore.setAttribute("y", (cy - ch * 0.5).toFixed(2));
      e.rightCore.setAttribute("width", cw.toFixed(2));
      e.rightCore.setAttribute("height", ch.toFixed(2));
      e.rightCore.setAttribute("rx", cr.toFixed(2));
      e.rightCore.setAttribute("fill", coreHex);
    }

    if (happyBlend > 0.02) {
      const lift = (18 * snapshot.eyeOpen).toFixed(2);
      const lOuterD = `M 81 125 Q 94 ${(125 - Number(lift)).toFixed(2)} 107 125`;
      const lCoreD = `M 83.5 124 Q 94 ${(124 - Number(lift) * 0.86).toFixed(2)} 104.5 124`;
      const rOuterD = `M 133 125 Q 146 ${(125 - Number(lift)).toFixed(2)} 159 125`;
      const rCoreD = `M 135.5 124 Q 146 ${(124 - Number(lift) * 0.86).toFixed(2)} 156.5 124`;

      e.arcLeftOuter.setAttribute("d", lOuterD);
      e.arcLeftOuter.setAttribute("stroke", eyeHex);
      e.arcLeftCore.setAttribute("d", lCoreD);
      e.arcLeftCore.setAttribute("stroke", coreHex);
      e.arcRightOuter.setAttribute("d", rOuterD);
      e.arcRightOuter.setAttribute("stroke", eyeHex);
      e.arcRightCore.setAttribute("d", rCoreD);
      e.arcRightCore.setAttribute("stroke", coreHex);
    }

    if (sleepBlend > 0.02) {
      e.sleepLeftOuter.setAttribute("stroke", eyeHex);
      e.sleepLeftCore.setAttribute("stroke", coreHex);
      e.sleepRightOuter.setAttribute("stroke", eyeHex);
      e.sleepRightCore.setAttribute("stroke", coreHex);
    }
  }

  setVisible(visible) {
    if (this.root) {
      this.root.style.display = visible ? "block" : "none";
    }
  }

  dispose() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.els = {};
  }
}
