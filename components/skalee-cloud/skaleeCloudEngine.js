/**
 * SKALEE CLOUD 1.0 — Motor Híbrido de Armazenamento (Laboratório Isolado)
 *
 * Arquitetura híbrida: Supabase (dados operacionais) + Google Drive API v3 (histórico frio).
 * Compatível com Browser (Web Crypto + CompressionStream) e Node.js (node:crypto + node:zlib).
 *
 * RESTRIÇÕES DA ETAPA 2.2B:
 * - Opera EXCLUSIVAMENTE em laboratório com dados fictícios.
 * - NÃO realiza conexões reais com o Google Drive nem com o Supabase de produção.
 * - NÃO exclui registros originais (cleanupEnabled permanece bloqueado em false).
 * - Chaves criptográficas são mantidas em provedor de chaves separado do armazenamento.
 */

export const SKALEE_CLOUD_VERSION = "1.0.0-lab";
export const ARCHIVE_SCHEMA_VERSION = "1.0.0";

export const BASELINE_SCENARIO = Object.freeze({
  supabaseLimitMB: 500,
  supabaseCurrentMB: 342,
  supabaseBreakdownMB: Object.freeze({
    admin_audit_log: 221.0,
    catalog_products: 57.0,
    validity_products: 19.0,
    validity_photo_base64_backup: 18.0,
    product_stock_snapshots: 7.6,
    other_system_tables: 19.4
  }),
  lotsRegistered: 1193,
  lotsActive: 952,
  googleDriveQuotaTB: 5,
  googleDriveQuotaBytes: 5 * 1024 * 1024 * 1024 * 1024, // 5 TiB
  googleDriveNonSkaleeUsedGB: 142.4, // Uso fictício pré-existente em laboratório
  supabaseFreeLimits: Object.freeze({
    dbMB: 500,
    egressGBPerMonth: 5,
    storageGB: 1,
    edgeInvocationsPerMonth: 500_000,
    edgeMemoryMB: 256,
    edgeCpuMsPerInvocation: 2000
  }),
  googleDriveApiLimits: Object.freeze({
    queriesPerMinutePerProject: 12000,
    queriesPerMinutePerUser: 12000,
    dailyUploadGB: 750,
    maxSingleFileTB: 5
  }),
  // Medições REAIS obtidas no benchmark PostgreSQL local (100.000 eventos sintéticos)
  // IMPORTANTE: taxa de compactação GZIP aplica-se EXCLUSIVAMENTE ao Google Drive (nunca ao PostgreSQL!)
  bytesPerEventHot: Object.freeze({
    unoptimizedEtapa22EventsOnly: 1210.0,    // Modelo A (2.2 atual): 115,39 MB / 100k (tabela 41,13 MB + 10 índices 74,23 MB)
    unoptimizedEtapa22WithReceipts: 1613.9,  // Modelo A + recibos sem TTL: 153,91 MB / 100k
    optimizedEtapa22A: 548.9,                // Modelo B (2.2A compacto): 52,35 MB / 100k (tabela 22,33 MB + 5 índices 29,99 MB)
    receiptsTtl14dFixedMB: 3.70,             // Piso fixo de recibos com TTL 14d (14.000 linhas)
    auxAndGamificationMBPer100k: 3.09,       // daily+monthly+manifests+xp_ledger+user_missions+user_achievements em 100k ev
    jsonlRawPerEventBytes: 581.6,            // JSONL bruto alta entropia (UUIDs v4 reais + 1.193 produtos)
    gzipArchivePerEventBytes: 70.3,          // GZIP nível 6 alta entropia no Google Drive (-87,92%)
    encryptedArchiveBinaryBytes: 71.0,       // AES-256-GCM binário no Google Drive
    gzipCompressionRatio: 0.1208
  })
});

export const RETENTION_PRESETS_DAYS = Object.freeze([15, 30, 60, 90, 180]);

export const ARCHIVE_STATUSES = Object.freeze([
  "pending",
  "processing",
  "uploaded",
  "verified",
  "restore_validated",
  "archived",
  "failed"
]);

export const SUPPORTED_SYSTEMS = Object.freeze([
  "Controle de Validade",
  "Skalee Cartaz",
  "Skalee TV",
  "Fechamentos",
  "Almoxarifado"
]);

export const ARCHIVE_CATEGORIES = Object.freeze([
  "Historico",
  "Auditorias",
  "Relatorios",
  "Fotografias",
  "Movimentacoes"
]);

const ID_SAFE_RE = /^[a-zA-Z0-9_-]{2,80}$/;

function assertSafePathSegment(value, label) {
  const str = String(value ?? "").trim();
  if (!ID_SAFE_RE.test(str)) {
    throw new Error(`Identificador inválido para ${label}: apenas caracteres seguros (a-z, 0-9, _ e -).`);
  }
  return str;
}

/**
 * Constrói o caminho hierárquico estável no Google Drive usando identificadores imutáveis.
 * Evita conflitos quando empresas ou lojas mudam de nome fantasia.
 */
export function buildDriveFolderPath({
  systemName = "Controle de Validade",
  organizationId,
  retailLocationId,
  category = "Historico",
  year,
  month,
  rootFolder = "Skalee Cloud",
  systemLevelArea = null
}) {
  if (!SUPPORTED_SYSTEMS.includes(systemName)) {
    throw new Error(`Sistema não homologado no Skalee Cloud: ${systemName}`);
  }

  if (systemLevelArea) {
    const allowedAreas = ["Backups", "Manifestos", "Recuperacao"];
    if (!allowedAreas.includes(systemLevelArea)) {
      throw new Error(`Área de sistema inválida: ${systemLevelArea}`);
    }
    return `${rootFolder}/${systemName}/${systemLevelArea}`;
  }

  const org = assertSafePathSegment(organizationId, "organization_id");
  const loc = assertSafePathSegment(retailLocationId, "retail_location_id");

  if (!ARCHIVE_CATEGORIES.includes(category)) {
    throw new Error(`Categoria de arquivo inválida: ${category}`);
  }

  const base = `${rootFolder}/${systemName}/Empresas/${org}/Lojas/${loc}/${category}`;
  if (category === "Historico") {
    const y = String(year ?? "").trim();
    const m = String(month ?? "").trim().padStart(2, "0");
    if (!/^\d{4}$/.test(y) || !/^(0[1-9]|1[0-2])$/.test(m)) {
      throw new Error("Ano (YYYY) e mês (01-12) obrigatórios para a pasta Historico.");
    }
    return `${base}/${y}/${m}`;
  }

  return base;
}

export function buildArchiveFileName({
  archiveType = "activity_events",
  organizationId,
  retailLocationId,
  periodStart,
  periodEnd,
  schemaVersion = ARCHIVE_SCHEMA_VERSION
}) {
  const org = assertSafePathSegment(organizationId, "organization_id").slice(0, 16);
  const loc = assertSafePathSegment(retailLocationId, "retail_location_id").slice(0, 16);
  const type = assertSafePathSegment(archiveType, "archive_type");
  const start = String(periodStart).replace(/[^0-9-]/g, "");
  const end = String(periodEnd).replace(/[^0-9-]/g, "");
  const ver = String(schemaVersion).replace(/[^0-9.]/g, "");
  return `${type}__${org}__${loc}__${start}_${end}__v${ver}.jsonl.gz.enc`;
}

// ============================================================================
// Primitivas Isomórficas: UTF-8, Base64, SHA-256, GZIP e AES-256-GCM
// ============================================================================

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function getCryptoImpl() {
  if (globalThis.crypto?.subtle) {
    return globalThis.crypto;
  }
  const nodeCrypto = await import("node:crypto");
  return nodeCrypto.webcrypto;
}

