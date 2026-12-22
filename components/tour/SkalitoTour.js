import { skalitoTourSteps } from "./skalitoTourSteps.js";
import { spiritMascotMarkup } from "../skalito/SkalitoMascot.js";

const SKALITO_TOUR_VERSION = 3;
const SKALITO_TOUR_STORAGE = {
  completed: "skalee_tour_concluido",
  version: "skalee_tour_versao",
  dismissedPrompt: "skalee_tour_prompt_dismissed"
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export class SkalitoTour {
  constructor(steps = []) {
    this.steps = steps;
    this.index = 0;
    this.active = false;
    this.isTransitioning = false;
    this.currentTarget = null;
    this.promptDismissedThisSession = false;
    this.openedSettingsByTour = false;
    this.demoTouched = false;
    this.tempStateTimer = null;
    this.statsObserver = null;
    this.toastObserver = null;

    this.resizeHandler = () => this.positionCurrentStep();
    this.keyHandler = (event) => this.handleKey(event);
  }

  init() {
    this.ensureDom();
    this.bindEvents();
    this.bindSystemEvents();
    this.maybeShowPrompt();
  }

  ensureDom() {
    if (this.root && document.body.contains(this.root)) return;

    this.root = document.createElement("div");
    this.root.className = "skalito-tour-root";
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="skalito-tour-scrim" aria-hidden="true"></div>
      <div class="skalito-tour-spotlight" aria-hidden="true"></div>
      <div class="skalito-tour-guide" role="dialog" aria-modal="true" aria-live="polite" aria-label="Tour guiado com Skalito">
        <div class="skalito-mascot-container">
          ${spiritMascotMarkup("Skalito acompanhando o tour", { size: 148, state: "talking" })}
        </div>
        <div class="skalito-tour-speech" data-position="left">
          <button class="skalito-tour-close" type="button" data-tour-action="skip" aria-label="Fechar tour" title="Fechar tour">×</button>
          <p class="skalito-speech-text"></p>
          <div class="skalito-tour-meta">
            <span class="skalito-tour-progress">1 / ${this.steps.length || 20}</span>
          </div>
          <div class="skalito-tour-actions">
            <button class="ghost" type="button" data-tour-action="skip" title="Sair do tour">Pular</button>
            <button class="ghost" type="button" data-tour-action="back" title="Voltar etapa anterior">Voltar</button>
            <button class="primary" type="button" data-tour-action="next" title="Avançar para próxima etapa">Próximo</button>
          </div>
        </div>
      </div>
    `;

    this.prompt = document.createElement("aside");
    this.prompt.className = "skalito-tour-prompt";
    this.prompt.hidden = true;
    this.prompt.setAttribute("aria-label", "Assistente Skalito e tour guiado");
    this.prompt.innerHTML = `
      <button class="skalito-prompt-close" type="button" data-tour-prompt="dismiss" aria-label="Ocultar balão do tour" title="Ocultar balão">×</button>
      <div class="skalito-prompt-copy" role="button" tabindex="0" data-tour-prompt="start" aria-label="Fazer tour guiado">
        <strong>Conhecer?</strong>
        <p>Veja o sistema</p>
      </div>
      <button class="skalito-prompt-avatar" type="button" data-tour-prompt="avatar" aria-label="Skalito — iniciar tour guiado" title="Skalito — clique para iniciar o tour">
        ${spiritMascotMarkup("Skalito", { size: 54, state: "idle", autosleep: 45 })}
      </button>
    `;

    document.body.append(this.root);
    const userArea = document.querySelector("#protectedApp > header .user-area");
    const profileButton = userArea?.querySelector("#headerProfileButton");
    if (userArea && profileButton) {
      userArea.insertBefore(this.prompt, profileButton);
    } else {
      document.body.append(this.prompt);
    }

    this.guide = this.root.querySelector(".skalito-tour-guide");
    this.mascot = this.root.querySelector(".mascot");
    this.tourSkalito = this.root.querySelector("skalito-black-glass");
    this.tourSkalito?.setPaused(true);
    this.headerSkalito = this.prompt.querySelector("skalito-black-glass");
    this.speech = this.root.querySelector(".skalito-tour-speech");
    this.speechText = this.speech.querySelector(".skalito-speech-text");
    this.progress = this.speech.querySelector(".skalito-tour-progress");
    this.spotlight = this.root.querySelector(".skalito-tour-spotlight");
    this.btnBack = this.root.querySelector('[data-tour-action="back"]');
    this.btnNext = this.root.querySelector('[data-tour-action="next"]');
  }

  bindEvents() {
    document.addEventListener("click", (event) => {
      const start = event.target.closest("[data-skalito-tour-start]") || event.target.closest("#personalTourButton");
      if (start) {
        event.preventDefault();
        event.stopPropagation();
        const personalPanel = document.getElementById("personalPanel");
        if (personalPanel && !personalPanel.hidden) {
          document.getElementById("personalClose")?.click();
          personalPanel.classList.remove("show");
          personalPanel.hidden = true;
          const overlay = document.getElementById("personalOverlay");
          if (overlay) {
            overlay.classList.remove("show");
            overlay.hidden = true;
          }
        }
        setTimeout(() => this.start(), 60);
        return;
      }

      const action = event.target.closest("[data-tour-action]")?.dataset.tourAction;
      if (action === "next") this.next();
      if (action === "back") this.back();
      if (action === "skip") this.skip();

      const promptAction = event.target.closest("[data-tour-prompt]")?.dataset.tourPrompt;
      if (promptAction === "start") this.start();
      if (promptAction === "avatar") {
        this.headerSkalito?.tap(0, 0.1);
        this.start();
      }
      if (promptAction === "dismiss") this.dismissPrompt();
    });

    window.addEventListener("skalee:authenticated", () => {
      this.maybeShowPrompt();
      this.greetOnEnter();
    });

    window.addEventListener("skalee:signed-out", () => {
      if (this.prompt) this.prompt.hidden = true;
      if (this.active) this.finish(false);
    });

    // Observa mudanças de autenticação no body
    try {
      const observer = new MutationObserver(() => {
        if (document.body.classList.contains("auth-authenticated")) {
          this.maybeShowPrompt();
        }
      });
      observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    } catch (_) {}
  }

  /**
   * Integração passiva com eventos reais do Controle de Validade (Seção 6).
   * Não altera regras de validade, banco, cadastro, scanner ou permissões.
   */
  bindSystemEvents() {
    const syncBaseline = () => this.syncOperationalBaseline();

    // 1. Validade próxima (#s7) e produtos vencidos/vence hoje (#sToday)
    const sToday = document.getElementById("sToday");
    const s7 = document.getElementById("s7");
    if (typeof MutationObserver !== "undefined" && (sToday || s7)) {
      this.statsObserver = new MutationObserver(() => {
        if (!this.tempStateTimer && !this.active) {
          syncBaseline();
        }
      });
      if (sToday) this.statsObserver.observe(sToday, { childList: true, characterData: true, subtree: true });
      if (s7) this.statsObserver.observe(s7, { childList: true, characterData: true, subtree: true });
    }

    // 2. Leitura do código de barras -> Curious
    const barcodeInput = document.getElementById("barcode");
    const scanBtn = document.getElementById("scanCamera");
    barcodeInput?.addEventListener("focus", () => this.pulseHeaderState("curious", 4000));
    barcodeInput?.addEventListener("input", () => this.pulseHeaderState("curious", 3200));
    scanBtn?.addEventListener("click", () => this.pulseHeaderState("curious", 5500));

    // 3. Consulta de produto -> Thinking
    const searchInput = document.getElementById("search");
    const findBtn = document.getElementById("find");
    searchInput?.addEventListener("input", () => this.pulseHeaderState("thinking", 2600));
    findBtn?.addEventListener("click", () => this.pulseHeaderState("thinking", 2600));

    // 4. Cadastro concluído / Conclusão de tarefa -> Happy (observa toasts reais do sistema)
    const toastEl = document.getElementById("toast");
    if (toastEl && typeof MutationObserver !== "undefined") {
      this.toastObserver = new MutationObserver(() => {
        const text = (toastEl.textContent || "").toLowerCase();
        if (!text.trim()) return;
        if (/(salvo|salva|atualizad|averiguad|conclu[ií]d|vendido|cadastrad|copiad|exportad)/.test(text)) {
          this.pulseHeaderState("happy", 3000, true);
        }
      });
      this.toastObserver.observe(toastEl, { childList: true, characterData: true, subtree: true, attributes: true });
    }

    // Sincroniza estado inicial após carregamento dos indicadores
    setTimeout(syncBaseline, 900);
  }

  getOperationalBaselineState() {
    const todayVal = parseInt(document.getElementById("sToday")?.textContent || "0", 10) || 0;
    const weekVal = parseInt(document.getElementById("s7")?.textContent || "0", 10) || 0;
    if (todayVal > 0) return "critical";
    if (weekVal > 0) return "alert";
    return "idle";
  }

  syncOperationalBaseline() {
    if (!this.headerSkalito || this.active) return;
    if (this.headerSkalito.state === "sleeping") return;
    const target = this.getOperationalBaselineState();
    this.headerSkalito.setState(target, { withImpulse: false });
  }

  greetOnEnter() {
    if (!this.headerSkalito || this.active) return;
    this.pulseHeaderState("happy", 2400, false);
    this.headerSkalito.wave();
  }

  pulseHeaderState(state, durationMs = 2800, celebrate = false) {
    if (!this.headerSkalito || this.active) return;
    if (this.tempStateTimer) {
      clearTimeout(this.tempStateTimer);
      this.tempStateTimer = null;
    }
    this.headerSkalito.setState(state);
    if (celebrate) {
      this.headerSkalito.celebrate();
    }
    this.tempStateTimer = setTimeout(() => {
      this.tempStateTimer = null;
      this.syncOperationalBaseline();
    }, durationMs);
  }

  maybeShowPrompt() {
    if (!document.getElementById("protectedApp") || this.active) return;
    if (document.documentElement.classList.contains("android-app") || document.body.classList.contains("android-app")) {
      if (this.prompt) this.prompt.hidden = true;
      return;
    }
    const userArea = document.querySelector("#protectedApp > header .user-area");
    const profileButton = userArea?.querySelector("#headerProfileButton");
    if (userArea && profileButton && this.prompt && this.prompt.parentElement !== userArea) {
      userArea.insertBefore(this.prompt, profileButton);
    }
    const checkAndShow = () => {
      const isAuthed =
        document.body.classList.contains("auth-authenticated") ||
        document.getElementById("protectedApp")?.getAttribute("aria-hidden") === "false";
      if (!this.active && isAuthed && this.prompt) {
        this.prompt.hidden = false;
        this.prompt.classList.toggle("is-compact", this.promptDismissedThisSession);
        this.syncOperationalBaseline();
      }
    };
    checkAndShow();
    setTimeout(checkAndShow, 350);
  }

  dismissPrompt() {
    this.promptDismissedThisSession = true;
    // Oculta o balão textual "Conhecer?" mantendo o Skalito discreto no cabeçalho
    if (this.prompt) {
      this.prompt.classList.add("is-compact");
    }
  }

  async start(startIndex = 0) {
    this.ensureDom();
    this.active = true;
    this.isTransitioning = false;
    this.index = startIndex;
    this.root.hidden = false;

    // Fecha o painel de configurações se estiver aberto
    const personalPanel = document.getElementById("personalPanel");
    if (personalPanel) {
      personalPanel.classList.remove("show");
      personalPanel.hidden = true;
    }
    const overlay = document.getElementById("personalOverlay");
    if (overlay) {
      overlay.classList.remove("show");
      overlay.hidden = true;
    }

    // Reseta propriedades visuais que poderiam ter sido alteradas no voo final
    if (this.guide) {
      this.guide.classList.remove("is-flying-to-logo", "is-routing");
      this.guide.style.transform = "";
      this.guide.style.filter = "";
      this.guide.style.opacity = "1";
    }
    if (this.speech) {
      this.speech.style.opacity = "1";
      this.speech.style.transform = "";
      this.speech.style.pointerEvents = "auto";
    }
    if (this.spotlight) {
      this.spotlight.style.opacity = "1";
    }

    document.body.classList.add("skalito-tour-active");
    window.removeEventListener("resize", this.resizeHandler);
    window.removeEventListener("scroll", this.resizeHandler);
    window.addEventListener("resize", this.resizeHandler, { passive: true });
    window.addEventListener("scroll", this.resizeHandler, { passive: true });
    document.removeEventListener("keydown", this.keyHandler);
    document.addEventListener("keydown", this.keyHandler);

    this.guide.classList.add("is-entering");
    setTimeout(() => this.guide?.classList.remove("is-entering"), 480);

    // Pausa o Skalito do cabeçalho enquanto o Skalito principal do Tour está ativo
    this.headerSkalito?.setPaused(true);
    this.tourSkalito?.setPaused(false);
    this.tourSkalito?.wake();
    setTimeout(() => this.triggerSpiritEvent("wave"), 160);

    await this.showStep();
  }

  triggerBlink() {
    this.tourSkalito?.blink();
  }

  async next() {
    if (this.isTransitioning) return;
    await this.runAfter();
    if (this.index >= this.steps.length - 1) {
      this.complete();
      return;
    }
    this.index += 1;
    this.triggerBlink();
    await this.showStep();
  }

  async back() {
    if (this.isTransitioning || this.index <= 0) return;
    await this.runAfter();
    this.index -= 1;
    this.triggerBlink();
    await this.showStep();
  }

  skip() {
    this.finish(false);
  }

  complete() {
    localStorage.setItem(SKALITO_TOUR_STORAGE.completed, "true");
    localStorage.setItem(SKALITO_TOUR_STORAGE.version, String(SKALITO_TOUR_VERSION));
    localStorage.setItem(SKALITO_TOUR_STORAGE.dismissedPrompt, String(SKALITO_TOUR_VERSION));
    this.promptDismissedThisSession = true;
    if (this.prompt) this.prompt.classList.add("is-compact");
    this.flyToLogoAndDisappear();
  }

  flyToLogoAndDisappear() {
    this.clearHighlight();
    this.clearDemoRegister();
    if (this.openedSettingsByTour && !document.getElementById("personalPanel")?.hidden) {
      document.getElementById("personalClose")?.click();
    }
    this.openedSettingsByTour = false;

    const logo = document.querySelector(".app-header-logo") || document.querySelector(".app-brand img") || document.querySelector("header img");
    const logoRect = logo ? logo.getBoundingClientRect() : { left: 24, top: 16, width: 36, height: 36 };

    const targetX = logoRect.left + logoRect.width / 2 - 74;
    const targetY = logoRect.top + logoRect.height / 2 - 74;

    this.speech.style.opacity = "0";
    this.speech.style.pointerEvents = "none";
    this.spotlight.style.opacity = "0";
    this.tourSkalito?.setState("happy");
    this.tourSkalito?.celebrate();

    if (reducedMotion()) {
      this.finish(false);
      return;
    }

    this.guide.classList.add("is-flying-to-logo");
    this.guide.style.transform = `translate3d(${Math.round(targetX)}px, ${Math.round(targetY)}px, 0) scale(0.24) rotate(-8deg)`;
    this.guide.style.opacity = "0";

    setTimeout(() => {
      if (logo) {
        logo.classList.remove("logo-absorbed-sparkle");
        void logo.offsetWidth;
        logo.classList.add("logo-absorbed-sparkle");
        setTimeout(() => logo.classList.remove("logo-absorbed-sparkle"), 950);
      }
      this.finish(false);
      this.guide.classList.remove("is-flying-to-logo");
      this.guide.style.transform = "";
      this.guide.style.filter = "";
      this.guide.style.opacity = "1";
      this.spotlight.style.opacity = "1";
      this.speech.style.pointerEvents = "auto";
    }, 1050);
  }

  finish(celebrated) {
    if (celebrated) {
      this.tourSkalito?.setState("happy");
      this.tourSkalito?.celebrate();
    }
    this.clearHighlight();
    this.clearDemoRegister();
    if (this.openedSettingsByTour && !document.getElementById("personalPanel")?.hidden) {
      document.getElementById("personalClose")?.click();
    }
    this.openedSettingsByTour = false;
    this.active = false;
    document.body.classList.remove("skalito-tour-active");
    window.removeEventListener("resize", this.resizeHandler);
    window.removeEventListener("scroll", this.resizeHandler);
    document.removeEventListener("keydown", this.keyHandler);

    setTimeout(() => {
      if (!this.active) {
        this.root.hidden = true;
        this.tourSkalito?.setPaused(true);
        this.headerSkalito?.setPaused(false);
        this.syncOperationalBaseline();
        if (this.guide) {
          this.guide.classList.remove("is-flying-to-logo", "is-routing");
          this.guide.style.transform = "";
          this.guide.style.filter = "";
          this.guide.style.opacity = "1";
        }
      }
    }, celebrated ? 900 : 150);
  }

  async showStep() {
    this.isTransitioning = true;
    const step = this.steps[this.index];

    this.speech.style.opacity = "0";
    this.speech.style.transform = "scale(0.96)";
    this.guide.classList.add("is-routing");

    await this.activatePage(step.page);
    await this.runBefore(step);

    const target = await this.waitForTarget(step.target);
    this.clearHighlight();
    this.currentTarget = target;

    if (this.currentTarget && this.currentTarget !== document.body) {
      this.currentTarget.classList.add("skalito-tour-highlight");
      this.currentTarget.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "nearest" });
    }

    this.configureMascot(step);
    this.speechText.textContent = step.message;
    this.progress.textContent = `${this.index + 1} / ${this.steps.length}`;
    this.speech.dataset.position = step.speechPosition || "left";
    this.btnBack.disabled = this.index === 0;
    this.btnNext.textContent = this.index === this.steps.length - 1 ? "Começar a usar" : "Próximo";

    this.positionCurrentStep();

    await sleep(reducedMotion() ? 50 : 280);
    // Após posicionar o guia, direciona o olhar 3D para o elemento real em destaque
    if (this.currentTarget && this.currentTarget !== document.body && this.tourSkalito) {
      this.tourSkalito.lookAtElement(this.currentTarget);
    }
    this.speech.style.opacity = "1";
    this.speech.style.transform = "scale(1)";
    this.guide.classList.remove("is-routing");
    this.isTransitioning = false;
  }

  async activatePage(page) {
    if (page === "settings") {
      const activePage = document.querySelector(".page.active")?.id;
      if (activePage !== "products") {
        document.querySelector('[data-page="products"]')?.click();
      }
      if (document.getElementById("personalPanel")?.hidden) {
        this.openedSettingsByTour = true;
        document.getElementById("personalSettingsButton")?.click();
      }
      await sleep(reducedMotion() ? 50 : 250);
      return;
    }

    if (!document.getElementById("personalPanel")?.hidden) {
      document.getElementById("personalClose")?.click();
    }

    const tab = document.querySelector(`[data-page="${page}"]`);
    if (tab && !tab.hidden && !document.getElementById(page)?.classList.contains("active")) {
      tab.click();
      await sleep(reducedMotion() ? 50 : 250);
    }
  }

  waitForTarget(selector, timeout = 3500) {
    return new Promise((resolve) => {
      const existing = document.querySelector(selector);
      if (existing) {
        resolve(existing);
        return;
      }
      const start = Date.now();
      const interval = setInterval(() => {
        const el = document.querySelector(selector);
        if (el) {
          clearInterval(interval);
          resolve(el);
        } else if (Date.now() - start > timeout) {
          clearInterval(interval);
          resolve(document.body);
        }
      }, 100);
    });
  }

  clearHighlight() {
    if (this.currentTarget && this.currentTarget !== document.body) {
      this.currentTarget.classList.remove("skalito-tour-highlight");
    }
  }

  configureMascot(step) {
    if (!this.tourSkalito) return;
    const state = step.action || step.mascotAnimation || "talking";
    this.tourSkalito.setState(state);

    if (step.look) {
      this.tourSkalito.lookAt(step.look);
    }

    if (step.event) {
      this.triggerSpiritEvent(step.event);
    }
  }

  positionCurrentStep() {
    if (!this.currentTarget || !this.active) return;
    const step = this.steps[this.index];
    const rect = this.currentTarget.getBoundingClientRect();

    if (this.currentTarget === document.body) {
      this.spotlight.style.opacity = "0";
    } else {
      this.spotlight.style.opacity = "1";
      this.spotlight.style.left = `${Math.max(0, rect.left - 6)}px`;
      this.spotlight.style.top = `${Math.max(0, rect.top - 6)}px`;
      this.spotlight.style.width = `${rect.width + 12}px`;
      this.spotlight.style.height = `${rect.height + 12}px`;
    }

    const isCompact = window.innerWidth <= 768;
    const estimatedWidth = isCompact ? 96 : 148;
    const estimatedHeight = isCompact ? 116 : 164;
    const speechWidth = window.innerWidth <= 480 ? window.innerWidth - 32 : 360;
    const totalGuideWidth = estimatedWidth + speechWidth + 20;

    // Ajusta tamanho responsivo do Skalito no Tour
    if (this.tourSkalito && this.tourSkalito.size !== estimatedWidth) {
      this.tourSkalito.setSize(estimatedWidth);
    }

    const position = step.mascotPosition || "bottom-right";
    let x = rect.right + 16;
    let y = rect.bottom - estimatedHeight + 10;

    if (position === "top-right") {
      x = rect.right + 16;
      y = rect.top - 20;
    } else if (position === "top-left") {
      x = rect.left - totalGuideWidth - 16;
      y = rect.top - 20;
    } else if (position === "bottom-left") {
      x = rect.left - totalGuideWidth - 16;
      y = rect.bottom - estimatedHeight + 10;
    } else if (position === "center") {
      x = (window.innerWidth - totalGuideWidth) / 2;
      y = (window.innerHeight - estimatedHeight) / 2;
    }

    x = Math.max(12, Math.min(x, window.innerWidth - totalGuideWidth - 12));
    y = Math.max(12, Math.min(y, window.innerHeight - estimatedHeight - 24));

    if (isCompact) {
      x = 12;
      y = Math.min(rect.bottom + 16, window.innerHeight - 260);
      if (y < 80) y = 80;
    }

    this.guide.style.setProperty("--sk-tour-x", `${Math.round(x)}px`);
    this.guide.style.setProperty("--sk-tour-y", `${Math.round(y)}px`);
  }

  triggerSpiritEvent(action = "idle") {
    if (!this.tourSkalito) return;
    const evt = String(action || "").toLowerCase();
    if (evt === "celebrate" || evt === "wings" || evt === "flap") {
      this.tourSkalito.celebrate();
    } else if (evt === "wave" || evt === "sparkle") {
      this.tourSkalito.wave();
    } else if (evt === "point") {
      this.tourSkalito.point();
    } else if (evt === "blink") {
      this.tourSkalito.blink();
    }
  }

  triggerPromptSparkle() {
    this.headerSkalito?.wave();
  }

  async runBefore(step) {
    if (step.id === "register-form") {
      this.mockRegisterForm();
    }
  }

  async runAfter() {
    const step = this.steps[this.index];
    if (step?.id === "register-form") {
      this.clearDemoRegister();
    }
  }

  mockRegisterForm() {
    const barcode = document.getElementById("barcode");
    const qty = document.getElementById("qty");
    const expiry = document.getElementById("expiry");
    const found = document.getElementById("found");
    if (barcode) barcode.value = "7891000100103";
    if (qty) qty.value = "24";
    if (found) {
      found.innerHTML = `<strong>Produto de Exemplo:</strong> Leite Integral 1L (Demonstração do Skalito)`;
      found.classList.add("show", "skalito-tour-demo-found");
    }
    if (expiry) {
      const date = new Date();
      date.setDate(date.getDate() + 7);
      expiry.value = date.toISOString().slice(0, 10);
    }
    this.demoTouched = true;
  }

  clearDemoRegister() {
    if (!this.demoTouched) return;
    ["barcode", "qty", "expiry", "photo"].forEach((id) => {
      const input = document.getElementById(id);
      if (input) input.value = "";
    });
    const found = document.getElementById("found");
    if (found?.classList.contains("skalito-tour-demo-found")) {
      found.classList.remove("show", "skalito-tour-demo-found");
      found.innerHTML = "";
    }
    const preview = document.getElementById("preview");
    if (preview) preview.textContent = "Sem foto";
    const offer = document.getElementById("offer");
    if (offer) offer.checked = false;
    this.demoTouched = false;
  }

  handleKey(event) {
    if (!this.active) return;
    if (event.key === "Escape") this.skip();
    if (event.key === "ArrowRight") this.next();
    if (event.key === "ArrowLeft") this.back();
  }
}

// Inicialização automática e exportação global (preserva contrato window.skaleeSkalitoTour / startSkalitoTour)
if (typeof window !== "undefined") {
  const initTour = () => {
    if (!window.skaleeSkalitoTour) {
      window.skaleeSkalitoTour = new SkalitoTour(skalitoTourSteps);
      window.skaleeSkalitoTour.init();
    }
  };

  window.startSkalitoTour = () => {
    if (!window.skaleeSkalitoTour) initTour();
    window.skaleeSkalitoTour.start();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTour);
  } else {
    initTour();
  }
}
