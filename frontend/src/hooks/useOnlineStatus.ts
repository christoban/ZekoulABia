'use client'

import { useState, useEffect } from 'react'

type OnlineListener = (online: boolean) => void

let cachedOnlineState = typeof navigator !== 'undefined' ? navigator.onLine : true
let lastProbeTime = 0
let activeProbe: Promise<boolean> | null = null
let pollInterval: ReturnType<typeof setInterval> | null = null
const listeners = new Set<OnlineListener>()
const PROBE_THROTTLE_MS = 15_000

function notifyListeners(next: boolean): void {
  if (cachedOnlineState === next) return
  cachedOnlineState = next
  listeners.forEach((fn) => fn(next))
}

export async function probeInternetAccess(force = false): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    notifyListeners(false)
    return false
  }

  const now = Date.now()
  if (!force && now - lastProbeTime < PROBE_THROTTLE_MS) {
    return cachedOnlineState
  }

  if (activeProbe) return activeProbe

  lastProbeTime = now
  const controller = new AbortController()
  // Timeout adapté aux latences 2G/3G (6s pour éviter les faux négatifs sur réseaux lents)
  const timer = setTimeout(() => controller.abort(), 6000)

  activeProbe = (async () => {
    try {
      // Paramètre anti-cache en plus de la règle SW NetworkOnly sur /api/v2/health
      const res = await fetch(`/api/v2/health?_t=${Date.now()}`, {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
      })
      notifyListeners(res.ok)
      return res.ok
    } catch {
      notifyListeners(false)
      return false
    } finally {
      clearTimeout(timer)
      activeProbe = null
    }
  })()

  return activeProbe
}

export function getCachedOnlineState(): boolean {
  return cachedOnlineState
}

function handleNetworkChange(): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    notifyListeners(false)
    return
  }
  void probeInternetAccess(true)
}

function ensureGlobalWatchers(): void {
  if (typeof window === 'undefined' || pollInterval !== null) return
  window.addEventListener('online', handleNetworkChange)
  window.addEventListener('offline', handleNetworkChange)
  window.addEventListener('focus', handleNetworkChange)
  pollInterval = setInterval(() => {
    void probeInternetAccess(false)
  }, PROBE_THROTTLE_MS)
  void probeInternetAccess(false)
}

function teardownGlobalWatchersIfIdle(): void {
  if (typeof window === 'undefined' || listeners.size > 0 || pollInterval === null) return
  window.removeEventListener('online', handleNetworkChange)
  window.removeEventListener('offline', handleNetworkChange)
  window.removeEventListener('focus', handleNetworkChange)
  clearInterval(pollInterval)
  pollInterval = null
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(cachedOnlineState)

  useEffect(() => {
    const onChange: OnlineListener = (online) => setIsOnline(online)
    listeners.add(onChange)
    setIsOnline(cachedOnlineState)
    ensureGlobalWatchers()

    return () => {
      listeners.delete(onChange)
      teardownGlobalWatchersIfIdle()
    }
  }, [])

  return isOnline
}
