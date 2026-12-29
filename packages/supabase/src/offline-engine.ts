// =============================================================
// Méra OS — Universal Offline-First Engine (IndexedDB Cache + FIFO Sync Queue)
// Wraps Supabase POS `global.fetch` so reads work from IndexedDB offline
// and writes (POS checkout, attendance, expenses, members, photos) queue
// locally and auto-sync in strict FIFO order when internet reconnects.
// =============================================================

const DB_NAME = 'mera_os_offline_v1'
const DB_VERSION = 1
const STORE_READ_CACHE = 'read_cache'
const STORE_MUTATION_QUEUE = 'mutation_queue'
const MAX_CACHE_ENTRIES = 400
const NETWORK_TIMEOUT_MS = 12_000

interface CachedReadEntry {
  key: string
  url: string
  status: number
  headers: Record<string, string>
  body: string
  updatedAt: number
}

interface SerializedFormPart {
  key: string
  value: string | Blob
  filename?: string
}

export interface QueuedMutation {
  id: string
  url: string
  method: string
  headers: Record<string, string>
  bodyType: 'none' | 'text' | 'blob' | 'formdata'
  bodyText?: string
  bodyBlob?: Blob
  bodyForm?: SerializedFormPart[]
  table: string
  createdAt: number
  retries: number
  lastError?: string | null
}

export interface OfflineStatusSnapshot {
  isOnline: boolean
  pendingCount: number
  syncing: boolean
  lastSyncedAt: number | null
  lastSyncedCount: number
  lastError: string | null
}

type StatusListener = (snapshot: OfflineStatusSnapshot) => void

let dbPromise: Promise<IDBDatabase> | null = null
let syncingNow = false
let lastSyncedAt: number | null = null
let lastSyncedCount = 0
let lastSyncError: string | null = null
let cachedPendingCount = 0
let listenersAttached = false
const statusListeners = new Set<StatusListener>()

function isBrowserWithIdb(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_READ_CACHE)) {
        const cacheStore = db.createObjectStore(STORE_READ_CACHE, { keyPath: 'key' })
        cacheStore.createIndex('updatedAt', 'updatedAt', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORE_MUTATION_QUEUE)) {
        const qStore = db.createObjectStore(STORE_MUTATION_QUEUE, { keyPath: 'id' })
        qStore.createIndex('createdAt', 'createdAt', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      dbPromise = null
      reject(req.error)
    }
  })
  return dbPromise
}

function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly')
        const req = tx.objectStore(storeName).get(key)
        req.onsuccess = () => resolve(req.result as T | undefined)
        req.onerror = () => reject(req.error)
      })
  )
}

function idbPut<T>(storeName: string, value: T): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite')
        tx.objectStore(storeName).put(value)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
  )
}

function idbDelete(storeName: string, key: string): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite')
        tx.objectStore(storeName).delete(key)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
  )
}

function idbGetAll<T>(storeName: string): Promise<T[]> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly')
        const req = tx.objectStore(storeName).getAll()
        req.onsuccess = () => resolve((req.result || []) as T[])
        req.onerror = () => reject(req.error)
      })
  )
}

function idbCount(storeName: string): Promise<number> {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly')
        const req = tx.objectStore(storeName).count()
        req.onsuccess = () => resolve(req.result || 0)
        req.onerror = () => reject(req.error)
      })
  )
}

async function pruneReadCacheIfNeeded(): Promise<void> {
  try {
    const count = await idbCount(STORE_READ_CACHE)
    if (count <= MAX_CACHE_ENTRIES) return
    const all = await idbGetAll<CachedReadEntry>(STORE_READ_CACHE)
    all.sort((a, b) => a.updatedAt - b.updatedAt)
    const toRemove = all.slice(0, Math.max(0, all.length - MAX_CACHE_ENTRIES + 40))
    for (const item of toRemove) {
      await idbDelete(STORE_READ_CACHE, item.key)
    }
  } catch {
    // ignore cache prune errors
  }
}

function emitStatus(): void {
  const snap = getOfflineStatus()
  statusListeners.forEach((fn) => {
    try {
      fn(snap)
    } catch {
      // ignore listener errors
    }
  })
}

async function refreshPendingCount(): Promise<number> {
  if (!isBrowserWithIdb()) return 0
  try {
    cachedPendingCount = await idbCount(STORE_MUTATION_QUEUE)
  } catch {
    // ignore
  }
  emitStatus()
  return cachedPendingCount
}

