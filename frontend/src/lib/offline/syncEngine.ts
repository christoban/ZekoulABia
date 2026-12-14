/**
 * Moteur singleton de synchronisation de l'Outbox hors-ligne.
 *
 * Garanties :
 * - Verrou unique partagé entre tous les composants (`useSyncQueue`) : jamais de syncs concurrents
 *   ni de pollings multiples.
 * - Backoff exponentiel sur erreurs transitoires (réseau, 408, 429, 5xx) : les actions restent
 *   `PENDING` au lieu de passer définitivement en `FAILED`.
 * - Pause propre sur `401` (session expirée après un long hors-ligne) : conserve intacte toute la
 *   file en attente et signale à l'UI qu'une ré-authentification est requise.
 * - Retry manuel unitaire ou global pour les actions passées en `FAILED`.
 */
import {
  addPendingAction,
  deletePendingAction,
  getPendingActions,
  setConflictData,
  updateCachedMessageStatus,
  updatePendingActionStatus,
  type PendingAction,
} from './db'
import { OPERATION_RISK_LEVEL, OfflineActionRefusedError } from './actionRegistry'
import { fetchApi } from '@/lib/fetchApi'
import { getCachedOnlineState } from '@/hooks/useOnlineStatus'

export interface SyncSnapshot {
  pendingCount: number
  failedCount: number
  conflictCount: number
  syncing: boolean
  sessionPaused: boolean
  lastSyncedAt: number | null
}

export interface SyncEngineDeps {
  fetchFn: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  getActions: () => Promise<PendingAction[]>
  addAction: typeof addPendingAction
  deleteAction: (id: number) => Promise<void>
  updateStatus: (id: number, status: PendingAction['status']) => Promise<void>
  saveConflict: (id: number, conflictData: unknown) => Promise<void>
  updateMessageStatus: (id: string, status: 'PENDING' | 'SENT' | 'FAILED') => Promise<void>
  isOnline: () => boolean
  now: () => number
  dispatchEvent?: (name: string, detail?: unknown) => void
}

type SyncListener = (snapshot: SyncSnapshot) => void

const TRANSIENT_HTTP_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504])
const BACKOFF_STEPS_MS = [5_000, 15_000, 45_000, 120_000]
const SYNC_POLL_INTERVAL_MS = 15_000

function isNetworkFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return (
    (typeof navigator !== 'undefined' && !navigator.onLine) ||
    msg.includes('Failed to fetch') ||
    msg.includes('NetworkError') ||
    msg.includes('Network') ||
    msg.includes('fetch') ||
    msg.includes('AbortError')
  )
}

function defaultDispatch(name: string, detail?: unknown): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