export function toHex(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < arr.length; i++) {
    out += arr[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function toBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(arr).toString("base64");
  }
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    binary += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(str) {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(str, "base64"));
  }
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function sha256Hex(data) {
  const webCrypto = await getCryptoImpl();
  const bytes = typeof data === "string" ? encoder.encode(data) : new Uint8Array(data);
  const hashBuffer = await webCrypto.subtle.digest("SHA-256", bytes);
  return toHex(new Uint8Array(hashBuffer));
}

export async function gzipCompress(data) {
  const bytes = typeof data === "string" ? encoder.encode(data) : new Uint8Array(data);
  if (typeof CompressionStream !== "undefined") {
    const cs = new CompressionStream("gzip");
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader = cs.readable.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  }
  const zlib = await import("node:zlib");
  return new Uint8Array(zlib.gzipSync(Buffer.from(bytes), { level: 6 }));
}

export async function gzipDecompress(bytes) {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof DecompressionStream !== "undefined") {
    const ds = new DecompressionStream("gzip");
    const writer = ds.writable.getWriter();
    writer.write(input);
    writer.close();
    const chunks = [];
    const reader = ds.readable.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  }
  const zlib = await import("node:zlib");
  return new Uint8Array(zlib.gunzipSync(Buffer.from(input)));
}

/**
 * Cofre de chaves isolado (em produção: KMS / Supabase Vault separado do Google Drive).
 * Nunca persiste chaves no Google Drive nem no localStorage.
 */
export class IsolatedKeyManager {
  constructor() {
    this._keys = new Map();
  }

  async ensureKey(keyId = "skalee-cloud-lab-kek-v1") {
    if (this._keys.has(keyId)) return this._keys.get(keyId);
    const webCrypto = await getCryptoImpl();
    const rawKey = new Uint8Array(32);
    webCrypto.getRandomValues(rawKey);
    const cryptoKey = await webCrypto.subtle.importKey(
      "raw",
      rawKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    const entry = { keyId, algorithm: "AES-256-GCM", createdAt: new Date().toISOString(), cryptoKey };
    this._keys.set(keyId, entry);
    return entry;
  }

  async getKey(keyId) {
    const entry = this._keys.get(keyId);
    if (!entry) {
      throw new Error(`Chave criptográfica '${keyId}' não encontrada no cofre isolado.`);
    }
    return entry;
  }
}

export async function encryptPayload({ plaintextBytes, keyEntry, aad }) {
  const webCrypto = await getCryptoImpl();
  const iv = new Uint8Array(12);
  webCrypto.getRandomValues(iv);
  const additionalData = encoder.encode(String(aad || ""));
  const ciphertextBuffer = await webCrypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData, tagLength: 128 },
    keyEntry.cryptoKey,
    plaintextBytes
  );
  return {
    format: "skalee-enc-v1",
    algorithm: "AES-256-GCM",
    key_id: keyEntry.keyId,
    iv_b64: toBase64(iv),
    aad: String(aad || ""),
    ciphertext_b64: toBase64(new Uint8Array(ciphertextBuffer))
  };
}

export async function decryptPayload({ envelope, keyManager, expectedAad }) {
  if (!envelope || envelope.format !== "skalee-enc-v1" || envelope.algorithm !== "AES-256-GCM") {
    throw new Error("Envelope criptográfico inválido ou versão não suportada.");
  }
  if (expectedAad !== undefined && envelope.aad !== String(expectedAad)) {
    throw new Error("Contexto AAD divergente: possível violação de escopo empresa/loja.");
  }
  const webCrypto = await getCryptoImpl();
  const keyEntry = await keyManager.getKey(envelope.key_id);
  const iv = fromBase64(envelope.iv_b64);
  const ciphertext = fromBase64(envelope.ciphertext_b64);
  const additionalData = encoder.encode(envelope.aad);
  try {
    const plainBuffer = await webCrypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData, tagLength: 128 },
      keyEntry.cryptoKey,
      ciphertext
    );
    return new Uint8Array(plainBuffer);
  } catch {
    throw new Error("Falha na autenticação criptográfica AES-256-GCM: arquivo adulterado ou chave incorreta.");
  }
}

// ============================================================================
// Exportação e Leitura JSONL Determinística
// ============================================================================

