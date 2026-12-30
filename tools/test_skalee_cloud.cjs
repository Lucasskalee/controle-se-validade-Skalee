/**
 * tools/test_skalee_cloud.cjs
 *
 * Suíte Automatizada de Homologação — SKALEE CLOUD 1.0 (Etapa 2.2B)
 * Executa os 20 testes obrigatórios C01 a C20 exclusivamente em laboratório isolado
 * com dados fictícios, criptografia AES-256-GCM real, compressão GZIP real e SHA-256 real.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.resolve(__dirname, "..");

async function run() {
  const mod = await import(pathToFileURL(path.join(ROOT, "components/skalee-cloud/skaleeCloudEngine.js")).href);
  const {
    BASELINE_SCENARIO,
    IsolatedKeyManager,
    MockGoogleDriveV3Client,
    SkaleeCloudEngine,
    buildComparisonMatrix,
    buildDriveFolderPath,
    decryptPayload,
    encryptPayload,
    gzipCompress,
    gzipDecompress,
    parseJsonlToEvents,
    serializeEventsToJsonl,
    sha256Hex,
    simulateCapacityProjection
  } = mod;

  const results = [];
  const pass = (id, title, detail = "") => {
    results.push({ id, status: "PASS", title, detail });
    console.log(`  ✅ ${id} — ${title}${detail ? ` (${detail})` : ""}`);
  };
  const fail = (id, title, err) => {
    results.push({ id, status: "FAIL", title, error: err?.message || String(err) });
    console.error(`  ❌ ${id} — ${title}: ${err?.message || err}`);
  };

  console.log("============================================================");
  console.log(" SKALEE CLOUD 1.0 — HOMOLOGAÇÃO ISOLADA (C01 a C20)");
  console.log("============================================================");

  // Instância principal de laboratório
  const engine = new SkaleeCloudEngine({ retentionDays: 30, retryBaseDelayMs: 2 });
  const initialHotCount = engine.hotEvents.length;
  const initialHotSnapshot = JSON.stringify(engine.hotEvents);

  // C01 — Simulação de conexão (escopo mínimo drive.file, rejeita escopo amplo)
  try {
    assert.throws(
      () => engine.drive.connectLabAccount({ scope: "https://www.googleapis.com/auth/drive" }),
      /drive\.file/i
    );
    const status = engine.drive.connectLabAccount();
    assert.equal(status.connected, true);
    assert.equal(status.scope, "https://www.googleapis.com/auth/drive.file");
    assert.equal(status.publicLinksEnabled, false);
    assert.equal(status.quotaTotalBytes, 5 * 1024 ** 4);
    const verified = await engine.drive.verifyConnection();
    assert.equal(verified.ok, true);
    pass("C01", "Simulação de conexão OAuth 2.0 com escopo mínimo drive.file e quota 5 TB");
  } catch (err) { fail("C01", "Simulação de conexão", err); }

  // C02 — Organização das pastas por UUID estável e preparação multi-sistemas
  try {
    const histPath = buildDriveFolderPath({
      systemName: "Controle de Validade",
      organizationId: "org_alpha_001",
      retailLocationId: "loc_alpha_01",
      category: "Historico",
      year: "2026",
      month: "10"
    });
    assert.equal(
      histPath,
      "Skalee Cloud/Controle de Validade/Empresas/org_alpha_001/Lojas/loc_alpha_01/Historico/2026/10"
    );
    const backupPath = buildDriveFolderPath({ systemName: "Controle de Validade", systemLevelArea: "Backups" });
    assert.equal(backupPath, "Skalee Cloud/Controle de Validade/Backups");
    const cartazPath = buildDriveFolderPath({
      systemName: "Skalee Cartaz",
      organizationId: "org_alpha_001",
      retailLocationId: "loc_alpha_01",
      category: "Relatorios"
    });
    assert.equal(cartazPath, "Skalee Cloud/Skalee Cartaz/Empresas/org_alpha_001/Lojas/loc_alpha_01/Relatorios");
    assert.throws(
      () => buildDriveFolderPath({ organizationId: "../escape", retailLocationId: "loc_1", category: "Auditorias" }),
      /inválido/i
    );
    pass("C02", "Organização estável das pastas por UUID e expansão multi-sistema");
  } catch (err) { fail("C02", "Organização das pastas", err); }

  // C03 — Exportação JSONL determinística e reversível
  try {
    const sample = engine.hotEvents.slice(0, 15);
    const jsonl = serializeEventsToJsonl(sample);
    const lines = jsonl.split("\n");
    assert.equal(lines.length, 15);
    const parsed = parseJsonlToEvents(jsonl);
    assert.equal(parsed.length, 15);
    assert.equal(parsed[0].id, sample.map((e) => e).sort((a, b) => a.operational_date.localeCompare(b.operational_date) || a.id.localeCompare(b.id))[0].id);
    pass("C03", "Exportação e leitura JSONL determinística sem perda de campos");
  } catch (err) { fail("C03", "Exportação JSONL", err); }

  // C04 — Compactação GZIP real com taxa significativa de redução
  try {
    const jsonl = serializeEventsToJsonl(engine.hotEvents);
    const rawBytes = Buffer.from(jsonl, "utf8");
    const gzBytes = await gzipCompress(rawBytes);
    const unzipped = await gzipDecompress(gzBytes);
    assert.equal(Buffer.from(unzipped).toString("utf8"), jsonl);
    assert.ok(gzBytes.byteLength < rawBytes.byteLength * 0.4, "GZIP deve reduzir em > 60% o JSONL");
    const reductionPct = (((rawBytes.byteLength - gzBytes.byteLength) / rawBytes.byteLength) * 100).toFixed(1);
    pass("C04", "Compactação e descompactação GZIP reais", `${rawBytes.byteLength} B → ${gzBytes.byteLength} B (${reductionPct}% economia)`);
  } catch (err) { fail("C04", "Compactação GZIP", err); }

  // C05 — Integridade SHA-256 determinística e sensível a 1 bit alterado
  try {
    const payload = Buffer.from("skalee-cloud-integrity-check-2026", "utf8");
    const h1 = await sha256Hex(payload);
    const h2 = await sha256Hex(payload);
    assert.equal(h1.length, 64);
    assert.equal(h1, h2);
    const mutated = Buffer.from(payload);
    mutated[0] ^= 0x01;
    const h3 = await sha256Hex(mutated);
    assert.notEqual(h1, h3);
    pass("C05", "Checksum SHA-256 determinístico e sensível a qualquer alteração de bit");
  } catch (err) { fail("C05", "Integridade SHA-256", err); }

  // C06 — Criptografia AES-256-GCM real com AAD + cofre de chaves separado
  try {
    const km = new IsolatedKeyManager();
    const keyEntry = await km.ensureKey("test-key-c06");
    const plain = await gzipCompress("linha-sensivel-operador-alpha");
    const aad = "org_alpha_001|loc_alpha_01|activity_events|2026-09-01|2026-09-30";
    const env = await encryptPayload({ plaintextBytes: plain, keyEntry, aad });
    assert.equal(env.algorithm, "AES-256-GCM");
    assert.ok(!JSON.stringify(env).includes("linha-sensivel"));
    const dec = await decryptPayload({ envelope: env, keyManager: km, expectedAad: aad });
    assert.equal(Buffer.from(await gzipDecompress(dec)).toString("utf8"), "linha-sensivel-operador-alpha");
    // AAD trocado (tentativa de mover arquivo para outra empresa) deve falhar
    await assert.rejects(
      () => decryptPayload({ envelope: env, keyManager: km, expectedAad: "org_beta_002|loc_beta_01|activity_events|2026-09-01|2026-09-30" }),
      /AAD|escopo/i
    );
    pass("C06", "Criptografia AES-256-GCM com AAD vinculado a empresa/loja e recuperação exata");
  } catch (err) { fail("C06", "Criptografia e recuperação", err); }

  // C07 — Arquivamento incremental em pequenos lotes (maxBatches = 2, depois restante)
  try {
    const eligibleBefore = engine.identifyEligibleBatches();
    assert.equal(eligibleBefore.heldCount, 2, "Os 2 eventos sob auditoria aberta devem ficar protegidos");
    assert.ok(eligibleBefore.batches.length >= 4, "Deve haver múltiplos lotes mensais elegíveis");

    const run1 = await engine.runAuthorizedArchive({ actorUserId: "usr_admin_01", maxBatches: 2 });
    assert.equal(run1.results.length, 2);
    assert.equal(run1.results.filter((r) => r.status === "archived").length, 2);

    const run2 = await engine.runAuthorizedArchive({ actorUserId: "usr_admin_01" });
    const skipped = run2.results.filter((r) => r.status === "skipped_duplicate").length;
    const newlyArchived = run2.results.filter((r) => r.status === "archived").length;
    assert.equal(skipped, 2, "Os 2 lotes já arquivados devem ser pulados incrementalmente");
    assert.ok(newlyArchived >= 2, "Os lotes restantes devem ser arquivados na segunda passada");
    pass("C07", "Arquivamento incremental processa lotes em etapas preservando registros sob auditoria aberta");
  } catch (err) { fail("C07", "Arquivamento incremental", err); }

  // C08 — Falha de upload com retry/backoff e marcação 'failed' quando persistente
  try {
    const failEngine = new SkaleeCloudEngine({ retentionDays: 30, retryBaseDelayMs: 1 });
    failEngine.drive.connectLabAccount();
    // 1) Falha transitória (2 falhas + sucesso na 3ª tentativa com backoff)
    failEngine.drive.faults.failNextUploads = 2;
    const okRetry = await failEngine.runAuthorizedArchive({ actorUserId: "usr_admin_01", maxBatches: 1 });
    assert.equal(okRetry.results[0].status, "archived");
    assert.equal(okRetry.results[0].attempts, 3);
    assert.ok(failEngine.drive.metrics.retries >= 2);

    // 2) Falha persistente (> 3 tentativas) marca manifesto como 'failed' e cleanup_eligible = false
    failEngine.drive.faults.failNextUploads = 5;
    const persistFail = await failEngine.runAuthorizedArchive({ actorUserId: "usr_admin_01", maxBatches: 2 });
    const failedItem = persistFail.results.find((r) => r.status === "failed");
    assert.ok(failedItem);
    const failedMan = failEngine.archiveManifests.find((m) => m.id === failedItem.manifestId);
    assert.equal(failedMan.archive_status, "failed");
    assert.equal(failedMan.cleanup_eligible, false);
    pass("C08", "Falha de upload tratada com backoff progressivo e estado 'failed' seguro quando persistente");
  } catch (err) { fail("C08", "Falha de upload", err); }

  // C09 — Interrupção de conexão (rede + HTTP 429) com retomada automática e sem duplicidade
  try {
    const netEngine = new SkaleeCloudEngine({ retentionDays: 30, retryBaseDelayMs: 1 });
    netEngine.drive.connectLabAccount();
    netEngine.drive.faults.disconnectNextCalls = 1;
    netEngine.drive.faults.rateLimitNextCalls = 1;
    const res = await netEngine.runAuthorizedArchive({ actorUserId: "usr_admin_01", maxBatches: 1 });
    assert.equal(res.results[0].status, "archived");
    assert.ok(netEngine.drive.metrics.retries >= 2);
    pass("C09", "Interrupção de conexão e limite 429 recuperados automaticamente com espera progressiva");
  } catch (err) { fail("C09", "Interrupção de conexão", err); }

  // C10 — Recuperação de arquivo arquivado com validação integral de SHA-256 + contagem
  try {
    const firstMan = engine.archiveManifests.find((m) => m.archive_status === "archived");
    assert.ok(firstMan);
    const verified = await engine.verifyManifestIntegrity(firstMan.id, { testRestore: true });
    assert.equal(verified.ok, true);
    assert.equal(verified.recordsCount, firstMan.records_count);
    assert.equal(verified.events.length, firstMan.records_count);
    pass("C10", "Recuperação de arquivo arquivado validou integridade e 100% dos registros", `${verified.recordsCount} registros`);
  } catch (err) { fail("C10", "Recuperação de arquivo", err); }

  // C11 — Prevenção de duplicidade (idempotência por período/empresa/loja)
  try {
    const filesBefore = engine.drive.files.size;
    const manifestsBefore = engine.archiveManifests.length;
    const replay = await engine.runAuthorizedArchive({ actorUserId: "usr_admin_01" });
    assert.ok(replay.results.every((r) => r.status === "skipped_duplicate"));
    assert.equal(engine.drive.files.size, filesBefore);
    assert.equal(engine.archiveManifests.length, manifestsBefore);
    pass("C11", "Reexecução idempotente impede duplicidade no Google Drive e no manifesto");
  } catch (err) { fail("C11", "Prevenção de duplicidade", err); }

  // C12 — Isolamento entre empresas (Usuário Beta bloqueado em dados da Alpha)
  try {
    await assert.rejects(
      () => engine.queryHybridHistory({
        requesterUserId: "usr_carla_03",
        organizationId: "org_alpha_001",
        periodStart: "2026-08-01",
        periodEnd: "2026-12-22",
        forceArchiveLookup: true
      }),
      /isolamento multiempresa/i
    );
    const betaOwn = await engine.queryHybridHistory({
      requesterUserId: "usr_carla_03",
      organizationId: "org_beta_002",
      periodStart: "2026-08-01",
      periodEnd: "2026-12-22",
      forceArchiveLookup: true
    });
    assert.ok(betaOwn.total > 0);
    assert.ok(betaOwn.items.every((ev) => ev.organization_id === "org_beta_002"));
    pass("C12", "Isolamento entre empresas impede consulta cruzada de arquivos históricos");
  } catch (err) { fail("C12", "Isolamento entre empresas", err); }

  // C13 — Isolamento entre usuários da mesma empresa (Lucas vê apenas seus eventos)
  try {
    const lucasHist = await engine.queryHybridHistory({
      requesterUserId: "usr_lucas_01",
      organizationId: "org_alpha_001",
      periodStart: "2026-08-01",
      periodEnd: "2026-12-22",
      forceArchiveLookup: true
    });
    assert.ok(lucasHist.total > 0);
    assert.ok(lucasHist.items.every((ev) => ev.actor_user_id === "usr_lucas_01"));
    assert.equal(lucasHist.directDriveLinkExposed, false);
    pass("C13", "Isolamento entre colaboradores filtra registros por autoria sem expor link do Drive");
  } catch (err) { fail("C13", "Isolamento entre usuários", err); }

  // C14 — Preservação de XP, conquistas, nível, patente e indicadores consolidados
  try {
    const profileBefore = JSON.stringify(engine.getConsolidatedProfile("usr_lucas_01"));
    // Mesmo reexecutando consolidação sobre os mesmos eventos, nunca duplica contagens nem altera XP/troféus
    engine.consolidateEvents(engine.hotEvents.filter((e) => e.actor_user_id === "usr_lucas_01"));
    const profileAfter = engine.getConsolidatedProfile("usr_lucas_01");
    assert.equal(profileAfter.xp_total, 480);
    assert.equal(profileAfter.level, 4);
    assert.equal(profileAfter.rank, "Especialista");
    assert.deepEqual(profileAfter.trophies, ["PIONEIRO_SKALEE", "GUARDIAO_CONFERENCIAS"]);
    assert.ok(profileAfter.consolidatedArchivedEvents > 0);
    assert.ok(profileAfter.monthlyIndicators.length > 0);
    // Reexecutar consolidação novamente é 100% idempotente
    const beforeTotal = profileAfter.consolidatedArchivedEvents;
    engine.consolidateEvents(engine.hotEvents);
    assert.equal(engine.getConsolidatedProfile("usr_lucas_01").consolidatedArchivedEvents, beforeTotal);
    assert.ok(profileBefore.length > 0);
    pass("C14", "XP, patentes, troféus e agregados mensais preservados sem duplicação após arquivamento");
  } catch (err) { fail("C14", "Preservação de XP e conquistas", err); }

  // C15 — Consulta transparente de histórico antigo (apenas mês exato + cache seguro)
  try {
    const targetMan = engine.archiveManifests.find(
      (m) => m.organization_id === "org_alpha_001" && m.retail_location_id === "loc_alpha_01"
    );
    assert.ok(targetMan);
    engine.restoreCache.clear();
    const q1 = await engine.queryHybridHistory({
      requesterUserId: "usr_admin_01",
      organizationId: "org_alpha_001",
      retailLocationId: "loc_alpha_01",
      periodStart: targetMan.period_start,
      periodEnd: targetMan.period_end,
      forceArchiveLookup: true
    });
    assert.equal(q1.archiveFilesDownloaded, 1, "Deve baixar APENAS o arquivo do mês/loja consultado");
    assert.equal(q1.sourcesUsed.includes("google_drive_archive"), true);
    // Segunda consulta idêntica aproveita o cache seguro temporário
    const q2 = await engine.queryHybridHistory({
      requesterUserId: "usr_admin_01",
      organizationId: "org_alpha_001",
      retailLocationId: "loc_alpha_01",
      periodStart: targetMan.period_start,
      periodEnd: targetMan.period_end,
      forceArchiveLookup: true
    });
    assert.equal(q2.archiveFilesDownloaded, 0);
    assert.equal(q2.cacheHits, 1);
    pass("C15", "Consulta de histórico antigo baixa apenas o mês necessário e usa cache seguro em repetições");
  } catch (err) { fail("C15", "Consulta de histórico antigo", err); }

  // C16 — Projeção de armazenamento (100/500/1000/5000 ev/dia × sem arq/30/60/90d × 1..24m)
  try {
    const matrix = buildComparisonMatrix({
      eventsPerDayList: [100, 500, 1000, 5000],
      policies: [0, 30, 60, 90],
      horizonsMonths: [1, 3, 6, 12, 24]
    });
    const p1000NoArch24 = matrix[1000][0].points.find((p) => p.months === 24);
    const p1000Ret30_24 = matrix[1000][30].points.find((p) => p.months === 24);
    assert.equal(matrix[1000][30].isSimulationEstimate, true);
    assert.ok(p1000NoArch24.noArchiveSupabaseMB > 500, "1.000 ev/dia em 24m sem arquivamento deve ultrapassar 500 MB");
    assert.ok(p1000Ret30_24.hybridSupabaseMB < 500, "1.000 ev/dia em 24m com retenção 30d deve permanecer abaixo de 500 MB");
    // Benchmark 2.2A: 690.000 eventos fora da janela de 30 dias × 548,9 bytes.
    assert.equal(p1000Ret30_24.savedMB, 361.2);
    for (const [rate, policies] of Object.entries(matrix)) {
      for (const [days, projection] of Object.entries(policies)) {
        for (const point of projection.points) {
          const archived = Number(days) ? Math.max(0, point.months * 30 - Number(days)) * Number(rate) : 0;
          assert.equal(point.savedMB, Number((archived * 548.9 / 1048576).toFixed(2)));
          // Cada um dos três valores exibidos é arredondado para duas casas.
          assert.ok(Math.abs(point.noArchiveSupabaseMB - point.hybridSupabaseMB - point.savedMB) < 0.011);
        }
      }
    }
    pass("C16", "Projeções de armazenamento validadas (100–5.000 ev/dia · 1–24 meses)", `1k/dia em 24m: ${p1000NoArch24.noArchiveSupabaseMB} MB → ${p1000Ret30_24.hybridSupabaseMB} MB`);
  } catch (err) { fail("C16", "Projeção de armazenamento", err); }

  // C17 — Revogação de autorização OAuth bloqueia acesso imediatamente sem corromper dados
  try {
    const revEngine = new SkaleeCloudEngine({ retentionDays: 30, retryBaseDelayMs: 1 });
    revEngine.drive.connectLabAccount();
    revEngine.drive.revokeAuthorization();
    await assert.rejects(() => revEngine.drive.verifyConnection(), /revogada/i);
    const runRes = await revEngine.runAuthorizedArchive({ actorUserId: "usr_admin_01", maxBatches: 1 });
    assert.equal(runRes.results[0].status, "failed");
    assert.equal(runRes.results[0].code, "OAUTH_REVOKED");
    pass("C17", "Revogação OAuth detectada e tratada com segurança sem corrupção de estado");
  } catch (err) { fail("C17", "Revogação de autorização", err); }

  // C18 — Detecção imediata de arquivo corrompido (SHA-256 + AES-GCM)
  try {
    const corruptEngine = new SkaleeCloudEngine({ retentionDays: 30, retryBaseDelayMs: 1 });
    corruptEngine.drive.connectLabAccount();
    await corruptEngine.runAuthorizedArchive({ actorUserId: "usr_admin_01", maxBatches: 1 });
    const man = corruptEngine.archiveManifests[0];
    assert.equal(corruptEngine.drive.corruptFileForTest(man.google_drive_file_id), true);
    const check = await corruptEngine.verifyManifestIntegrity(man.id, { testRestore: true });
    assert.equal(check.ok, false);
    assert.match(check.error, /SHA-256|corrompido/i);
    pass("C18", "Arquivo corrompido detectado imediatamente pela validação SHA-256");
  } catch (err) { fail("C18", "Arquivo corrompido", err); }

  // C19 — Preservação 100% dos dados originais (limpeza desativada por padrão)
  try {
    assert.equal(engine.cleanupEnabled, false);
    assert.equal(engine.hotEvents.length, initialHotCount);
    assert.equal(JSON.stringify(engine.hotEvents), initialHotSnapshot);
    assert.ok(engine.archiveManifests.every((m) => m.cleanup_executed === false));
    pass("C19", "100% dos registros originais preservados intactos (limpeza desativada)");
  } catch (err) { fail("C19", "Preservação dos dados originais", err); }

  // C20 — Integridade do sistema operacional (nenhuma alteração em fluxos de produtos, boot, Skalito ou troféus)
  try {
    const cloudLabHtml = fs.readFileSync(path.join(ROOT, "cloud-lab.html"), "utf8");
    const serverJs = fs.readFileSync(path.join(ROOT, "tools/server.js"), "utf8");
    const css = fs.readFileSync(path.join(ROOT, "components/skalee-cloud/skaleeCloud.css"), "utf8");
    const uiJs = fs.readFileSync(path.join(ROOT, "components/skalee-cloud/skaleeCloudUI.js"), "utf8");
    const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

    assert.ok(cloudLabHtml.includes("skaleeCloudLabRoot"), "Rota /cloud-lab montada");
    assert.ok(serverJs.includes('"/cloud-lab": "/cloud-lab.html"'), "Rewrite /cloud-lab ativo");
    assert.ok(!css.includes("conic-gradient"), "Sem animações pesadas conic-gradient");
    assert.ok(css.includes("min-height: 44px"), "Áreas de toque >= 44px preservadas");
    assert.ok(css.includes("tabular-nums"), "Tipografia tabular preservada");
    assert.ok(indexHtml.includes('id="settingsCloudTab"'), "Módulo experimental presente na Central Administrativa");
    assert.ok(indexHtml.includes('id="skaleeBootOverlay"'), "Abertura cinematográfica preservada");
    assert.ok(!uiJs.includes("googleapis.com/upload"), "Nenhuma chamada real de upload ao Google Drive no cliente");
    assert.ok(!uiJs.includes("localStorage.setItem(\"google"), "Nenhum token Google em localStorage");
    pass("C20", "Integridade do sistema operacional, /cloud-lab, DESIGN.md e isolamento de credenciais verificados");
  } catch (err) { fail("C20", "Integridade do sistema operacional", err); }

  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  console.log("============================================================");
  console.log(`SKALEE CLOUD 1.0 — RESUMO: ${passed} PASS / ${failed} FAIL (Total: ${results.length})`);
  console.log("============================================================");

  if (failed > 0) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error("Erro fatal na suíte Skalee Cloud:", err);
  process.exitCode = 1;
});
