/**
 * BootLab.js — Laboratório Isolado de Inicialização & Renderização Híbrida (/boot-lab · Etapa 1.5D)
 *
 * Configuração oficial padrão: SKALEE OFICIAL — HÍBRIDO (5,0s · 6 cenas)
 * - Logo Skalee: Oficial 2D de alta fidelidade (Monograma + SKALEE + CRIAR. EVOLUIR. IMPACTAR. + CONTROLE DE VALIDADE)
 * - Skalito: WebGL Black Glass 3D original prioritário (SVG somente em emergência real ou seleção manual)
 * - Renderizadores completamente independentes por componente (Logo / Skalito / Troféus preservado)
 * - Qualidade adaptativa e acessibilidade conforme o dispositivo (Reduced Motion sem desativar WebGL do Skalito)
 */

import {
  SkaleeBoot,
  DEFAULT_BOOT_VARIANT,
  BOOT_VARIANTS,
  SOUND_PROPOSALS
} from "./SkaleeBoot.js";
import { getVariantConfig } from "./BootTimeline.js";
import { BootAudioEngine, loadSoundPreferences } from "./BootAudio.js";
import { BootLogoValidator } from "./BootLogoValidator.js";

const VIEWPORT_PRESETS = [
  { id: "fluid", label: "Tela Atual", width: null, height: null },
  { id: "iphone_max", label: "414 × 896 (iPhone 11 Pro Max)", width: 414, height: 896 },
  { id: "iphone", label: "390 × 844", width: 390, height: 844 },
  { id: "android_lg", label: "412 × 915", width: 412, height: 915 },
  { id: "android", label: "360 × 800", width: 360, height: 800 },
  { id: "small", label: "320 × 568", width: 320, height: 568 },
  { id: "fhd", label: "1920 × 1080", width: 1280, height: 720 },
  { id: "hd", label: "1366 × 768", width: 1024, height: 576 }
];

const LOGO_RENDERER_OPTIONS = [
  { id: "official-2d", label: "Oficial 2D" },
  { id: "webgl-3d", label: "WebGL 3D" },
  { id: "auto", label: "Automática" }
];

const SKALITO_RENDERER_OPTIONS = [
  { id: "webgl", label: "WebGL Black Glass" },
  { id: "svg", label: "SVG de emergência" },
  { id: "auto", label: "Automática" }
];

const HYBRID_CHECKS = [
  { code: "15D-1", title: "SKALEE OFICIAL — HÍBRIDO (5,0s)", type: "human", note: "Logo Oficial 2D + Skalito WebGL Black Glass + áudio + qualidade adaptativa", action: "preset:hybrid" },
  { code: "15D-2", title: "Fidelidade da Logo Oficial 2D", type: "human", note: "Monograma nítido, reflexo mascarado, SKALEE, CRIAR. EVOLUIR. IMPACTAR. e CONTROLE DE VALIDADE", action: "scene:3" },
  { code: "15D-3", title: "Skalito WebGL Black Glass 3D (Cena 05)", type: "human", note: "Vidro obsidiano 3D, reflexos dinâmicos, olhos ciano, física gelatinosa, piscada e toque", action: "scene:4" },
  { code: "15D-4", title: "Independência Logo 2D × Skalito WebGL", type: "tech", note: "Logo em Oficial 2D nunca desativa WebGL do Skalito nem o rebaixa para SVG", action: "tab:sim" },
  { code: "15D-5", title: "Qualidade Econômica × Skalito WebGL", type: "tech", note: "Qualidade econômica preserva o Skalito Black Glass 3D em WebGL", action: "test:low_quality_skalito" },
  { code: "15D-6", title: "Reduced Motion × Skalito WebGL", type: "tech", note: "Suaviza animações preservando o shader 3D WebGL do Skalito", action: "test:reduced_motion_skalito" },
  { code: "15D-7", title: "Homologação Mobile iPhone 11 Pro Max (414 × 896)", type: "human", note: "Enquadramento vertical completo sem cortes nem sobreposição entre texto e Skalito", action: "viewport:iphone_max" },
  { code: "15D-8", title: "Identidade Sonora Preservada (5,0s)", type: "human", note: "Assinatura selecionada preservada ao ativar o modo híbrido oficial", action: "tab:sound" },
  { code: "15D-9", title: "SVG apenas como emergência", type: "tech", note: "SVG só entra se WebGL realmente falhar ou se selecionado manualmente no lab", action: "tab:sim" },
  { code: "15D-10", title: "Isolamento total do app, troféus e Supabase", type: "tech", note: "Troféus (webgl-pbr), Skalito original e regras de negócio intocados; sem deploy", action: "none" }
];

const GEAR_SVG = `
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3.2"></circle>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
  </svg>
`;