export function serializeEventsToJsonl(events) {
  const sorted = [...events].sort((a, b) => {
    const dA = String(a.operational_date || "");
    const dB = String(b.operational_date || "");
    if (dA !== dB) return dA.localeCompare(dB);
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
  return sorted.map((ev) => JSON.stringify(ev)).join("\n");
}

export function parseJsonlToEvents(jsonlText) {
  const trimmed = String(jsonlText || "").trim();
  if (!trimmed) return [];
  return trimmed.split("\n").map((line, index) => {
    try {
      return JSON.parse(line);
    } catch {
      throw new Error(`Linha JSONL corrompida na posição ${index + 1}.`);
    }
  });
}

// ============================================================================
// Simulador Google Drive API v3 (Laboratório Isolado — Escopo drive.file)
// ============================================================================

export class MockGoogleDriveV3Client {
  constructor(options = {}) {
    this.connected = false;
    this.revoked = false;
    this.tokenExpired = false;
    this.accountEmail = null;
    this.scope = "https://www.googleapis.com/auth/drive.file";
    this.quotaTotalBytes = options.quotaTotalBytes || BASELINE_SCENARIO.googleDriveQuotaBytes;
    this.nonSkaleeUsedBytes = Math.round(
      (options.nonSkaleeUsedGB ?? BASELINE_SCENARIO.googleDriveNonSkaleeUsedGB) * 1024 * 1024 * 1024
    );
    this.folders = new Map(); // path -> { id, path, createdAt }
    this.files = new Map();   // fileId -> { id, name, folderPath, mimeType, bytes, sha256, createdAt, isPublic: false }
    this.faults = {
      failNextUploads: 0,
      disconnectNextCalls: 0,
      rateLimitNextCalls: 0,
      simulateOutOfQuota: false
    };
    this.metrics = {
      apiCalls: 0,
      retries: 0,
      bytesUploaded: 0,
      bytesDownloaded: 0,
      lastConnectedAt: null,
      lastVerifiedAt: null
    };
    this._seq = 1000;
  }

  connectLabAccount({ email = "armazenamento.lab@skalee-simulado.local", scope = "https://www.googleapis.com/auth/drive.file" } = {}) {
    if (scope !== "https://www.googleapis.com/auth/drive.file") {
      throw new Error("Política de segurança: apenas o escopo mínimo 'drive.file' é permitido.");
    }
    this.connected = true;
    this.revoked = false;
    this.tokenExpired = false;
    this.accountEmail = email;
    this.scope = scope;
    this.metrics.lastConnectedAt = new Date().toISOString();
    return this.getConnectionStatus();
  }

  revokeAuthorization() {
    this.revoked = true;
    this.connected = false;
    return this.getConnectionStatus();
  }

  expireAccessToken() {
    this.tokenExpired = true;
  }

  refreshAccessTokenServerSide() {
    if (this.revoked) {
      throw Object.assign(new Error("Autorização OAuth revogada pelo proprietário. Reautorização necessária."), {
        code: "OAUTH_REVOKED",
        retryable: false
      });
    }
    this.tokenExpired = false;
    this.connected = true;
    return { refreshed: true, refreshedAt: new Date().toISOString() };
  }

  getConnectionStatus() {
    const skaleeUsedBytes = this.getSkaleeUsedBytes();
    const totalUsedBytes = this.nonSkaleeUsedBytes + skaleeUsedBytes;
    const availableBytes = Math.max(0, this.quotaTotalBytes - totalUsedBytes);
    return {
      mode: "LAB_SIMULATION",
      connected: this.connected && !this.revoked,
      revoked: this.revoked,
      tokenExpired: this.tokenExpired,
      accountEmail: this.accountEmail,
      scope: this.scope,
      publicLinksEnabled: false,
      quotaTotalBytes: this.quotaTotalBytes,
      totalUsedBytes,
      skaleeUsedBytes,
      availableBytes,
      filesCount: this.files.size,
      foldersCount: this.folders.size,
      lastConnectedAt: this.metrics.lastConnectedAt,
      lastVerifiedAt: this.metrics.lastVerifiedAt
    };
  }

  getSkaleeUsedBytes() {
    let total = 0;
    for (const f of this.files.values()) {
      total += f.bytes.byteLength;
    }
    return total;
  }

  async _checkTransportAndAuth() {
    this.metrics.apiCalls++;
    if (this.revoked) {
      throw Object.assign(new Error("Google Drive retornou 401 invalid_grant: autorização revogada."), {
        code: "OAUTH_REVOKED",
        retryable: false
      });
    }
    if (!this.connected) {
      throw Object.assign(new Error("Conta Google Drive não conectada no laboratório."), {
        code: "NOT_CONNECTED",
        retryable: false
      });
    }
    if (this.tokenExpired) {
      this.refreshAccessTokenServerSide();
    }
    if (this.faults.disconnectNextCalls > 0) {
      this.faults.disconnectNextCalls--;
      throw Object.assign(new Error("Interrupção de conexão com a Google Drive API v3 (ECONNRESET)."), {
        code: "NETWORK_INTERRUPTED",
        retryable: true
      });
    }
    if (this.faults.rateLimitNextCalls > 0) {
      this.faults.rateLimitNextCalls--;
      throw Object.assign(new Error("Limite temporário da API Google Drive excedido (HTTP 429)."), {
        code: "RATE_LIMITED",
        retryable: true
      });
    }
  }

  async verifyConnection() {
    await this._checkTransportAndAuth();
    this.metrics.lastVerifiedAt = new Date().toISOString();
    return {
      ok: true,
      ...this.getConnectionStatus()
    };
  }

  async ensureFolderHierarchy(folderPath) {
    await this._checkTransportAndAuth();
    const parts = folderPath.split("/").filter(Boolean);
    let current = "";
    let lastFolder = null;
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.folders.has(current)) {
        this._seq++;
        this.folders.set(current, {
          id: `gdrive_folder_${this._seq}`,
          path: current,
          createdAt: new Date().toISOString()
        });
      }
      lastFolder = this.folders.get(current);
    }
    return lastFolder;
  }

  async uploadPrivateFile({ folderPath, fileName, bytes, mimeType = "application/octet-stream" }) {
    await this._checkTransportAndAuth();
    if (this.faults.failNextUploads > 0) {
      this.faults.failNextUploads--;
      throw Object.assign(new Error("Falha simulada no upload para o Google Drive (HTTP 503)."), {
        code: "UPLOAD_FAILED",
        retryable: true
      });
    }
    const payload = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(encoder.encode(String(bytes)));
    const status = this.getConnectionStatus();
    if (this.faults.simulateOutOfQuota || payload.byteLength > status.availableBytes) {
      throw Object.assign(new Error("Armazenamento insuficiente na conta Google Drive (storageQuotaExceeded)."), {
        code: "INSUFFICIENT_STORAGE",
        retryable: false
      });
    }

    const folder = await this.ensureFolderHierarchy(folderPath);
    this._seq++;
    const fileId = `gdrive_file_${this._seq}`;
    const sha256 = await sha256Hex(payload);
    const record = {
      id: fileId,
      name: fileName,
      folderId: folder.id,
      folderPath,
      mimeType,
      bytes: payload,
      sizeBytes: payload.byteLength,
      sha256,
      isPublic: false,
      webViewLink: null, // Proibido link público
      createdAt: new Date().toISOString()
    };
    this.files.set(fileId, record);
    this.metrics.bytesUploaded += payload.byteLength;
    return {
      fileId: record.id,
      folderId: folder.id,
      folderPath,
      fileName: record.name,
      sizeBytes: record.sizeBytes,
      sha256: record.sha256,
      isPublic: false
    };
  }

  async downloadPrivateFile(fileId) {
    await this._checkTransportAndAuth();
    const record = this.files.get(fileId);
    if (!record) {
      throw Object.assign(new Error(`Arquivo '${fileId}' não encontrado no Google Drive.`), {
        code: "FILE_NOT_FOUND",
        retryable: false
      });
    }
    this.metrics.bytesDownloaded += record.bytes.byteLength;
    return {
      fileId: record.id,
      fileName: record.name,
      folderPath: record.folderPath,
      bytes: new Uint8Array(record.bytes),
      isPublic: false
    };
  }

  /** Utilizado apenas no teste C18 para simular corrupção silenciosa de bits em trânsito/armazenamento */
  corruptFileForTest(fileId) {
    const record = this.files.get(fileId);
    if (!record || record.bytes.byteLength === 0) return false;
    const tampered = new Uint8Array(record.bytes);
    tampered[Math.floor(tampered.length / 2)] ^= 0xff;
    record.bytes = tampered;
    return true;
  }

  listFiles() {
    return [...this.files.values()].map((f) => ({
      id: f.id,
      name: f.name,
      folderPath: f.folderPath,
      sizeBytes: f.sizeBytes,
      sha256: f.sha256,
      isPublic: f.isPublic,
      createdAt: f.createdAt
    }));
  }
}

// ============================================================================
// Gerador de Dataset Fictício Realista para Laboratório (Multiempresa/Lojas)
// ============================================================================

