import { describe, it, expect } from 'bun:test'
import { createSyncEngine } from '@/lib/offline/syncEngine'
import { OfflineActionRefusedError } from '@/lib/offline/actionRegistry'
import type { PendingAction } from '@/lib/offline/db'

function createInMemoryHarness(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) {
  let seq = 1
  const actions: PendingAction[] = []
  const events: Array<{ name: string; detail?: unknown }> = []
  let nowMs = 1_700_000_000_000
  let online = true

  const engine = createSyncEngine({
    fetchFn: (input, init) => fetchImpl(String(input), init),
    getActions: async () => actions.map((a) => ({ ...a })),
    addAction: async (action) => {
      const key = action.idempotencyKey ?? `key-${seq}`
      actions.push({
        id: seq++,
        type: action.type,
        endpoint: action.endpoint,
        method: action.method,
        payload: action.payload,
        status: 'PENDING',
        createdAt: nowMs++,
        idempotencyKey: key,
      })
      return key
    },
    deleteAction: async (id) => {
      const idx = actions.findIndex((a) => a.id === id)
      if (idx >= 0) actions.splice(idx, 1)
    },
    updateStatus: async (id, status) => {
      const found = actions.find((a) => a.id === id)
      if (found) found.status = status
    },
    saveConflict: async (id, conflictData) => {
      const found = actions.find((a) => a.id === id)
      if (found) found.conflictData = conflictData as PendingAction['conflictData']
    },
    updateMessageStatus: async () => {},
    isOnline: () => online,
    now: () => nowMs,
    dispatchEvent: (name, detail) => events.push({ name, detail }),
  })

  return {
    engine,
    actions,
    events,
    setOnline: (v: boolean) => { online = v },
    advanceTime: (ms: number) => { nowMs += ms },
  }
}

describe('syncEngine singleton', () => {
  it('refuse immédiatement une action à risque FORT hors-ligne', async () => {
    const { engine } = createInMemoryHarness(async () => new Response('{}', { status: 200 }))
    await expect(
      engine.enqueue({
        type: 'GRADE',
        endpoint: '/api/v2/grades/bulk-lock',
        method: 'POST',
        payload: {},
      }),
    ).rejects.toBeInstanceOf(OfflineActionRefusedError)
  })

  it('empêche toute exécution concurrente grâce au verrou singleton', async () => {
    let fetchCalls = 0
    const { engine } = createInMemoryHarness(async () => {
      fetchCalls++
      await new Promise((r) => setTimeout(r, 25))
      return new Response(JSON.stringify({ success: true }), { status: 200 })
    })

    await engine.enqueue({
      type: 'ATTENDANCE',
      endpoint: '/api/v2/attendance',
      method: 'POST',
      payload: { ok: true },
    })

    const [r1, r2] = await Promise.all([engine.runSync(), engine.runSync()])
    expect(fetchCalls).toBe(1)
    expect(r1).toBe(1)
    expect(r2).toBe(1)
  })

  it('garde en PENDING avec backoff sur erreur transitoire 503 sans passer en FAILED', async () => {
    let attempt = 0
    const { engine, actions, advanceTime } = createInMemoryHarness(async () => {
      attempt++
      if (attempt === 1) return new Response('Service Unavailable', { status: 503 })
      return new Response(JSON.stringify({ success: true }), { status: 200 })
    })

    await engine.enqueue({
      type: 'TEACHER_CHECKIN',
      endpoint: '/api/v2/staff-attendance/pointer',
      method: 'POST',
      payload: { mode: 'MANUEL' },
    })

    const first = await engine.runSync()
    expect(first).toBe(0)
    expect(actions[0]?.status).toBe('PENDING')

    // Encore dans la fenêtre de backoff (5s) -> pas de nouvel appel
    await engine.runSync()
    expect(attempt).toBe(1)

    // Après expiration du backoff -> réussit
    advanceTime(6_000)
    const second = await engine.runSync()
    expect(second).toBe(1)
    expect(actions).toHaveLength(0)
  })

  it('met en pause propre sur HTTP 401 sans perdre aucune action en attente', async () => {
    const { engine, actions, events } = createInMemoryHarness(async () => new Response('Unauthorized', { status: 401 }))

    await engine.enqueue({
      type: 'CARNET_ENTRY_CREATE',
      endpoint: '/api/v2/carnet-liaison',
      method: 'POST',
      payload: { title: 'Note parent' },
    })

    const synced = await engine.runSync()
    expect(synced).toBe(0)
    expect(actions).toHaveLength(1)
    expect(actions[0]?.status).toBe('PENDING')
    expect(engine.getSnapshot().sessionPaused).toBe(true)
    expect(events.some((e) => e.name === 'zekoulabia:sync-auth-required')).toBe(true)
  })

  it('marque CONFLICT sur 409 et permet de réessayer une action FAILED via retryAction', async () => {
    let mode: '409' | '400' | '200' = '409'
    const { engine, actions } = createInMemoryHarness(async () => {
      if (mode === '409') {
        return new Response(
          JSON.stringify({ conflicts: [{ studentId: 's1', versionServeur: { updatedAt: '2026-12-13T10:00:00Z', sequenceScore: 14 }, versionLocale: { updatedAt: null, value: 16, observation: null } }] }),
          { status: 409 },
        )
      }
      if (mode === '400') return new Response(JSON.stringify({ message: 'Bad Request' }), { status: 400 })
      return new Response(JSON.stringify({ success: true }), { status: 200 })
    })

    await engine.enqueue({ type: 'GRADE_DRAFT_SAVE', endpoint: '/api/v2/grades/draft', method: 'POST', payload: {} })
    await engine.runSync()
    expect(actions[0]?.status).toBe('CONFLICT')
    expect(actions[0]?.conflictData).toHaveLength(1)

    mode = '400'
    await engine.enqueue({ type: 'EXPENSE_CREATE', endpoint: '/api/v2/finance/expenses', method: 'POST', payload: {} })
    await engine.runSync()
    const failedAction = actions.find((a) => a.type === 'EXPENSE_CREATE')
    expect(failedAction?.status).toBe('FAILED')

    mode = '200'
    const retried = await engine.retryAction(failedAction!.id!)
    expect(retried).toBe(1)
    expect(actions.find((a) => a.type === 'EXPENSE_CREATE')).toBeUndefined()
  })
})