export function getOfflineStatus(): OfflineStatusSnapshot {
  return {
    isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
    pendingCount: cachedPendingCount,
    syncing: syncingNow,
    lastSyncedAt,
    lastSyncedCount,
    lastError: lastSyncError,
  }
}

export function subscribeOfflineStatus(listener: StatusListener): () => void {
  statusListeners.add(listener)
  void refreshPendingCount()
  listener(getOfflineStatus())
  return () => {
    statusListeners.delete(listener)
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function normalizeHeaders(headersInit?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {}
  if (!headersInit) return out
  if (headersInit instanceof Headers) {
    headersInit.forEach((val, key) => {
      out[key.toLowerCase()] = val
    })
  } else if (Array.isArray(headersInit)) {
    for (const [key, val] of headersInit) {
      out[key.toLowerCase()] = val
    }
  } else {
    for (const [key, val] of Object.entries(headersInit)) {
      if (val !== undefined) out[key.toLowerCase()] = String(val)
    }
  }
  return out
}

function extractTableName(url: string): string {
  try {
    const u = new URL(url)
    const restMatch = u.pathname.match(/\/rest\/v1\/([^/?]+)/)
    if (restMatch) return restMatch[1]
    const storageMatch = u.pathname.match(/\/storage\/v1\/object\/([^/?]+)/)
    if (storageMatch) return `storage:${storageMatch[1]}`
  } catch {
    // ignore
  }
  return 'data'
}

function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  if (err instanceof TypeError) return true
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase()
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('aborted') ||
    msg.includes('timeout')
  )
}

async function fetchWithTimeout(
  nativeFetch: typeof fetch,
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController()
  const externalSignal = init?.signal
  const onExternalAbort = () => controller.abort()
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort()
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer = window.setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS)
  try {
    return await nativeFetch(input, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort)
  }
}

/**
 * Replays all queued offline mutations in strict FIFO order.
 */
export async function syncOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  if (!isBrowserWithIdb()) return { synced: 0, remaining: 0 }
  if (syncingNow) return { synced: 0, remaining: cachedPendingCount }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, remaining: cachedPendingCount }
  }

  syncingNow = true
  lastSyncError = null
  emitStatus()

  const nativeFetch = window.fetch.bind(window)
  let synced = 0

  try {
    const items = await idbGetAll<QueuedMutation>(STORE_MUTATION_QUEUE)
    items.sort((a, b) => a.createdAt - b.createdAt)

    for (const item of items) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) break

      let body: BodyInit | undefined
      const headers: Record<string, string> = { ...item.headers }

      if (item.bodyType === 'text' && item.bodyText !== undefined) {
        body = item.bodyText
      } else if (item.bodyType === 'blob' && item.bodyBlob) {
        body = item.bodyBlob
      } else if (item.bodyType === 'formdata' && item.bodyForm) {
        const fd = new FormData()
        for (const part of item.bodyForm) {
          if (part.value instanceof Blob) {
            fd.append(part.key, part.value, part.filename || 'file')
          } else {
            fd.append(part.key, part.value)
          }
        }
        // Let browser set multipart boundary automatically
        delete headers['content-type']
        body = fd
      }

      try {
        const res = await fetchWithTimeout(nativeFetch, item.url, {
          method: item.method,
          headers,
          body,
        })

        if (res.ok || res.status === 409) {
          // 2xx success or 409 already exists -> remove from queue
          await idbDelete(STORE_MUTATION_QUEUE, item.id)
          synced += 1
        } else if (res.status >= 500 || res.status === 408 || res.status === 429) {
          // Temporary server issue -> stop and retry later
          lastSyncError = `Server HTTP ${res.status} (${item.table})`
          break
        } else {
          // 4xx validation/RLS error -> increment retries, drop after 3 attempts so queue never deadlocks
          const errText = await res.text().catch(() => `HTTP ${res.status}`)
          if (item.retries + 1 >= 3) {
            console.warn('[OfflineSync] Dropping permanently rejected mutation:', item.table, errText)
            await idbDelete(STORE_MUTATION_QUEUE, item.id)
          } else {
            await idbPut<QueuedMutation>(STORE_MUTATION_QUEUE, {
              ...item,
              retries: item.retries + 1,
              lastError: errText.slice(0, 200),
            })
          }
          lastSyncError = `Gagal sinkron ${item.table} (HTTP ${res.status})`
        }
      } catch (err) {
        if (isNetworkError(err)) {
          // Internet dropped mid-sync -> stop and wait for reconnect
          break
        }
        lastSyncError = err instanceof Error ? err.message : 'Sync error'
        break
      }
    }

    if (synced > 0) {
      lastSyncedAt = Date.now()
      lastSyncedCount = synced
      try {
        window.dispatchEvent(new CustomEvent('mera-offline-synced', { detail: { syncedCount: synced } }))
      } catch {
        // ignore
      }
    }
  } finally {
    syncingNow = false
    const remaining = await refreshPendingCount()
    return { synced, remaining }
  }
}