function initBootLab() {
  const root = document.getElementById("bootLabRoot");
  if (!root) return;

  const savedAudio = loadSoundPreferences();
  const initialVariant = DEFAULT_BOOT_VARIANT; // "skalee_hybrid"
  const initialVariantCfg = getVariantConfig(initialVariant);

  // Preserva assinatura sonora selecionada pelo usuário se compatível (senão padrão da variante)
  const validSavedProposal = SOUND_PROPOSALS.some((p) => p.id === savedAudio.proposal)
    ? savedAudio.proposal
    : initialVariantCfg.defaultSoundProposal;

  const state = {
    variant: initialVariant,
    logoRenderer: initialVariantCfg.defaultLogoRenderer || "official-2d",
    skalitoRenderer: initialVariantCfg.defaultSkalitoRenderer || "webgl",
    dockCollapsed: true,
    controlsAutoHidden: true,
    activeTab: "cinema", // cinema | validator | sound | sim | matrix
    viewportId: "fluid",
    showHudMetrics: false,
    audioEnabledInLab: !savedAudio.muted,
    selectedProposal: validSavedProposal,
    preferredHybridProposal: validSavedProposal === "metallic_reveal" ? "signature" : validSavedProposal,
    volume: savedAudio.volume,
    muted: savedAudio.muted,
    loop: false,
    speed: 1.0,
    quality: "auto",
    simulateSlowLoad: false,
    simulateError: false,
    reducedMotionOverride: "auto"
  };

  const renderLogoButtonsHtml = () =>
    LOGO_RENDERER_OPTIONS.map(
      (opt) =>
        `<button type="button" class="sk-bootlab-btn ${opt.id === state.logoRenderer ? "is-active" : ""}" data-logo-renderer="${opt.id}">${opt.label}</button>`
    ).join("");

  const renderSkalitoButtonsHtml = () =>
    SKALITO_RENDERER_OPTIONS.map(
      (opt) =>
        `<button type="button" class="sk-bootlab-btn ${opt.id === state.skalitoRenderer ? "is-active" : ""}" data-skalito-renderer="${opt.id}">${opt.label}</button>`
    ).join("");

  root.innerHTML = `
    <div class="sk-bootlab-shell" id="bootLabShell">
      <div class="sk-bootlab-viewport-frame" id="bootViewportFrame">
        <!-- Prévia escura do aplicativo revelado suavemente ao final da abertura (zero flash branco) -->
        <div class="sk-bootlab-app-reveal-bg" aria-hidden="true">
          <div class="sk-bootlab-mock-header">
            <div class="sk-bootlab-mock-brand">
              <img src="/skalee-symbol-transparent.png" alt="Skalee" />
              <div>
                <div class="sk-bootlab-mock-title">Controle de Validades | Skalee</div>
                <div class="sk-bootlab-mock-sub" id="mockRevealSub">Transição contínua · SKALEE OFICIAL — HÍBRIDO</div>
              </div>
            </div>
            <button type="button" class="sk-bootlab-btn is-primary" id="btnReplayFromReveal">
              Reproduzir novamente
            </button>
          </div>
          <div class="sk-bootlab-mock-kpis">
            <div class="sk-bootlab-mock-kpi"><span>Produtos ativos</span><strong>412</strong></div>
            <div class="sk-bootlab-mock-kpi"><span>Vence hoje</span><strong>3</strong></div>
            <div class="sk-bootlab-mock-kpi"><span>Próximos 7 dias</span><strong>18</strong></div>
            <div class="sk-bootlab-mock-kpi"><span>Em oferta</span><strong>24</strong></div>
          </div>
          <div class="sk-bootlab-mock-banner">
            <strong style="font-size:15px;">Transição concluída sem tela branca</strong>
            <p>
              Toque em <strong>Reproduzir novamente</strong> ou abra o ícone de configurações no canto inferior direito para alternar renderizadores independentes da Logo e do Skalito, testar câmera lenta e auditar métricas.
            </p>
          </div>
        </div>

        <!-- Palco Real SkaleeBoot -->
        <div class="sk-bootlab-boot-mount" id="bootStageMount"></div>

        <!-- HUD mínima opcional de FPS / Cena / Renderizadores (desligada por padrão) -->
        <div class="sk-bootlab-hud-badge" id="bootHudBadge" hidden>
          <strong id="hudSceneCode">C01</strong>
          <span id="hudSceneName">Escuridão</span>
          <span>·</span>
          <span id="hudTime">0.00s / 5.00s</span>
          <span>·</span>
          <span id="hudRenderPair">Logo 2D · Skalito WebGL</span>
          <span>·</span>
          <span id="hudFps">-- FPS</span>
        </div>
      </div>

      <!-- Botão Discreto de Configurações (44×44px, oculto automaticamente durante a reprodução) -->
      <button
        type="button"
        class="sk-bootlab-gear-fab is-cinema-hidden"
        id="btnFloatingSettings"
        aria-label="Abrir controles do laboratório"
        aria-expanded="false"
        title="Controles do laboratório"
      >
        ${GEAR_SVG}
      </button>

      <!-- Dock Inferior Recolhível -->
      <div class="sk-bootlab-dock-wrap is-collapsed" id="bootDockWrap">
        <section class="sk-bootlab-dock-panel" aria-label="Painel do Laboratório Skalee Boot">
          <header class="sk-bootlab-dock-header">
            <div class="sk-bootlab-tabs" role="tablist">
              <button type="button" class="sk-bootlab-tab is-active" data-tab="cinema" role="tab">Cinema &amp; Híbrido</button>
              <button type="button" class="sk-bootlab-tab" data-tab="sim" role="tab">Renderizadores &amp; Métricas</button>
              <button type="button" class="sk-bootlab-tab" data-tab="sound" role="tab">Identidade Sonora (4)</button>
              <button type="button" class="sk-bootlab-tab" data-tab="validator" role="tab">Comparar Logo</button>
              <button type="button" class="sk-bootlab-tab" data-tab="matrix" role="tab">Checklist 1.5D</button>
            </div>
            <div class="sk-bootlab-header-links">
              <button type="button" class="sk-bootlab-btn is-primary" id="btnWatchCinemaClean">
                Assistir Limpo
              </button>
              <button type="button" class="sk-bootlab-btn" id="btnCloseDock" aria-label="Ocultar controles">
                Ocultar <span class="sk-bootlab-kbd-hint">(H)</span>
              </button>
              <a href="/" class="sk-bootlab-btn">Voltar</a>
            </div>
          </header>

          <div class="sk-bootlab-dock-body">
            <!-- ABA 1: CINEMA, VERSÕES & SELETORES RÁPIDOS HÍBRIDOS -->
            <div class="sk-bootlab-pane" data-pane="cinema">
              <div>
                <span class="sk-bootlab-label">Configuração Oficial &amp; Versões para Comparação</span>
                <div class="sk-bootlab-row" id="variantButtonsRow">
                  <button type="button" class="sk-bootlab-btn is-primary is-active" id="btnOfficialHybridPreset" data-variant="skalee_hybrid">
                    SKALEE OFICIAL — HÍBRIDO (5,0s)
                  </button>
                  <button type="button" class="sk-bootlab-btn" data-variant="stage_1_5b">
                    Etapa 1.5B — Abertura + Skalito (5,0s)
                  </button>
                  <button type="button" class="sk-bootlab-btn" data-variant="metallic_reveal">
                    Metallic Reveal (4,2s)
                  </button>
                </div>
              </div>

              <!-- Seletores independentes rápidos + resumo ativo por componente -->
              <div class="sk-bootlab-metrics-grid">
                <div class="sk-bootlab-metric">
                  <span>Logo ativa</span>
                  <strong id="quickLogoActive">Oficial 2D (Alta Fidelidade)</strong>
                </div>
                <div class="sk-bootlab-metric">
                  <span>Skalito ativo</span>
                  <strong id="quickSkalitoActive">WebGL Black Glass 3D</strong>
                </div>
                <div class="sk-bootlab-metric">
                  <span>Troféus (isolado)</span>
                  <strong>WebGL PBR (preservado)</strong>
                </div>
                <div class="sk-bootlab-metric">
                  <span>Qualidade / Acessibilidade</span>
                  <strong id="quickQualityAccess">Adaptativa · Sistema</strong>
                </div>
              </div>

              <div class="sk-bootlab-row" style="justify-content:space-between;">
                <div>
                  <span class="sk-bootlab-label">Renderização da Logo</span>
                  <div class="sk-bootlab-row">${renderLogoButtonsHtml()}</div>
                </div>
                <div>
                  <span class="sk-bootlab-label">Renderização do Skalito</span>
                  <div class="sk-bootlab-row">${renderSkalitoButtonsHtml()}</div>
                </div>
              </div>

              <div class="sk-bootlab-row">
                <button type="button" class="sk-bootlab-btn is-primary" id="btnPlayFull">Reproduzir (5,0s)</button>
                <button type="button" class="sk-bootlab-btn" id="btnPlaySlowHalf">Câmera lenta 0,5x</button>
                <button type="button" class="sk-bootlab-btn" id="btnPlaySlowQuarter">Câmera lenta 0,25x</button>
                <button type="button" class="sk-bootlab-btn" id="btnPlayReduced">Reduzida (1,35s)</button>
                <button type="button" class="sk-bootlab-btn" id="btnPause">Pausar</button>
                <button type="button" class="sk-bootlab-btn" id="btnStartWithSound">Iniciar com som</button>
                <button type="button" class="sk-bootlab-btn" id="btnFullscreen">Tela cheia</button>
              </div>

              <div>
                <span class="sk-bootlab-label" id="timelineHeading">Linha do tempo cinematográfica (0,0s – 5,0s)</span>
                <div class="sk-bootlab-scrubber-wrap">
                  <input type="range" id="bootScrubber" class="sk-bootlab-range" min="0" max="5.0" step="0.01" value="0" aria-label="Posição da abertura em segundos" />
                  <span class="sk-bootlab-time" id="scrubberTimeLabel">0.00s / 5.00s</span>
                </div>
              </div>

              <div>
                <span class="sk-bootlab-label" id="scenesHeading">Cenas oficiais — SKALEE OFICIAL — HÍBRIDO</span>
                <div class="sk-bootlab-row" id="sceneButtonsRow"></div>
              </div>

              <div>
                <span class="sk-bootlab-label">Velocidade contínua</span>
                <div class="sk-bootlab-row" id="speedButtonsRow">
                  ${[0.25, 0.5, 1, 1.5]
                    .map(
                      (sp) =>
                        `<button type="button" class="sk-bootlab-btn ${sp === 1 ? "is-active" : ""}" data-speed="${sp}">${sp}x</button>`
                    )
                    .join("")}
                </div>
              </div>
            </div>

            <!-- ABA 2: RENDERIZADORES INDEPENDENTES, DISPOSITIVOS & MÉTRICAS -->
            <div class="sk-bootlab-pane" data-pane="sim" hidden>
              <div class="sk-bootlab-notice">
                <strong>Independência de renderizadores ativa:</strong> a logo em <strong>Oficial 2D</strong>, a <strong>Qualidade econômica</strong> e o <strong>Reduced Motion</strong> nunca desativam o <strong>WebGL Black Glass 3D</strong> do Skalito nem os troféus (<code>webgl-pbr</code>).
              </div>

              <div class="sk-bootlab-row">
                <button type="button" class="sk-bootlab-btn is-primary" id="btnApplyHybridFromSim">
                  Aplicar SKALEE OFICIAL — HÍBRIDO
                </button>
              </div>

              <div class="sk-bootlab-row" style="justify-content:space-between;">
                <div>
                  <span class="sk-bootlab-label">Renderização da Logo (independente)</span>
                  <div class="sk-bootlab-row">${renderLogoButtonsHtml()}</div>
                </div>
                <div>
                  <span class="sk-bootlab-label">Renderização do Skalito (independente)</span>
                  <div class="sk-bootlab-row">${renderSkalitoButtonsHtml()}</div>
                </div>
              </div>

              <div>
                <span class="sk-bootlab-label">Qualidade gráfica adaptativa (não converte Skalito para SVG)</span>
                <div class="sk-bootlab-row" id="qualityButtonsRow">
                  ${[
                    ["auto", "Adaptativa"],
                    ["high", "Alta"],
                    ["medium", "Média"],
                    ["low", "Econômica"]
                  ]
                    .map(
                      ([id, lbl]) =>
                        `<button type="button" class="sk-bootlab-btn ${id === "auto" ? "is-active" : ""}" data-quality="${id}">${lbl}</button>`
                    )
                    .join("")}
                </div>
              </div>

              <div>
                <span class="sk-bootlab-label">Simulações de carregamento e acessibilidade</span>
                <div class="sk-bootlab-row">
                  <button type="button" class="sk-bootlab-btn" id="btnSimReducedMotion">Reduced Motion: Sistema</button>
                  <button type="button" class="sk-bootlab-btn" id="btnSimSlowLoad">Carregamento lento: Off</button>
                  <button type="button" class="sk-bootlab-btn is-primary" id="btnFinishSlowLoad" hidden>Concluir carregamento agora</button>
                  <button type="button" class="sk-bootlab-btn is-danger" id="btnSimError">Simular falha</button>
                  <button type="button" class="sk-bootlab-btn" id="btnSimBackground">Retorno 2º plano</button>
                  <button type="button" class="sk-bootlab-btn" id="btnToggleHud">Exibir HUD: Off</button>
                </div>
              </div>

              <div>
                <span class="sk-bootlab-label">Alternar Viewport Mobile e Desktop</span>
                <div class="sk-bootlab-row" id="viewportButtonsRow">
                  ${VIEWPORT_PRESETS.map(
                    (vp) =>
                      `<button type="button" class="sk-bootlab-btn ${vp.id === "fluid" ? "is-active" : ""}" data-viewport="${vp.id}">${vp.label}</button>`
                  ).join("")}
                </div>
              </div>

              <div class="sk-bootlab-metrics-grid" id="bootMetricsGrid">
                <div class="sk-bootlab-metric"><span>Renderizador da Logo (ativo)</span><strong id="mLogoRenderer">--</strong></div>
                <div class="sk-bootlab-metric"><span>Renderizador do Skalito (ativo)</span><strong id="mSkalitoRenderer">--</strong></div>
                <div class="sk-bootlab-metric"><span>Troféus (preservado)</span><strong id="mTrophyRenderer">WebGL PBR (webgl-pbr)</strong></div>
                <div class="sk-bootlab-metric"><span>Qualidade / Reduced Motion</span><strong id="mQuality">--</strong></div>
                <div class="sk-bootlab-metric"><span>FPS medido / frame</span><strong id="mFps">Aguardando medição</strong></div>
                <div class="sk-bootlab-metric"><span>Canvas real (px) / DPR</span><strong id="mResolution">--</strong></div>
                <div class="sk-bootlab-metric"><span>Proporção Logo / Δ oficial</span><strong id="mRatio">--</strong></div>
                <div class="sk-bootlab-metric"><span>Geometria Logo 3D</span><strong id="mGeo">--</strong></div>
              </div>
            </div>

            <!-- ABA 3: IDENTIDADE SONORA (4 PROPOSTAS + EXPORTAÇÃO WAV) -->
            <div class="sk-bootlab-pane" data-pane="sound" hidden>
              <div class="sk-bootlab-row">
                <button type="button" class="sk-bootlab-btn is-primary" id="btnUnlockSoundTab">Iniciar abertura com som</button>
                <button type="button" class="sk-bootlab-btn" id="btnToggleMute">Silenciar</button>
                <button type="button" class="sk-bootlab-btn" id="btnToggleLoop">Repetir: Desligado</button>
                <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:180px;">
                  <span class="sk-bootlab-label" style="margin:0;">Volume</span>
                  <input type="range" id="soundVolumeRange" class="sk-bootlab-range" min="0" max="1" step="0.02" value="${state.volume}" aria-label="Volume do áudio" />
                  <span class="sk-bootlab-time" id="soundVolumeLabel" style="min-width:44px;">${Math.round(state.volume * 100)}%</span>
                </div>
              </div>

              <div class="sk-bootlab-sound-grid" id="soundProposalGrid">
                ${SOUND_PROPOSALS.map(
                  (p) => `
                  <article class="sk-bootlab-sound-card ${p.id === state.selectedProposal ? "is-selected" : ""}" data-proposal-card="${p.id}">
                    <div class="sk-bootlab-sound-head">
                      <span class="sk-bootlab-sound-title">${p.number} — ${p.name}</span>
                      <span class="sk-bootlab-sound-key">${p.keySignature}</span>
                    </div>
                    <p class="sk-bootlab-sound-desc">${p.tagline}. ${p.character}</p>
                    <div class="sk-bootlab-sound-motif">Assinatura: ${p.motifNotes}</div>
                    <div class="sk-bootlab-sound-actions">
                      <button type="button" class="sk-bootlab-btn" data-sound-preview="${p.id}">Ouvir áudio</button>
                      <button type="button" class="sk-bootlab-btn is-primary" data-sound-sync="${p.id}">Sincronizar</button>
                      <button type="button" class="sk-bootlab-btn" data-sound-select="${p.id}">${p.id === state.selectedProposal ? "Preferida ✓" : "Selecionar"}</button>
                      <button type="button" class="sk-bootlab-btn" data-sound-wav="${p.id}">Exportar WAV</button>
                    </div>
                  </article>
                `
                ).join("")}
              </div>

              <div class="sk-bootlab-notice" id="soundStatusNotice">
                Assinatura selecionada preservada automaticamente no modo <strong>SKALEE OFICIAL — HÍBRIDO</strong> (5,0s).
              </div>
            </div>

            <!-- ABA 4: COMPARADOR VISUAL DA LOGO -->
            <div class="sk-bootlab-pane" data-pane="validator" hidden>
              <div id="logoValidatorMount"></div>
            </div>

            <!-- ABA 5: CHECKLIST DE HOMOLOGAÇÃO ETAPA 1.5D -->
            <div class="sk-bootlab-pane" data-pane="matrix" hidden>
              <div class="sk-bootlab-notice">
                Itens em <strong>verde</strong> têm garantia arquitetural validada; itens em <strong>âmbar</strong> aguardam sua homologação visual e auditiva real no dispositivo antes da integração definitiva.
              </div>
              <div class="sk-bootlab-matrix" id="homologationMatrixGrid">
                ${HYBRID_CHECKS.map(
                  (item) => `
                  <div class="sk-bootlab-matrix-item">
                    <div class="sk-bootlab-matrix-copy">
                      <span class="sk-bootlab-matrix-code">${item.code} — ${item.title}</span>
                      <span class="sk-bootlab-matrix-status ${item.type === "tech" ? "is-tech" : "is-human"}">
                        ${item.type === "tech" ? "Técnico pronto" : "Aguarda homologação visual/auditiva"} · ${item.note}
                      </span>
                    </div>
                    ${
                      item.action !== "none"
                        ? `<button type="button" class="sk-bootlab-btn" data-matrix-action="${item.action}" style="min-width:68px;padding:0 10px;">Testar</button>`
                        : ""
                    }
                  </div>
                `
                ).join("")}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  const stageMount = document.getElementById("bootStageMount");
  const viewportFrame = document.getElementById("bootViewportFrame");
  const dockWrap = document.getElementById("bootDockWrap");
  const btnFloatingSettings = document.getElementById("btnFloatingSettings");
  const btnCloseDock = document.getElementById("btnCloseDock");
  const hudBadge = document.getElementById("bootHudBadge");
  const hudSceneCode = document.getElementById("hudSceneCode");
  const hudSceneName = document.getElementById("hudSceneName");
  const hudTime = document.getElementById("hudTime");
  const hudRenderPair = document.getElementById("hudRenderPair");
  const hudFps = document.getElementById("hudFps");
  const scrubber = document.getElementById("bootScrubber");
  const scrubberTimeLabel = document.getElementById("scrubberTimeLabel");
  const timelineHeading = document.getElementById("timelineHeading");
  const scenesHeading = document.getElementById("scenesHeading");
  const sceneButtonsRow = document.getElementById("sceneButtonsRow");
  const mockRevealSub = document.getElementById("mockRevealSub");
  const btnPlayFull = document.getElementById("btnPlayFull");
  const btnPlayReduced = document.getElementById("btnPlayReduced");
  const btnPause = document.getElementById("btnPause");
  const btnSimSlowLoad = document.getElementById("btnSimSlowLoad");
  const btnFinishSlowLoad = document.getElementById("btnFinishSlowLoad");
  const btnSimReducedMotion = document.getElementById("btnSimReducedMotion");
  const btnToggleHud = document.getElementById("btnToggleHud");
  const btnToggleMute = document.getElementById("btnToggleMute");
  const btnToggleLoop = document.getElementById("btnToggleLoop");
  const soundVolumeRange = document.getElementById("soundVolumeRange");
  const soundVolumeLabel = document.getElementById("soundVolumeLabel");
  const soundStatusNotice = document.getElementById("soundStatusNotice");
  const validatorMount = document.getElementById("logoValidatorMount");

  const logoValidator = new BootLogoValidator(validatorMount, {
    onSelectIphonePreview: () => {
      applyViewportPreset("iphone_max");
      setActiveTab("cinema");
      playLabBoot("full", { autoHide: true, speed: 1.0 });
    }
  });

  const audioEngine = new BootAudioEngine({
    proposal: state.selectedProposal,
    volume: state.volume,
    muted: state.muted,
    enabled: state.audioEnabledInLab
  });

  function hideControlsForPlayback() {
    setDockCollapsed(true);
    state.controlsAutoHidden = true;
    btnFloatingSettings.classList.add("is-cinema-hidden");
  }

  function revealFloatingGear() {
    state.controlsAutoHidden = false;
    btnFloatingSettings.classList.remove("is-cinema-hidden");
  }

  const boot = new SkaleeBoot(stageMount, {
    variant: state.variant,
    logoRenderer: state.logoRenderer,
    skalitoRenderer: state.skalitoRenderer,
    productName: "Controle de Validade",
    mode: "full",
    quality: state.quality,
    reducedMotion: state.reducedMotionOverride,
    audioEngine,
    audioEnabled: state.audioEnabledInLab,
    soundProposal: state.selectedProposal,
    showMascot: true,
    allowSkip: true,
    onStateChange: (m) => syncUiFromMetrics(m),
    onComplete: () => {
      revealFloatingGear();
    },
    onAutoplayBlocked: () => {
      if (soundStatusNotice) {
        soundStatusNotice.innerHTML =
          'O navegador bloqueou o áudio automático inicial. Toque em <strong>"Iniciar com som"</strong> para liberar a identidade sonora.';
      }
    }
  });

  function setDockCollapsed(collapsed) {
    state.dockCollapsed = Boolean(collapsed);
    dockWrap.classList.toggle("is-collapsed", state.dockCollapsed);
    btnFloatingSettings.setAttribute("aria-expanded", String(!state.dockCollapsed));
    btnFloatingSettings.hidden = !state.dockCollapsed;
    if (!state.dockCollapsed) {
      revealFloatingGear();
    }
  }

  function setActiveTab(tabId) {
    state.activeTab = tabId;
    root.querySelectorAll(".sk-bootlab-tab").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.tab === tabId);
    });
    root.querySelectorAll(".sk-bootlab-pane").forEach((el) => {
      el.hidden = el.dataset.pane !== tabId;
    });
    if (tabId === "validator") {
      logoValidator.ensureLoaded();
    }
  }

  function setSpeedValue(rate) {
    state.speed = rate;
    boot.setSpeed(rate);
    root.querySelectorAll("[data-speed]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.speed) === rate);
    });
  }

  function syncRendererToggleButtons() {
    root.querySelectorAll("[data-logo-renderer]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.logoRenderer === state.logoRenderer);
    });
    root.querySelectorAll("[data-skalito-renderer]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.skalitoRenderer === state.skalitoRenderer);
    });
    root.querySelectorAll("[data-quality]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.quality === state.quality);
    });
    const rmLabel =
      state.reducedMotionOverride === "auto"
        ? "Sistema"
        : state.reducedMotionOverride
          ? "Ativo"
          : "Desligado";
    btnSimReducedMotion.textContent = `Reduced Motion: ${rmLabel}`;
    btnSimReducedMotion.classList.toggle("is-active", state.reducedMotionOverride === true);
  }

  function renderVariantControls() {
    const cfg = getVariantConfig(state.variant);
    const durLabel = cfg.duration.toFixed(1).replace(".", ",");
    const redLabel = cfg.reducedDuration.toFixed(2).replace(".", ",");

    root.querySelectorAll("[data-variant]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.variant === state.variant);
    });

    btnPlayFull.textContent = `Reproduzir (${durLabel}s)`;
    btnPlayReduced.textContent = `Reduzida (${redLabel}s)`;
    scrubber.max = String(cfg.duration);
    timelineHeading.textContent = `Linha do tempo cinematográfica (0,0s – ${durLabel}s)`;
    scenesHeading.textContent = `Cenas oficiais — ${cfg.name}`;
    mockRevealSub.textContent = `Transição contínua · ${cfg.name}`;

    sceneButtonsRow.innerHTML = cfg.scenes
      .map(
        (s, idx) =>
          `<button type="button" class="sk-bootlab-btn" data-scene-idx="${idx}">${s.code} · ${s.name}</button>`
      )
      .join("");

    sceneButtonsRow.querySelectorAll("[data-scene-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        boot.pause();
        revealFloatingGear();
        boot.jumpToScene(Number(btn.dataset.sceneIdx));
      });
    });

    syncRendererToggleButtons();
  }

  function applyOfficialHybridPreset({ autoPlay = true } = {}) {
    state.variant = "skalee_hybrid";
    state.logoRenderer = "official-2d";
    state.skalitoRenderer = "webgl";
    state.quality = "auto";
    state.reducedMotionOverride = "auto";
    // Preserva a assinatura sonora selecionada (restaura a preferida de 5,0s se veio do Metallic Reveal 4,2s)
    if (state.selectedProposal === "metallic_reveal" && state.preferredHybridProposal) {
      state.selectedProposal = state.preferredHybridProposal;
      audioEngine.setProposal(state.selectedProposal);
    }
    boot.applyOfficialHybridPreset();
    renderVariantControls();
    refreshSoundCards();
    if (autoPlay) {
      setSpeedValue(1.0);
      playLabBoot("full", { autoHide: true });
    }
  }

  function switchVariant(variantId, { autoPlay = true } = {}) {
    if (variantId === "skalee_hybrid") {
      applyOfficialHybridPreset({ autoPlay });
      return;
    }
    const next = BOOT_VARIANTS[variantId] ? variantId : DEFAULT_BOOT_VARIANT;
    const cfg = getVariantConfig(next);
    state.variant = next;
    state.logoRenderer = cfg.defaultLogoRenderer || "webgl-3d";
    state.skalitoRenderer = cfg.defaultSkalitoRenderer || "webgl";
    if (next === "metallic_reveal") {
      state.selectedProposal = cfg.defaultSoundProposal;
      audioEngine.setProposal(cfg.defaultSoundProposal);
    }
    boot.setVariant(next, { applyDefaults: true });
    renderVariantControls();
    refreshSoundCards();
    if (autoPlay) {
      setSpeedValue(1.0);
      playLabBoot("full", { autoHide: true });
    }
  }

  function applyViewportPreset(vpId) {
    const vp = VIEWPORT_PRESETS.find((v) => v.id === vpId) || VIEWPORT_PRESETS[0];
    state.viewportId = vp.id;
    root.querySelectorAll("[data-viewport]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.viewport === vp.id);
    });
    if (!vp.width || !vp.height) {
      viewportFrame.classList.remove("is-device-preview");
      viewportFrame.style.width = "100%";
      viewportFrame.style.height = "100%";
    } else {
      viewportFrame.classList.add("is-device-preview");
      viewportFrame.style.width = `${vp.width}px`;
      viewportFrame.style.height = `${vp.height}px`;
    }
  }

  function refreshSoundCards() {
    root.querySelectorAll("[data-proposal-card]").forEach((card) => {
      const id = card.dataset.proposalCard;
      const isSelected = id === state.selectedProposal;
      card.classList.toggle("is-selected", isSelected);
      const selBtn = card.querySelector("[data-sound-select]");
      if (selBtn) selBtn.textContent = isSelected ? "Preferida ✓" : "Selecionar";
    });
    btnToggleMute.textContent = audioEngine.muted ? "Som silenciado (Ativar)" : "Silenciar";
    btnToggleMute.classList.toggle("is-danger", audioEngine.muted);
    btnToggleLoop.textContent = state.loop ? "Repetir: Ligado" : "Repetir: Desligado";
    btnToggleLoop.classList.toggle("is-active", state.loop);
  }

  let lastMetricsDomUpdate = 0;
  function syncUiFromMetrics(m) {
    const now = performance.now();
    const totalStr = Number(m.variantFullDuration || 5.0).toFixed(2);
    hudSceneCode.textContent = m.holdingSlowLoad ? "ESPERA" : m.scene.code;
    hudSceneName.textContent = m.holdingSlowLoad ? "Respiração ambiente" : m.scene.name;
    hudTime.textContent = `${m.cinematicTime.toFixed(2)}s / ${totalStr}s`;
    hudRenderPair.textContent = `Logo ${m.logoRendererActive === "webgl-3d" ? "WebGL 3D" : "Oficial 2D"} · Skalito ${
      m.skalitoRendererActive === "inactive"
        ? "Off"
        : m.skalitoRendererActive === "webgl"
          ? "WebGL 3D"
          : "SVG"
    }`;
    hudFps.textContent = m.fpsMeasured ? `${m.fps} FPS (${m.avgFrameMs}ms)` : "medindo...";
    scrubber.value = String(m.cinematicTime);
    scrubberTimeLabel.textContent = `${m.cinematicTime.toFixed(2)}s / ${totalStr}s`;

    btnPause.textContent = m.paused ? "Retomar" : "Pausar";
    btnFinishSlowLoad.hidden = !m.holdingSlowLoad;

    if (m.paused || m.errorState || m.holdingSlowLoad || m.completed) {
      revealFloatingGear();
    }

    root.querySelectorAll("[data-scene-idx]").forEach((btn) => {
      btn.classList.toggle("is-active", Number(btn.dataset.sceneIdx) === m.sceneIndex);
    });

    if (now - lastMetricsDomUpdate > 220 || !m.playing) {
      lastMetricsDomUpdate = now;
      const setEl = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };
      const logoSummary = `${m.logoRendererLabel || m.renderer} [${m.logoRendererMode || "auto"}]`;
      const skalitoSummary = `${m.skalitoRendererLabel || "WebGL Black Glass 3D"} [${m.skalitoRendererMode || "webgl"}]`;
      const qModeLabel = m.qualityMode === "auto" ? `Adaptativa (${m.qualityLabel})` : m.qualityLabel;
      const rmModeLabel =
        m.reducedMotionMode === "auto"
          ? `Sistema (${m.reducedMotion ? "Ativo" : "Off"})`
          : m.reducedMotion
            ? "Ativo"
            : "Desligado";

      setEl("quickLogoActive", m.logoRendererLabel || "Oficial 2D (Alta Fidelidade)");
      setEl("quickSkalitoActive", m.skalitoRendererLabel || "WebGL Black Glass 3D");
      setEl("quickQualityAccess", `${qModeLabel} · RM ${rmModeLabel}`);

      setEl("mLogoRenderer", logoSummary);
      setEl("mSkalitoRenderer", skalitoSummary);
      setEl("mTrophyRenderer", `WebGL PBR (${m.trophyRendererActive || "webgl-pbr"})`);
      setEl("mQuality", `${qModeLabel} · RM ${rmModeLabel}`);
      setEl("mFps", m.fpsMeasured ? `${m.fps} FPS · min ${m.minFps} · ${m.avgFrameMs}ms` : "Aguardando frames");

      const natDpr = m.nativeDpr ? ` / nat ${Number(m.nativeDpr).toFixed(2)}×` : "";
      const canvasRes = m.canvasResolution || (m.canvasWidth ? `${m.canvasWidth}×${m.canvasHeight} px` : m.resolution || "--");
      setEl("mResolution", `${canvasRes} · DPR ${Number(m.dpr || 1).toFixed(2)}×${natDpr}`);
      setEl(
        "mRatio",
        m.logoMeasuredRatio
          ? `${m.logoMeasuredRatio.toFixed(4)} (Δ ${Number(m.logoRatioDiffPct || 0).toFixed(2)}%)`
          : "--"
      );
      setEl(
        "mGeo",
        m.logoRendererActive === "webgl-3d"
          ? `${m.triangles || 0} tris · ${m.drawCalls || 0} draws`
          : "Nativo 2D (0 tris · 0 draws)"
      );
      logoValidator.updateLiveStageMetrics(m);
    }
  }

  // ---- Ligações de Eventos ----
  btnFloatingSettings.addEventListener("click", () => setDockCollapsed(false));
  btnCloseDock.addEventListener("click", () => setDockCollapsed(true));

  stageMount.addEventListener("pointerdown", () => {
    if (state.controlsAutoHidden) {
      revealFloatingGear();
    }
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "h" || ev.key === "H") {
      setDockCollapsed(!state.dockCollapsed);
    }
  });

  root.querySelectorAll(".sk-bootlab-tab").forEach((tab) => {
    tab.addEventListener("click", () => setActiveTab(tab.dataset.tab));
  });

  root.querySelectorAll("[data-variant]").forEach((btn) => {
    btn.addEventListener("click", () => switchVariant(btn.dataset.variant, { autoPlay: true }));
  });

  document.getElementById("btnApplyHybridFromSim").addEventListener("click", () => {
    applyOfficialHybridPreset({ autoPlay: true });
  });

  // Seletores independentes de renderização da Logo (sincronizados entre todas as abas)
  root.querySelectorAll("[data-logo-renderer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.logoRenderer;
      state.logoRenderer = mode;
      boot.setLogoRenderer(mode);
      syncRendererToggleButtons();
    });
  });

  // Seletores independentes de renderização do Skalito (sincronizados entre todas as abas)
  root.querySelectorAll("[data-skalito-renderer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.skalitoRenderer;
      state.skalitoRenderer = mode;
      boot.setSkalitoRenderer(mode);
      syncRendererToggleButtons();
    });
  });

  async function playLabBoot(mode = "full", { autoHide = true, speed = null } = {}) {
    if (speed !== null) {
      setSpeedValue(speed);
    }
    if (autoHide) {
      hideControlsForPlayback();
    }
    const wantsAudio = !audioEngine.muted && (speed === null || speed === 1);
    if (wantsAudio) {
      state.audioEnabledInLab = true;
      audioEngine.setEnabled(true);
      await audioEngine.ensureUnlocked();
      refreshSoundCards();
    }
    await boot.play({ mode, withAudio: wantsAudio });
  }

  document.getElementById("btnWatchCinemaClean").addEventListener("click", async () => {
    state.showHudMetrics = false;
    hudBadge.hidden = true;
    btnToggleHud.textContent = "Exibir HUD: Off";
    btnToggleHud.classList.remove("is-active");
    await playLabBoot("full", { autoHide: true, speed: 1.0 });
  });

  document.getElementById("btnReplayFromReveal").addEventListener("click", () => {
    playLabBoot("full", { autoHide: true, speed: 1.0 });
  });

  btnPlayFull.addEventListener("click", () => {
    playLabBoot("full", { autoHide: true, speed: 1.0 });
  });

  document.getElementById("btnPlaySlowHalf").addEventListener("click", () => {
    playLabBoot("full", { autoHide: true, speed: 0.5 });
  });

  document.getElementById("btnPlaySlowQuarter").addEventListener("click", () => {
    playLabBoot("full", { autoHide: true, speed: 0.25 });
  });

  btnPlayReduced.addEventListener("click", () => {
    playLabBoot("reduced", { autoHide: true, speed: 1.0 });
  });

  btnPause.addEventListener("click", () => boot.togglePause());

  const startWithSoundHandler = async () => {
    state.audioEnabledInLab = true;
    audioEngine.setEnabled(true);
    audioEngine.setMuted(false);
    await audioEngine.ensureUnlocked();
    refreshSoundCards();
    soundStatusNotice.innerHTML = `Áudio liberado — reproduzindo assinatura <strong>${state.selectedProposal.toUpperCase()}</strong> sincronizada.`;
    setSpeedValue(1.0);
    hideControlsForPlayback();
    boot.play({ mode: "full", withAudio: true });
  };
  document.getElementById("btnStartWithSound").addEventListener("click", startWithSoundHandler);
  document.getElementById("btnUnlockSoundTab").addEventListener("click", startWithSoundHandler);

  document.getElementById("btnFullscreen").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Alguns iframes restringem fullscreen nativo
    }
  });

  scrubber.addEventListener("input", () => {
    boot.pause();
    boot.seekTo(Number(scrubber.value));
  });

  root.querySelectorAll("[data-speed]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setSpeedValue(Number(btn.dataset.speed));
    });
  });

  // ---- Controles da Identidade Sonora ----
  btnToggleMute.addEventListener("click", () => {
    audioEngine.setMuted(!audioEngine.muted);
    refreshSoundCards();
  });

  btnToggleLoop.addEventListener("click", () => {
    state.loop = !state.loop;
    boot.setLoop(state.loop);
    refreshSoundCards();
  });

  soundVolumeRange.addEventListener("input", () => {
    const v = Number(soundVolumeRange.value);
    state.volume = v;
    audioEngine.setVolume(v);
    soundVolumeLabel.textContent = `${Math.round(v * 100)}%`;
  });

  root.querySelectorAll("[data-sound-preview]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.soundPreview;
      state.audioEnabledInLab = true;
      audioEngine.setEnabled(true);
      audioEngine.setMuted(false);
      await audioEngine.ensureUnlocked();
      await audioEngine.play({ proposal: id, mode: "full", force: true });
      refreshSoundCards();
      const prop = SOUND_PROPOSALS.find((p) => p.id === id);
      soundStatusNotice.innerHTML = `Reproduzindo prévia sonora isolada: <strong>${prop?.name || id.toUpperCase()}</strong> (${prop?.durationSec || 5.0}s).`;
    });
  });

  root.querySelectorAll("[data-sound-sync]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.soundSync;
      state.selectedProposal = id;
      if (id !== "metallic_reveal") state.preferredHybridProposal = id;
      state.audioEnabledInLab = true;
      audioEngine.setProposal(id);
      audioEngine.setEnabled(true);
      audioEngine.setMuted(false);
      await audioEngine.ensureUnlocked();
      refreshSoundCards();
      soundStatusNotice.innerHTML = `Assinatura <strong>${id.toUpperCase()}</strong> sincronizada ao vivo com a abertura cinematográfica.`;
      setSpeedValue(1.0);
      hideControlsForPlayback();
      boot.play({ mode: "full", withAudio: true });
    });
  });

  root.querySelectorAll("[data-sound-select]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.soundSelect;
      state.selectedProposal = id;
      if (id !== "metallic_reveal") state.preferredHybridProposal = id;
      audioEngine.setProposal(id);
      refreshSoundCards();
      soundStatusNotice.innerHTML = `Preferência salva localmente: assinatura definida como <strong>${id.toUpperCase()}</strong>.`;
    });
  });

  root.querySelectorAll("[data-sound-wav]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.soundWav;
      const origText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Renderizando...";
      try {
        const res = await audioEngine.downloadWav(id, "full");
        soundStatusNotice.innerHTML = `Arquivo exportado: <strong>${res.filename}</strong> (${Math.round(res.bytes / 1024)} KB, WAV estéreo 44,1 kHz 16-bit).`;
      } catch (err) {
        soundStatusNotice.textContent = `Não foi possível exportar WAV neste navegador: ${String(err?.message || err)}`;
      } finally {
        btn.disabled = false;
        btn.textContent = origText;
      }
    });
  });

  // ---- Controles de Qualidade, Simulações & Viewports ----
  root.querySelectorAll("[data-quality]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = btn.dataset.quality;
      state.quality = q;
      boot.setQuality(q);
      syncRendererToggleButtons();
    });
  });

  btnSimSlowLoad.addEventListener("click", () => {
    state.simulateSlowLoad = !state.simulateSlowLoad;
    boot.setSimulateSlowLoad(state.simulateSlowLoad);
    btnSimSlowLoad.textContent = `Carregamento lento: ${state.simulateSlowLoad ? "On" : "Off"}`;
    btnSimSlowLoad.classList.toggle("is-active", state.simulateSlowLoad);
    if (state.simulateSlowLoad) {
      boot.restart({ withAudio: false });
    }
  });

  btnFinishSlowLoad.addEventListener("click", () => {
    state.simulateSlowLoad = false;
    btnSimSlowLoad.textContent = "Carregamento lento: Off";
    btnSimSlowLoad.classList.remove("is-active");
    boot.notifyAppReady();
  });

  document.getElementById("btnSimError").addEventListener("click", () => {
    boot.setSimulateError(true);
  });

  btnSimReducedMotion.addEventListener("click", () => {
    const order = ["auto", true, false];
    const nextIdx = (order.indexOf(state.reducedMotionOverride) + 1) % order.length;
    state.reducedMotionOverride = order[nextIdx];
    boot.setReducedMotion(state.reducedMotionOverride);
    syncRendererToggleButtons();
  });

  document.getElementById("btnSimBackground").addEventListener("click", () => {
    boot.play({ mode: "background_return" });
  });

  btnToggleHud.addEventListener("click", () => {
    state.showHudMetrics = !state.showHudMetrics;
    hudBadge.hidden = !state.showHudMetrics;
    btnToggleHud.textContent = `Exibir HUD: ${state.showHudMetrics ? "On" : "Off"}`;
    btnToggleHud.classList.toggle("is-active", state.showHudMetrics);
  });

  root.querySelectorAll("[data-viewport]").forEach((btn) => {
    btn.addEventListener("click", () => applyViewportPreset(btn.dataset.viewport));
  });

  // ---- Atalhos do Checklist 1.5D ----
  root.querySelectorAll("[data-matrix-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.matrixAction || "";
      if (action === "preset:hybrid") {
        setActiveTab("cinema");
        applyOfficialHybridPreset({ autoPlay: true });
      } else if (action.startsWith("scene:")) {
        const idx = Number(action.split(":")[1]);
        setActiveTab("cinema");
        boot.pause();
        boot.jumpToScene(idx);
      } else if (action === "test:low_quality_skalito") {
        setActiveTab("sim");
        state.quality = "low";
        boot.setQuality("low");
        syncRendererToggleButtons();
        boot.pause();
        boot.jumpToScene(4);
      } else if (action === "test:reduced_motion_skalito") {
        setActiveTab("sim");
        state.reducedMotionOverride = true;
        boot.setReducedMotion(true);
        syncRendererToggleButtons();
        boot.pause();
        boot.jumpToScene(4);
      } else if (action === "tab:sim") {
        setActiveTab("sim");
      } else if (action === "tab:sound") {
        setActiveTab("sound");
      } else if (action === "viewport:iphone_max") {
        setActiveTab("sim");
        applyViewportPreset("iphone_max");
        playLabBoot("full", { autoHide: true, speed: 1.0 });
      }
    });
  });

  renderVariantControls();
  refreshSoundCards();
  hideControlsForPlayback();

  // Inicia automaticamente SKALEE OFICIAL — HÍBRIDO ao abrir /boot-lab
  boot.play({ mode: "full", withAudio: state.audioEnabledInLab });

  window.addEventListener("beforeunload", () => {
    boot.dispose();
    audioEngine.dispose();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initBootLab, { once: true });
} else {
  initBootLab();
}
