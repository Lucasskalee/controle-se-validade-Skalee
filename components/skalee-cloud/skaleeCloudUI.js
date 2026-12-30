/**
 * SKALEE CLOUD 1.0 — Interface Administrativa e Laboratório Isolado (/cloud-lab)
 *
 * Reutilizável tanto na rota experimental /cloud-lab quanto na aba experimental
 * SKALEE CLOUD dentro da Central Administrativa.
 *
 * Regras:
 * - Apenas o monitor administrativo consulta contagens HEAD. Laboratório sem rede.
 * - Limpeza definitiva travada em DESATIVADA.
 * - Toda estimativa é rotulada explicitamente como "Estimativa".
 */

import {
  BASELINE_SCENARIO,
  RETENTION_PRESETS_DAYS,
  SkaleeCloudEngine,
  buildComparisonMatrix,
  buildDriveFolderPath,
  simulateCapacityProjection
} from "./skaleeCloudEngine.js?v=2.3";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtMB(mb) {
  const n = Number(mb || 0);
  if (n >= 1024) return `${(n / 1024).toFixed(2)} GB`;
  return `${n.toFixed(1)} MB`;
}

function fmtBytes(bytes) {
  const n = Number(bytes || 0);
  if (n >= 1024 ** 4) return `${(n / (1024 ** 4)).toFixed(2)} TB`;
  if (n >= 1024 ** 3) return `${(n / (1024 ** 3)).toFixed(2)} GB`;
  if (n >= 1024 ** 2) return `${(n / (1024 ** 2)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function fmtDate(iso) {
  if (!iso) return "Aguardando execução";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return String(iso);
  }
}

// ============================================================================
// Geradores de Gráficos SVG Nativos (6 gráficos da Seção 10)
// ============================================================================

function renderLineChartGrowthSvg(simNoArch, sim30, sim60, sim90) {
  const W = 520;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = [
    520,
    ...simNoArch.points.map((p) => p.noArchiveSupabaseMB),
    ...sim90.points.map((p) => p.hybridSupabaseMB)
  ];
  const maxVal = Math.max(550, Math.ceil(Math.max(...allVals) / 50) * 50);
  const count = simNoArch.points.length;

  const xOf = (idx) => padL + (idx / Math.max(1, count - 1)) * plotW;
  const yOf = (val) => padT + plotH - (Math.min(maxVal, val) / maxVal) * plotH;

  const poly = (pts, getter) =>
    pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(getter(p)).toFixed(1)}`).join(" ");

  const limitY = yOf(500);
  const gridTicks = [0, Math.round(maxVal * 0.33), Math.round(maxVal * 0.66), maxVal];

  return `
    <svg class="sk-cloud-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Crescimento mensal projetado do Supabase em MB">
      ${gridTicks.map((t) => {
        const y = yOf(t).toFixed(1);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--sk-border-subtle)" stroke-dasharray="3 3" />
          <text x="${padL - 6}" y="${Number(y) + 3}" fill="var(--sk-text-muted)" font-size="10" text-anchor="end">${t}</text>
        `;
      }).join("")}
      <line x1="${padL}" y1="${limitY.toFixed(1)}" x2="${W - padR}" y2="${limitY.toFixed(1)}" stroke="var(--sk-status-danger)" stroke-width="1.5" stroke-dasharray="5 4" />
      <text x="${W - padR}" y="${(limitY - 4).toFixed(1)}" fill="var(--sk-status-danger)" font-size="10" font-weight="700" text-anchor="end">Limite Free 500 MB</text>

      <polyline fill="none" stroke="var(--sk-status-danger)" stroke-width="2.4" points="${poly(simNoArch.points, (p) => p.noArchiveSupabaseMB)}" />
      <polyline fill="none" stroke="var(--sk-status-warning)" stroke-width="2" points="${poly(sim90.points, (p) => p.hybridSupabaseMB)}" />
      <polyline fill="none" stroke="var(--sk-accent-cyan)" stroke-width="2" points="${poly(sim60.points, (p) => p.hybridSupabaseMB)}" />
      <polyline fill="none" stroke="var(--sk-status-safe)" stroke-width="2.5" points="${poly(sim30.points, (p) => p.hybridSupabaseMB)}" />

      ${simNoArch.points.map((p, i) => `
        <text x="${xOf(i).toFixed(1)}" y="${H - 8}" fill="var(--sk-text-muted)" font-size="10.5" text-anchor="middle">${p.months}m</text>
      `).join("")}
    </svg>
  `;
}

function renderStorageHistoryStackedSvg(simSelected) {
  const W = 520;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const pts = simSelected.points;
  const maxVal = Math.max(500, ...pts.map((p) => p.hybridSupabaseMB + p.driveArchiveMB));
  const barW = Math.min(46, (plotW / pts.length) * 0.52);

  return `
    <svg class="sk-cloud-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Histórico comparativo de armazenamento Supabase e Google Drive">
      ${pts.map((p, i) => {
        const cx = padL + ((i + 0.5) / pts.length) * plotW;
        const hSupa = (p.hybridSupabaseMB / maxVal) * plotH;
        const hDrive = (p.driveArchiveMB / maxVal) * plotH;
        const ySupa = padT + plotH - hSupa;
        const yDrive = ySupa - hDrive;
        return `
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${ySupa.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, hSupa).toFixed(1)}" rx="4" fill="var(--sk-accent-blue)" />
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${yDrive.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(0, hDrive).toFixed(1)}" rx="4" fill="var(--sk-accent-cyan)" />
          <text x="${cx.toFixed(1)}" y="${H - 8}" fill="var(--sk-text-muted)" font-size="10.5" text-anchor="middle">${p.months}m</text>
          <text x="${cx.toFixed(1)}" y="${Math.max(12, yDrive - 4).toFixed(1)}" fill="var(--sk-text-secondary)" font-size="9.5" text-anchor="middle">${Math.round(p.hybridSupabaseMB)}MB</text>
        `;
      }).join("")}
    </svg>
  `;
}

function renderMonthlySavingsSvg(simSelected) {
  const W = 520;
  const H = 190;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const pts = simSelected.points;
  const maxVal = Math.max(10, ...pts.map((p) => p.savedMB));
  const barW = Math.min(46, (plotW / pts.length) * 0.52);

  return `
    <svg class="sk-cloud-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Economia acumulada estimada no Supabase em MB">
      ${pts.map((p, i) => {
        const cx = padL + ((i + 0.5) / pts.length) * plotW;
        const h = (p.savedMB / maxVal) * plotH;
        const y = padT + plotH - h;
        return `
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="4" fill="var(--sk-status-safe)" />
          <text x="${cx.toFixed(1)}" y="${H - 8}" fill="var(--sk-text-muted)" font-size="10.5" text-anchor="middle">${p.months}m</text>
          <text x="${cx.toFixed(1)}" y="${Math.max(12, y - 4).toFixed(1)}" fill="var(--sk-status-safe)" font-size="9.5" font-weight="700" text-anchor="middle">+${Math.round(p.savedMB)}MB</text>
        `;
      }).join("")}
    </svg>
  `;
}

function renderHorizontalBarsSvg(items, ariaLabel) {
  const W = 520;
  const rowH = 28;
  const H = Math.max(165, items.length * rowH + 18);
  const labelW = 178;
  const barMaxW = W - labelW - 72;
  const maxVal = Math.max(1, ...items.map((it) => it.value));

  return `
    <svg class="sk-cloud-svg" style="height:${H}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(ariaLabel)}">
      ${items.map((it, idx) => {
        const y = 10 + idx * rowH;
        const bw = Math.max(4, (it.value / maxVal) * barMaxW);
        return `
          <text x="${labelW - 8}" y="${y + 14}" fill="var(--sk-text-secondary)" font-size="11" text-anchor="end">${escapeHtml(it.label)}</text>
          <rect x="${labelW}" y="${y + 4}" width="${barMaxW}" height="14" rx="4" fill="var(--sk-bg-base)" />
          <rect x="${labelW}" y="${y + 4}" width="${bw.toFixed(1)}" height="14" rx="4" fill="${it.color}" />
          <text x="${labelW + barMaxW + 8}" y="${y + 14}" fill="var(--sk-text-primary)" font-size="11" font-weight="700">${escapeHtml(it.display)}</text>
        `;
      }).join("")}
    </svg>
  `;
}

function renderCapacityRunwaySvg(matrixForDay) {
  const policies = [
    { key: 0, label: "Sem arquivamento", color: "var(--sk-status-danger)" },
    { key: 90, label: "Retenção 90 dias", color: "var(--sk-status-warning)" },
    { key: 60, label: "Retenção 60 dias", color: "var(--sk-accent-cyan)" },
    { key: 30, label: "Retenção 30 dias", color: "var(--sk-status-safe)" }
  ];
  const items = policies.map((pol) => {
    const sim = matrixForDay[pol.key];
    const months = pol.key === 0 ? sim.monthsToLimitNoArchive : sim.monthsToLimitHybrid;
    const capped = Math.min(60, months);
    return {
      label: pol.label,
      value: capped,
      display: months >= 60 ? "60+ meses" : `${months} meses`,
      color: pol.color
    };
  });
  return renderHorizontalBarsSvg(items, "Projeção de autonomia até atingir 500 MB no Supabase Free");
}

// ============================================================================
// Montagem do Módulo Visual SKALEE CLOUD
// ============================================================================

export function mountSkaleeCloudModule(container, options = {}) {
  if (!container) return null;
  const mode = options.mode || "admin"; // 'lab' | 'admin'
  const engine = new SkaleeCloudEngine({ retentionDays: 30 });

  // O monitor fica fora de uiState e do motor. Nenhuma medição entra nas exportações.
  let owner = "", generation = 0, counts = [], measured = "", pending = false, bytes = null;
  function scope() {
    if (mode !== "admin" || !window.skaleeDb?.getAdminPermissions?.().isPlatformAdmin) return "";
    const ctx = window.skaleeAuth?.getActiveUserContext?.();
    return ctx?.userId && document.body.classList.contains("auth-authenticated")
      ? JSON.stringify([ctx.userId, ctx.organizationId]) : "";
  }
  function resetMonitor() {
    generation++;
    owner = "";
    counts = [];
    measured = "";
    bytes = null;
    pending = false;
  }
  function monitorMarkup() {
    if (owner !== scope()) resetMonitor();
    if (!scope()) return "";
    const card = (title, value) => `<div class="sk-cloud-kpi"><div class="sk-cloud-kpi-label">${title}</div><div class="sk-cloud-kpi-value">${value}</div></div>`;
    const fmt = value => value.toLocaleString("pt-BR", {maximumFractionDigits: 2});
    const size = bytes === null ? null : bytes / 1048576;
    return `<section class="sk-cloud-panel" data-monitor aria-label="Monitoramento Supabase">
      <div class="sk-cloud-panel-header"><div>
        <h3>Supabase · Somente leitura</h3>
        <p>Totais visíveis à sua conta. Atualize para consultar novamente.</p>
      </div><button type="button" class="sk-cloud-btn is-primary" data-refresh-counts ${pending ? "disabled" : ""}>Atualizar contagens</button></div>
      <div class="sk-cloud-kpi-grid">
        ${["Lotes ativos","Lotes concluídos","Itens do catálogo"].map((label,i) => card(label, counts[i] == null ? "—" : fmt(counts[i]))).join("")}
      </div>
      <p role="status">${pending ? "Consultando…" : measured ? "Consulta em " + measured + (counts.includes(null) ? " · Totais indisponíveis aparecem com traço." : "") : "Aguardando consulta"}</p>
      <details style="margin-top:12px">
        <summary style="cursor:pointer">Tamanho do banco · medição manual${size === null ? "" : " · "+fmt(size)+" MiB"}</summary>
        <p>Execute no editor SQL do Supabase e cole apenas o número de bytes. O valor fica nesta tela até sair da conta ou recarregar. Fotos do Storage ficam fora dessa medição.</p>
        <code style="overflow-wrap:anywhere;user-select:all">SELECT pg_database_size(current_database()) AS bytes;</code>
        <form style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0" data-measure>
          <input required pattern="[0-9]+" inputmode="numeric" aria-label="Tamanho do banco em bytes" placeholder="Bytes, somente números" style="max-width:100%;padding:8px;border-radius:8px" value="${bytes ?? ""}">
          <button class="sk-cloud-btn" type="submit">Calcular uso</button>
        </form>
        <output aria-live="polite">${size === null ? "Sem medição manual" : fmt(size)+" MiB · "+fmt(size * 100 / BASELINE_SCENARIO.supabaseLimitMB)+"% da referência de 500 MiB · "+fmt(Math.abs(500-size))+(size>500?" MiB acima":" MiB disponíveis")}</output>
      </details>
    </section>`;
  }
  function updateMonitor() {
    const node = container.querySelector("[data-monitor]");
    if (node) {
      const expanded = node.querySelector("details").open;
      const input = node.querySelector("input").value;
      node.outerHTML = monitorMarkup();
      const replacement = container.querySelector("[data-monitor]");
      if (replacement && expanded) {
        replacement.querySelector("details").open = true;
        replacement.querySelector("input").value = input;
      }
    }
  }
  async function refreshCounts() {
    if (owner !== scope()) resetMonitor();
    if (!scope() || pending) return;
    owner = scope();
    const request = ++generation;
    pending = true;
    counts = [];
    updateMonitor();
    let values;
    try { values = await window.skaleeDb.readCloudCounts(); }
    catch { values = [null,null,null]; }
    if (request !== generation) return;
    pending = false;
    if (owner !== scope()) resetMonitor();
    else {
      counts = values;
      measured = new Date().toLocaleString("pt-BR");
    }
    updateMonitor();
  }
  if (mode === "admin") {
    container.addEventListener("click", e => {
      if (e.target.closest("[data-refresh-counts]")) void refreshCounts();
    });
    container.addEventListener("submit", e => {
      if (!e.target.matches("[data-measure]")) return;
      e.preventDefault();
      const value = Number(e.target.querySelector("input").value);
      if (!scope() || !Number.isSafeInteger(value) || value <= 0) {
        e.target.nextElementSibling.textContent = "Informe um número inteiro positivo de bytes.";
        return;
      }
      owner = scope();
      bytes = value;
      updateMonitor();
    });
    window.addEventListener("skalee:signed-out", () => {
      resetMonitor();
      container.querySelector("[data-monitor]")?.remove();
    });
    for (const event of ["skalee:authenticated","skalee:permissions-updated"]) {
      window.addEventListener(event, () => {
        if (owner !== scope() || !!scope() !== !!container.querySelector("[data-monitor]")) {
          resetMonitor();
          render();
        }
      });
    }
  }

  const uiState = {
    activeTab: "overview", // overview | simulator | files | governance
    eventsPerDay: 500,
    retentionDays: 30,
    customRetentionDays: 45,
    includeLegacyOpt: false,
    feedback: {
      tone: "info",
      text: "Laboratório pronto. Conecte a conta Google Drive simulada para executar arquivamento, verificação SHA-256 e teste de recuperação com dados fictícios."
    },
    lastSimulation: null,
    lastAnalysis: null,
    lastQueryResult: null,
    queryUserId: "usr_lucas_01",
    queryPeriodStart: "2026-08-01",
    queryPeriodEnd: "2026-12-22",
    modal: null
  };

  function setFeedback(text, tone = "info") {
    uiState.feedback = { text, tone };
  }

  function exportLabReport() {
    const simMatrix = buildComparisonMatrix({
      eventsPerDayList: [100, 500, 1000, 5000],
      policies: [0, 30, 60, 90],
      horizonsMonths: [1, 3, 6, 12, 24],
      includeLegacyAuditOptimization: uiState.includeLegacyOpt
    });
    const report = {
      module: "SKALEE CLOUD 1.0",
      mode: "LAB_SIMULATION_ONLY",
      generatedAt: new Date().toISOString(),
      cleanupEnabled: false,
      baselineReference: BASELINE_SCENARIO,
      driveStatus: engine.drive.getConnectionStatus(),
      retentionDays: engine.retentionDays,
      manifestsCount: engine.archiveManifests.length,
      manifests: engine.archiveManifests,
      auditLogCount: engine.auditLog.length,
      capacityMatrixEstimates: simMatrix
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `skalee-cloud-lab-relatorio-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    engine._recordAudit("REPORT_EXPORTED", "usr_admin_01", { format: "json" });
    setFeedback("Relatório de laboratório exportado em JSON local (somente dados fictícios e estimativas).", "success");
    render();
  }

  async function handleAction(actionName) {
    try {
      if (actionName === "connect") {
        uiState.modal = { type: "oauth_connect" };
        render();
        return;
      }
      if (actionName === "verify_connection") {
        const res = await engine.drive.verifyConnection();
        setFeedback(
          `Conexão verificada no laboratório · Conta: ${res.accountEmail} · Escopo: drive.file · Disponível: ${fmtBytes(res.availableBytes)} de ${fmtBytes(res.quotaTotalBytes)}.`,
          "success"
        );
      } else if (actionName === "analyze_storage") {
        const b = BASELINE_SCENARIO.supabaseBreakdownMB;
        const pct = ((BASELINE_SCENARIO.supabaseCurrentMB / BASELINE_SCENARIO.supabaseLimitMB) * 100).toFixed(1);
        uiState.lastAnalysis = {
          at: new Date().toISOString(),
          totalMB: BASELINE_SCENARIO.supabaseCurrentMB,
          pct,
          topConsumer: `admin_audit_log (${b.admin_audit_log} MB · 64,6%)`,
          reclaimableWith22AAndCloud: "Até ~215 MB (após aprovação e validação de backup/arquivamento)"
        };
        setFeedback(
          `Análise concluída: Banco de referência em ${BASELINE_SCENARIO.supabaseCurrentMB} MB / 500 MB (${pct}%). Principal ofensor: admin_audit_log (${b.admin_audit_log} MB). Limpeza automática permanece DESATIVADA.`,
          "success"
        );
      } else if (actionName === "simulate_archive") {
        const dry = await engine.simulateArchiving();
        uiState.lastSimulation = dry;
        setFeedback(
          `Simulação Dry-Run (retenção ${dry.retentionDays}d, corte ${dry.cutoffDate}): ${dry.eligibleEventsCount} eventos elegíveis em ${dry.batchesCount} lotes mensais · ${dry.recentPreservedCount} recentes mantidos no Supabase · ${dry.heldPreservedCount} protegidos por auditoria aberta · Compressão GZIP estimada: ${fmtBytes(dry.totalRawBytes)} → ${fmtBytes(dry.totalGzipBytes)}.`,
          "success"
        );
      } else if (actionName === "run_archive") {
        if (!engine.drive.connected) {
          setFeedback("Conecte primeiro a conta simulada do Google Drive antes de executar o arquivamento em laboratório.", "error");
          render();
          return;
        }
        const out = await engine.runAuthorizedArchive({ actorUserId: "usr_admin_01" });
        const archived = out.results.filter((r) => r.status === "archived").length;
        const dupes = out.results.filter((r) => r.status === "skipped_duplicate").length;
        const failed = out.results.filter((r) => r.status === "failed").length;
        setFeedback(
          `Arquivamento de laboratório concluído (15 etapas): ${archived} lotes arquivados/cifrados/validados, ${dupes} ignorados por idempotência, ${failed} falhas. ${out.heldPreservedCount} eventos sob investigação preservados. Dados originais 100% mantidos (limpeza desativada).`,
          failed > 0 ? "error" : "success"
        );
      } else if (actionName === "verify_integrity") {
        if (!engine.archiveManifests.length) {
          setFeedback("Nenhum arquivo arquivado ainda no laboratório. Execute 'Executar arquivamento autorizado' primeiro.", "error");
          render();
          return;
        }
        let okCount = 0;
        let failCount = 0;
        for (const man of engine.archiveManifests) {
          const v = await engine.verifyManifestIntegrity(man.id, { testRestore: true });
          if (v.ok) okCount++;
          else failCount++;
        }
        setFeedback(
          `Verificação SHA-256 + AES-256-GCM + GZIP concluída em ${engine.archiveManifests.length} manifestos: ${okCount} íntegros, ${failCount} com falha.`,
          failCount > 0 ? "error" : "success"
        );
      } else if (actionName === "test_restore") {
        if (!engine.archiveManifests.length) {
          setFeedback("Execute o arquivamento em laboratório antes de testar a recuperação.", "error");
          render();
          return;
        }
        const q = await engine.queryHybridHistory({
          requesterUserId: uiState.queryUserId,
          organizationId: uiState.queryUserId === "usr_carla_03" ? "org_beta_002" : "org_alpha_001",
          periodStart: uiState.queryPeriodStart,
          periodEnd: uiState.queryPeriodEnd,
          limit: 20,
          offset: 0,
          forceArchiveLookup: true
        });
        uiState.lastQueryResult = q;
        uiState.activeTab = "files";
        setFeedback(
          `Teste de recuperação concluído: ${q.total} registros históricos recuperados com integridade validada (${q.archiveFilesDownloaded} arquivos baixados do Drive Lab, ${q.cacheHits} em cache seguro, link público: desativado).`,
          "success"
        );
      } else if (actionName === "browse_files") {
        uiState.activeTab = "files";
      } else if (actionName === "export_report") {
        exportLabReport();
        return;
      } else if (actionName === "config_retention") {
        uiState.activeTab = "simulator";
      } else if (actionName === "revoke_sim") {
        engine.drive.revokeAuthorization();
        setFeedback("Simulação de revogação OAuth aplicada. Operações no Drive agora serão bloqueadas até reautorização.", "error");
      }
    } catch (err) {
      setFeedback(err.message || "Falha na operação de laboratório.", "error");
    }
    render();
  }

  function render() {
    const driveStatus = engine.drive.getConnectionStatus();
    const matrixForDay = buildComparisonMatrix({
      eventsPerDayList: [uiState.eventsPerDay],
      policies: [0, 30, 60, 90],
      horizonsMonths: [1, 3, 6, 12, 24],
      includeLegacyAuditOptimization: uiState.includeLegacyOpt
    })[uiState.eventsPerDay];

    const simSelected = simulateCapacityProjection({
      eventsPerDay: uiState.eventsPerDay,
      retentionDays: uiState.retentionDays,
      horizonsMonths: [1, 3, 6, 12, 24],
      includeLegacyAuditOptimization: uiState.includeLegacyOpt
    });

    const p12 = simSelected.points.find((p) => p.months === 12) || simSelected.points[simSelected.points.length - 1];
    const supaPct = Math.min(100, (BASELINE_SCENARIO.supabaseCurrentMB / BASELINE_SCENARIO.supabaseLimitMB) * 100);
    const drivePct = Math.min(100, (driveStatus.totalUsedBytes / Math.max(1, driveStatus.quotaTotalBytes)) * 100);

    const b = BASELINE_SCENARIO.supabaseBreakdownMB;
    const categoryBars = [
      { label: "admin_audit_log", value: b.admin_audit_log, display: `${b.admin_audit_log} MB`, color: "var(--sk-status-danger)" },
      { label: "catalog_products", value: b.catalog_products, display: `${b.catalog_products} MB`, color: "var(--sk-status-warning)" },
      { label: "validity_products", value: b.validity_products, display: `${b.validity_products} MB`, color: "var(--sk-accent-blue)" },
      { label: "backup_fotos_base64", value: b.validity_photo_base64_backup, display: `${b.validity_photo_base64_backup} MB`, color: "var(--sk-accent-cyan)" },
      { label: "product_stock_snapshots", value: b.product_stock_snapshots, display: `${b.product_stock_snapshots} MB`, color: "var(--sk-status-safe)" },
      { label: "Outras tabelas", value: b.other_system_tables, display: `${b.other_system_tables} MB`, color: "var(--sk-accent-metallic)" }
    ];

    const storeBars = engine.dataset.locations.map((loc, idx) => {
      const estMB = Number((BASELINE_SCENARIO.supabaseCurrentMB * loc.share).toFixed(1));
      const colors = ["var(--sk-accent-blue)", "var(--sk-accent-cyan)", "var(--sk-status-safe)"];
      return {
        label: loc.name,
        value: estMB,
        display: `${estMB} MB (est.)`,
        color: colors[idx % colors.length]
      };
    });

    const nextScheduledArchive = "Rotina diária 03:00 (desativada em produção)";

    const folderTreePreview = [
      "Skalee Cloud/",
      "  Controle de Validade/",
      "    Empresas/",
      "      org_alpha_001/",
      "        Lojas/",
      "          loc_alpha_01/",
      "            Historico/2026/08..11/",
      "            Auditorias/",
      "            Relatorios/",
      "            Fotografias/",
      "            Movimentacoes/",
      "          loc_alpha_02/",
      "            Historico/2026/08..11/",
      "      org_beta_002/",
      "        Lojas/loc_beta_01/Historico/2026/08..11/",
      "    Backups/",
      "    Manifestos/",
      "    Recuperacao/",
      "  [Expansão futura: Skalee Cartaz · Skalee TV · Fechamentos · Almoxarifado]"
    ].join("\n");

    const comparisonFullMatrix = buildComparisonMatrix({
      eventsPerDayList: [100, 500, 1000, 5000],
      policies: [0, 30, 60, 90],
      horizonsMonths: [1, 3, 6, 12, 24],
      includeLegacyAuditOptimization: uiState.includeLegacyOpt
    });

    container.innerHTML = `
      <div class="sk-cloud-root">
        ${mode === "lab" ? `
          <header class="sk-cloud-topbar">
            <div class="sk-cloud-brand">
              <img src="skalee-symbol-transparent.png" alt="Skalee" />
              <div class="sk-cloud-title-group">
                <h1>
                  SKALEE CLOUD
                  <span class="sk-cloud-pill is-lab">LABORATÓRIO ISOLADO · /cloud-lab</span>
                  <span class="sk-cloud-pill is-info">Versão 1.0</span>
                </h1>
                <p>Arquitetura híbrida Supabase (operacional) + Google Drive API v3 (histórico frio criptografado · 5 TB).</p>
              </div>
            </div>
            <div class="sk-cloud-topbar-actions">
              <button type="button" class="sk-cloud-btn" data-cloud-theme-toggle>Alternar tema</button>
              <a class="sk-cloud-btn" href="/">← Voltar ao aplicativo</a>
            </div>
          </header>
        ` : `
          <div class="sk-cloud-panel-header">
            <div>
              <h2 class="admin-page-title" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                SKALEE CLOUD
                <span class="sk-cloud-pill is-lab">MONITORAMENTO</span>
                <span class="sk-cloud-pill is-info">Etapas 2.2C e 2.3</span>
              </h2>
              <p class="admin-page-subtitle">Contagens do Supabase e laboratório de arquivamento independentes.</p>
            </div>
            <a class="sk-cloud-btn" href="/cloud-lab" target="_self">Abrir /cloud-lab em tela cheia</a>
          </div>
        `}

        ${monitorMarkup()}
        <div class="sk-cloud-guard-banner" role="status">
          <div>
            <strong>Simulador de armazenamento · Dados fictícios</strong>
            <p>
              Nenhuma conta Google real está conectada, nenhum dado real é transferido e a rotina de limpeza definitiva está <strong>DESATIVADA</strong>.
              Valores de projeção são claramente sinalizados como <em>Estimativa</em> e separados dos dados de referência informados (342 MB / 500 MB).
            </p>
          </div>
          <span class="sk-cloud-pill is-safe">Limpeza automática: DESATIVADA</span>
        </div>

        <nav class="sk-cloud-tabs" role="tablist" aria-label="Seções do Skalee Cloud">
          <button type="button" class="sk-cloud-tab ${uiState.activeTab === "overview" ? "active" : ""}" data-cloud-tab="overview">Painel e Gráficos</button>
          <button type="button" class="sk-cloud-tab ${uiState.activeTab === "simulator" ? "active" : ""}" data-cloud-tab="simulator">Simulador & Retenção</button>
          <button type="button" class="sk-cloud-tab ${uiState.activeTab === "files" ? "active" : ""}" data-cloud-tab="files">Arquivos, Manifestos & Consulta</button>
          <button type="button" class="sk-cloud-tab ${uiState.activeTab === "governance" ? "active" : ""}" data-cloud-tab="governance">Segurança, Custos & Google Cloud</button>
        </nav>

        <!-- Controles Administrativos (Seção 11 — todos os 10 botões) -->
        <section class="sk-cloud-panel" aria-label="Controles administrativos Skalee Cloud">
          <div class="sk-cloud-panel-header">
            <div>
              <h3>Controles Administrativos (Laboratório com Dados Fictícios)</h3>
              <p>Operações de escrita atuam apenas no adaptador isolado em memória, com GZIP, AES-256-GCM e SHA-256 reais.</p>
            </div>
            <span class="sk-cloud-pill ${driveStatus.connected ? "is-safe" : "is-danger"}">
              ${driveStatus.connected ? "Google Drive Lab: Conectado (drive.file)" : (driveStatus.revoked ? "Autorização Revogada" : "Google Drive Lab: Desconectado")}
            </span>
          </div>
          <div class="sk-cloud-actions-grid">
            <button type="button" class="sk-cloud-btn is-primary" data-cloud-action="connect">Simular conexão ao Drive</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="verify_connection">Verificar conexão</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="analyze_storage">Analisar cenário</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="simulate_archive">Simular arquivamento</button>
            <button type="button" class="sk-cloud-btn is-primary" data-cloud-action="run_archive">Arquivar no laboratório</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="verify_integrity">Verificar integridade</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="test_restore">Testar recuperação</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="browse_files">Consultar arquivos</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="export_report">Exportar simulação</button>
            <button type="button" class="sk-cloud-btn" data-cloud-action="config_retention">Configurar retenção</button>
            ${driveStatus.connected ? `<button type="button" class="sk-cloud-btn is-danger" data-cloud-action="revoke_sim">Simular revogação</button>` : ""}
          </div>
          <div class="sk-cloud-feedback ${uiState.feedback.tone === "success" ? "is-success" : uiState.feedback.tone === "error" ? "is-error" : ""}" aria-live="polite">
            ${escapeHtml(uiState.feedback.text)}
          </div>
        </section>

        ${uiState.activeTab === "overview" ? `
          <!-- 14 Indicadores Obrigatórios (Seção 10) -->
          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Simulação de armazenamento híbrido</h3>
                <p>Separação clara entre referência informada do banco, execução em laboratório e estimativas projetadas.</p>
              </div>
              <span class="sk-cloud-pill is-info">Retenção ativa (simulação): ${engine.retentionDays} dias</span>
            </div>

            <div class="sk-cloud-kpi-grid">
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Conexão Google Drive</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value is-small">${driveStatus.connected ? "Conectada · drive.file" : (driveStatus.revoked ? "Revogada" : "Desconectada")}</div>
                <div class="sk-cloud-kpi-sub">Links públicos bloqueados</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Conta de armazenamento</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value is-small">${escapeHtml(driveStatus.accountEmail || "Aguardando aprovação")}</div>
                <div class="sk-cloud-kpi-sub">Independente dos colaboradores</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Capacidade simulada</span><span class="sk-cloud-kpi-tag">Referência</span></div>
                <div class="sk-cloud-kpi-value">${BASELINE_SCENARIO.googleDriveQuotaTB} TB</div>
                <div class="sk-cloud-kpi-sub">Google AI Pro · 5.120 GB</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Espaço utilizado (Drive)</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value">${fmtBytes(driveStatus.totalUsedBytes)}</div>
                <div class="sk-cloud-bar-track"><div class="sk-cloud-bar-fill is-safe" style="width:${Math.max(2, drivePct).toFixed(1)}%"></div></div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Espaço disponível (Drive)</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value">${fmtBytes(driveStatus.availableBytes)}</div>
                <div class="sk-cloud-kpi-sub">${(100 - drivePct).toFixed(2)}% livre</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Consumo do Skalee no Drive</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value">${fmtBytes(driveStatus.skaleeUsedBytes)}</div>
                <div class="sk-cloud-kpi-sub">${driveStatus.filesCount} arquivos · ${driveStatus.foldersCount} pastas</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Banco simulado</span><span class="sk-cloud-kpi-tag">Referência</span></div>
                <div class="sk-cloud-kpi-value">${BASELINE_SCENARIO.supabaseCurrentMB} MB</div>
                <div class="sk-cloud-bar-track"><div class="sk-cloud-bar-fill ${supaPct >= 80 ? "is-danger" : "is-warning"}" style="width:${supaPct.toFixed(1)}%"></div></div>
                <div class="sk-cloud-kpi-sub">${supaPct.toFixed(1)}% do limite Free (500 MB)</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Arquivos arquivados</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value">${engine.archiveManifests.filter((m) => m.archive_status === "archived").length}</div>
                <div class="sk-cloud-kpi-sub">${engine.archiveManifests.reduce((s, m) => s + (m.archive_status === "archived" ? m.records_count : 0), 0)} registros verificados</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Economia estimada (12m)</span><span class="sk-cloud-kpi-tag">Estimativa</span></div>
                <div class="sk-cloud-kpi-value">${fmtMB(p12.savedMB)}</div>
                <div class="sk-cloud-kpi-sub">${p12.savedPct}% dos novos eventos (${uiState.eventsPerDay}/dia)</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Última sincronização</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value is-small">${escapeHtml(fmtDate(engine.lastSyncAt))}</div>
                <div class="sk-cloud-kpi-sub">Pipeline de 15 passos</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Backup independente</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value is-small">Não configurado</div>
                <div class="sk-cloud-kpi-sub">Sincronização não gera backup</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Último teste de recuperação</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value is-small">${escapeHtml(fmtDate(engine.lastRestoreTestAt))}</div>
                <div class="sk-cloud-kpi-sub">SHA-256 + AES-GCM + GZIP</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Próximo arquivamento</span><span class="sk-cloud-kpi-tag">Agendado</span></div>
                <div class="sk-cloud-kpi-value is-small">${escapeHtml(nextScheduledArchive)}</div>
                <div class="sk-cloud-kpi-sub">Rotina autônoma via Edge Function</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Erros e pendências</span><span class="sk-cloud-kpi-tag">Lab</span></div>
                <div class="sk-cloud-kpi-value">${engine.lastErrors.length}</div>
                <div class="sk-cloud-kpi-sub">${engine.identifyEligibleBatches().heldCount} eventos em retenção de auditoria</div>
              </div>
            </div>
          </section>

          <!-- 6 Gráficos Obrigatórios (Seção 10) -->
          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Gráficos de Capacidade, Armazenamento e Economia (Estimativas)</h3>
                <p>Cenário ativo: <strong>${uiState.eventsPerDay} eventos/dia</strong> · Retenção destacada: <strong>${uiState.retentionDays} dias</strong> · Base: <strong>${simSelected.effectiveBaseMB} MB</strong>.</p>
              </div>
              <div class="sk-cloud-chip-group" role="group" aria-label="Volume diário de eventos">
                ${[100, 500, 1000, 5000].map((v) => `
                  <button type="button" class="sk-cloud-chip ${uiState.eventsPerDay === v ? "active" : ""}" data-cloud-evday="${v}">${v}/dia</button>
                `).join("")}
              </div>
            </div>

            <div class="sk-cloud-charts-grid">
              <div class="sk-cloud-chart-card">
                <div class="sk-cloud-chart-head"><h4>1. Crescimento mensal do banco (MB)</h4><small>Estimativa · 1 a 24 meses</small></div>
                ${renderLineChartGrowthSvg(matrixForDay[0], matrixForDay[30], matrixForDay[60], matrixForDay[90])}
                <div class="sk-cloud-legend">
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-status-danger)"></i>Sem arquivamento</span>
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-status-warning)"></i>90 dias</span>
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-accent-cyan)"></i>60 dias</span>
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-status-safe)"></i>30 dias</span>
                </div>
              </div>

              <div class="sk-cloud-chart-card">
                <div class="sk-cloud-chart-head"><h4>2. Histórico de armazenamento (Quente vs Frio)</h4><small>Estimativa · Retenção ${uiState.retentionDays}d</small></div>
                ${renderStorageHistoryStackedSvg(simSelected)}
                <div class="sk-cloud-legend">
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-accent-blue)"></i>Supabase (Operacional)</span>
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-accent-cyan)"></i>Google Drive (GZIP)</span>
                </div>
              </div>

              <div class="sk-cloud-chart-card">
                <div class="sk-cloud-chart-head"><h4>3. Economia acumulada no Supabase (MB)</h4><small>Estimativa · Retenção ${uiState.retentionDays}d</small></div>
                ${renderMonthlySavingsSvg(simSelected)}
                <div class="sk-cloud-legend">
                  <span class="sk-cloud-legend-item"><i class="sk-cloud-legend-dot" style="background:var(--sk-status-safe)"></i>MB poupados vs sem arquivamento</span>
                </div>
              </div>

              <div class="sk-cloud-chart-card">
                <div class="sk-cloud-chart-head"><h4>4. Consumo por loja (Fictício)</h4><small>Rateio proporcional estimado</small></div>
                ${renderHorizontalBarsSvg(storeBars, "Consumo proporcional estimado por loja")}
              </div>

              <div class="sk-cloud-chart-card">
                <div class="sk-cloud-chart-head"><h4>5. Consumo por categoria no Supabase</h4><small>Referência informada · 342 MB</small></div>
                ${renderHorizontalBarsSvg(categoryBars, "Consumo do banco Supabase por categoria de tabela")}
              </div>

              <div class="sk-cloud-chart-card">
                <div class="sk-cloud-chart-head"><h4>6. Projeção de capacidade até 500 MB</h4><small>Estimativa · Autonomia em meses</small></div>
                ${renderCapacityRunwaySvg(matrixForDay)}
              </div>
            </div>
          </section>
        ` : ""}

        ${uiState.activeTab === "simulator" ? `
          <!-- Simulador de Retenção e Capacidade (Seções 5 e 14) -->
          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Configuração de Retenção e Simulador de Capacidade</h3>
                <p>Compare Sem arquivamento vs 30, 60 e 90 dias nos cenários de 100, 500, 1.000 e 5.000 eventos/dia (1 a 24 meses).</p>
              </div>
              <span class="sk-cloud-pill is-lab">Simulação estimada · não altera produção</span>
            </div>

            <div class="sk-cloud-controls-row">
              <div class="sk-cloud-field">
                <label>Período de retenção no Supabase</label>
                <div class="sk-cloud-chip-group">
                  ${RETENTION_PRESETS_DAYS.map((d) => `
                    <button type="button" class="sk-cloud-chip ${uiState.retentionDays === d ? "active" : ""}" data-cloud-retention="${d}">${d} dias</button>
                  `).join("")}
                </div>
              </div>
              <div class="sk-cloud-field">
                <label for="skCloudCustomRetention">Período personalizado (dias)</label>
                <div style="display:flex;gap:8px;">
                  <input id="skCloudCustomRetention" type="number" min="7" max="3650" value="${uiState.customRetentionDays}" />
                  <button type="button" class="sk-cloud-btn" data-cloud-apply-custom>Aplicar</button>
                </div>
              </div>
              <div class="sk-cloud-field">
                <label for="skCloudLegacyOpt">Cenário de base inicial do banco</label>
                <select id="skCloudLegacyOpt" data-cloud-legacy-opt>
                  <option value="0" ${!uiState.includeLegacyOpt ? "selected" : ""}>Base simulada sem limpeza (342 MB)</option>
                  <option value="1" ${uiState.includeLegacyOpt ? "selected" : ""}>Após otimização 2.2A aprovada (~147 MB est.)</option>
                </select>
              </div>
            </div>

            <div class="sk-cloud-table-wrap">
              <table class="sk-cloud-table">
                <thead>
                  <tr>
                    <th>Eventos/dia</th>
                    <th>Política</th>
                    <th>1 mês</th>
                    <th>3 meses</th>
                    <th>6 meses</th>
                    <th>12 meses</th>
                    <th>24 meses</th>
                    <th>Drive (24m)</th>
                    <th>Autonomia 500 MB</th>
                  </tr>
                </thead>
                <tbody>
                  ${[100, 500, 1000, 5000].map((evDay) =>
                    [0, 30, 60, 90].map((pol) => {
                      const row = comparisonFullMatrix[evDay][pol];
                      const val = (m) => {
                        const pt = row.points.find((p) => p.months === m);
                        const mb = pol === 0 ? pt.noArchiveSupabaseMB : pt.hybridSupabaseMB;
                        const over = mb > 500;
                        return `<td class="${over ? "is-danger" : "is-safe"}">${mb.toFixed(1)} MB</td>`;
                      };
                      const p24 = row.points.find((p) => p.months === 24);
                      const runway = pol === 0 ? row.monthsToLimitNoArchive : row.monthsToLimitHybrid;
                      return `
                        <tr>
                          <td><strong>${evDay.toLocaleString("pt-BR")}</strong></td>
                          <td>${pol === 0 ? "Sem arquivamento" : `Retenção ${pol}d`}</td>
                          ${val(1)}${val(3)}${val(6)}${val(12)}${val(24)}
                          <td>${pol === 0 ? "0 MB" : fmtMB(p24.driveArchiveMB)}</td>
                          <td>${runway >= 60 ? "60+ meses" : `${runway} meses`}</td>
                        </tr>
                      `;
                    }).join("")
                  ).join("")}
                </tbody>
              </table>
            </div>
          </section>
        ` : ""}

        ${uiState.activeTab === "files" ? `
          <!-- Estrutura de Pastas, Manifestos e Consulta Transparente (Seções 4, 7 e 9) -->
          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Estrutura de Pastas Estável (Google Drive)</h3>
                <p>Organização imutável por <code>organization_id</code> e <code>retail_location_id</code>, preparada para todos os sistemas Skalee.</p>
              </div>
              <span class="sk-cloud-pill is-safe">Links públicos: PROIBIDOS</span>
            </div>
            <pre class="sk-cloud-tree">${escapeHtml(folderTreePreview)}</pre>
          </section>

          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Controle de Manifestos (<code>archive_manifest</code> · Laboratório)</h3>
                <p>Rastreia estado, SHA-256, compressão GZIP, verificação por download e teste de recuperação.</p>
              </div>
              <span class="sk-cloud-pill is-info">${engine.archiveManifests.length} registros</span>
            </div>
            ${engine.archiveManifests.length === 0 ? `
              <div class="sk-cloud-feedback">Nenhum manifesto criado ainda. Clique em <strong>Conectar Google Drive</strong> e depois em <strong>Executar arquivamento autorizado</strong>.</div>
            ` : `
              <div class="sk-cloud-table-wrap">
                <table class="sk-cloud-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Empresa / Loja</th>
                      <th>Período</th>
                      <th>Registros</th>
                      <th>Original → GZIP</th>
                      <th>SHA-256</th>
                      <th>Estado</th>
                      <th>Restauração</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${engine.archiveManifests.map((m) => `
                      <tr>
                        <td>${escapeHtml(m.id)}</td>
                        <td>${escapeHtml(m.organization_id)} / ${escapeHtml(m.retail_location_id)}</td>
                        <td>${escapeHtml(m.period_start)} → ${escapeHtml(m.period_end)}</td>
                        <td>${m.records_count}</td>
                        <td>${fmtBytes(m.original_size_bytes)} → ${fmtBytes(m.compressed_size_bytes)}</td>
                        <td><code>${escapeHtml((m.checksum_sha256 || "-").slice(0, 14))}…</code></td>
                        <td><span class="sk-cloud-pill ${m.archive_status === "archived" ? "is-safe" : m.archive_status === "failed" ? "is-danger" : "is-info"}">${escapeHtml(m.archive_status)}</span></td>
                        <td>${m.restore_tested_at ? "Validada" : "Pendente"}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `}
          </section>

          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Consulta Transparente de Histórico Híbrido (RBAC + Cache Temporário)</h3>
                <p>Busca recente no Supabase e antiga no Google Drive sob demanda (somente arquivos do mês autorizado).</p>
              </div>
            </div>
            <div class="sk-cloud-controls-row">
              <div class="sk-cloud-field">
                <label for="skCloudQueryUser">Colaborador solicitante (simulação RBAC)</label>
                <select id="skCloudQueryUser" data-cloud-query-user>
                  ${engine.dataset.users.map((u) => `
                    <option value="${escapeHtml(u.id)}" ${uiState.queryUserId === u.id ? "selected" : ""}>${escapeHtml(u.name)} (${escapeHtml(u.organization_id)})</option>
                  `).join("")}
                </select>
              </div>
              <div class="sk-cloud-field">
                <label for="skCloudQueryStart">Data inicial</label>
                <input id="skCloudQueryStart" type="date" value="${escapeHtml(uiState.queryPeriodStart)}" data-cloud-query-start />
              </div>
              <div class="sk-cloud-field">
                <label for="skCloudQueryEnd">Data final</label>
                <input id="skCloudQueryEnd" type="date" value="${escapeHtml(uiState.queryPeriodEnd)}" data-cloud-query-end />
              </div>
              <div class="sk-cloud-field">
                <button type="button" class="sk-cloud-btn is-primary" data-cloud-run-query>Consultar período</button>
              </div>
            </div>
            ${uiState.lastQueryResult ? `
              <div class="sk-cloud-feedback is-success">
                Fontes utilizadas: <strong>${escapeHtml(uiState.lastQueryResult.sourcesUsed.join(" + ") || "nenhuma")}</strong> ·
                Total retornado: <strong>${uiState.lastQueryResult.total}</strong> ·
                Arquivos baixados do Drive: <strong>${uiState.lastQueryResult.archiveFilesDownloaded}</strong> ·
                Cache hits: <strong>${uiState.lastQueryResult.cacheHits}</strong> ·
                Link direto ao Drive exposto: <strong>Não</strong>.
              </div>
              <div class="sk-cloud-table-wrap">
                <table class="sk-cloud-table">
                  <thead>
                    <tr><th>Data operacional</th><th>Produto</th><th>Evento</th><th>Autor</th><th>Loja</th><th>Camada</th></tr>
                  </thead>
                  <tbody>
                    ${uiState.lastQueryResult.items.slice(0, 12).map((ev) => `
                      <tr>
                        <td>${escapeHtml(ev.operational_date)}</td>
                        <td>${escapeHtml(ev.internal_code)} · ${escapeHtml(ev.product_summary)}</td>
                        <td>${escapeHtml(ev.event_type)}</td>
                        <td>${escapeHtml(ev.actor_user_id)}</td>
                        <td>${escapeHtml(ev.retail_location_id)}</td>
                        <td><span class="sk-cloud-pill ${ev._source === "google_drive_archive" ? "is-info" : "is-safe"}">${ev._source === "google_drive_archive" ? "Google Drive" : "Supabase"}</span></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            ` : ""}
          </section>
        ` : ""}

        ${uiState.activeTab === "governance" ? `
          <!-- Segurança, Custos e Checklist Google Cloud (Seções 3, 12 e 13) -->
          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Controle de Custos e Quotas (Estimativa Mensal · ${uiState.eventsPerDay} ev/dia)</h3>
                <p>Objetivo: permanecer em R$ 0,00 adicionais utilizando Supabase Free + Google AI Pro (5 TB) já contratado.</p>
              </div>
              <span class="sk-cloud-pill is-safe">Custo adicional estimado: R$ 0,00/mês</span>
            </div>
            <div class="sk-cloud-kpi-grid">
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Egress Supabase/mês</span><span class="sk-cloud-kpi-tag">Estimativa</span></div>
                <div class="sk-cloud-kpi-value">${simSelected.monthlyQuotasEstimate.supabaseEgressMB} MB</div>
                <div class="sk-cloud-kpi-sub">${simSelected.monthlyQuotasEstimate.supabaseEgressPctOf5GB}% do limite Free (5 GB/mês)</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Invocações Edge Functions</span><span class="sk-cloud-kpi-tag">Estimativa</span></div>
                <div class="sk-cloud-kpi-value">${simSelected.monthlyQuotasEstimate.edgeInvocations}</div>
                <div class="sk-cloud-kpi-sub">${simSelected.monthlyQuotasEstimate.edgeInvocationsPctOf500k}% do limite Free (500 mil/mês)</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Chamadas Drive API/mês</span><span class="sk-cloud-kpi-tag">Estimativa</span></div>
                <div class="sk-cloud-kpi-value">${simSelected.monthlyQuotasEstimate.driveApiCallsPerMonth}</div>
                <div class="sk-cloud-kpi-sub">Limite Google: 12.000 req/min</div>
              </div>
              <div class="sk-cloud-kpi">
                <div class="sk-cloud-kpi-top"><span class="sk-cloud-kpi-label">Memória por lote</span><span class="sk-cloud-kpi-tag">Estimativa</span></div>
                <div class="sk-cloud-kpi-value">&lt; 32 MB</div>
                <div class="sk-cloud-kpi-sub">Processamento incremental mensal (limite 256 MB)</div>
              </div>
            </div>
          </section>

          <section class="sk-cloud-panel">
            <div class="sk-cloud-panel-header">
              <div>
                <h3>Trilha de Auditoria Administrativa (Sessão de Laboratório)</h3>
                <p>Registra conexões, alterações de retenção, arquivamentos, verificações de integridade e consultas de recuperação.</p>
              </div>
              <span class="sk-cloud-pill is-info">${engine.auditLog.length} registros</span>
            </div>
            ${engine.auditLog.length === 0 ? `
              <div class="sk-cloud-feedback">Nenhuma ação administrativa registrada nesta sessão de laboratório.</div>
            ` : `
              <div class="sk-cloud-table-wrap">
                <table class="sk-cloud-table">
                  <thead><tr><th>ID</th><th>Ação</th><th>Ator</th><th>Horário</th><th>Detalhes</th></tr></thead>
                  <tbody>
                    ${[...engine.auditLog].reverse().slice(0, 15).map((log) => `
                      <tr>
                        <td>${escapeHtml(log.id)}</td>
                        <td><strong>${escapeHtml(log.action)}</strong></td>
                        <td>${escapeHtml(log.actor_user_id)}</td>
                        <td>${escapeHtml(fmtDate(log.recorded_at))}</td>
                        <td><code>${escapeHtml(JSON.stringify(log.details))}</code></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            `}
          </section>
        ` : ""}
      </div>

      ${uiState.modal?.type === "oauth_connect" ? `
        <div class="sk-cloud-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="skCloudModalTitle">
          <div class="sk-cloud-modal">
            <h3 id="skCloudModalTitle">Conectar Conta Google Drive (Simulação OAuth 2.0)</h3>
            <p>
              Esta ação conecta apenas um <strong>adaptador isolado de laboratório</strong>.
              Nenhuma conta pessoal real é acessada e nenhum token real é solicitado nesta etapa.
            </p>
            <div class="sk-cloud-feedback">
              <strong>Escopo mínimo exigido:</strong> <code>https://www.googleapis.com/auth/drive.file</code><br/>
              <strong>Conta simulada:</strong> <code>armazenamento.lab@skalee-simulado.local</code><br/>
              <strong>Credenciais:</strong> Client Secret e Refresh Token ficam exclusivamente no backend (Supabase Edge Functions Secrets / Vault) — nunca no navegador.
            </div>
            <div class="sk-cloud-modal-actions">
              <button type="button" class="sk-cloud-btn" data-cloud-modal-close>Cancelar</button>
              <button type="button" class="sk-cloud-btn is-primary" data-cloud-modal-confirm-connect>Autorizar em Laboratório</button>
            </div>
          </div>
        </div>
      ` : ""}
    `;

    bindEvents();
  }

  function bindEvents() {
    container.querySelectorAll("[data-cloud-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.activeTab = btn.dataset.cloudTab;
        render();
      });
    });

    container.querySelectorAll("[data-cloud-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        void handleAction(btn.dataset.cloudAction);
      });
    });

    container.querySelectorAll("[data-cloud-evday]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.eventsPerDay = Number(btn.dataset.cloudEvday);
        render();
      });
    });

    container.querySelectorAll("[data-cloud-retention]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const days = Number(btn.dataset.cloudRetention);
        uiState.retentionDays = days;
        engine.setRetentionDays(days);
        setFeedback(`Política de retenção ajustada em laboratório para ${days} dias.`, "success");
        render();
      });
    });

    const applyCustomBtn = container.querySelector("[data-cloud-apply-custom]");
    if (applyCustomBtn) {
      applyCustomBtn.addEventListener("click", () => {
        const input = container.querySelector("#skCloudCustomRetention");
        try {
          const val = Number(input?.value);
          uiState.customRetentionDays = val;
          uiState.retentionDays = val;
          engine.setRetentionDays(val);
          setFeedback(`Retenção personalizada aplicada em laboratório: ${val} dias.`, "success");
        } catch (err) {
          setFeedback(err.message, "error");
        }
        render();
      });
    }

    const legacySel = container.querySelector("[data-cloud-legacy-opt]");
    if (legacySel) {
      legacySel.addEventListener("change", () => {
        uiState.includeLegacyOpt = legacySel.value === "1";
        render();
      });
    }

    const queryUserSel = container.querySelector("[data-cloud-query-user]");
    if (queryUserSel) {
      queryUserSel.addEventListener("change", () => {
        uiState.queryUserId = queryUserSel.value;
      });
    }
    const queryStartInput = container.querySelector("[data-cloud-query-start]");
    if (queryStartInput) {
      queryStartInput.addEventListener("change", () => {
        uiState.queryPeriodStart = queryStartInput.value;
      });
    }
    const queryEndInput = container.querySelector("[data-cloud-query-end]");
    if (queryEndInput) {
      queryEndInput.addEventListener("change", () => {
        uiState.queryPeriodEnd = queryEndInput.value;
      });
    }

    const runQueryBtn = container.querySelector("[data-cloud-run-query]");
    if (runQueryBtn) {
      runQueryBtn.addEventListener("click", async () => {
        try {
          const user = engine.dataset.users.find((u) => u.id === uiState.queryUserId);
          const q = await engine.queryHybridHistory({
            requesterUserId: uiState.queryUserId,
            organizationId: user?.organization_id || "org_alpha_001",
            periodStart: uiState.queryPeriodStart,
            periodEnd: uiState.queryPeriodEnd,
            limit: 20,
            offset: 0
          });
          uiState.lastQueryResult = q;
          setFeedback(
            `Consulta híbrida concluída para ${user?.name || uiState.queryUserId}: ${q.total} registros (${q.sourcesUsed.join(" + ") || "vazio"}).`,
            "success"
          );
        } catch (err) {
          setFeedback(err.message, "error");
        }
        render();
      });
    }

    const modalClose = container.querySelector("[data-cloud-modal-close]");
    if (modalClose) {
      modalClose.addEventListener("click", () => {
        uiState.modal = null;
        render();
      });
    }

    const modalConfirm = container.querySelector("[data-cloud-modal-confirm-connect]");
    if (modalConfirm) {
      modalConfirm.addEventListener("click", () => {
        const st = engine.drive.connectLabAccount();
        engine._recordAudit("GOOGLE_DRIVE_LAB_CONNECTED", "usr_admin_01", { scope: st.scope });
        uiState.modal = null;
        setFeedback(`Conta de laboratório conectada (${st.accountEmail}) com escopo mínimo drive.file. Pronto para simular ou executar arquivamento.`, "success");
        render();
      });
    }

    const themeBtn = container.querySelector("[data-cloud-theme-toggle]");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        const next = cur === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
      });
    }
  }

  render();
  if (scope()) void refreshCounts();
  return { engine, render };
}

// Auto-mount quando carregado na página isolada /cloud-lab
if (typeof document !== "undefined") {
  const labRoot = document.getElementById("skaleeCloudLabRoot");
  if (labRoot) {
    mountSkaleeCloudModule(labRoot, { mode: "lab" });
  }
}