function attachGlobalListeners(): void {
  if (listenersAttached || !isBrowserWithIdb()) return
  listenersAttached = true

  window.addEventListener('online', () => {
    emitStatus()
    void syncOfflineQueue()
  })
  window.addEventListener('offline', () => {
    emitStatus()
  })

  // Periodic retry every 25s if online with pending items
  window.setInterval(() => {
    if (navigator.onLine && cachedPendingCount > 0 && !syncingNow) {
      void syncOfflineQueue()
    }
  }, 25_000)

  // Initial pending count check + auto-sync if online
  void refreshPendingCount().then((count) => {
    if (count > 0 && navigator.onLine) {
      void syncOfflineQueue()
    }
  })
}

async function enqueueMutationAndRespond(
  url: string,
  method: string,
  headers: Record<string, string>,
  rawBody: BodyInit | null | undefined
): Promise<Response> {
  const table = extractTableName(url)
  const isStorage = url.includes('/storage/v1/object/')
  const wantsSingle = (headers['accept'] || '').includes('vnd.pgrst.object+json')

  let bodyType: QueuedMutation['bodyType'] = 'none'
  let bodyText: string | undefined
  let bodyBlob: Blob | undefined
  let bodyForm: SerializedFormPart[] | undefined
  let optimisticPayload: any = null

  if (typeof rawBody === 'string') {
    bodyType = 'text'
    bodyText = rawBody
    try {
      const parsed = JSON.parse(rawBody)
      // Inject stable client UUID on POST inserts so child foreign keys (e.g. cafe_order_items) stay valid on replay
      if (method === 'POST' && !isStorage) {
        const nowIso = new Date().toISOString()
        const enrichRow = (row: any) => {
          if (!row || typeof row !== 'object' || Array.isArray(row)) return row
          return {
            ...(row.id === undefined ? { id: generateUuid() } : {}),
            ...(row.created_at === undefined ? { created_at: nowIso } : {}),
            ...row,
          }
        }
        const enriched = Array.isArray(parsed) ? parsed.map(enrichRow) : enrichRow(parsed)
        bodyText = JSON.stringify(enriched)
        optimisticPayload = enriched
      } else {
        optimisticPayload = parsed
      }
    } catch {
      // non-JSON text body
    }
  } else if (rawBody instanceof Blob) {
    bodyType = 'blob'
    bodyBlob = rawBody
  } else if (rawBody instanceof ArrayBuffer) {
    bodyType = 'blob'
    bodyBlob = new Blob([rawBody], { type: headers['content-type'] || 'application/octet-stream' })
  } else if (ArrayBuffer.isView(rawBody)) {
    bodyType = 'blob'
    bodyBlob = new Blob([rawBody as unknown as BlobPart], {
      type: headers['content-type'] || 'application/octet-stream',
    })
  } else if (typeof FormData !== 'undefined' && rawBody instanceof FormData) {
    bodyType = 'formdata'
    bodyForm = []
    rawBody.forEach((value, key) => {
      if (value instanceof Blob) {
        bodyForm!.push({
          key,
          value,
          filename: value instanceof File ? value.name : 'file',
        })
      } else {
        bodyForm!.push({ key, value: String(value) })
      }
    })
  }

  const entry: QueuedMutation = {
    id: `${Date.now()}-${generateUuid().slice(0, 8)}`,
    url,
    method,
    headers,
    bodyType,
    bodyText,
    bodyBlob,
    bodyForm,
    table,
    createdAt: Date.now(),
    retries: 0,
    lastError: null,
  }

  await idbPut(STORE_MUTATION_QUEUE, entry)
  await refreshPendingCount()

  if (isStorage) {
    const match = url.match(/\/storage\/v1\/object\/(.+?)(?:\?|$)/)
    const objectKey = match ? decodeURIComponent(match[1]) : 'offline-upload'
    return new Response(JSON.stringify({ Key: objectKey, Id: entry.id, offlineQueued: true }), {
      status: 200,
      headers: { 'content-type': 'application/json', 'x-mera-offline': 'queued' },
    })
  }

  // Return optimistic PostgREST-compatible JSON response
  let responseData: any = []
  if (optimisticPayload !== null) {
    if (wantsSingle) {
      responseData = Array.isArray(optimisticPayload) ? optimisticPayload[0] ?? {} : optimisticPayload
    } else {
      responseData = Array.isArray(optimisticPayload) ? optimisticPayload : [optimisticPayload]
    }
  } else if (wantsSingle) {
    responseData = {}
  }

  return new Response(JSON.stringify(responseData), {
    status: method === 'POST' ? 201 : 200,
    headers: { 'content-type': 'application/json', 'x-mera-offline': 'queued' },
  })
}

