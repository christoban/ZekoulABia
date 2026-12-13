'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { fetchApi } from '@/lib/fetchApi'
import { useT } from '@/lib/i18n'
import {
  clearOfflineVault,
  getOfflineVaultMeta,
  setOfflineVaultLocked,
  verifyOfflineUnlock,
} from '@/lib/offline/offlineVault'
import { purgeServiceWorkerDataCaches } from '@/lib/userAuth'
import { db } from '@/lib/offline/db'
import { purgerCle } from '@/lib/offline/crypto'
import { ROLE_CONFIG, type InactiveUserInfo } from './loginConfig'

export function useSessionCheck(onResetToCredentials: () => void) {
  const t = useT('common')
  const router = useRouter()

  const [checkingSession, setCheckingSession] = useState(true)
  const [modeTestBandeau, setModeTestBandeau] = useState<string | null>(null)

  const [inactiveUser, setInactiveUser] = useState<InactiveUserInfo | null>(null)
  const [unlockPassword, setUnlockPassword] = useState('')
  const [unlockLoading, setUnlockLoading] = useState(false)
  const [unlockAlert, setUnlockAlert] = useState<string | null>(null)
  const [showUnlockPwd, setShowUnlockPwd] = useState(false)

  // Vérification de session active préalable (reprise PWA, verrouillage manuel, inactivité > 7j, ou ?reauth=1)
  useEffect(() => {
    let isMounted = true

    const verifyActiveSession = async () => {
      try {
        const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
        // Si ré-authentification explicite demandée après expiration serveur, afficher le formulaire login
        // tout en laissant la file offline intacte dans IndexedDB.
        if (params?.get('reauth') === '1') {
          if (isMounted) setCheckingSession(false)
          return
        }

        const raw = localStorage.getItem('zekoulabia_user')
        if (!raw) {
          if (isMounted) setCheckingSession(false)
          return
        }

        const parsed = JSON.parse(raw)
        const role = parsed?.role
        const dest = role ? ROLE_CONFIG[role]?.dest : null

        if (!dest) {
          if (isMounted) setCheckingSession(false)
          return
        }

        const INACTIVITY_MS = 7 * 24 * 60 * 60 * 1000
        const lastActiveAt = parsed?.lastActiveAt
        const isInactive = Boolean(lastActiveAt && Date.now() - Number(lastActiveAt) > INACTIVITY_MS)
        const vaultMeta = getOfflineVaultMeta()
        const isLocked = Boolean(parsed?.locked || vaultMeta?.locked || params?.get('locked') === '1')

        if (isInactive || isLocked) {
          setInactiveUser({
            userId: parsed.userId,
            nomComplet: parsed.nomComplet || parsed.firstName || 'Utilisateur',
            role,
            dest,
          })
          if (isMounted) setCheckingSession(false)
          return
        }

        // Hors-ligne et non verrouillé : reprendre immédiatement le tableau de bord local
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          router.replace(dest)
          return
        }

        try {
          const res = await fetchApi('/api/v2/users/me')
          if (res.ok) {
            router.replace(dest)
            return
          }

          if (res.status === 401 || res.status === 403) {
            const pendingCount = await db.pendingActions.where('status').equals('PENDING').count().catch(() => 0)
            if (pendingCount === 0) {
              try {
                localStorage.removeItem('zekoulabia_user')
              } catch {
                /* ignore */
              }
            }
          }
        } catch {
          // Serveur injoignable mais session locale active et non verrouillée -> mode hors-ligne
          router.replace(dest)
          return
        }
      } catch {
        // En cas d'erreur de parsing, afficher le formulaire normalement
      } finally {
        if (isMounted) setCheckingSession(false)
      }
    }

    verifyActiveSession()

    return () => {
      isMounted = false
    }
  }, [router])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch('/api/v2/platform-settings/public')
        const data = await res.json()
        if (!res.ok) return
        if (!cancelled) setModeTestBandeau(data.outboundMessagingEnabled ? null : t('login.mode_test_bandeau_msg'))
      } catch {
        // erreur reseau : pas de bandeau
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [t])

  const completeUnlock = (dest: string) => {
    setOfflineVaultLocked(false)
    try {
      const raw = localStorage.getItem('zekoulabia_user')
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>
        localStorage.setItem(
          'zekoulabia_user',
          JSON.stringify({ ...parsed, locked: false, lastActiveAt: Date.now() }),
        )
      }
    } catch {
      // ignore
    }
    router.replace(dest)
  }

  const handleUnlockSession = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!unlockPassword) {
      setUnlockAlert(t('fields.password'))
      return
    }
    if (!inactiveUser) return

    setUnlockLoading(true)
    setUnlockAlert(null)

    const tryOfflineUnlock = async (): Promise<boolean> => {
      const result = await verifyOfflineUnlock(unlockPassword)
      if (result.ok) {
        completeUnlock(inactiveUser.dest)
        return true
      }
      setUnlockAlert(
        result.reason === 'INVALID_CREDENTIALS'
          ? t('login.inactive_wrong_password')
          : t('messages.networkError'),
      )
      return false
    }

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await tryOfflineUnlock()
        return
      }

      const res = await fetchApi('/api/v2/users/auth/unlock-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: unlockPassword }),
      })
      const data = await res.json()
      if (data.success) {
        completeUnlock(inactiveUser.dest)
        return
      }
      setUnlockAlert(data.message || t('login.inactive_wrong_password'))
    } catch {
      // Réseau tombé ou serveur injoignable : bascule transparente sur la vérification cryptographique locale
      await tryOfflineUnlock()
    } finally {
      setUnlockLoading(false)
    }
  }

  const cancelUnlockSession = async () => {
    try {
      await db.cachedData.clear()
      await db.messages.clear()
      await db.userSession.clear()
      localStorage.removeItem('zekoulabia_user')
      clearOfflineVault()
      purgerCle()
      await purgeServiceWorkerDataCaches()
    } catch {
      /* ignore */
    }
    setInactiveUser(null)
    setUnlockPassword('')
    setUnlockAlert(null)
    onResetToCredentials()
  }

  return {
    checkingSession,
    modeTestBandeau,
    inactiveUser,
    unlockPassword,
    setUnlockPassword,
    unlockLoading,
    unlockAlert,
    setUnlockAlert,
    showUnlockPwd,
    setShowUnlockPwd,
    handleUnlockSession,
    cancelUnlockSession,
  }
}
