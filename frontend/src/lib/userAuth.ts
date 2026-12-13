import { db } from '@/lib/offline/db'
import { purgerCle } from '@/lib/offline/crypto'
import { clearOfflineVault, setOfflineVaultLocked } from '@/lib/offline/offlineVault'
import { confirmAction } from '@/components/shell/ConfirmDialog'

/**
 * Met à jour le timestamp de dernière activité de l'utilisateur dans localStorage.
 * Utilisé pour le challenge d'inactivité de 7 jours.
 */
export function touchUserActivity(): void {
  if (typeof window === 'undefined') return
  try {
    const raw = localStorage.getItem('zekoulabia_user')
    if (!raw) return
    const parsed = JSON.parse(raw)
    parsed.lastActiveAt = Date.now()
    localStorage.setItem('zekoulabia_user', JSON.stringify(parsed))
  } catch {
    // ignore
  }
}

const DYNAMIC_SW_CACHE_NAMES = [
  'apis',
  'pages',
  'pages-rsc',
  'pages-rsc-prefetch',
  'next-data',
  'cross-origin',
  'others',
]

/**
 * Purge les caches dynamiques du Service Worker contenant des réponses API ou pages rendues
 * pour éviter toute fuite de données entre utilisateurs sur un appareil partagé.
 * Préserve les caches purement statiques (bundles JS/CSS, fonts, modèles ML).
 */
export async function purgeServiceWorkerDataCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return
  try {
    const keys = await window.caches.keys()
    await Promise.all(
      keys
        .filter((k) => DYNAMIC_SW_CACHE_NAMES.includes(k))
        .map((k) => window.caches.delete(k)),
    )
  } catch {
    // Non bloquant si CacheStorage indisponible
  }
}

/**
 * Verrouille la session locale SANS purger les données chiffrées ni les actions hors-ligne.
 * L'utilisateur pourra déverrouiller l'appareil même hors-ligne en saisissant son mot de passe.
 */
export function lockCurrentSession(): void {
  if (typeof window === 'undefined') return
  setOfflineVaultLocked(true)
  try {
    const raw = localStorage.getItem('zekoulabia_user')
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      localStorage.setItem('zekoulabia_user', JSON.stringify({ ...parsed, locked: true }))
    }
  } catch {
    // ignore
  }
  window.location.href = '/login?locked=1'
}

/**
 * Déconnecte l'utilisateur : appelle POST /api/v2/users/auth/logout (efface les cookies
 * httpOnly côté serveur), purge le stockage local complet + CacheStorage SW, puis redirige vers /login.
 * Avertit si des actions non synchronisées ou messages non envoyés existent (perte de
 * données si confirmée).
 */
export async function logoutUser(): Promise<void> {
  // Avertir si des actions ne sont pas encore synchronisées — les perdre silencieusement sur
  // une déconnexion explicite serait une vraie perte de données (note/absence saisie hors ligne,
  // jamais envoyée au serveur). Recommandé fortement, pas dans le plan d'origine mot pour mot,
  // mais découle directement de son esprit ("ne jamais perdre de données").
  const pendingCount = await db.pendingActions.where('status').anyOf(['PENDING', 'FAILED', 'CONFLICT']).count()
  if (pendingCount > 0) {
    const confirme = await confirmAction({
      message: `${pendingCount} action(s) non synchronisée(s) seront perdues si vous vous déconnectez maintenant. Continuer quand même ?`,
      danger: true,
    })
    if (!confirme) return
  }

  // Vérifier les messages non envoyés (status PENDING) avant de purger db.messages.
  // Un message PENDING = message créé en offline mais jamais envoyé au serveur.
  // Le supprimer silencieusement = perte de données pour l'utilisateur.
  const unsentMessages = await db.messages.where('status').equals('PENDING').count()
  if (unsentMessages > 0) {
    const confirme = await confirmAction({
      message: `${unsentMessages} message(s) non envoyé(s) seront perdus si vous vous déconnectez. Continuer quand même ?`,
      danger: true,
    })
    if (!confirme) return
  }

  // Vérifier les fichiers et pièces jointes non envoyés avant de purger
  const unsentUploads = await db.pendingUploads.count()
  if (unsentUploads > 0) {
    const confirme = await confirmAction({
      message: `${unsentUploads} document(s)/fichier(s) en attente d'envoi seront perdus si vous vous déconnectez. Continuer quand même ?`,
      danger: true,
    })
    if (!confirme) return
  }

  try {
    await fetch('/api/v2/users/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
  } catch {
    // Même si le serveur est inaccessible, on purge et redirige quand même
  }

  // Purge immédiate et complète du cache local + CacheStorage SW — cas de sécurité réel
  // (appareil partagé), aucun délai de grâce (Plan offline-first V1 §3).
  await db.cachedData.clear()
  await db.pendingActions.clear()
  await db.messages.clear()
  await db.userSession.clear()
  await db.pendingUploads.clear()
  localStorage.removeItem('zekoulabia_user')
  clearOfflineVault()
  purgerCle() // clé de chiffrement — voir tâche 4
  await purgeServiceWorkerDataCaches()
  try {
    const { resetNotificationSocket } = await import('@/lib/notificationSocket')
    resetNotificationSocket()
  } catch { /* ignore */ }

  window.location.href = '/login'
}