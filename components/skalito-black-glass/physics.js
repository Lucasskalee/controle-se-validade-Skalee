/**
 * SkalitoMotionEngine — Centralized Organic Animation, Spring Jelly Physics & Natural Blink Brain
 *
 * Implements:
 * - Organic breathing (3–5s, 1–3% volume-preserving squash & stretch)
 * - Subtle vertical float with reactive ground shadow
 * - Randomized blinks (2.5–6s intervals, 60–90ms close, hold, 90–150ms open, occasional double-blinks)
 * - Smooth damped eye tracking (cursor, touch, tour targets) + subtle spontaneous micro-glances
 * - Second-order damped spring jelly physics for tap/poke, movement, and celebration hops
 * - Inactivity auto-sleep and instant wake on interaction
 * - Full prefers-reduced-motion compliance
 */

import { STATE_PRESETS, VALID_LOOK_DIRECTIONS, normalizeState } from "./constants.js";

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export class SkalitoMotionEngine {
  constructor(initialState = "idle") {
    this.state = normalizeState(initialState);
    this.reducedMotion = false;
    this.time = 0;

    // Smoothly interpolated visual parameters
    const preset = STATE_PRESETS[this.state];
    this.eyeColor = [...preset.eyeColor];
    this.eyeCore = [...preset.eyeCore];
    this.refractTint = [...preset.refractTint];
    this.eyeOpen = preset.eyeOpen;
    this.eyeCurve = preset.eyeCurve;
    this.eyeWidth = preset.eyeWidth;
    this.eyeHeight = preset.eyeHeight;
    this.eyeGlow = preset.eyeGlow;
    this.scaleBias = preset.scaleBias;
    this.tiltZ = preset.tiltZ;
    this.tiltX = preset.tiltX;
    this.breathAmp = preset.breathAmp;
    this.floatAmp = preset.floatAmp;

    // Continuous organic phase accumulators (avoid phase jumps when switching states)
    this.breathPhase = Math.random() * Math.PI * 2;
    this.floatPhase = Math.random() * Math.PI * 2;
    this.pulsePhase = 0;
    this.talkPhase = 0;

    // Natural randomized blink state machine
    this.blinkPhase = "open"; // open | closing | hold | opening | gap
    this.blinkTimer = 0;
    this.blinkFactor = 1.0; // 1 = fully open, 0 = fully closed
    this.blinkCloseDur = 0.075;
    this.blinkHoldDur = 0.032;
    this.blinkOpenDur = 0.115;
    this.pendingDoubleBlink = false;
    this.nextBlinkCountdown = randRange(2.5, 5.2);

    // Eye gaze & spontaneous micro-glances (clamped strictly to facial region)
    this.gazeMode = "auto"; // auto | locked
    this.pointerGaze = { x: 0, y: 0 };
    this.pointerActive = false;
    this.pointerIdleTimer = 0;
    this.lockedGaze = { x: 0, y: 0 };
    this.spontaneousGaze = { x: 0, y: 0 };
    this.spontaneousTimer = randRange(2.2, 4.8);
    this.currentGaze = { x: 0, y: 0 };

    // 2nd-order damped spring physics (jelly squash/stretch, vertical hop, lateral sway)
    this.squash = 0;       // positive = vertical stretch, negative = squash
    this.squashVel = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.jiggleZ = 0;
    this.jiggleZVel = 0;
    this.jiggleX = 0;
    this.jiggleXVel = 0;

    // Optional inactivity auto-sleep
    this.autoSleepSeconds = 0; // 0 = disabled unless configured
    this.inactivityTimer = 0;
    this.preSleepState = "idle";

    // Reusable output snapshot (zero GC allocations per frame)
    this.snapshot = {
      time: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      offsetX: 0,
      offsetY: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      shadowScale: 1,
      shadowAlpha: 1,
      gazeX: 0,
      gazeY: 0,
      eyeOpen: 1,
      eyeCurve: 0,
      eyeWidth: 1,
      eyeHeight: 1,
      eyeGlow: 1,
      eyeColor: [0, 0.96, 1],
      eyeCore: [0.647, 1, 1],
      refractTint: [0, 0.34, 0.42],
      blinkFactor: 1,
      state: this.state
    };
  }

  setState(nextState, { withImpulse = true } = {}) {
    const resolved = normalizeState(nextState);
    const changed = resolved !== this.state;
    if (resolved !== "sleeping") {
      this.preSleepState = resolved;
      this.inactivityTimer = 0;
    }
    this.state = resolved;

    if (withImpulse && !this.reducedMotion) {
      if (resolved === "happy") {
        this.triggerCelebrate();
      } else if (resolved === "curious" && changed) {
        this.applyJellyImpulse(0.065, 0.02, -0.06);
      } else if (resolved === "alert" && changed) {
        this.applyJellyImpulse(0.055, 0.015, 0.0);
      } else if (resolved === "talking" && changed) {
        this.applyJellyImpulse(0.04, 0.012, 0.03);
      } else if (resolved === "sleeping" && changed) {
        this.applyJellyImpulse(-0.045, -0.01, 0.02);
      } else if (changed) {
        this.applyJellyImpulse(0.03, 0.0, 0.0);
      }
    }
    return this.state;
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
    if (this.reducedMotion) {
      this.squash = 0;
      this.squashVel = 0;
      this.hopY = 0;
      this.hopVel = 0;
      this.jiggleZ = 0;
      this.jiggleZVel = 0;
      this.jiggleX = 0;
      this.jiggleXVel = 0;
      this.blinkPhase = "open";
      this.blinkFactor = 1.0;
    }
  }

  setAutoSleepSeconds(seconds) {
    this.autoSleepSeconds = Math.max(0, Number(seconds) || 0);
    this.inactivityTimer = 0;
  }

  registerActivity() {
    this.inactivityTimer = 0;
    if (this.state === "sleeping") {
      this.wake();
    }
  }

  wake() {
    this.inactivityTimer = 0;
    const target = this.preSleepState && this.preSleepState !== "sleeping" ? this.preSleepState : "idle";
    this.state = target;
    if (!this.reducedMotion) {
      this.applyJellyImpulse(0.075, 0.035, 0.02);
      this.triggerBlink(false);
    }
    return this.state;
  }

  /**
   * Look toward a named direction or 'auto' (returns to cursor tracking & center)
   */
  setLookDirection(direction) {
    const key = String(direction || "auto").toLowerCase();
    if (key === "auto") {
      this.gazeMode = "auto";
      return;
    }
    const preset = VALID_LOOK_DIRECTIONS[key] || VALID_LOOK_DIRECTIONS.center;
    this.gazeMode = "locked";
    this.lockedGaze.x = preset.x;
    this.lockedGaze.y = preset.y;
  }

  /**
   * Look toward normalized coordinates [-1..1, -1..1] (+X right, +Y up)
   */
  setPointerGaze(nx, ny, active = true) {
    this.pointerGaze.x = clamp(nx, -1, 1);
    this.pointerGaze.y = clamp(ny, -1, 1);
    this.pointerActive = active;
    if (active) {
      this.pointerIdleTimer = 0;
      this.inactivityTimer = 0;
    }
  }

  clearPointerGaze() {
    this.pointerActive = false;
  }

  triggerBlink(doubleBlink = false) {
    if (this.reducedMotion || this.state === "sleeping") return;
    if (this.blinkPhase !== "open" && !doubleBlink) return;
    this.blinkPhase = "closing";
    this.blinkTimer = 0;
    this.blinkCloseDur = randRange(0.06, 0.09);
    this.blinkHoldDur = randRange(0.024, 0.044);
    this.blinkOpenDur = randRange(0.09, 0.15);
    this.pendingDoubleBlink = Boolean(doubleBlink);
    this.nextBlinkCountdown = randRange(2.5, 6.0);
  }

  triggerTap(normX = 0, normY = 0) {
    this.registerActivity();
    if (this.reducedMotion) return;
    // Elastic jelly squash on tap + slight reactive recoil
    this.squashVel -= 1.85;
    this.hopVel += 0.42;
    this.jiggleZVel += clamp(-normX, -1, 1) * 1.45;
    this.jiggleXVel += clamp(normY, -1, 1) * 0.9;
    if (Math.random() > 0.35) {
      this.triggerBlink(false);
    }
  }

  triggerCelebrate() {
    this.registerActivity();
    if (this.reducedMotion) return;
    // Anticipation squash + cheerful jelly hop
    this.squash -= 0.09;
    this.squashVel += 2.35;
    this.hopVel += 1.55;
    this.jiggleZVel += (Math.random() > 0.5 ? 1 : -1) * 0.65;
  }

  applyJellyImpulse(squashImpulse = 0.05, hopImpulse = 0.02, tiltImpulse = 0.0) {
    if (this.reducedMotion) return;
    this.squashVel += squashImpulse * 14.0;
    this.hopVel += hopImpulse * 12.0;
    this.jiggleZVel += tiltImpulse * 9.0;
  }

  step(rawDt) {
    const dt = clamp(rawDt, 0.001, 0.05);
    const preset = STATE_PRESETS[this.state] || STATE_PRESETS.idle;

    // Optional auto-sleep progression
    if (this.autoSleepSeconds > 0 && this.state !== "sleeping") {
      this.inactivityTimer += dt;
      if (this.inactivityTimer >= this.autoSleepSeconds) {
        this.setState("sleeping", { withImpulse: true });
      }
    }

    this.time += dt;

    // 1. Smooth color & expression interpolation (frame-rate independent)
    const colorSpeed = 6.5;
    const exprSpeed = 8.5;
    for (let i = 0; i < 3; i++) {
      this.eyeColor[i] = damp(this.eyeColor[i], preset.eyeColor[i], colorSpeed, dt);
      this.eyeCore[i] = damp(this.eyeCore[i], preset.eyeCore[i], colorSpeed, dt);
      this.refractTint[i] = damp(this.refractTint[i], preset.refractTint[i], colorSpeed, dt);
    }
    this.eyeOpen = damp(this.eyeOpen, preset.eyeOpen, exprSpeed, dt);
    this.eyeCurve = damp(this.eyeCurve, preset.eyeCurve, exprSpeed, dt);
    this.eyeWidth = damp(this.eyeWidth, preset.eyeWidth, exprSpeed, dt);
    this.eyeHeight = damp(this.eyeHeight, preset.eyeHeight, exprSpeed, dt);
    this.eyeGlow = damp(this.eyeGlow, preset.eyeGlow, exprSpeed, dt);
    this.scaleBias = damp(this.scaleBias, preset.scaleBias, 5.5, dt);
    this.tiltZ = damp(this.tiltZ, preset.tiltZ, 6.0, dt);
    this.tiltX = damp(this.tiltX, preset.tiltX, 6.0, dt);
    this.breathAmp = damp(this.breathAmp, preset.breathAmp, 4.5, dt);
    this.floatAmp = damp(this.floatAmp, preset.floatAmp, 4.5, dt);

    // 2. Reduced-motion calm static output (still preserves all 8 expressions & colors!)
    if (this.reducedMotion) {
      const targetGazeX = this.gazeMode === "locked" ? this.lockedGaze.x : preset.gazeBiasX;
      const targetGazeY = this.gazeMode === "locked" ? this.lockedGaze.y : preset.gazeBiasY;
      this.currentGaze.x = damp(this.currentGaze.x, targetGazeX, 10, dt);
      this.currentGaze.y = damp(this.currentGaze.y, targetGazeY, 10, dt);

      const s = this.snapshot;
      s.time = this.time;
      s.scaleX = this.scaleBias;
      s.scaleY = this.scaleBias;
      s.scaleZ = this.scaleBias;
      s.offsetX = 0;
      s.offsetY = 0;
      s.rotX = this.tiltX * 0.5;
      s.rotY = this.currentGaze.x * 0.1;
      s.rotZ = this.tiltZ * 0.5;
      s.shadowScale = 1.0;
      s.shadowAlpha = 1.0;
      s.gazeX = clamp(this.currentGaze.x, -1, 1);
      s.gazeY = clamp(this.currentGaze.y, -1, 1);
      s.eyeOpen = this.eyeOpen;
      s.eyeCurve = this.eyeCurve;
      s.eyeWidth = this.eyeWidth;
      s.eyeHeight = this.eyeHeight;
      s.eyeGlow = this.eyeGlow;
      s.eyeColor[0] = this.eyeColor[0];
      s.eyeColor[1] = this.eyeColor[1];
      s.eyeColor[2] = this.eyeColor[2];
      s.eyeCore[0] = this.eyeCore[0];
      s.eyeCore[1] = this.eyeCore[1];
      s.eyeCore[2] = this.eyeCore[2];
      s.refractTint[0] = this.refractTint[0];
      s.refractTint[1] = this.refractTint[1];
      s.refractTint[2] = this.refractTint[2];
      s.blinkFactor = 1.0;
      s.state = this.state;
      return s;
    }

    // 3. Organic breathing & float oscillators
    this.breathPhase += (dt * Math.PI * 2) / preset.breathPeriod;
    this.floatPhase += (dt * Math.PI * 2) / preset.floatPeriod;
    if (preset.pulseSpeed > 0) {
      this.pulsePhase += dt * preset.pulseSpeed;
    }

    const breathWave = Math.sin(this.breathPhase);
    // Subtle 2nd harmonic makes inhalation/exhalation feel organic rather than mechanical
    const organicBreath = breathWave * 0.82 + Math.sin(this.breathPhase * 2.0 - 0.5) * 0.18;
    const floatWave = Math.sin(this.floatPhase);

    // Talking cadence (expressive subtle head/body micro-gestures without a mouth)
    let talkNodX = 0;
    let talkSwayZ = 0;
    let talkSquash = 0;
    if (this.state === "talking") {
      this.talkPhase += dt;
      talkNodX = Math.sin(this.talkPhase * 5.2) * 0.032 + Math.sin(this.talkPhase * 8.4) * 0.014;
      talkSwayZ = Math.sin(this.talkPhase * 2.7) * 0.045;
      talkSquash = Math.sin(this.talkPhase * 6.4) * 0.014;
    }

    // 4. Natural randomized blink state machine
    this._stepBlink(dt, preset);

    // 5. Gaze tracking + spontaneous micro-glances
    this._stepGaze(dt, preset);

    // 6. Second-order damped spring jelly physics
    // Squash-and-stretch spring
    const kSquash = 135.0;
    const dSquash = 11.5;
    this.squashVel += (-kSquash * this.squash - dSquash * this.squashVel) * dt;
    this.squash += this.squashVel * dt;
    this.squash = clamp(this.squash, -0.22, 0.24);

    // Vertical hop spring with soft landing squash coupling
    const prevHop = this.hopY;
    const kHop = 92.0;
    const dHop = 9.2;
    this.hopVel += (-kHop * this.hopY - dHop * this.hopVel) * dt;
    this.hopY += this.hopVel * dt;
    // Soft ground landing elastic compression when descending through rest height
    if (prevHop > 0.008 && this.hopY <= 0.008 && this.hopVel < -0.18) {
      this.squashVel -= Math.min(1.6, Math.abs(this.hopVel) * 1.15);
    }
    this.hopY = clamp(this.hopY, -0.06, 0.24);

    // Tilt springs
    const kTilt = 96.0;
    const dTilt = 10.5;
    this.jiggleZVel += (-kTilt * this.jiggleZ - dTilt * this.jiggleZVel) * dt;
    this.jiggleZ += this.jiggleZVel * dt;
    this.jiggleXVel += (-kTilt * this.jiggleX - dTilt * this.jiggleXVel) * dt;
    this.jiggleX += this.jiggleXVel * dt;

    // 7. Combine volume-preserving breathing + jelly squash-and-stretch
    const totalVerticalStrain = organicBreath * this.breathAmp + this.squash + talkSquash;
    const scaleY = this.scaleBias * (1.0 + totalVerticalStrain);
    // Preserve volume: scaleX * scaleZ * scaleY ≈ scaleBias^3
    const radialComp = 1.0 / Math.sqrt(Math.max(0.75, 1.0 + totalVerticalStrain));
    const scaleX = this.scaleBias * radialComp;
    const scaleZ = this.scaleBias * radialComp;

    // Vertical float + hop
    const offsetY = floatWave * this.floatAmp + this.hopY;
    const offsetX = this.currentGaze.x * (this.state === "curious" ? 0.042 : 0.018);

    // Reactive ground shadow (height shrinks & softens shadow; squash widens it)
    const liftNorm = clamp(offsetY * 3.4, -0.25, 0.85);
    const shadowScale = clamp((1.0 - liftNorm * 0.26) * (0.65 + 0.35 * radialComp), 0.68, 1.24);
    const shadowAlpha = clamp(1.0 - liftNorm * 0.42, 0.45, 1.15);

    // 3D body rotation follows gaze subtly + state posture + spring jiggle
    const gazeTurnStrength = this.state === "curious" ? 0.22 : this.state === "sleeping" ? 0.04 : 0.13;
    const rotY = this.currentGaze.x * gazeTurnStrength;
    const rotX = this.tiltX - this.currentGaze.y * (gazeTurnStrength * 0.72) + talkNodX + this.jiggleX;
    const rotZ = this.tiltZ - this.currentGaze.x * (this.state === "curious" ? 0.09 : 0.035) + talkSwayZ + this.jiggleZ;

    // Eye glow modulation (pulsing for thinking/critical + natural dimming during blinks)
    const pulseWave = preset.pulseSpeed > 0 ? Math.sin(this.pulsePhase) * preset.pulseAmp : 0;
    const blinkLightFactor = 0.22 + 0.78 * Math.pow(this.blinkFactor, 0.65);
    const finalGlow = Math.max(0.15, (this.eyeGlow + pulseWave) * blinkLightFactor);

    // Subtle breathing on sleepy eyelids
    const sleepLids = this.state === "sleeping" ? 1.0 + organicBreath * 0.22 : 1.0;
    const finalEyeOpen = clamp(this.eyeOpen * this.blinkFactor * sleepLids, 0.04, 1.15);

    const s = this.snapshot;
    s.time = this.time;
    s.scaleX = scaleX;
    s.scaleY = scaleY;
    s.scaleZ = scaleZ;
    s.offsetX = offsetX;
    s.offsetY = offsetY;
    s.rotX = rotX;
    s.rotY = rotY;
    s.rotZ = rotZ;
    s.shadowScale = shadowScale;
    s.shadowAlpha = shadowAlpha;
    s.gazeX = clamp(this.currentGaze.x, -1, 1);
    s.gazeY = clamp(this.currentGaze.y, -1, 1);
    s.eyeOpen = finalEyeOpen;
    s.eyeCurve = this.eyeCurve;
    s.eyeWidth = this.eyeWidth;
    s.eyeHeight = this.eyeHeight;
    s.eyeGlow = finalGlow;
    s.eyeColor[0] = this.eyeColor[0];
    s.eyeColor[1] = this.eyeColor[1];
    s.eyeColor[2] = this.eyeColor[2];
    s.eyeCore[0] = this.eyeCore[0];
    s.eyeCore[1] = this.eyeCore[1];
    s.eyeCore[2] = this.eyeCore[2];
    s.refractTint[0] = this.refractTint[0];
    s.refractTint[1] = this.refractTint[1];
    s.refractTint[2] = this.refractTint[2];
    s.blinkFactor = this.blinkFactor;
    s.state = this.state;
    return s;
  }

  _stepBlink(dt, preset) {
    if (!preset.blinkEnabled) {
      this.blinkPhase = "open";
      this.blinkFactor = damp(this.blinkFactor, 1.0, 10, dt);
      return;
    }

    if (this.blinkPhase === "open") {
      this.blinkFactor = 1.0;
      this.nextBlinkCountdown -= dt;
      if (this.nextBlinkCountdown <= 0) {
        this.blinkPhase = "closing";
        this.blinkTimer = 0;
        this.blinkCloseDur = randRange(0.06, 0.09);
        this.blinkHoldDur = randRange(0.022, 0.044);
        this.blinkOpenDur = randRange(0.09, 0.15);
        this.pendingDoubleBlink = Math.random() < 0.22;
      }
      return;
    }

    this.blinkTimer += dt;

    if (this.blinkPhase === "closing") {
      const t = clamp(this.blinkTimer / this.blinkCloseDur, 0, 1);
      // Accelerating eyelid snap (easeInQuad)
      this.blinkFactor = 1.0 - t * t;
      if (t >= 1) {
        this.blinkPhase = "hold";
        this.blinkTimer = 0;
        this.blinkFactor = 0.0;
      }
    } else if (this.blinkPhase === "hold") {
      this.blinkFactor = 0.0;
      if (this.blinkTimer >= this.blinkHoldDur) {
        this.blinkPhase = "opening";
        this.blinkTimer = 0;
      }
    } else if (this.blinkPhase === "opening") {
      const t = clamp(this.blinkTimer / this.blinkOpenDur, 0, 1);
      // Soft decelerating lid lift (easeOutCubic)
      const inv = 1.0 - t;
      this.blinkFactor = 1.0 - inv * inv * inv;
      if (t >= 1) {
        this.blinkFactor = 1.0;
        if (this.pendingDoubleBlink) {
          this.pendingDoubleBlink = false;
          this.blinkPhase = "gap";
          this.blinkTimer = 0;
          this.blinkGapDur = randRange(0.11, 0.17);
        } else {
          this.blinkPhase = "open";
          this.nextBlinkCountdown = randRange(2.5, 6.0);
        }
      }
    } else if (this.blinkPhase === "gap") {
      this.blinkFactor = 1.0;
      if (this.blinkTimer >= this.blinkGapDur) {
        this.blinkPhase = "closing";
        this.blinkTimer = 0;
        this.blinkCloseDur = randRange(0.055, 0.075);
        this.blinkHoldDur = randRange(0.018, 0.032);
        this.blinkOpenDur = randRange(0.09, 0.13);
      }
    }
  }

  _stepGaze(dt, preset) {
    let targetX = preset.gazeBiasX;
    let targetY = preset.gazeBiasY;

    if (this.state === "sleeping") {
      targetX = preset.gazeBiasX;
      targetY = preset.gazeBiasY;
    } else if (this.gazeMode === "locked") {
      targetX = this.lockedGaze.x;
      targetY = this.lockedGaze.y;
    } else {
      // Smoothly return pointer gaze to center if pointer hasn't moved recently
      if (this.pointerActive) {
        this.pointerIdleTimer += dt;
        if (this.pointerIdleTimer > 4.2) {
          this.pointerActive = false;
        }
      }

      if (this.pointerActive) {
        targetX = clamp(this.pointerGaze.x + preset.gazeBiasX * 0.35, -1, 1);
        targetY = clamp(this.pointerGaze.y + preset.gazeBiasY * 0.35, -1, 1);
      } else {
        // Subtle spontaneous living micro-glances
        this.spontaneousTimer -= dt;
        if (this.spontaneousTimer <= 0) {
          if (Math.random() < 0.45) {
            this.spontaneousGaze.x = 0;
            this.spontaneousGaze.y = 0;
            this.spontaneousTimer = randRange(1.8, 3.6);
          } else {
            const rangeX = this.state === "thinking" ? 0.35 : 0.28;
            const rangeY = this.state === "thinking" ? 0.22 : 0.16;
            this.spontaneousGaze.x = randRange(-rangeX, rangeX);
            this.spontaneousGaze.y = randRange(-rangeY, rangeY);
            this.spontaneousTimer = randRange(1.4, 3.4);
          }
        }
        targetX = clamp(preset.gazeBiasX + this.spontaneousGaze.x, -1, 1);
        targetY = clamp(preset.gazeBiasY + this.spontaneousGaze.y, -1, 1);
      }
    }

    const gazeLambda = this.pointerActive ? 9.5 : 4.2;
    this.currentGaze.x = damp(this.currentGaze.x, targetX, gazeLambda, dt);
    this.currentGaze.y = damp(this.currentGaze.y, targetY, gazeLambda, dt);
  }
}
