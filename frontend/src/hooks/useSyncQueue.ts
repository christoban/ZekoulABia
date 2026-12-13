'use client'

import { useState, useEffect, useCallback } from 'react'
import { useOnlineStatus } from './useOnlineStatus'
import { syncEngine, type SyncSnapshot } from '@/lib/offline/syncEngine'
import type { addPendingAction } from '@/lib/offline/db'

export function useSyncQueue() {
  const isOnline = useOnlineStatus()
  const [snapshot, setSnapshot] = useState<SyncSnapshot>(() => syncEngine.getSnapshot())

  useEffect(() => {
    return syncEngine.subscribe(setSnapshot)
  }, [])

  useEffect(() => {
    if (isOnline && snapshot.pendingCount > 0 && !snapshot.sessionPaused) {
      void syncEngine.runSync(false)
    }
  }, [isOnline, snapshot.pendingCount, snapshot.sessionPaused])

  const addToQueue = useCallback(
    async (action: Omit<Parameters<typeof addPendingAction>[0], 'status'>): Promise<string> => {
      return syncEngine.enqueue(action)
    },
    [],
  )

  const syncQueue = useCallback(async (): Promise<number> => {
    if (!isOnline) return 0
    return syncEngine.runSync(true)
  }, [isOnline])

  const retryAction = useCallback(async (id: number): Promise<number> => {
    if (!isOnline) return 0
    return syncEngine.retryAction(id)
  }, [isOnline])

  const retryAllFailed = useCallback(async (): Promise<number> => {
    if (!isOnline) return 0
    return syncEngine.retryAllFailed()
  }, [isOnline])

  const removeAction = useCallback(async (id: number): Promise<void> => {
    await syncEngine.removeAction(id)
  }, [])

  return {
    pendingCount: snapshot.pendingCount,
    failedCount: snapshot.failedCount,
    conflictCount: snapshot.conflictCount,
    syncing: snapshot.syncing,
    sessionPaused: snapshot.sessionPaused,
    lastSyncedAt: snapshot.lastSyncedAt,
    isOnline,
    addToQueue,
    syncQueue,
    retryAction,
    retryAllFailed,
    removeAction,
  }
}
