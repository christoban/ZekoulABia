'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { fetchApi } from '@/lib/fetchApi'
import { useSyncQueue } from '@/hooks/useSyncQueue'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { getNotificationSocket } from '@/lib/notificationSocket'
import { putCachedMessage, getCachedMessages, putCachedData, getCachedData } from '@/lib/offline/db'
import { EVENEMENT_MESSAGERIE_NON_LUS_CHANGE } from '@/hooks/useUnreadMessagesCount'
import type { DisplayMessage } from './types'
import {
  construirePayloadEnvoiMessage,
  filtrerMessagesPourConversation,
  fusionnerMessages,
} from './filConversationHelpers'

// Cache en mémoire des messages par conversation, isolé par utilisateur connecté
let memoryMessagesCacheUserId: string | null = null
const memoryMessagesCache = new Map<string, DisplayMessage[]>()

function assurerCachePourUtilisateur(userId: string): void {
  if (userId && memoryMessagesCacheUserId !== userId) {
    memoryMessagesCache.clear()
    memoryMessagesCacheUserId = userId
  }
}

function cleHistorique(conversationId: string): string {
  return `messagerie:messages:${conversationId}`
}

function lireCacheMemoireSain(conversationId: string): DisplayMessage[] {
  return filtrerMessagesPourConversation(memoryMessagesCache.get(conversationId) ?? [], conversationId)
}

interface UseConversationMessagesOptions {
  conversationId: string
  currentUserId: string
  onRemoteSettingsUpdated: (announcementsOnly: boolean) => void
  onMessageSent?: (message: DisplayMessage) => void
}