export function createLabDataset(referenceDateStr = "2026-12-22") {
  const organizations = [
    { id: "org_alpha_001", name: "Rede Supermercado Alpha (Fictícia)" },
    { id: "org_beta_002", name: "Atacadão Beta Sul (Fictícia)" }
  ];
  const locations = [
    { id: "loc_alpha_01", organization_id: "org_alpha_001", name: "Alpha Loja 01 Centro", share: 0.44 },
    { id: "loc_alpha_02", organization_id: "org_alpha_001", name: "Alpha Loja 02 Norte", share: 0.34 },
    { id: "loc_beta_01", organization_id: "org_beta_002", name: "Beta Matriz Sul", share: 0.22 }
  ];
  const users = [
    { id: "usr_admin_01", email: "admin@alpha.lab", name: "Gestor Geral Lab", role: "platform_admin", organization_id: "org_alpha_001", location_ids: ["loc_alpha_01", "loc_alpha_02", "loc_beta_01"] },
    { id: "usr_lucas_01", email: "lucas@alpha.lab", name: "Lucas Operador (Fictício)", role: "operator", organization_id: "org_alpha_001", location_ids: ["loc_alpha_01"], xp_total: 480, level: 4, rank: "Especialista", trophies: ["PIONEIRO_SKALEE", "GUARDIAO_CONFERENCIAS"] },
    { id: "usr_william_02", email: "william@alpha.lab", name: "William Operador (Fictício)", role: "operator", organization_id: "org_alpha_001", location_ids: ["loc_alpha_01", "loc_alpha_02"], xp_total: 290, level: 3, rank: "Analista", trophies: ["PRIMEIRA_JORNADA"] },
    { id: "usr_carla_03", email: "carla@beta.lab", name: "Carla Beta (Fictícia)", role: "operator", organization_id: "org_beta_002", location_ids: ["loc_beta_01"], xp_total: 150, level: 2, rank: "Conferente", trophies: ["PRIMEIRA_JORNADA"] }
  ];

  const eventTypes = [
    "VERIFICATION_COMPLETED",
    "VERIFICATION_COMPLETED",
    "VERIFICATION_COMPLETED",
    "QUANTITY_UPDATED",
    "PRODUCT_CREATED",
    "OFFER_ENABLED",
    "PRODUCT_COMPLETED"
  ];
  const sampleProducts = [
    { code: "F7-1024", name: "Leite Integral UHT 1L" },
    { code: "F7-2041", name: "Iogurte Natural 170g" },
    { code: "F7-3089", name: "Queijo Mussarela Fatiado 200g" },
    { code: "F7-4110", name: "Manteiga com Sal 200g" },
    { code: "F7-5202", name: "Presunto Cozido 180g" },
    { code: "F7-6315", name: "Requeijão Cremoso 200g" }
  ];

  const refDate = new Date(`${referenceDateStr}T12:00:00Z`);
  const events = [];

  const pushEvent = ({ idx, daysAgo, orgId, locId, actorId, holdReason = null, status = "active" }) => {
    const dt = new Date(refDate.getTime() - daysAgo * 86400_000);
    const opDate = dt.toISOString().slice(0, 10);
    const prod = sampleProducts[idx % sampleProducts.length];
    const type = eventTypes[idx % eventTypes.length];
    events.push({
      id: `evt_lab_${String(idx).padStart(5, "0")}`,
      organization_id: orgId,
      retail_location_id: locId,
      actor_user_id: actorId,
      lot_id: `lot_lab_${String((idx % 45) + 1).padStart(3, "0")}`,
      internal_code: prod.code,
      product_summary: prod.name,
      event_type: type,
      event_status: status,
      previous_qty: 20 + (idx % 10),
      new_qty: 16 + (idx % 10),
      operational_date: opDate,
      server_recorded_at: dt.toISOString(),
      source_channel: idx % 7 === 0 ? "offline" : "online",
      audit_hold: Boolean(holdReason),
      hold_reason: holdReason,
      xp_awarded_reference: type === "VERIFICATION_COMPLETED" ? 10 : 5
    });
  };

  let idx = 1;
  // Eventos antigos elegíveis (> 30 dias: entre 35 e 125 dias atrás) — Alpha Loja 01 & 02 e Beta 01
  for (let i = 0; i < 42; i++) {
    pushEvent({
      idx: idx++,
      daysAgo: 35 + (i * 2),
      orgId: "org_alpha_001",
      locId: i % 3 === 0 ? "loc_alpha_02" : "loc_alpha_01",
      actorId: i % 2 === 0 ? "usr_lucas_01" : "usr_william_02"
    });
  }
  for (let i = 0; i < 18; i++) {
    pushEvent({
      idx: idx++,
      daysAgo: 40 + (i * 3),
      orgId: "org_beta_002",
      locId: "loc_beta_01",
      actorId: "usr_carla_03"
    });
  }
  // 2 eventos antigos sob auditoria aberta / legal hold (NÃO elegíveis para arquivamento automático)
  pushEvent({
    idx: idx++,
    daysAgo: 65,
    orgId: "org_alpha_001",
    locId: "loc_alpha_01",
    actorId: "usr_lucas_01",
    holdReason: "open_investigation"
  });
  pushEvent({
    idx: idx++,
    daysAgo: 52,
    orgId: "org_alpha_001",
    locId: "loc_alpha_02",
    actorId: "usr_william_02",
    holdReason: "pending_validation"
  });

  // Eventos recentes (últimos 28 dias — permanecem no Supabase quente)
  for (let i = 0; i < 24; i++) {
    pushEvent({
      idx: idx++,
      daysAgo: 1 + i,
      orgId: i % 4 === 0 ? "org_beta_002" : "org_alpha_001",
      locId: i % 4 === 0 ? "loc_beta_01" : (i % 2 === 0 ? "loc_alpha_01" : "loc_alpha_02"),
      actorId: i % 4 === 0 ? "usr_carla_03" : (i % 2 === 0 ? "usr_lucas_01" : "usr_william_02")
    });
  }

  return {
    referenceDate: referenceDateStr,
    organizations,
    locations,
    users,
    events
  };
}

// ============================================================================
// Motor Principal Skalee Cloud (15 Passos + Manifesto + Consolidação + Consulta)
// ============================================================================

export class SkaleeCloudEngine {
  constructor({ driveClient, keyManager, dataset, retentionDays = 30, retryBaseDelayMs = 5 } = {}) {
    this.drive = driveClient || new MockGoogleDriveV3Client();
    this.keyManager = keyManager || new IsolatedKeyManager();
    this.dataset = dataset || createLabDataset();
    this.retentionDays = retentionDays;
    this.cleanupEnabled = false; // TRAVADO DESATIVADO NA ETAPA 2.2B
    this.retryBaseDelayMs = retryBaseDelayMs;

    // Estruturas simuladas do Supabase operacional
    this.hotEvents = this.dataset.events.map((ev) => ({ ...ev }));
    this.archiveManifests = []; // Espelho da tabela public.archive_manifest
    this.dailySummaries = new Map();   // key: org|loc|user|date -> agregado
    this.monthlySummaries = new Map(); // key: org|loc|user|YYYY-MM -> agregado
    this.processedEventDigests = new Set(); // Previne XP duplicado / reprocessamento
    this.userProgression = new Map(
      this.dataset.users.map((u) => [
        u.id,
        {
          user_id: u.id,
          organization_id: u.organization_id,
          xp_total: u.xp_total || 0,
          level: u.level || 1,
          rank: u.rank || "Aprendiz",
          trophies: [...(u.trophies || [])],
          quality_score: 96.4,
          completed_workdays: 14
        }
      ])
    );
    this.auditLog = []; // Registro de acessos administrativos, exportações e recuperações
    this.restoreCache = new Map(); // Cache temporário seguro em memória (escopado por tenant)
    this.lastSyncAt = null;
    this.lastBackupAt = null;
    this.lastRestoreTestAt = null;
    this.lastErrors = [];
  }

  setRetentionDays(days) {
    const parsed = Number(days);
    if (!Number.isInteger(parsed) || parsed < 7 || parsed > 3650) {
      throw new Error("Retenção inválida: informe um valor inteiro entre 7 e 3650 dias.");
    }
    this.retentionDays = parsed;
    this._recordAudit("RETENTION_UPDATED", "usr_admin_01", { retentionDays: parsed });
    return this.retentionDays;
  }

  _recordAudit(action, actorUserId, details = {}) {
    this.auditLog.push({
      id: `cloud_audit_${this.auditLog.length + 1}`,
      action,
      actor_user_id: actorUserId,
      recorded_at: new Date().toISOString(),
      details
    });
  }

  _cutoffDateStr() {
    const ref = new Date(`${this.dataset.referenceDate}T12:00:00Z`);
    const cutoff = new Date(ref.getTime() - this.retentionDays * 86400_000);
    return cutoff.toISOString().slice(0, 10);
  }