export function createSyncEngine(customDeps?: Partial<SyncEngineDeps>) {
  const deps: SyncEngineDeps = {
    fetchFn: fetchApi,
    getActions: getPendingActions,
    addAction: addPendingAction,
    deleteAction: deletePendingAction,
    updateStatus: updatePendingActionStatus,
    saveConflict: setConflictData,
    updateMessageStatus: updateCachedMessageStatus,
    isOnline: getCachedOnlineState,
    now: () => Date.now(),
    dispatchEvent: defaultDispatch,
    ...customDeps,
  }

  let snapshot: SyncSnapshot = {
    pendingCount: 0,
    failedCount: 0,
    conflictCount: 0,
    syncing: false,
    sessionPaused: false,
    lastSyncedAt: null,
  }

  const listeners = new Set<SyncListener>()
  const retryBackoff = new Map<number, { attempts: number; nextRetryAt: number }>()
  let inFlightPromise: Promise<number> | null = null
  let backgroundTimer: ReturnType<typeof setInterval> | null = null
  let windowBound = false

  function emit(): void {
    const current = { ...snapshot }
    listeners.forEach((fn) => fn(current))
  }

  function updateSnapshot(patch: Partial<SyncSnapshot>): void {
    snapshot = { ...snapshot, ...patch }
    emit()
  }

  async function refreshCounts(): Promise<SyncSnapshot> {
    try {
      const actions = await deps.getActions()
      const pendingCount = actions.filter((a) => a.status === 'PENDING' || a.status === 'SYNCING').length
      const failedCount = actions.filter((a) => a.status === 'FAILED').length
      const conflictCount = actions.filter((a) => a.status === 'CONFLICT').length
      updateSnapshot({ pendingCount, failedCount, conflictCount })
    } catch {
      // IndexedDB indisponible (ex. SSR ou test sans mock)
    }
    return { ...snapshot }
  }

  async function enqueue(
    action: Omit<Parameters<typeof addPendingAction>[0], 'status'>,
  ): Promise<string> {
    if (OPERATION_RISK_LEVEL[action.type] === 'FORT') {
      throw new OfflineActionRefusedError(action.type)
    }
    const key = await deps.addAction(action)
    await refreshCounts()
    deps.dispatchEvent?.('zekoulabia:sync-queue-changed')
    return key
  }

  async function runSync(forceIgnoreBackoff = false): Promise<number> {
    if (inFlightPromise) return inFlightPromise
    if (!deps.isOnline()) return 0
    if (snapshot.sessionPaused && !forceIgnoreBackoff) return 0

    inFlightPromise = (async () => {
      updateSnapshot({ syncing: true })
      let synced = 0

      try {
        const all = await deps.getActions()
        const pending = all
          .filter((a) => a.status === 'PENDING')
          .sort((a, b) => a.createdAt - b.createdAt)

        const currentNow = deps.now()

        for (const action of pending) {
          const actionId = action.id
          if (actionId === undefined) continue

          if (!forceIgnoreBackoff) {
            const state = retryBackoff.get(actionId)
            if (state && currentNow < state.nextRetryAt) {
              continue
            }
          }

          try {
            const res = await deps.fetchFn(action.endpoint, {
              method: action.method,
              headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': action.idempotencyKey,
              },
              body: JSON.stringify(action.payload),
            })

            if (res.status === 401) {
              // Session expirée côté serveur après un long hors-ligne : pause propre SANS perdre les actions
              updateSnapshot({ sessionPaused: true })
              deps.dispatchEvent?.('zekoulabia:sync-auth-required')
              break
            }

            if (res.status === 409) {
              const body = (await res.json().catch(() => null)) as { conflicts?: unknown } | null
              await deps.updateStatus(actionId, 'CONFLICT')
              if (body?.conflicts) {
                await deps.saveConflict(actionId, body.conflicts)
              }
              retryBackoff.delete(actionId)
              continue
            }

            if (TRANSIENT_HTTP_STATUSES.has(res.status)) {
              const prev = retryBackoff.get(actionId)
              const attempts = (prev?.attempts ?? 0) + 1
              const delay = BACKOFF_STEPS_MS[Math.min(attempts - 1, BACKOFF_STEPS_MS.length - 1)]
              retryBackoff.set(actionId, { attempts, nextRetryAt: deps.now() + delay })
              continue
            }

            if (!res.ok) {
              // Réponse HTTP définitive (ex. 400, 403, 404, 422) : le réseau a bien répondu,
              // ne pas passer par catch/isNetworkFailure — marquer FAILED (réessayable manuellement).
              await deps.updateStatus(actionId, 'FAILED')
              retryBackoff.delete(actionId)
              if (action.type === 'MESSAGE_SEND') {
                const clientMessageId = (action.payload as { clientMessageId?: string } | null)?.clientMessageId
                if (clientMessageId) {
                  await deps.updateMessageStatus(clientMessageId, 'FAILED')
                  deps.dispatchEvent?.('zekoulabia:message-status-updated', {
                    clientMessageId,
                    status: 'FAILED',
                  })
                }
              }
              continue
            }

            await deps.deleteAction(actionId)
            retryBackoff.delete(actionId)

            if (action.type === 'MESSAGE_SEND') {
              const payload = action.payload as {
                clientMessageId?: string
                conversationId?: string
                destinataireId?: string
              } | null
              const clientMessageId = payload?.clientMessageId
              if (clientMessageId) {
                await deps.updateMessageStatus(clientMessageId, 'SENT')
                deps.dispatchEvent?.('zekoulabia:message-status-updated', {
                  clientMessageId,
                  status: 'SENT',
                })
              }
              // Notifier la liste pour rafraîchissement et réconciliation éventuelle d'une conversation virtuelle `direct-*`
              const body = (await res.json().catch(() => null)) as { data?: { conversationId?: string } } | null
              const virtualConversationId =
                payload?.conversationId?.startsWith('direct-')
                  ? payload.conversationId
                  : payload?.destinataireId
                    ? `direct-${payload.destinataireId}`
                    : undefined
              if (body?.data?.conversationId || virtualConversationId) {
                deps.dispatchEvent?.('zekoulabia:conversations-synced', {
                  virtualConversationId,
                  realConversationId: body?.data?.conversationId,
                })
              }
            }

            if (action.type === 'CHAPITRE_AVANCEMENT_TOGGLE' || action.type === 'PROGRAMME_MODULE_TOGGLE') {
              deps.dispatchEvent?.('zekoulabia:pedagogie-synced')
            }

            synced++
          } catch (err: unknown) {
            if (isNetworkFailure(err)) {
              const prev = retryBackoff.get(actionId)
              const attempts = (prev?.attempts ?? 0) + 1
              const delay = BACKOFF_STEPS_MS[Math.min(attempts - 1, BACKOFF_STEPS_MS.length - 1)]
              retryBackoff.set(actionId, { attempts, nextRetryAt: deps.now() + delay })
              continue
            }

            await deps.updateStatus(actionId, 'FAILED')
            retryBackoff.delete(actionId)

            if (action.type === 'MESSAGE_SEND') {
              const clientMessageId = (action.payload as { clientMessageId?: string } | null)?.clientMessageId
              if (clientMessageId) {
                await deps.updateMessageStatus(clientMessageId, 'FAILED')
                deps.dispatchEvent?.('zekoulabia:message-status-updated', {
                  clientMessageId,
                  status: 'FAILED',
                })
              }
            }
          }
        }

        if (synced > 0) {
          updateSnapshot({ sessionPaused: false, lastSyncedAt: deps.now() })
        }
      } finally {
        await refreshCounts()
        updateSnapshot({ syncing: false })
        deps.dispatchEvent?.('zekoulabia:sync-queue-changed')
        inFlightPromise = null
      }

      return synced
    })()

    return inFlightPromise
  }

  async function retryAction(id: number): Promise<number> {
    retryBackoff.delete(id)
    await deps.updateStatus(id, 'PENDING')
    updateSnapshot({ sessionPaused: false })
    await refreshCounts()
    return runSync(true)
  }

  async function retryAllFailed(): Promise<number> {
    const actions = await deps.getActions()
    const failed = actions.filter((a) => a.status === 'FAILED' && a.id !== undefined)
    for (const action of failed) {
      retryBackoff.delete(action.id!)
      await deps.updateStatus(action.id!, 'PENDING')
    }
    updateSnapshot({ sessionPaused: false })
    await refreshCounts()
    return runSync(true)
  }

  async function removeAction(id: number): Promise<void> {
    retryBackoff.delete(id)
    await deps.deleteAction(id)
    await refreshCounts()
    deps.dispatchEvent?.('zekoulabia:sync-queue-changed')
  }

  function resumeAfterReauth(): void {
    updateSnapshot({ sessionPaused: false })
    retryBackoff.clear()
    void runSync(true)
  }

  const handleTrigger = () => {
    if (deps.isOnline()) {
      void runSync(false)
    }
  }

  const handleSessionExpired = () => {
    if (snapshot.pendingCount > 0) {
      updateSnapshot({ sessionPaused: true })
    }
  }

  function startBackgroundLoop(): void {
    if (typeof window === 'undefined' || windowBound) return
    windowBound = true
    window.addEventListener('online', handleTrigger)
    window.addEventListener('focus', handleTrigger)
    window.addEventListener('zekoulabia:session-expired', handleSessionExpired)
    window.addEventListener('zekoulabia:session-restored', resumeAfterReauth)
    backgroundTimer = setInterval(() => {
      if (deps.isOnline() && snapshot.pendingCount > 0) {
        void runSync(false)
      }
    }, SYNC_POLL_INTERVAL_MS)
  }

  function stopBackgroundLoopIfIdle(): void {
    if (typeof window === 'undefined' || !windowBound || listeners.size > 0) return
    windowBound = false
    window.removeEventListener('online', handleTrigger)
    window.removeEventListener('focus', handleTrigger)
    window.removeEventListener('zekoulabia:session-expired', handleSessionExpired)
    window.removeEventListener('zekoulabia:session-restored', resumeAfterReauth)
    if (backgroundTimer !== null) {
      clearInterval(backgroundTimer)
      backgroundTimer = null
    }
  }

  function subscribe(listener: SyncListener): () => void {
    listeners.add(listener)
    listener({ ...snapshot })
    startBackgroundLoop()
    void refreshCounts()
    return () => {
      listeners.delete(listener)
      stopBackgroundLoopIfIdle()
    }
  }

  function getSnapshot(): SyncSnapshot {
    return { ...snapshot }
  }

  return {
    enqueue,
    runSync,
    retryAction,
    retryAllFailed,
    removeAction,
    resumeAfterReauth,
    refreshCounts,
    subscribe,
    getSnapshot,
  }
}

export const syncEngine = createSyncEngine()

