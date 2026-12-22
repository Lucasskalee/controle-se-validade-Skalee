/**
 * Experiência de Desbloqueio de Conquistas — Etapa 1.1
 * Não bloqueante, com troféu 3D girando (ou SVG sem WebGL), atualização animada de XP,
 * celebração do Skalito, partículas calibradas por raridade e limpeza determinística de timers.
 */

import { RARITIES } from "./mockData.js";
import { InteractiveTrophyStage } from "./trophy3dRenderer.js";

const PARTICLE_PALETTES = {
  bronze: ["#e59d65", "#cd7f45", "#fbbf24"],
  prata: ["#f8fafc", "#93c5fd", "#38bdf8"],
  ouro: ["#fef08a", "#f59e0b", "#fcd34d"],
  platina: ["#ffffff", "#00d9ff", "#7cebff", "#006bff"],
  secreto: ["#ddd6fe", "#a78bfa", "#7c3aed"]
};

export class UnlockCelebrationController {
  constructor(mountEl) {
    this.mountEl = mountEl;
    this.activeStage = null;
    this.dismissTimer = null;
    this.fadeOutTimer = null;
    this.particleRaf = 0;
  }

  clearActive() {
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
    if (this.fadeOutTimer) {
      clearTimeout(this.fadeOutTimer);
      this.fadeOutTimer = null;
    }
    if (this.particleRaf) {
      cancelAnimationFrame(this.particleRaf);
      this.particleRaf = 0;
    }
    if (this.activeStage) {
      this.activeStage.destroy();
      this.activeStage = null;
    }
  }

  show({
    trophy,
    levelUpInfo = null,
    xpPercentAfter = 82,
    animationsEnabled = true,
    theme = "dark",
    forceSvgFallback = false
  }) {
    if (!this.mountEl || !trophy) return;
    this.clearActive();

    const rarity = RARITIES[trophy.rarity] || RARITIES.bronze;
    const reduced = !animationsEnabled || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const heading =
      trophy.customHeading ||
      (trophy.rarity === "secreto"
        ? "Conquista secreta revelada"
        : levelUpInfo
          ? `Conquista desbloqueada · Nível ${levelUpInfo.newLevel}`
          : "Conquista desbloqueada");

    this.mountEl.innerHTML = `
      <aside class="sk-cq-unlock-toast sk-cq-unlock-${trophy.rarity}${reduced ? " is-reduced" : ""}" role="status" aria-live="polite">
        <canvas class="sk-cq-unlock-particles" width="460" height="168" aria-hidden="true"></canvas>
        <div class="sk-cq-unlock-trophy-wrap">
          <canvas class="sk-cq-unlock-canvas" width="144" height="144" aria-hidden="true"></canvas>
        </div>
        <div class="sk-cq-unlock-copy">
          <div class="sk-cq-unlock-eyebrow">
            <span class="sk-cq-unlock-rarity-dot" style="background:${rarity.color}"></span>
            <span>${heading}</span>
            <span class="sk-cq-sep" aria-hidden="true">·</span>
            <span>${rarity.label}</span>
          </div>
          <h3 class="sk-cq-unlock-title">${trophy.name}</h3>
          <p class="sk-cq-unlock-desc">${trophy.description}</p>
          <div class="sk-cq-unlock-meta">
            <strong class="sk-cq-unlock-xp">+${Number(trophy.xp || 0).toLocaleString("pt-BR")} XP</strong>
            <div class="sk-cq-unlock-bar" aria-hidden="true">
              <div class="sk-cq-unlock-bar-fill" style="width:${Math.min(100, Math.max(4, xpPercentAfter))}%"></div>
            </div>
            <span class="sk-cq-unlock-pct">${xpPercentAfter}%</span>
          </div>
        </div>
        <div class="sk-cq-unlock-mascot" aria-hidden="true">
          <skalito-black-glass size="54" state="happy" theme="${theme}" renderer="${forceSvgFallback ? "svg" : "auto"}" label="Skalito comemorando"></skalito-black-glass>
        </div>
        <button type="button" class="sk-cq-unlock-close" aria-label="Fechar notificação de conquista">×</button>
      </aside>
    `;

    const toast = this.mountEl.querySelector(".sk-cq-unlock-toast");
    const trophyCanvas = this.mountEl.querySelector(".sk-cq-unlock-canvas");
    const particleCanvas = this.mountEl.querySelector(".sk-cq-unlock-particles");
    const closeBtn = this.mountEl.querySelector(".sk-cq-unlock-close");
    const skalito = this.mountEl.querySelector("skalito-black-glass");

    if (skalito && typeof skalito.celebrate === "function") {
      requestAnimationFrame(() => skalito.celebrate());
    }

    if (trophyCanvas) {
      this.activeStage = new InteractiveTrophyStage(trophyCanvas, trophy, {
        animationsEnabled: !reduced,
        size: 72
      });
    }

    if (!reduced && particleCanvas) {
      this.runParticles(particleCanvas, trophy.rarity);
    }

    closeBtn?.addEventListener("click", () => this.dismiss());

    requestAnimationFrame(() => {
      toast?.classList.add("is-visible");
    });

    const duration =
      trophy.rarity === "platina" ? 7200 : trophy.rarity === "ouro" || trophy.rarity === "secreto" ? 6000 : 5200;
    this.dismissTimer = setTimeout(() => this.dismiss(), duration);
  }

  runParticles(canvas, rarity) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isMobile = typeof window !== "undefined" && (window.innerWidth <= 768 || window.matchMedia?.("(pointer: coarse)").matches);
    const colors = PARTICLE_PALETTES[rarity] || PARTICLE_PALETTES.bronze;
    const baseCount = rarity === "platina" ? 40 : rarity === "ouro" ? 28 : rarity === "secreto" ? 26 : 16;
    const count = isMobile ? Math.max(8, Math.round(baseCount * 0.5)) : baseCount;
    const particles = Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = (rarity === "platina" ? 2.5 : 1.6) + Math.random() * 2.2;
      return {
        x: 64 + (Math.random() - 0.5) * 16,
        y: 80 + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.55,
        size: 1.8 + Math.random() * 2.6,
        alpha: 0.95,
        color: colors[i % colors.length]
      };
    });

    let frame = 0;
    const maxFrames = isMobile ? 65 : 95;
    const step = () => {
      if (document.hidden) {
        this.particleRaf = 0;
        return;
      }
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.965;
        p.vy = p.vy * 0.965 + 0.03;
        p.alpha -= isMobile ? 0.022 : 0.015;
        if (p.alpha > 0.02) {
          alive += 1;
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (alive > 0 && frame < maxFrames) {
        this.particleRaf = requestAnimationFrame(step);
      } else {
        this.particleRaf = 0;
      }
    };
    this.particleRaf = requestAnimationFrame(step);
  }

  dismiss() {
    if (this.dismissTimer) {
      clearTimeout(this.dismissTimer);
      this.dismissTimer = null;
    }
    const toast = this.mountEl?.querySelector(".sk-cq-unlock-toast");
    if (toast) {
      toast.classList.remove("is-visible");
      if (this.fadeOutTimer) clearTimeout(this.fadeOutTimer);
      this.fadeOutTimer = setTimeout(() => {
        this.clearActive();
        if (this.mountEl) this.mountEl.innerHTML = "";
      }, 240);
    } else {
      this.clearActive();
      if (this.mountEl) this.mountEl.innerHTML = "";
    }
  }
}