  /**
   * Etapa 1 & 2: Identifica registros elegíveis respeitando retenção e bloqueio de auditoria aberta.
   */
  identifyEligibleBatches({ organizationId = null, maxBatches = null } = {}) {
    const cutoff = this._cutoffDateStr();
    const heldEvents = [];
    const recentEvents = [];
    const grouped = new Map();

    for (const ev of this.hotEvents) {
      if (organizationId && ev.organization_id !== organizationId) continue;
      if (ev.operational_date >= cutoff) {
        recentEvents.push(ev);
        continue;
      }
      if (ev.audit_hold || ev.event_status === "pending_validation" || ev.event_status === "open_investigation") {
        heldEvents.push(ev);
        continue;
      }
      const year = ev.operational_date.slice(0, 4);
      const month = ev.operational_date.slice(5, 7);
      const batchKey = `${ev.organization_id}|${ev.retail_location_id}|${year}-${month}`;
      if (!grouped.has(batchKey)) {
        grouped.set(batchKey, {
          batchKey,
          organizationId: ev.organization_id,
          retailLocationId: ev.retail_location_id,
          year,
          month,
          periodStart: `${year}-${month}-01`,
          periodEnd: `${year}-${month}-${String(new Date(Number(year), Number(month), 0).getDate()).padStart(2, "0")}`,
          archiveType: "activity_events",
          events: []
        });
      }
      grouped.get(batchKey).events.push(ev);
    }

    let batches = [...grouped.values()].sort((a, b) => a.batchKey.localeCompare(b.batchKey));
    if (Number.isInteger(maxBatches) && maxBatches > 0) {
      batches = batches.slice(0, maxBatches);
    }

    return {
      cutoffDate: cutoff,
      retentionDays: this.retentionDays,
      recentCount: recentEvents.length,
      heldCount: heldEvents.length,
      heldEvents,
      eligibleEventsCount: batches.reduce((sum, b) => sum + b.events.length, 0),
      batches
    };
  }

  /**
   * Etapa 3: Consolidação permanente diária e mensal por usuário (idempotente).
   */
  consolidateEvents(events) {
    let newlyConsolidated = 0;
    for (const ev of events) {
      const digest = `${ev.organization_id}|${ev.id}`;
      if (this.processedEventDigests.has(digest)) continue;
      this.processedEventDigests.add(digest);
      newlyConsolidated++;

      const dayKey = `${ev.organization_id}|${ev.retail_location_id}|${ev.actor_user_id}|${ev.operational_date}`;
      const monthKey = `${ev.organization_id}|${ev.retail_location_id}|${ev.actor_user_id}|${ev.operational_date.slice(0, 7)}`;

      for (const [store, key, period] of [
        [this.dailySummaries, dayKey, ev.operational_date],
        [this.monthlySummaries, monthKey, ev.operational_date.slice(0, 7)]
      ]) {
        if (!store.has(key)) {
          store.set(key, {
            organization_id: ev.organization_id,
            retail_location_id: ev.retail_location_id,
            actor_user_id: ev.actor_user_id,
            period,
            total_events: 0,
            verifications_completed: 0,
            quantity_updates: 0,
            products_created: 0,
            products_completed: 0,
            offers_enabled: 0,
            offline_events: 0
          });
        }
        const agg = store.get(key);
        agg.total_events++;
        if (ev.event_type === "VERIFICATION_COMPLETED") agg.verifications_completed++;
        if (ev.event_type === "QUANTITY_UPDATED") agg.quantity_updates++;
        if (ev.event_type === "PRODUCT_CREATED") agg.products_created++;
        if (ev.event_type === "PRODUCT_COMPLETED") agg.products_completed++;
        if (ev.event_type === "OFFER_ENABLED") agg.offers_enabled++;
        if (ev.source_channel === "offline") agg.offline_events++;
      }
    }
    return { newlyConsolidated };
  }

