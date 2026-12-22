/**
 * local-store.ts
 * Controle de Validades | Skalee
 * Local-First IndexedDB Engine & Offline Sync Queue
 */


(() => {
  const DB_NAME = "skalee-local-store";
  const DB_VERSION = 4;

  const STORES: SkaleeLocalStoreStores = {
    PRODUCTS: "products",
    META: "meta",
    SYNC_QUEUE: "sync_queue",
    PHOTO_CACHE: "photo_cache",
    FEED_CACHE: "feed_cache"
  };

  let dbPromise: Promise<IDBDatabase | null> | null = null;
  let activeCacheScope: CacheScope = { userId: null, organizationId: null };

  function normalizeScopeToken(value: string | null | undefined): string | null {
    const cleaned = typeof value === "string" ? value.trim() : "";
    return cleaned ? cleaned : null;
  }

  function generateOperationUuid(): string {
    try {
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
      }
    } catch (_) {}
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function scopedMetaKey(baseKey: string, scope: CacheScope = activeCacheScope): string {
    const uid = normalizeScopeToken(scope?.userId);
    const oid = normalizeScopeToken(scope?.organizationId) || "default_org";
    if (!uid) return baseKey;
    return `scope:${uid}:${oid}:${baseKey}`;
  }

  function scopedUiStorageKey(scope: CacheScope = activeCacheScope): string | null {
    const uid = normalizeScopeToken(scope?.userId);
    if (!uid) return null;
    const oid = normalizeScopeToken(scope?.organizationId) || "default_org";
    return `skalee.uiState.v2:${uid}:${oid}`;
  }

  function openDatabase(): Promise<IDBDatabase | null> {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      if (typeof window === "undefined" || !("indexedDB" in window)) {
        console.warn("[LOCAL_STORE] IndexedDB não suportado neste ambiente.");
        resolve(null);
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const target = event.target as IDBOpenDBRequest | null;
        const db = target?.result;
        if (!db) return;

        // Store: products (key: id)
        if (!db.objectStoreNames.contains(STORES.PRODUCTS)) {
          const productStore = db.createObjectStore(STORES.PRODUCTS, { keyPath: "id" });
          productStore.createIndex("expiry", "expiry", { unique: false });
          productStore.createIndex("store", "store", { unique: false });
          productStore.createIndex("supplierCode", "supplierCode", { unique: false });
          productStore.createIndex("updatedAt", "updatedAt", { unique: false });
        }

        // Store: meta (key: key)
        if (!db.objectStoreNames.contains(STORES.META)) {
          db.createObjectStore(STORES.META, { keyPath: "key" });
        }

        // Store: sync_queue (key: id)
        if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
          const syncStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: "id" });
          syncStore.createIndex("createdAt", "createdAt", { unique: false });
          syncStore.createIndex("status", "status", { unique: false });
          syncStore.createIndex("ownerUserId", "ownerUserId", { unique: false });
          syncStore.createIndex("organizationId", "organizationId", { unique: false });
          syncStore.createIndex("retailLocationId", "retailLocationId", { unique: false });
        } else {
          const syncStore = (event.target as IDBOpenDBRequest).transaction?.objectStore(STORES.SYNC_QUEUE);
          if (syncStore && !syncStore.indexNames.contains("ownerUserId")) {
            syncStore.createIndex("ownerUserId", "ownerUserId", { unique: false });
          }
          if (syncStore && !syncStore.indexNames.contains("organizationId")) {
            syncStore.createIndex("organizationId", "organizationId", { unique: false });
          }
          if (syncStore && !syncStore.indexNames.contains("retailLocationId")) {
            syncStore.createIndex("retailLocationId", "retailLocationId", { unique: false });
          }
          if (event.oldVersion < 2 && syncStore) {
            const cursorRequest = syncStore.openCursor();
            cursorRequest.onsuccess = () => {
              const cursor = cursorRequest.result;
              if (!cursor) return;
              const legacy = cursor.value as Partial<SyncQueueItem> & { payload?: Record<string, unknown> };
              const legacyOwner = typeof legacy.ownerUserId === "string" && legacy.ownerUserId.trim()
                ? legacy.ownerUserId.trim()
                : typeof legacy.payload?.draftUserId === "string" && legacy.payload.draftUserId.trim()
                  ? legacy.payload.draftUserId.trim()
                  : null;
              const next: SyncQueueItem = {
                ...legacy,
                id: String(legacy.id || `legacy_${Date.now()}`),
                schemaVersion: 4,
                operation: legacy.operation || "update",
                operationId: legacy.operationId || generateOperationUuid(),
                payload: legacy.payload ?? {},
                createdAt: legacy.createdAt || new Date().toISOString(),
                ownerUserId: legacyOwner,
                organizationId: typeof legacy.organizationId === "string" ? legacy.organizationId : null,
                retailLocationId: typeof legacy.retailLocationId === "string" ? legacy.retailLocationId : null,
                retailLocationName: typeof legacy.retailLocationName === "string" ? legacy.retailLocationName : null,
                operationKey: legacy.operationKey || legacy.id || `legacy_${Date.now()}`,
                baseProductUpdatedAt: legacy.baseProductUpdatedAt || null,
                baseProductId: legacy.baseProductId ?? null,
                capturedAt: legacy.capturedAt || legacy.createdAt || new Date().toISOString(),
                status: legacyOwner ? (legacy.status === "processing" ? "failed" : (legacy.status || "pending")) : "blocked",
                lastError: legacyOwner ? (legacy.lastError || null) : "Operação legada sem proprietário autenticado; revisão necessária.",
                blockedReason: legacyOwner ? (legacy.blockedReason || null) : "legacy_missing_owner",
                processingStartedAt: legacy.processingStartedAt || null,
                retries: Number.isFinite(legacy.retries) ? Number(legacy.retries) : 0
              };
              cursor.update(next);
              cursor.continue();
            };
          }
        }

        // Store: photo_cache (key: path)
        if (!db.objectStoreNames.contains(STORES.PHOTO_CACHE)) {
          const photoStore = db.createObjectStore(STORES.PHOTO_CACHE, { keyPath: "path" });
          photoStore.createIndex("expiresAt", "expiresAt", { unique: false });
        }

        // Store: feed_cache (key: key)
        if (!db.objectStoreNames.contains("feed_cache")) {
          const feedStore = db.createObjectStore("feed_cache", { keyPath: "key" });
          feedStore.createIndex("userId", "userId", { unique: false });
          feedStore.createIndex("createdAt", "createdAt", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.error("[LOCAL_STORE] Falha ao abrir IndexedDB:", request.error);
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        console.warn("[LOCAL_STORE] Banco IndexedDB bloqueado por outra aba.");
      };
    });

    return dbPromise;
  }

  async function performTx<T>(
    storeName: string,
    mode: IDBTransactionMode,
    callback: (store: IDBObjectStore, tx: IDBTransaction) => Promise<T> | T
  ): Promise<T | null> {
    const db = await openDatabase();
    if (!db) return null;

    return new Promise<T | null>((resolve) => {
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result: Promise<T> | T | null = null;

        tx.oncomplete = () => {
          if (result instanceof Promise) {
            result.then(resolve).catch(() => resolve(null));
          } else {
            resolve(result);
          }
        };
        tx.onerror = () => {
          console.warn(`[LOCAL_STORE] Erro na transação [${storeName}]:`, tx.error);
          resolve(null);
        };
        tx.onabort = () => resolve(null);

        result = callback(store, tx);
      } catch (err) {
        console.warn(`[LOCAL_STORE] Exceção em performTx [${storeName}]:`, err);
        resolve(null);
      }
    });
  }

  const localStore: SkaleeLocalStore = {
    STORES,

    async isAvailable(): Promise<boolean> {
      const db = await openDatabase();
      return Boolean(db);
    },

    // --- PRODUCTS ---
    async getAllProducts(): Promise<Product[]> {
      const rows = await performTx<Product[]>(STORES.PRODUCTS, "readonly", (store) => {
        return new Promise<Product[]>((resolve) => {
          const req = store.getAll();
          req.onsuccess = () => resolve((req.result as Product[]) || []);
          req.onerror = () => resolve([]);
        });
      });
      return rows || [];
    },

    async getProduct(id: string | number): Promise<Product | null> {
      if (!id) return null;
      return await performTx<Product | null>(STORES.PRODUCTS, "readonly", (store) => {
        return new Promise<Product | null>((resolve) => {
          const req = store.get(String(id));
          req.onsuccess = () => resolve((req.result as Product) || null);
          req.onerror = () => resolve(null);
        });
      });
    },

    async saveProducts(productsList: Product[], { replaceAll = false }: { replaceAll?: boolean } = {}): Promise<boolean> {
      if (!Array.isArray(productsList)) return false;
      const validProducts = productsList.filter((p) => p && (p.id || p.id === 0));
      if (!validProducts.length && !replaceAll) return true;

      const res = await performTx<boolean>(STORES.PRODUCTS, "readwrite", (store) => {
        if (replaceAll) {
          store.clear();
        }
        for (const item of validProducts) {
          store.put({
            ...item,
            id: String(item.id)
          });
        }
        return true;
      });
      return Boolean(res);
    },

    async saveProduct(product: Product): Promise<boolean> {
      if (!product || !product.id) return false;
      const res = await performTx<boolean>(STORES.PRODUCTS, "readwrite", (store) => {
        store.put({
          ...product,
          id: String(product.id)
        });
        return true;
      });
      return Boolean(res);
    },

    async deleteProduct(id: string | number): Promise<boolean> {
      if (!id) return false;
      const res = await performTx<boolean>(STORES.PRODUCTS, "readwrite", (store) => {
        store.delete(String(id));
        return true;
      });
      return Boolean(res);
    },

    async clearProducts(): Promise<boolean> {
      const res = await performTx<boolean>(STORES.PRODUCTS, "readwrite", (store) => {
        store.clear();
        return true;
      });
      return Boolean(res);
    },

    // --- META VALUES ---
    async getMeta<T = unknown>(key: string, fallback: T | null = null): Promise<T> {
      if (!key) return fallback as T;
      const row = await performTx<MetaItem<T> | null>(STORES.META, "readonly", (store) => {
        return new Promise<MetaItem<T> | null>((resolve) => {
          const req = store.get(key);
          req.onsuccess = () => resolve((req.result as MetaItem<T>) || null);
          req.onerror = () => resolve(null);
        });
      });
      return row ? row.value : (fallback as T);
    },

    async setMeta<T = unknown>(key: string, value: T): Promise<boolean> {
      if (!key) return false;
      const res = await performTx<boolean>(STORES.META, "readwrite", (store) => {
        store.put({ key, value, updatedAt: Date.now() });
        return true;
      });
      return Boolean(res);
    },

    async removeMeta(key: string): Promise<boolean> {
      if (!key) return false;
      const res = await performTx<boolean>(STORES.META, "readwrite", (store) => {
        store.delete(key);
        return true;
      });
      return Boolean(res);
    },

    // --- CACHE SCOPE & SESSION CLEANUP (ETAPA 2.1 — PRESERVA SYNC_QUEUE) ---
    setActiveCacheScope(scope: Partial<CacheScope> | null): CacheScope {
      activeCacheScope = {
        userId: normalizeScopeToken(scope?.userId),
        organizationId: normalizeScopeToken(scope?.organizationId)
      };
      return { ...activeCacheScope };
    },

    getActiveCacheScope(): CacheScope {
      return { ...activeCacheScope };
    },

    async clearPhotoCache(): Promise<boolean> {
      const res = await performTx<boolean>(STORES.PHOTO_CACHE, "readwrite", (store) => {
        store.clear();
        return true;
      });
      return Boolean(res);
    },

    async clearSessionCaches(options: {
      previousUserId?: string | null;
      previousUserEmail?: string | null;
      previousOrganizationId?: string | null;
      preserveSyncQueue?: boolean;
    } = {}): Promise<boolean> {
      const prevUid = normalizeScopeToken(options.previousUserId ?? activeCacheScope.userId);
      const prevEmail = normalizeScopeToken(options.previousUserEmail)?.toLowerCase() || null;

      // 1. Limpa produtos em cache e fotos assinadas da sessão encerrada (NUNCA limpa sync_queue!)
      await this.clearProducts();
      await this.clearPhotoCache();

      // 2. Limpa feed_cache do usuário anterior (ou completo se sem usuário)
      if (prevUid) await this.clearUserFeedCache(prevUid);
      if (prevEmail && prevEmail !== prevUid) await this.clearUserFeedCache(prevEmail);
      if (!prevUid && !prevEmail) await this.invalidateFeedCache();

      // 3. Remove metadados de sessão legados e escopados do usuário encerrado
      const legacySessionMetaKeys = ["ui_state", "dashboard_stats", "allowed_locations", "allowed_suppliers", "last_sync_at"];
      await performTx<boolean>(STORES.META, "readwrite", (store) => {
        for (const k of legacySessionMetaKeys) {
          store.delete(k);
        }
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const k = String(cursor.key || "");
          if (prevUid && k.startsWith(`scope:${prevUid}:`)) {
            cursor.delete();
          } else if (!prevUid && k.startsWith("scope:")) {
            cursor.delete();
          }
          cursor.continue();
        };
        return true;
      });

      // 4. Remove chaves legadas/globais de localStorage que poderiam vazar contexto entre contas
      try {
        if (typeof localStorage !== "undefined") {
          const legacyLocalKeys = [
            "skalee.uiState",
            "skalee.product.verifications.v1",
            "skalee.selected_store",
            "skalee.notification.store"
          ];
          for (const lk of legacyLocalKeys) {
            localStorage.removeItem(lk);
          }
          if (prevUid) {
            const prefixesToDrop = [
              `skalee.uiState.v2:${prevUid}:`,
              `skalee.product.verifications.v2:${prevUid}:`,
              `skalee.conquistas.selectedStore.v1:${prevUid}:`
            ];
            for (let i = localStorage.length - 1; i >= 0; i -= 1) {
              const key = localStorage.key(i);
              if (key && prefixesToDrop.some((p) => key.startsWith(p))) {
                localStorage.removeItem(key);
              }
            }
          }
        }
      } catch (_) {}

      // Nota explícita: options.preserveSyncQueue é sempre respeitado (default true).
      // Operações pendentes em sync_queue NUNCA são perdidas em logout ou troca de conta.
      activeCacheScope = { userId: null, organizationId: null };
      return true;
    },

    // --- UI STATE PERSISTENCE (SCOPED BY USER + ORG) ---
    async getUiState(): Promise<UiState | null> {
      const key = scopedMetaKey("ui_state");
      const state = await this.getMeta<UiState | null>(key, null);
      if (state) return state;

      // Fallback isolado no localStorage por usuário/empresa (nunca lê chave global se houver escopo ativo)
      try {
        const storageKey = scopedUiStorageKey();
        if (!storageKey) return null;
        const raw = localStorage.getItem(storageKey);
        return raw ? (JSON.parse(raw) as UiState) : null;
      } catch (_) {
        return null;
      }
    },

    async saveUiState(state: Partial<UiState>): Promise<void> {
      if (!state || typeof state !== "object") return;
      if (!activeCacheScope.userId) return;
      const payload: UiState = {
        ...state,
        updatedAt: Date.now()
      };
      await this.setMeta(scopedMetaKey("ui_state"), payload);
      try {
        const storageKey = scopedUiStorageKey();
        if (storageKey) {
          localStorage.setItem(storageKey, JSON.stringify(payload));
        }
      } catch (_) {}
    },

    async setUiState(state: Partial<UiState>): Promise<void> {
      return this.saveUiState(state);
    },

    // --- DASHBOARD STATS (SCOPED BY USER + ORG) ---
    async getDashboardStats<T = unknown>(): Promise<T | null> {
      if (!activeCacheScope.userId) return null;
      return await this.getMeta<T | null>(scopedMetaKey("dashboard_stats"), null);
    },

    async saveDashboardStats<T = unknown>(stats: T): Promise<boolean | undefined> {
      if (!stats || !activeCacheScope.userId) return;
      return await this.setMeta(scopedMetaKey("dashboard_stats"), stats);
    },

    // --- ALLOWED LOCATIONS & SUPPLIERS (SCOPED BY USER + ORG) ---
    async getAllowedLocations<T = unknown>(): Promise<T[]> {
      if (!activeCacheScope.userId) return [];
      return (await this.getMeta<T[]>(scopedMetaKey("allowed_locations"), [])) || [];
    },

    async saveAllowedLocations<T = unknown>(locations: T[]): Promise<boolean> {
      if (!activeCacheScope.userId) return false;
      return await this.setMeta(scopedMetaKey("allowed_locations"), locations || []);
    },

    async getAllowedSuppliers<T = unknown>(): Promise<T[]> {
      if (!activeCacheScope.userId) return [];
      return (await this.getMeta<T[]>(scopedMetaKey("allowed_suppliers"), [])) || [];
    },

    async saveAllowedSuppliers<T = unknown>(suppliers: T[]): Promise<boolean> {
      if (!activeCacheScope.userId) return false;
      return await this.setMeta(scopedMetaKey("allowed_suppliers"), suppliers || []);
    },

    // --- LAST SYNC TIMESTAMP (SCOPED BY USER + ORG) ---
    async getLastSyncAt(): Promise<number> {
      if (!activeCacheScope.userId) return 0;
      return Number(await this.getMeta<number>(scopedMetaKey("last_sync_at"), 0)) || 0;
    },

    async setLastSyncAt(ts: number = Date.now()): Promise<boolean> {
      if (!activeCacheScope.userId) return false;
      return await this.setMeta(scopedMetaKey("last_sync_at"), ts);
    },

    // --- OFFLINE SYNC QUEUE (VINCULADA A OWNER USER UUID + ORGANIZATION ID + OPERATION ID) ---
    async enqueueSyncOperation(operation: SyncOperation, payload: unknown, context: {
      ownerUserId: string | null;
      organizationId?: string | null;
      retailLocationId?: string | null;
      retailLocationName?: string | null;
      baseProductUpdatedAt?: string | null;
      baseProductId?: string | number | null;
      operationId?: string | null;
    }): Promise<SyncQueueItem> {
      const id = "sync_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
      const operationId = normalizeScopeToken(context?.operationId) || generateOperationUuid();
      const ownerUserId = normalizeScopeToken(context?.ownerUserId);
      const organizationId = normalizeScopeToken(context?.organizationId ?? activeCacheScope.organizationId);
      const now = new Date().toISOString();
      const item: SyncQueueItem = {
        id,
        schemaVersion: 4,
        operation,
        operationId,
        ownerUserId,
        organizationId,
        retailLocationId: context?.retailLocationId || null,
        retailLocationName: context?.retailLocationName || null,
        operationKey: operationId,
        baseProductUpdatedAt: context?.baseProductUpdatedAt || null,
        baseProductId: context?.baseProductId ?? null,
        payload,
        createdAt: now,
        capturedAt: now,
        retries: 0,
        status: ownerUserId ? "pending" : "blocked",
        lastError: ownerUserId ? null : "Operação criada sem proprietário autenticado; revisão necessária.",
        blockedReason: ownerUserId ? null : "missing_owner",
        processingStartedAt: null
      };

      await performTx(STORES.SYNC_QUEUE, "readwrite", (store) => {
        store.put(item);
      });

      console.debug(`[LOCAL_STORE] Operação enfileirada para sincronização (${operation}):`, id);
      this.notifyQueueChanged();
      return item;
    },

    async getPendingSyncQueue(): Promise<SyncQueueItem[]> {
      const list = await performTx<SyncQueueItem[]>(STORES.SYNC_QUEUE, "readonly", (store) => {
        return new Promise<SyncQueueItem[]>((resolve) => {
          const req = store.getAll();
          req.onsuccess = () => {
            const items = (req.result as SyncQueueItem[]) || [];
            items.sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
            resolve(items);
          };
          req.onerror = () => resolve([]);
        });
      });
      return list || [];
    },

    async getPendingSyncQueueForScope(scope: { ownerUserId: string | null; organizationId?: string | null }): Promise<SyncQueueItem[]> {
      const targetUser = normalizeScopeToken(scope?.ownerUserId);
      if (!targetUser) return [];
      const targetOrg = normalizeScopeToken(scope?.organizationId);
      const all = await this.getPendingSyncQueue();
      return all.filter((item) => {
        if (!item.ownerUserId || item.ownerUserId !== targetUser) return false;
        if (targetOrg && item.organizationId && item.organizationId !== targetOrg) return false;
        return true;
      });
    },

    async updateSyncQueueItem(id: string, updates: Partial<SyncQueueItem> = {}): Promise<void> {
      if (!id) return;
      await performTx(STORES.SYNC_QUEUE, "readwrite", (store) => {
        const req = store.get(id);
        req.onsuccess = () => {
          if (req.result) {
            store.put({ ...(req.result as SyncQueueItem), ...updates });
          }
        };
      });
    },

    async removeSyncQueueItem(id: string): Promise<boolean | null> {
      if (!id) return null;
      const res = await performTx<boolean>(STORES.SYNC_QUEUE, "readwrite", (store) => {
        store.delete(id);
        return true;
      });
      this.notifyQueueChanged();
      return res;
    },

    async countPendingSyncQueue(): Promise<number> {
      const activeStatuses = (item: SyncQueueItem) =>
        item.status === "pending" || item.status === "processing" || item.status === "blocked" || item.status === "conflict";
      if (activeCacheScope.userId) {
        return this.countPendingSyncQueueForScope({
          ownerUserId: activeCacheScope.userId,
          organizationId: activeCacheScope.organizationId
        });
      }
      const list = await this.getPendingSyncQueue();
      return list.filter(activeStatuses).length;
    },

    async countPendingSyncQueueForScope(scope: { ownerUserId: string | null; organizationId?: string | null }): Promise<number> {
      const list = await this.getPendingSyncQueueForScope(scope);
      return list.filter(
        (item: SyncQueueItem) =>
          item.status === "pending" || item.status === "processing" || item.status === "blocked" || item.status === "conflict"
      ).length;
    },

    notifyQueueChanged(): void {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("skalee:sync-queue-updated"));
      }
    },

    // --- PHOTO CACHE ---
    async getCachedPhotoUrl(path: string): Promise<string | null> {
      if (!path) return null;
      const row = await performTx<CachedPhotoItem | null>(STORES.PHOTO_CACHE, "readonly", (store) => {
        return new Promise<CachedPhotoItem | null>((resolve) => {
          const req = store.get(path);
          req.onsuccess = () => resolve((req.result as CachedPhotoItem) || null);
          req.onerror = () => resolve(null);
        });
      });

      if (!row) return null;
      if (row.expiresAt && Date.now() > row.expiresAt) {
        void this.deleteCachedPhoto(path);
        return null;
      }
      return row.url || null;
    },

    async setCachedPhotoUrl(path: string, url: string, ttlSeconds: number = 60 * 60 * 6): Promise<void> {
      if (!path || !url) return;
      const expiresAt = Date.now() + ttlSeconds * 1000;
      await performTx(STORES.PHOTO_CACHE, "readwrite", (store) => {
        store.put({
          path,
          url,
          cachedAt: Date.now(),
          expiresAt
        });
      });
    },

    async deleteCachedPhoto(path: string): Promise<boolean | null> {
      if (!path) return null;
      return await performTx<boolean>(STORES.PHOTO_CACHE, "readwrite", (store) => {
        store.delete(path);
        return true;
      });
    },

    // --- FEED CACHE (FIRST 15 PRODUCTS) ---
    async getFeedCache(key: string): Promise<FeedCacheRecord | null> {
      if (!key) return null;
      const row = await performTx<FeedCacheRecord | null>("feed_cache", "readonly", (store) => {
        return new Promise<FeedCacheRecord | null>((resolve) => {
          const req = store.get(key);
          req.onsuccess = () => resolve((req.result as FeedCacheRecord) || null);
          req.onerror = () => resolve(null);
        });
      });
      if (!row) return null;
      if (row.version !== 1 || (row.expiresAt && Date.now() > row.expiresAt)) {
        void this.removeFeedCacheEntry(key);
        return null;
      }
      if (row.products && Array.isArray(row.products)) {
        row.products = row.products.map((p) => ({
          ...p,
          photo: "",
          photoLoaded: false
        }));
      }
      return row;
    },

    async removeFeedCacheEntry(key: string): Promise<boolean | null> {
      if (!key) return null;
      return await performTx<boolean>("feed_cache", "readwrite", (store) => {
        store.delete(key);
        return true;
      });
    },

    async saveFeedCache(key: string, data: { userId: string; products: Product[]; hasMore: boolean; rawLength: number }): Promise<boolean> {
      if (!key || !data || !Array.isArray(data.products)) return false;
      const MAX_ENTRIES = 30;
      const TTL_MS = 7 * 24 * 60 * 60 * 1000;
      const now = Date.now();

      const sanitizedProducts = data.products.slice(0, 15).map((p) => {
        const item = { ...p };
        // Preserva carregamento sob demanda e photo_cache; nunca persiste assinaturas efêmeras de foto no feed_cache
        item.photo = "";
        item.photoLoaded = false;
        delete item.processedPhoto;
        return item;
      });

      const entry: FeedCacheRecord = {
        key,
        userId: String(data.userId || "").trim().toLowerCase(),
        version: 1,
        createdAt: now,
        expiresAt: now + TTL_MS,
        products: sanitizedProducts,
        hasMore: Boolean(data.hasMore),
        rawLength: Number(data.rawLength || sanitizedProducts.length)
      };

      const res = await performTx<boolean>("feed_cache", "readwrite", (store) => {
        store.put(entry);

        try {
          const index = store.index("createdAt");
          const countReq = store.count();
          countReq.onsuccess = () => {
            if (countReq.result > MAX_ENTRIES) {
              const overflow = countReq.result - MAX_ENTRIES;
              let deleted = 0;
              const cursorReq = index.openCursor();
              cursorReq.onsuccess = () => {
                const cursor = cursorReq.result;
                if (cursor && deleted < overflow) {
                  cursor.delete();
                  deleted++;
                  cursor.continue();
                }
              };
            }
          };
        } catch (_) {}
        return true;
      });
      return Boolean(res);
    },

    async invalidateFeedCache(options?: { userId?: string; store?: string }): Promise<void> {
      await performTx<boolean>("feed_cache", "readwrite", (store) => {
        if (!options || (!options.userId && !options.store)) {
          store.clear();
          return true;
        }
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const val = cursor.value as FeedCacheRecord;
          let shouldDelete = false;
          if (options.userId && val.userId === options.userId.trim().toLowerCase()) {
            shouldDelete = true;
          }
          if (options.store && val.key.includes(`:${options.store}:`)) {
            shouldDelete = true;
          }
          if (shouldDelete) {
            cursor.delete();
          }
          cursor.continue();
        };
        return true;
      });
    },

    async clearUserFeedCache(userId: string): Promise<void> {
      if (!userId) return;
      const targetUser = String(userId).trim().toLowerCase();
      await performTx<boolean>("feed_cache", "readwrite", (store) => {
        try {
          const index = store.index("userId");
          const req = index.openCursor(IDBKeyRange.only(targetUser));
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) return;
            cursor.delete();
            cursor.continue();
          };
        } catch (_) {
          const req = store.openCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) return;
            const val = cursor.value as FeedCacheRecord;
            if (val.userId === targetUser) cursor.delete();
            cursor.continue();
          };
        }
        return true;
      });
    },

    async updateProductInFeedCache(product: Product): Promise<void> {
      if (!product || !product.id) return;
      const productId = String(product.id);
      const todayDateStr = new Date().toISOString().slice(0, 10);
      const todayMs = new Date(todayDateStr + "T00:00:00").getTime();

      function daysUntilExpiry(expStr: string): number {
        if (!expStr) return 9999;
        const targetMs = new Date(expStr + "T00:00:00").getTime();
        return Math.ceil((targetMs - todayMs) / 86400000);
      }

      await performTx<boolean>("feed_cache", "readwrite", (store) => {
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const entry = cursor.value as FeedCacheRecord;
          if (Array.isArray(entry.products)) {
            const parts = (entry.key || "").split(":");
            const entryStore = parts[2] || "";
            const entrySort = parts[3] || "expiry";
            const filterPart = parts[6] || "";

            const existingIdx = entry.products.findIndex((p) => String(p.id) === productId);

            let eligible = true;
            if (entryStore && product.store && entryStore.trim().toLowerCase() !== product.store.trim().toLowerCase()) {
              eligible = false;
            }

            if (eligible && filterPart) {
              const [expiryRange, offerStatus, highQty] = filterPart.split("_");
              const days = daysUntilExpiry(product.expiry);
              if (expiryRange === "expired_today" && days > 0) eligible = false;
              if (expiryRange === "today" && days !== 0) eligible = false;
              if (expiryRange === "3" && days > 3) eligible = false;
              if (expiryRange === "7" && days > 7) eligible = false;
              if (expiryRange === "15" && days > 15) eligible = false;
              if (offerStatus === "offer" && !product.offer) eligible = false;
              if (offerStatus === "no_offer" && product.offer) eligible = false;
              if (highQty === "true" && product.qty < 100) eligible = false;
            }

            if (!eligible) {
              if (existingIdx >= 0) {
                const nextList = entry.products.filter((p) => String(p.id) !== productId);
                cursor.update({ ...entry, products: nextList, rawLength: Math.max(0, (entry.rawLength || 1) - 1) });
              }
            } else if (existingIdx >= 0) {
              const updatedList = [...entry.products];
              updatedList[existingIdx] = {
                ...updatedList[existingIdx],
                ...product,
                photo: "",
                photoLoaded: false
              };

              if (entrySort === "expiry") {
                updatedList.sort((a, b) => daysUntilExpiry(a.expiry) - daysUntilExpiry(b.expiry) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
              } else if (entrySort === "qtyDesc") {
                updatedList.sort((a, b) => (b.qty || 0) - (a.qty || 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
              } else if (entrySort === "qtyAsc") {
                updatedList.sort((a, b) => (a.qty || 0) - (b.qty || 0) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
              } else if (entrySort === "name") {
                updatedList.sort((a, b) => (a.name || "").localeCompare(b.name || "") || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
              }

              cursor.update({ ...entry, products: updatedList.slice(0, 15) });
            }
          }
          cursor.continue();
        };
        return true;
      });
    },

    async removeProductFromFeedCache(productId: string | number): Promise<void> {
      if (!productId) return;
      const idStr = String(productId);
      await performTx<boolean>("feed_cache", "readwrite", (store) => {
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const entry = cursor.value as FeedCacheRecord;
          if (Array.isArray(entry.products)) {
            const nextList = entry.products.filter((p) => String(p.id) !== idStr);
            if (nextList.length !== entry.products.length) {
              cursor.update({ ...entry, products: nextList, rawLength: Math.max(0, (entry.rawLength || 1) - 1) });
            }
          }
          cursor.continue();
        };
        return true;
      });
    }
  };

  if (typeof window !== "undefined") {
    window.skaleeLocalStore = localStore;
  }
})();