export function useConversationMessages({
  conversationId,
  currentUserId,
  onRemoteSettingsUpdated,
  onMessageSent,
}: UseConversationMessagesOptions) {
  assurerCachePourUtilisateur(currentUserId)

  const isOnline = useOnlineStatus()
  const { addToQueue, syncQueue } = useSyncQueue()

  const initialList = lireCacheMemoireSain(conversationId)
  const [messages, setMessages] = useState<DisplayMessage[]>(initialList)
  const [loading, setLoading] = useState<boolean>(initialList.length === 0)

  const finRef = useRef<HTMLDivElement | null>(null)
  const conversationIdRef = useRef(conversationId)
  conversationIdRef.current = conversationId
  const onRemoteSettingsUpdatedRef = useRef(onRemoteSettingsUpdated)
  onRemoteSettingsUpdatedRef.current = onRemoteSettingsUpdated

  // Curseur de rattrapage : timestamp du dernier message CONFIRMÉ par le serveur pour CETTE conversation
  const dernierTimestampConfirmeRef = useRef<string | null>(null)

  const synchroniserCurseur = useCallback((targetConvId: string, liste: DisplayMessage[]) => {
    const sains = filtrerMessagesPourConversation(liste, targetConvId)
    memoryMessagesCache.set(targetConvId, sains)
    const confirmes = sains.filter((m) => m.status !== 'PENDING' && m.status !== 'FAILED')
    if (confirmes.length === 0) {
      dernierTimestampConfirmeRef.current = null
      return
    }
    const dernier = confirmes[confirmes.length - 1]
    dernierTimestampConfirmeRef.current = typeof dernier.createdAt === 'number'
      ? new Date(dernier.createdAt).toISOString()
      : dernier.createdAt
  }, [])

  const persisterHistorique = useCallback(async (targetConvId: string, liste: DisplayMessage[]) => {
    if (!targetConvId || targetConvId.startsWith('direct-')) return
    const confirmes = filtrerMessagesPourConversation(liste, targetConvId).filter(
      (m) => m.status !== 'PENDING' && m.status !== 'FAILED',
    )
    await putCachedData(cleHistorique(targetConvId), confirmes).catch(() => {})
  }, [])

  const marquerCommeLu = useCallback(async (jusquAMessageId?: string) => {
    const currentConvId = conversationIdRef.current
    if (!currentConvId || currentConvId.startsWith('direct-')) return
    const payload = jusquAMessageId ? { jusquAMessageId } : {}
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      await addToQueue({
        type: 'MESSAGE_MARK_READ',
        endpoint: `/api/v2/messagerie/conversations/${currentConvId}/lu`,
        method: 'POST',
        payload,
      }).catch(() => {})
      window.dispatchEvent(new CustomEvent(EVENEMENT_MESSAGERIE_NON_LUS_CHANGE, {
        detail: { conversationId: currentConvId },
      }))
      return
    }
    try {
      await fetchApi(`/api/v2/messagerie/conversations/${currentConvId}/lu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      window.dispatchEvent(new CustomEvent(EVENEMENT_MESSAGERIE_NON_LUS_CHANGE, {
        detail: { conversationId: currentConvId },
      }))
    } catch {
      await addToQueue({
        type: 'MESSAGE_MARK_READ',
        endpoint: `/api/v2/messagerie/conversations/${currentConvId}/lu`,
        method: 'POST',
        payload,
      }).catch(() => {})
    }
  }, [isOnline, addToQueue])

  const chargerMessages = useCallback(async (silencieux = false) => {
    const targetConvId = conversationId
    const estVirtuelle = targetConvId.startsWith('direct-')
    const aDejaDesMessages = lireCacheMemoireSain(targetConvId).length > 0

    if (!silencieux && !aDejaDesMessages) {
      setLoading(true)
    }

    try {
      // Conversation virtuelle créée hors-ligne : uniquement stockée dans l'outbox local
      if (estVirtuelle) {
        const locaux = filtrerMessagesPourConversation(
          (await getCachedMessages(targetConvId)) as DisplayMessage[],
          targetConvId,
        )
        if (conversationIdRef.current !== targetConvId) return
        synchroniserCurseur(targetConvId, locaux)
        setMessages(locaux)
        setLoading(false)
        return
      }

      // 1. Lire d'abord IndexedDB si la mémoire est vide (toujours filtré par targetConvId pour auto-assainir)
      if (!aDejaDesMessages) {
        const [cache, locauxInit] = await Promise.all([
          getCachedData<DisplayMessage[]>(cleHistorique(targetConvId)),
          getCachedMessages(targetConvId),
        ])
        if (conversationIdRef.current !== targetConvId) return
        const cacheSain = filtrerMessagesPourConversation(cache?.data ?? [], targetConvId)
        const locauxSains = filtrerMessagesPourConversation(locauxInit as DisplayMessage[], targetConvId)
        const fusionInit = fusionnerMessages(cacheSain, locauxSains, targetConvId)
        if (fusionInit.length > 0) {
          synchroniserCurseur(targetConvId, fusionInit)
          setMessages(fusionInit)
          setLoading(false)
        }
      }

      // 2. Si hors-ligne, repli complet sur cache + outbox de cette conversation
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const [cache, locaux] = await Promise.all([
          getCachedData<DisplayMessage[]>(cleHistorique(targetConvId)),
          getCachedMessages(targetConvId),
        ])
        if (conversationIdRef.current !== targetConvId) return
        const fusion = fusionnerMessages(
          filtrerMessagesPourConversation(cache?.data ?? [], targetConvId),
          filtrerMessagesPourConversation(locaux as DisplayMessage[], targetConvId),
          targetConvId,
        )
        synchroniserCurseur(targetConvId, fusion)
        setMessages(fusion)
        setLoading(false)
        return
      }

      // 3. En ligne : récupération serveur avec temporisation (4s)
      const controller = new AbortController()
      const tId = setTimeout(() => controller.abort(), 4000)

      const [res, locauxRaw] = await Promise.all([
        fetchApi(`/api/v2/messagerie/conversations/${targetConvId}/messages`, { signal: controller.signal })
          .then((r) => (r.ok ? r.json() : { success: false, data: null }))
          .catch(() => ({ success: false, data: null }))
          .finally(() => clearTimeout(tId)),
        getCachedMessages(targetConvId),
      ])

      if (conversationIdRef.current !== targetConvId) return

      const locaux = filtrerMessagesPourConversation(locauxRaw as DisplayMessage[], targetConvId)

      if (res?.success && Array.isArray(res.data)) {
        // Réponse serveur autoritative (y compris si la conversation est vide : nettoie tout cache obsolète)
        const serveur = filtrerMessagesPourConversation(res.data as DisplayMessage[], targetConvId)
        const locauxEnAttente = locaux.filter((m) => m.status === 'PENDING' || m.status === 'FAILED')
        const fusion = fusionnerMessages(serveur, locauxEnAttente, targetConvId)
        synchroniserCurseur(targetConvId, fusion)
        setMessages(fusion)
        await putCachedData(cleHistorique(targetConvId), serveur).catch(() => {})
      } else {
        // Réseau indisponible / timeout : repli sur cache local filtré
        const cache = await getCachedData<DisplayMessage[]>(cleHistorique(targetConvId))
        if (conversationIdRef.current !== targetConvId) return
        const fusion = fusionnerMessages(
          filtrerMessagesPourConversation(cache?.data ?? [], targetConvId),
          locaux,
          targetConvId,
        )
        synchroniserCurseur(targetConvId, fusion)
        setMessages(fusion)
      }
    } catch {
      if (conversationIdRef.current !== targetConvId) return
      const [cache, locaux] = await Promise.all([
        getCachedData<DisplayMessage[]>(cleHistorique(targetConvId)),
        getCachedMessages(targetConvId),
      ])
      if (conversationIdRef.current !== targetConvId) return
      const fusion = fusionnerMessages(
        filtrerMessagesPourConversation(cache?.data ?? [], targetConvId),
        filtrerMessagesPourConversation(locaux as DisplayMessage[], targetConvId),
        targetConvId,
      )
      synchroniserCurseur(targetConvId, fusion)
      setMessages(fusion)
    } finally {
      if (conversationIdRef.current === targetConvId) {
        setLoading(false)
      }
    }
  }, [conversationId, synchroniserCurseur])

  // À chaque changement de conversation : réinitialisation stricte (zéro fuite de l'ancienne discussion)
  useEffect(() => {
    dernierTimestampConfirmeRef.current = null
    const enMemoire = lireCacheMemoireSain(conversationId)
    setMessages(enMemoire)
    synchroniserCurseur(conversationId, enMemoire)
    if (enMemoire.length > 0) {
      setLoading(false)
      void chargerMessages(true)
    } else {
      setLoading(true)
      void chargerMessages(false)
    }
  }, [conversationId, chargerMessages, synchroniserCurseur])

  const rattraper = useCallback(async () => {
    const targetConvId = conversationId
    if (!targetConvId || targetConvId.startsWith('direct-')) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    const since = dernierTimestampConfirmeRef.current
    if (!since) {
      await chargerMessages(true)
      return
    }
    try {
      const res = await fetchApi(`/api/v2/messagerie/conversations/${targetConvId}/messages?since=${encodeURIComponent(since)}`)
      const payload = await res.json()
      if (conversationIdRef.current !== targetConvId) return
      if (payload.success && Array.isArray(payload.data) && payload.data.length > 0) {
        const nouveaux = filtrerMessagesPourConversation(payload.data as DisplayMessage[], targetConvId)
        if (nouveaux.length === 0) return
        setMessages((prev) => {
          const prevSains = filtrerMessagesPourConversation(prev, targetConvId)
          const fusion = fusionnerMessages(nouveaux, prevSains, targetConvId)
          synchroniserCurseur(targetConvId, fusion)
          void persisterHistorique(targetConvId, fusion)
          return fusion
        })
      }
    } catch { /* silencieux — nouvelle tentative à la prochaine reconnexion */ }
  }, [conversationId, chargerMessages, synchroniserCurseur, persisterHistorique])

  useEffect(() => {
    if (isOnline) void rattraper()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline])

  useEffect(() => {
    if (!conversationId || conversationId.startsWith('direct-')) return
    const targetConvId = conversationId
    const socket = getNotificationSocket()
    socket.emit('conversation:join', targetConvId)

    const onNewMessage = (message: DisplayMessage) => {
      if (message.conversationId !== conversationIdRef.current) return
      setMessages((prev) => {
        const prevSains = filtrerMessagesPourConversation(prev, targetConvId)
        const existe = prevSains.some((m) => m.id === message.id)
        const next = existe
          ? prevSains.map((m) => (m.id === message.id ? { ...m, ...message, status: 'SENT' as const } : m))
          : [...prevSains, { ...message, status: 'SENT' as const }]
        synchroniserCurseur(targetConvId, next)
        void persisterHistorique(targetConvId, next)
        return next
      })
      if (message.senderId !== currentUserId) void marquerCommeLu(message.id)
    }

    const onMessagesRead = (payload: { conversationId: string; readerId: string; readAt: string; messageIds?: string[] }) => {
      if (payload.conversationId !== conversationIdRef.current) return
      if (payload.readerId === currentUserId) return
      setMessages((prev) => {
        const next = filtrerMessagesPourConversation(prev, targetConvId).map((m) => {
          if (m.senderId === currentUserId) {
            if (!payload.messageIds || payload.messageIds.includes(m.id)) {
              return { ...m, isRead: true }
            }
          }
          return m
        })
        synchroniserCurseur(targetConvId, next)
        void persisterHistorique(targetConvId, next)
        return next
      })
    }

    const onSettingsUpdated = (payload: { conversationId: string; announcementsOnly: boolean }) => {
      if (payload.conversationId !== conversationIdRef.current) return
      onRemoteSettingsUpdatedRef.current(payload.announcementsOnly)
    }

    socket.on('message:new', onNewMessage)
    socket.on('messages:read', onMessagesRead)
    socket.on('conversation:settings-updated', onSettingsUpdated)
    socket.on('connect', rattraper)

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void rattraper()
    }, 12000)

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') void rattraper()
    }
    document.addEventListener('visibilitychange', onVisibilityOrFocus)
    window.addEventListener('focus', onVisibilityOrFocus)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
      window.removeEventListener('focus', onVisibilityOrFocus)
      socket.emit('conversation:leave', targetConvId)
      socket.off('message:new', onNewMessage)
      socket.off('messages:read', onMessagesRead)
      socket.off('conversation:settings-updated', onSettingsUpdated)
      socket.off('connect', rattraper)
    }
  }, [conversationId, currentUserId, marquerCommeLu, rattraper, synchroniserCurseur, persisterHistorique])

  const aMarqueLuPourConvRef = useRef<string | null>(null)
  useEffect(() => {
    aMarqueLuPourConvRef.current = null
  }, [conversationId])

  useEffect(() => {
    if (!loading && messages.length > 0 && aMarqueLuPourConvRef.current !== conversationId) {
      aMarqueLuPourConvRef.current = conversationId
      void marquerCommeLu()
    }
  }, [loading, conversationId, messages.length, marquerCommeLu])

  // Écoute des mises à jour de statut de message depuis le gardien de synchronisation hors-ligne
  useEffect(() => {
    const targetConvId = conversationId
    const onStatusUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ clientMessageId?: string; status?: 'PENDING' | 'SENT' | 'FAILED' }>).detail
      if (detail?.clientMessageId && detail?.status) {
        setMessages((prev) => {
          const next = filtrerMessagesPourConversation(prev, targetConvId).map((m) =>
            m.id === detail.clientMessageId ? { ...m, status: detail.status! } : m,
          )
          synchroniserCurseur(targetConvId, next)
          if (detail.status === 'SENT') void persisterHistorique(targetConvId, next)
          return next
        })
      }
    }
    window.addEventListener('zekoulabia:message-status-updated', onStatusUpdated)
    return () => window.removeEventListener('zekoulabia:message-status-updated', onStatusUpdated)
  }, [conversationId, synchroniserCurseur, persisterHistorique])

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const sendMessage = useCallback(async (content: string, onOptimisticAdded?: () => void) => {
    const targetConvId = conversationId
    const clientMessageId = crypto.randomUUID()
    const createdAt = Date.now()

    const message: DisplayMessage = {
      id: clientMessageId,
      conversationId: targetConvId,
      senderId: currentUserId,
      content,
      createdAt,
      status: 'PENDING',
    }
    await putCachedMessage({ id: clientMessageId, conversationId: targetConvId, senderId: currentUserId, content, createdAt, status: 'PENDING' })
    setMessages((prev) => {
      const next = [...filtrerMessagesPourConversation(prev, targetConvId), message]
      synchroniserCurseur(targetConvId, next)
      return next
    })
    onOptimisticAdded?.()
    onMessageSent?.(message)

    // Enregistrement dans la file de synchro persistante (supporte aussi les conversations virtuelles direct-*)
    const payload = construirePayloadEnvoiMessage(targetConvId, clientMessageId, content)
    await addToQueue({
      type: 'MESSAGE_SEND',
      endpoint: '/api/v2/messagerie/messages',
      method: 'POST',
      payload,
      idempotencyKey: clientMessageId,
    }).catch(() => {})

    void syncQueue().catch(() => {})
  }, [conversationId, currentUserId, addToQueue, syncQueue, onMessageSent, synchroniserCurseur])

  return { messages, loading, finRef, sendMessage }
}