  async _withBackoff(operationName, fn, maxAttempts = 3) {
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return { result: await fn(), attempts: attempt };
      } catch (err) {
        lastError = err;
        if (!err.retryable || attempt === maxAttempts) {
          throw err;
        }
        this.drive.metrics.retries++;
        const waitMs = this.retryBaseDelayMs * Math.pow(2, attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
    throw lastError;
  }

  /**
   * Simulação Dry-Run (sem escrita no Drive nem alteração no manifesto).
   */
  async simulateArchiving({ organizationId = null, maxBatches = null } = {}) {
    const plan = this.identifyEligibleBatches({ organizationId, maxBatches });
    const batchPreviews = [];
    let totalRawBytes = 0;
    let totalGzipBytes = 0;

    for (const batch of plan.batches) {
      const jsonl = serializeEventsToJsonl(batch.events);
      const rawBytes = encoder.encode(jsonl);
      const gzipBytes = await gzipCompress(rawBytes);
      totalRawBytes += rawBytes.byteLength;
      totalGzipBytes += gzipBytes.byteLength;
      batchPreviews.push({
        batchKey: batch.batchKey,
        organizationId: batch.organizationId,
        retailLocationId: batch.retailLocationId,
        periodStart: batch.periodStart,
        periodEnd: batch.periodEnd,
        recordsCount: batch.events.length,
        folderPath: buildDriveFolderPath({
          organizationId: batch.organizationId,
          retailLocationId: batch.retailLocationId,
          category: "Historico",
          year: batch.year,
          month: batch.month
        }),
        originalSizeBytes: rawBytes.byteLength,
        compressedSizeBytes: gzipBytes.byteLength,
        compressionRatioPct: Number((((rawBytes.byteLength - gzipBytes.byteLength) / Math.max(1, rawBytes.byteLength)) * 100).toFixed(1))
      });
    }

    return {
      dryRun: true,
      cutoffDate: plan.cutoffDate,
      retentionDays: plan.retentionDays,
      recentPreservedCount: plan.recentCount,
      heldPreservedCount: plan.heldCount,
      eligibleEventsCount: plan.eligibleEventsCount,
      batchesCount: batchPreviews.length,
      totalRawBytes,
      totalGzipBytes,
      cleanupEnabled: false,
      batches: batchPreviews
    };
  }

  /**
   * Executa o fluxo completo de 15 etapas (Seção 6) em laboratório.
   * Garante idempotência, criptografia AES-256-GCM, SHA-256, verificação por download e teste de restauração.
   * NUNCA remove os registros originais de this.hotEvents (cleanupEnabled = false).
   */
  async runAuthorizedArchive({ actorUserId = "usr_admin_01", organizationId = null, maxBatches = null } = {}) {
    const actor = this.dataset.users.find((u) => u.id === actorUserId);
    if (!actor || actor.role !== "platform_admin") {
      throw new Error("Acesso negado: apenas administradores autorizados podem executar o arquivamento.");
    }

    const plan = this.identifyEligibleBatches({ organizationId, maxBatches });
    const keyEntry = await this.keyManager.ensureKey("skalee-cloud-lab-kek-v1");
    const results = [];

    for (const batch of plan.batches) {
      const idempotencyKey = `${batch.organizationId}|${batch.retailLocationId}|${batch.archiveType}|${batch.periodStart}|${batch.periodEnd}|${ARCHIVE_SCHEMA_VERSION}`;
      const existing = this.archiveManifests.find(
        (m) => m.idempotency_key === idempotencyKey && ["archived", "restore_validated", "verified"].includes(m.archive_status)
      );
      if (existing) {
        results.push({
          batchKey: batch.batchKey,
          status: "skipped_duplicate",
          manifestId: existing.id,
          googleDriveFileId: existing.google_drive_file_id
        });
        continue;
      }

      // Se havia tentativa anterior 'failed', reaproveita o registro para retomada segura
      let manifest = this.archiveManifests.find((m) => m.idempotency_key === idempotencyKey);
      if (!manifest) {
        manifest = {
          id: `man_${String(this.archiveManifests.length + 1).padStart(4, "0")}`,
          idempotency_key: idempotencyKey,
          organization_id: batch.organizationId,
          retail_location_id: batch.retailLocationId,
          archive_type: batch.archiveType,
          period_start: batch.periodStart,
          period_end: batch.periodEnd,
          google_drive_file_id: null,
          folder_path: null,
          file_name: null,
          original_size_bytes: 0,
          compressed_size_bytes: 0,
          encrypted_size_bytes: 0,
          records_count: batch.events.length,
          checksum_sha256: null,
          jsonl_sha256: null,
          gzip_sha256: null,
          schema_version: ARCHIVE_SCHEMA_VERSION,
          encryption_key_id: keyEntry.keyId,
          archive_status: "pending",
          cleanup_eligible: false,
          cleanup_executed: false,
          created_at: new Date().toISOString(),
          verified_at: null,
          restore_tested_at: null,
          last_error: null
        };
        this.archiveManifests.push(manifest);
      }

      try {
        manifest.archive_status = "processing";
        manifest.last_error = null;

        // Passo 3: Consolidar indicadores antes de arquivar
        this.consolidateEvents(batch.events);

        // Passo 4: Gerar JSONL
        const jsonl = serializeEventsToJsonl(batch.events);
        const rawBytes = encoder.encode(jsonl);
        const jsonlSha256 = await sha256Hex(rawBytes);

        // Passo 5: Compactar GZIP
        const gzipBytes = await gzipCompress(rawBytes);
        const gzipSha256 = await sha256Hex(gzipBytes);

        // Passo 6: Criptografar AES-256-GCM com AAD de escopo estrito
        const aad = `${batch.organizationId}|${batch.retailLocationId}|${batch.archiveType}|${batch.periodStart}|${batch.periodEnd}`;
        const encryptedEnvelope = await encryptPayload({
          plaintextBytes: gzipBytes,
          keyEntry,
          aad
        });

        // Passo 7 & 8: Manifesto de integridade + SHA-256 do pacote cifrado
        const envelopeBytes = encoder.encode(JSON.stringify(encryptedEnvelope));
        const envelopeSha256 = await sha256Hex(envelopeBytes);

        const folderPath = buildDriveFolderPath({
          organizationId: batch.organizationId,
          retailLocationId: batch.retailLocationId,
          category: "Historico",
          year: batch.year,
          month: batch.month
        });
        const fileName = buildArchiveFileName({
          archiveType: batch.archiveType,
          organizationId: batch.organizationId,
          retailLocationId: batch.retailLocationId,
          periodStart: batch.periodStart,
          periodEnd: batch.periodEnd
        });

        manifest.folder_path = folderPath;
        manifest.file_name = fileName;
        manifest.original_size_bytes = rawBytes.byteLength;
        manifest.compressed_size_bytes = gzipBytes.byteLength;
        manifest.encrypted_size_bytes = envelopeBytes.byteLength;
        manifest.jsonl_sha256 = jsonlSha256;
        manifest.gzip_sha256 = gzipSha256;
        manifest.checksum_sha256 = envelopeSha256;

        // Passo 9 & 10: Upload com retry + backoff progressivo e confirmação
        const { result: uploaded, attempts } = await this._withBackoff(
          "uploadPrivateFile",
          () => this.drive.uploadPrivateFile({
            folderPath,
            fileName,
            bytes: envelopeBytes,
            mimeType: "application/vnd.skalee.archive+json"
          })
        );
        manifest.google_drive_file_id = uploaded.fileId;
        manifest.archive_status = "uploaded";

        // Passo 11 & 12: Recuperar do Drive e validar SHA-256, descriptografia, descompactação e contagem
        const verification = await this.verifyManifestIntegrity(manifest.id, { actorUserId, testRestore: true });
        if (!verification.ok) {
          throw new Error(verification.error || "Falha na verificação de integridade pós-upload.");
        }

        // Passo 13, 14 & 15: Marcar como arquivado e elegível (SEM excluir dados originais!)
        manifest.archive_status = "archived";
        manifest.cleanup_eligible = true;
        manifest.cleanup_executed = false; // Limpeza travada em desativada

        this.lastSyncAt = new Date().toISOString();
        this.lastBackupAt = this.lastSyncAt;
        this.lastRestoreTestAt = manifest.restore_tested_at;

        results.push({
          batchKey: batch.batchKey,
          status: "archived",
          attempts,
          manifestId: manifest.id,
          googleDriveFileId: manifest.google_drive_file_id,
          recordsCount: manifest.records_count,
          originalSizeBytes: manifest.original_size_bytes,
          compressedSizeBytes: manifest.compressed_size_bytes,
          checksumSha256: manifest.checksum_sha256
        });
      } catch (err) {
        manifest.archive_status = "failed";
        manifest.last_error = err.message || "Erro desconhecido no arquivamento.";
        manifest.cleanup_eligible = false;
        this.lastErrors.unshift({
          at: new Date().toISOString(),
          manifestId: manifest.id,
          code: err.code || "ARCHIVE_ERROR",
          message: manifest.last_error
        });
        this.lastErrors = this.lastErrors.slice(0, 20);
        results.push({
          batchKey: batch.batchKey,
          status: "failed",
          manifestId: manifest.id,
          error: manifest.last_error,
          code: err.code || "ARCHIVE_ERROR"
        });
      }
    }

    this._recordAudit("ARCHIVE_RUN", actorUserId, {
      batchesProcessed: results.length,
      archived: results.filter((r) => r.status === "archived").length,
      skippedDuplicates: results.filter((r) => r.status === "skipped_duplicate").length,
      failed: results.filter((r) => r.status === "failed").length,
      heldPreservedCount: plan.heldCount
    });

    return {
      cutoffDate: plan.cutoffDate,
      heldPreservedCount: plan.heldCount,
      cleanupEnabled: this.cleanupEnabled,
      results
    };
  }

  /**
   * Recupera o arquivo do Drive, verifica SHA-256 do pacote, descriptografa AES-256-GCM,
   * descompacta GZIP, verifica SHA-256 do JSONL e valida a contagem exata de registros.
   */
  async verifyManifestIntegrity(manifestId, { actorUserId = "usr_admin_01", testRestore = true } = {}) {
    const manifest = this.archiveManifests.find((m) => m.id === manifestId);
    if (!manifest) {
      return { ok: false, error: `Manifesto '${manifestId}' não encontrado.` };
    }
    if (!manifest.google_drive_file_id) {
      return { ok: false, error: "Manifesto ainda não possui arquivo enviado ao Google Drive." };
    }

    try {
      const { result: downloaded } = await this._withBackoff(
        "downloadPrivateFile",
        () => this.drive.downloadPrivateFile(manifest.google_drive_file_id)
      );

      // Validação 1: SHA-256 do pacote cifrado
      const actualEnvelopeSha = await sha256Hex(downloaded.bytes);
      if (actualEnvelopeSha !== manifest.checksum_sha256) {
        throw new Error(`Checksum SHA-256 divergente (esperado ${manifest.checksum_sha256.slice(0, 12)}..., obtido ${actualEnvelopeSha.slice(0, 12)}...). Arquivo corrompido.`);
      }

      const nowIso = new Date().toISOString();
      manifest.verified_at = nowIso;
      if (manifest.archive_status === "uploaded") {
        manifest.archive_status = "verified";
      }

      let restoredEvents = [];
      if (testRestore) {
        // Validação 2: Descriptografia AES-256-GCM + AAD
        const envelope = JSON.parse(decoder.decode(downloaded.bytes));
        const expectedAad = `${manifest.organization_id}|${manifest.retail_location_id}|${manifest.archive_type}|${manifest.period_start}|${manifest.period_end}`;
        const gzipBytes = await decryptPayload({
          envelope,
          keyManager: this.keyManager,
          expectedAad
        });

        // Validação 3: SHA-256 do GZIP
        const actualGzipSha = await sha256Hex(gzipBytes);
        if (actualGzipSha !== manifest.gzip_sha256) {
          throw new Error("Checksum SHA-256 do bloco GZIP divergente.");
        }

        // Validação 4: Descompactação GZIP + SHA-256 do JSONL + contagem de registros
        const rawBytes = await gzipDecompress(gzipBytes);
        const actualJsonlSha = await sha256Hex(rawBytes);
        if (actualJsonlSha !== manifest.jsonl_sha256) {
          throw new Error("Checksum SHA-256 do JSONL original divergente.");
        }

        const jsonlText = decoder.decode(rawBytes);
        restoredEvents = parseJsonlToEvents(jsonlText);
        if (restoredEvents.length !== manifest.records_count) {
          throw new Error(`Contagem divergente: manifesto exige ${manifest.records_count} registros, recuperados ${restoredEvents.length}.`);
        }

        manifest.restore_tested_at = nowIso;
        if (manifest.archive_status === "verified") {
          manifest.archive_status = "restore_validated";
        }
        this.lastRestoreTestAt = nowIso;
      }

      this._recordAudit("INTEGRITY_VERIFIED", actorUserId, {
        manifestId: manifest.id,
        testRestore,
        recordsVerified: restoredEvents.length
      });

      return {
        ok: true,
        manifestId: manifest.id,
        checksumSha256: actualEnvelopeSha,
        recordsCount: restoredEvents.length,
        events: restoredEvents
      };
    } catch (err) {
      manifest.last_error = err.message;
      this.lastErrors.unshift({
        at: new Date().toISOString(),
        manifestId: manifest.id,
        code: "INTEGRITY_FAILED",
        message: err.message
      });
      return { ok: false, manifestId: manifest.id, error: err.message };
    }
  }

  /**
   * Consulta Transparente Híbrida (Seção 9):
   * - Período recente -> Supabase operacional
   * - Período antigo -> Manifesto -> Google Drive (somente o mês/loja necessário) -> Validação -> Filtro RBAC -> Paginação
   */
  async queryHybridHistory({
    requesterUserId,
    organizationId,
    retailLocationId = null,
    periodStart,
    periodEnd,
    limit = 20,
    offset = 0,
    forceArchiveLookup = false
  }) {
    const requester = this.dataset.users.find((u) => u.id === requesterUserId);
    if (!requester) {
      throw new Error("Usuário não autenticado.");
    }

    // 1. Validação rigorosa de isolamento multiempresa
    if (requester.role !== "platform_admin" && requester.organization_id !== organizationId) {
      throw new Error("Acesso negado: isolamento multiempresa bloqueou leitura de outra organização.");
    }
    if (
      retailLocationId &&
      requester.role !== "platform_admin" &&
      !requester.location_ids.includes(retailLocationId)
    ) {
      throw new Error("Acesso negado: loja fora do escopo autorizado do usuário.");
    }

    const cutoff = this._cutoffDateStr();
    const needsArchive = forceArchiveLookup || (periodStart && periodStart < cutoff);
    const itemsMap = new Map();
    const sourcesUsed = [];
    let archiveFilesDownloaded = 0;
    let cacheHits = 0;

    // Camada Quente (Supabase operacional) — quando o intervalo inclui dias recentes
    if (!forceArchiveLookup && (!periodEnd || periodEnd >= cutoff)) {
      sourcesUsed.push("supabase_hot");
      for (const ev of this.hotEvents) {
        if (ev.organization_id !== organizationId) continue;
        if (retailLocationId && ev.retail_location_id !== retailLocationId) continue;
        if (requester.role !== "platform_admin" && ev.actor_user_id !== requester.id) continue;
        if (periodStart && ev.operational_date < periodStart) continue;
        if (periodEnd && ev.operational_date > periodEnd) continue;
        itemsMap.set(ev.id, { ...ev, _source: "supabase_hot" });
      }
    }

    // Camada Fria (Google Drive via manifesto — somente arquivos do período/empresa/loja)
    if (needsArchive) {
      const matchingManifests = this.archiveManifests.filter((m) => {
        if (!["archived", "restore_validated", "verified"].includes(m.archive_status)) return false;
        if (m.organization_id !== organizationId) return false;
        if (retailLocationId && m.retail_location_id !== retailLocationId) return false;
        if (periodStart && m.period_end < periodStart) return false;
        if (periodEnd && m.period_start > periodEnd) return false;
        return true;
      });

      if (matchingManifests.length > 0) {
        sourcesUsed.push("google_drive_archive");
      }

      for (const man of matchingManifests) {
        const cacheKey = `${organizationId}|${man.id}|${man.checksum_sha256}`;
        let restoredEvents = null;
        const cached = this.restoreCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
          restoredEvents = cached.events;
          cacheHits++;
        } else {
          const restored = await this.verifyManifestIntegrity(man.id, {
            actorUserId: requester.id,
            testRestore: true
          });
          if (!restored.ok) {
            throw new Error(`Falha ao recuperar arquivo histórico '${man.file_name}': ${restored.error}`);
          }
          archiveFilesDownloaded++;
          restoredEvents = restored.events;
          this.restoreCache.set(cacheKey, {
            expiresAt: Date.now() + 5 * 60_000, // TTL curto 5 min, isolado por empresa
            events: restoredEvents
          });
        }

        for (const ev of restoredEvents) {
          if (ev.organization_id !== organizationId) continue;
          if (retailLocationId && ev.retail_location_id !== retailLocationId) continue;
          // Isolamento entre colaboradores: operador vê apenas seus próprios eventos
          if (requester.role !== "platform_admin" && ev.actor_user_id !== requester.id) continue;
          if (periodStart && ev.operational_date < periodStart) continue;
          if (periodEnd && ev.operational_date > periodEnd) continue;
          if (!itemsMap.has(ev.id)) {
            itemsMap.set(ev.id, { ...ev, _source: "google_drive_archive" });
          }
        }
      }
    }

    const allItems = [...itemsMap.values()].sort((a, b) =>
      String(b.server_recorded_at || "").localeCompare(String(a.server_recorded_at || ""))
    );
    const paged = allItems.slice(offset, offset + limit);

    this._recordAudit("HYBRID_HISTORY_QUERY", requester.id, {
      organizationId,
      retailLocationId,
      periodStart,
      periodEnd,
      sourcesUsed,
      archiveFilesDownloaded,
      cacheHits,
      returnedCount: paged.length
    });

    return {
      total: allItems.length,
      limit,
      offset,
      hasMore: offset + limit < allItems.length,
      sourcesUsed,
      archiveFilesDownloaded,
      cacheHits,
      directDriveLinkExposed: false,
      items: paged
    };
  }