async function serveCachedRead(cacheKey: string, headers: Record<string, string>): Promise<Response> {
  try {
    const cached = await idbGet<CachedReadEntry>(STORE_READ_CACHE, cacheKey)
    if (cached) {
      return new Response(cached.body, {
        status: cached.status,
        headers: { ...cached.headers, 'x-mera-offline': 'cache-hit' },
      })
    }
  } catch {
    // ignore IDB read failure
  }

  const wantsSingle = (headers['accept'] || '').includes('vnd.pgrst.object+json')
  return new Response(wantsSingle ? 'null' : '[]', {
    status: 200,
    headers: { 'content-type': 'application/json', 'x-mera-offline': 'cache-miss' },
  })
}

/**
 * Creates a fetch implementation for Supabase POS Client that provides:
 * - Network-first with IndexedDB cache fallback for GET/HEAD reads
 * - Automatic FIFO IndexedDB write queue + optimistic responses when offline
 * - Automatic background replay when internet reconnects
 */
export function createOfflineFirstFetch(): typeof fetch {
  if (!isBrowserWithIdb()) {
    return fetch
  }

  attachGlobalListeners()
  const nativeFetch = window.fetch.bind(window)

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const headers = normalizeHeaders(init?.headers || (input instanceof Request ? input.headers : undefined))

    const isRest = url.includes('/rest/v1/')
    const isStorageObject = url.includes('/storage/v1/object/')

    // Pass through Auth, Realtime, Edge Functions, or non-Supabase requests untouched
    if (!isRest && !isStorageObject) {
      return nativeFetch(input, init)
    }

    // ── READS (GET / HEAD) ──
    if (method === 'GET' || method === 'HEAD') {
      if (!isRest) {
        return nativeFetch(input, init)
      }
      const cacheKey = `${method}:${url}:${headers['accept'] || ''}:${headers['prefer'] || ''}`

      if (!navigator.onLine) {
        return serveCachedRead(cacheKey, headers)
      }

      try {
        const res = await fetchWithTimeout(nativeFetch, input, init)
        if (res.ok && method === 'GET') {
          const cloned = res.clone()
          void cloned
            .text()
            .then((bodyText) => {
              const savedHeaders: Record<string, string> = {
                'content-type': res.headers.get('content-type') || 'application/json',
              }
              const cr = res.headers.get('content-range')
              if (cr) savedHeaders['content-range'] = cr
              return idbPut<CachedReadEntry>(STORE_READ_CACHE, {
                key: cacheKey,
                url,
                status: res.status,
                headers: savedHeaders,
                body: bodyText,
                updatedAt: Date.now(),
              })
            })
            .then(() => pruneReadCacheIfNeeded())
            .catch(() => {})
        }
        return res
      } catch (err) {
        if (isNetworkError(err)) {
          return serveCachedRead(cacheKey, headers)
        }
        throw err
      }
    }

    // ── WRITES (POST / PATCH / PUT / DELETE) ──
    const body = init?.body

    if (!navigator.onLine) {
      return enqueueMutationAndRespond(url, method, headers, body)
    }

    try {
      const res = await fetchWithTimeout(nativeFetch, input, init)
      // If we just succeeded online and there are queued items, trigger background sync
      if (res.ok && cachedPendingCount > 0 && !syncingNow) {
        void syncOfflineQueue()
      }
      return res
    } catch (err) {
      if (isNetworkError(err)) {
        return enqueueMutationAndRespond(url, method, headers, body)
      }
      throw err
    }
  }
}