  getConsolidatedProfile(userId) {
    const prog = this.userProgression.get(userId);
    if (!prog) return null;
    const monthly = [...this.monthlySummaries.values()].filter((m) => m.actor_user_id === userId);
    const totalArchivedVerifications = monthly.reduce((s, m) => s + m.verifications_completed, 0);
    const totalArchivedEvents = monthly.reduce((s, m) => s + m.total_events, 0);
    return {
      ...prog,
      monthlyIndicators: monthly,
      consolidatedArchivedEvents: totalArchivedEvents,
      consolidatedArchivedVerifications: totalArchivedVerifications
    };
  }
}

// ============================================================================
// Motor de Projeção de Capacidade, Economia e Custos (Seções 13 e 14)
// ============================================================================

/**
 * Calcula projeções de crescimento do Supabase + Google Drive.
 * TODOS os números retornados são explicitamente marcados como estimativas de simulação.
 */
export function simulateCapacityProjection({
  eventsPerDay = 500,
  retentionDays = 30, // null ou 0 => sem arquivamento
  horizonsMonths = [1, 3, 6, 12, 24],
  baselineMB = BASELINE_SCENARIO.supabaseCurrentMB,
  includeLegacyAuditOptimization = false,
  bytesPerEvent = BASELINE_SCENARIO.bytesPerEventHot.optimizedEtapa22A
} = {}) {
  const effectiveBaseMB = includeLegacyAuditOptimization
    ? Number((baselineMB - 195).toFixed(2)) // Estimativa se otimização 2.2A de admin_audit_log + backup for aprovada no futuro
    : baselineMB;

  const limitMB = BASELINE_SCENARIO.supabaseLimitMB;
  const mbPerEventHot = bytesPerEvent / (1024 * 1024);
  const mbPerEventArchiveCompressed =
    (BASELINE_SCENARIO.bytesPerEventHot.jsonlRawPerEventBytes * BASELINE_SCENARIO.bytesPerEventHot.gzipCompressionRatio) /
    (1024 * 1024);

  // Crescimento mensal de tabelas consolidadas (muito pequeno: ~1 linha por usuário/dia)
  const activeUsersEstimate = Math.max(8, Math.ceil(eventsPerDay / 35));
  const consolidatedMBPerMonth = (activeUsersEstimate * 30 * BASELINE_SCENARIO.bytesPerEventHot.consolidatedDailyRowBytes) / (1024 * 1024);
  const manifestMBPerMonth = 0.015; // ~15 KB/mês de metadados de manifestos
  // Outras tabelas operacionais (missões/XP/conquistas leves): ~0.35 MB/mês a cada 500 ev/dia
  const gamificationMBPerMonth = (eventsPerDay / 500) * 0.35;

  const points = horizonsMonths.map((months) => {
    const totalDays = months * 30;
    const totalEvents = eventsPerDay * totalDays;

    // Sem arquivamento (tudo permanece no Supabase)
    const noArchiveEventsMB = totalEvents * mbPerEventHot;
    const noArchiveTotalMB = effectiveBaseMB + noArchiveEventsMB + (gamificationMBPerMonth * months);

    // Com política de retenção (janela quente no Supabase + frio compactado no Drive)
    const hotDays = retentionDays && retentionDays > 0 ? Math.min(totalDays, retentionDays) : totalDays;
    const archivedDays = Math.max(0, totalDays - hotDays);

    const hotEventsMB = eventsPerDay * hotDays * mbPerEventHot;
    const consolidatedMB = (consolidatedMBPerMonth + manifestMBPerMonth + gamificationMBPerMonth) * months;
    const hybridSupabaseTotalMB = effectiveBaseMB + hotEventsMB + consolidatedMB;
    const driveArchiveMB = eventsPerDay * archivedDays * mbPerEventArchiveCompressed;
    const savedMB = Math.max(0, noArchiveTotalMB - hybridSupabaseTotalMB);
    const savedPct = noArchiveEventsMB > 0 ? Number(((savedMB / noArchiveEventsMB) * 100).toFixed(1)) : 0;

    return {
      months,
      totalEvents,
      noArchiveSupabaseMB: Number(noArchiveTotalMB.toFixed(2)),
      hybridSupabaseMB: Number(hybridSupabaseTotalMB.toFixed(2)),
      driveArchiveMB: Number(driveArchiveMB.toFixed(2)),
      savedMB: Number(savedMB.toFixed(2)),
      savedPct,
      exceedsLimitNoArchive: noArchiveTotalMB > limitMB,
      exceedsLimitHybrid: hybridSupabaseTotalMB > limitMB
    };
  });

  // Cálculo de meses até atingir 500 MB
  const remainingMB = Math.max(0, limitMB - effectiveBaseMB);
  const monthlyGrowthNoArchiveMB = (eventsPerDay * 30 * mbPerEventHot) + gamificationMBPerMonth;
  const monthsToLimitNoArchive = monthlyGrowthNoArchiveMB > 0
    ? Number((remainingMB / monthlyGrowthNoArchiveMB).toFixed(1))
    : 999;

  const steadyStateHotMB = retentionDays && retentionDays > 0
    ? eventsPerDay * retentionDays * mbPerEventHot
    : 0;
  const steadyStateMonthlyGrowthMB = consolidatedMBPerMonth + manifestMBPerMonth + gamificationMBPerMonth;
  const monthsToLimitHybrid = retentionDays && retentionDays > 0
    ? (remainingMB <= steadyStateHotMB
        ? Number((remainingMB / Math.max(0.01, monthlyGrowthNoArchiveMB)).toFixed(1))
        : Number(((remainingMB - steadyStateHotMB) / Math.max(0.01, steadyStateMonthlyGrowthMB)).toFixed(1)))
    : monthsToLimitNoArchive;

  // Estimativa mensal de custos/quotas (Seção 13)
  const monthlyArchivedBytes = eventsPerDay * 30 * BASELINE_SCENARIO.bytesPerEventHot.jsonlRawPerEventBytes * BASELINE_SCENARIO.bytesPerEventHot.gzipCompressionRatio;
  const monthlyEgressMB = Number(((monthlyArchivedBytes * 2.2) / (1024 * 1024)).toFixed(2)); // Upload + verificação + consultas esporádicas
  const monthlyEdgeInvocations = 30 * 4 + 120; // 1 rotina diária (4 lotes/etapas) + ~120 consultas de histórico antigo/mês

  return {
    isSimulationEstimate: true,
    eventsPerDay,
    retentionDays: retentionDays || null,
    effectiveBaseMB,
    supabaseLimitMB: limitMB,
    monthsToLimitNoArchive,
    monthsToLimitHybrid,
    monthlyQuotasEstimate: {
      supabaseEgressMB: monthlyEgressMB,
      supabaseEgressPctOf5GB: Number(((monthlyEgressMB / 5120) * 100).toFixed(2)),
      edgeInvocations: monthlyEdgeInvocations,
      edgeInvocationsPctOf500k: Number(((monthlyEdgeInvocations / 500_000) * 100).toFixed(3)),
      driveApiCallsPerMonth: monthlyEdgeInvocations * 3,
      estimatedAdditionalCostBRL: 0
    },
    points
  };
}

export function buildComparisonMatrix({
  eventsPerDayList = [100, 500, 1000, 5000],
  policies = [0, 30, 60, 90],
  horizonsMonths = [1, 3, 6, 12, 24],
  includeLegacyAuditOptimization = false
} = {}) {
  const matrix = {};
  for (const evDay of eventsPerDayList) {
    matrix[evDay] = {};
    for (const policy of policies) {
      matrix[evDay][policy] = simulateCapacityProjection({
        eventsPerDay: evDay,
        retentionDays: policy,
        horizonsMonths,
        includeLegacyAuditOptimization
      });
    }
  }
  return matrix;
}
