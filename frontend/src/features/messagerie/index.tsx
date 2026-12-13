'use client'

import { useEffect, useState, useCallback } from 'react'
import { MessageCircle } from 'lucide-react'
import { fetchApi } from '@/lib/fetchApi'
import { putCachedData, getCachedData } from '@/lib/offline/db'
import { useT } from '@/lib/i18n'
import { getNotificationSocket } from '@/lib/notificationSocket'
import ListeConversations from './ListeConversations'
import FilConversation from './FilConversation'
import NouveauMessagePrive from './NouveauMessagePrive'
import type { ConversationSummary, CurrentUser } from './types'

// Cache en mémoire persistant au sein de la session de navigation (évite les rechargements lors des changements d'onglet)
let cachedConversationsStore: ConversationSummary[] | null = null
let lastSelectedConversationId: string | null = null

/**
 * Composant autonome, sans props requises — lit sa propre session depuis localStorage, comme
 * NotificationCenter. Évite de dépendre de la forme (différente selon les 5 dashboards) de
 * l'état utilisateur local de chaque page ; ne demande qu'un seul point d'intégration partout :
 * `<Messagerie />`.
 */
export default function Messagerie() {
  const t = useT('common')
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        const raw = localStorage.getItem('zekoulabia_user')
        if (raw) {
          const parsed = JSON.parse(raw) as { userId?: string; id?: string; role: string }
          const uid = parsed.userId || parsed.id || ''
          return { id: uid, role: parsed.role }
        }
      }
    } catch { /* ignore */ }
    return null
  })
  const [conversations, setConversations] = useState<ConversationSummary[]>(() => cachedConversationsStore ?? [])
  const [loading, setLoading] = useState<boolean>(() => cachedConversationsStore === null)
  const [selectedId, setSelectedId] = useState<string | null>(() => lastSelectedConversationId)
  const [vueMobile, setVueMobile] = useState<'liste' | 'fil'>(() => (lastSelectedConversationId ? 'fil' : 'liste'))
  const [nouveauMessage, setNouveauMessage] = useState(false)

  useEffect(() => {
    if (!currentUser?.id) {
      try {
        const raw = localStorage.getItem('zekoulabia_user')
        if (raw) {
          const parsed = JSON.parse(raw) as { userId?: string; id?: string; role: string }
          const uid = parsed.userId || parsed.id || ''
          setCurrentUser({ id: uid, role: parsed.role })
        }
      } catch { /* silencieux */ }
    }
  }, [currentUser])

  const chargerConversations = useCallback(async (silencieux = false) => {
    let currentId = currentUser?.id || ''
    if (!currentId && typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('zekoulabia_user')
        if (raw) {
          const parsed = JSON.parse(raw) as { userId?: string; id?: string }
          currentId = parsed.userId || parsed.id || ''
        }
      } catch { /* silencieux */ }
    }
    const cleCache = currentId ? `messagerie:conversations:${currentId}` : 'messagerie:conversations'

    // Si on n'a encore aucune conversation en mémoire et que ce n'est pas silencieux, activer le loading
    if (!silencieux && cachedConversationsStore === null) {
      setLoading(true)
    }

    try {
      // 1. Lire d'abord IndexedDB en fallback ultra-rapide si la mémoire est vide
      if (!cachedConversationsStore || cachedConversationsStore.length === 0) {
        let cache = await getCachedData<ConversationSummary[]>(cleCache)
        if (!cache?.data && cleCache !== 'messagerie:conversations') {
          cache = await getCachedData<ConversationSummary[]>('messagerie:conversations')
        }
        if (cache?.data && Array.isArray(cache.data)) {
          cachedConversationsStore = cache.data
          setConversations(cache.data)
          setLoading(false)
        }
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setLoading(false)
        return
      }

      // 2. Fetch réseau en arrière-plan (Stale-While-Revalidate)
      const res = await fetchApi('/api/v2/messagerie/conversations')
      const payload = await res.json()
      if (payload.success && Array.isArray(payload.data)) {
        cachedConversationsStore = payload.data
        setConversations(payload.data)
        await putCachedData(cleCache, payload.data).catch(() => {})
        await putCachedData('messagerie:conversations', payload.data).catch(() => {})
      }
    } catch {
      // Hors-ligne ou serveur injoignable : on s'assure d'avoir au moins le cache IndexedDB
      let cache = await getCachedData<ConversationSummary[]>(cleCache).catch(() => null)
      if (!cache?.data) {
        cache = await getCachedData<ConversationSummary[]>('messagerie:conversations').catch(() => null)
      }
      if (cache?.data && Array.isArray(cache.data)) {
        cachedConversationsStore = cache.data
        setConversations(cache.data)
      }
    } finally {
      setLoading(false)
    }
  }, [currentUser])

  useEffect(() => {
    // Si on a déjà les conversations en mémoire, rafraîchir en tâche de fond silencieuse
    chargerConversations(cachedConversationsStore !== null)
  }, [currentUser, chargerConversations])

  // Ouvre automatiquement la conversation demandée lors d'un clic sur une notification (in-app ou out-app)
  useEffect(() => {
    const onOpenConversation = (e: Event) => {
      const detail = (e as CustomEvent<{ conversationId?: string }>).detail
      if (detail?.conversationId) {
        setSelectedId(detail.conversationId)
        setNouveauMessage(false)
        setVueMobile('fil')
        setConversations((prev) =>
          prev.map((c) => (c.id === detail.conversationId ? { ...c, unreadCount: 0 } : c))
        )
      }
    }
    window.addEventListener('zekoulabia:open-conversation', onOpenConversation)
    return () => window.removeEventListener('zekoulabia:open-conversation', onOpenConversation)
  }, [])

  // Vérifier si un conversationId a été passé dans l'URL lors d'une arrivée externe / push
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const convId = params.get('conversationId')
      if (convId) {
        setSelectedId(convId)
        setNouveauMessage(false)
        setVueMobile('fil')
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (!currentUser) return
    const socket = getNotificationSocket()

    const onNouveauMessage = (msg: { id: string; conversationId: string; senderId: string; content: string; createdAt: string | number }) => {
      const dateIso = typeof msg.createdAt === 'number' ? new Date(msg.createdAt).toISOString() : String(msg.createdAt)
      setConversations((prev) => {
        const existe = prev.some((c) => c.id === msg.conversationId)
        if (!existe) {
          void chargerConversations()
          return prev
        }
        return prev.map((c) => {
          if (c.id === msg.conversationId) {
            const estDansCeFil = selectedId === c.id
            return {
              ...c,
              lastMessage: {
                id: msg.id,
                content: msg.content,
                createdAt: dateIso,
                senderId: msg.senderId,
              },
              unreadCount: estDansCeFil ? 0 : c.unreadCount + 1,
            }
          }
          return c
        }).sort((a, b) => {
          const tA = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0
          const tB = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0
          return tB - tA
        })
      })
    }

    const onMessagesRead = (payload: { conversationId: string; readerId: string }) => {
      if (payload.readerId === currentUser.id) {
        setConversations((prev) =>
          prev.map((c) => (c.id === payload.conversationId ? { ...c, unreadCount: 0 } : c))
        )
      }
    }

    socket.on('message:new', onNouveauMessage)
    socket.on('messages:read', onMessagesRead)

    return () => {
      socket.off('message:new', onNouveauMessage)
      socket.off('messages:read', onMessagesRead)
    }
  }, [currentUser, selectedId, chargerConversations])

  const handleSelect = (id: string) => {
    lastSelectedConversationId = id
    setSelectedId(id)
    setNouveauMessage(false)
    setVueMobile('fil')
    setConversations((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c))
      cachedConversationsStore = updated
      return updated
    })
  }

  // Réconcilier une conversation privée virtuelle (`direct-...`) dès que le syncEngine reçoit l'ID serveur
  useEffect(() => {
    const onConversationsSynced = (e: Event) => {
      const detail = (e as CustomEvent<{ virtualConversationId?: string; realConversationId?: string }>).detail
      if (detail?.realConversationId && selectedId === detail.virtualConversationId) {
        setSelectedId(detail.realConversationId)
        lastSelectedConversationId = detail.realConversationId
      }
      void chargerConversations(true)
    }
    window.addEventListener('zekoulabia:conversations-synced', onConversationsSynced)
    return () => window.removeEventListener('zekoulabia:conversations-synced', onConversationsSynced)
  }, [selectedId, chargerConversations])

  const handleCreated = (conversationId: string, optimisticConv?: ConversationSummary) => {
    if (optimisticConv) {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === optimisticConv.id)
        const updated = exists ? prev : [optimisticConv, ...prev]
        cachedConversationsStore = updated
        if (currentUser?.id) {
          void putCachedData(`messagerie:conversations:${currentUser.id}`, updated).catch(() => {})
        }
        return updated
      })
    }
    setNouveauMessage(false)
    lastSelectedConversationId = conversationId
    setSelectedId(conversationId)
    setVueMobile('fil')
    if (typeof navigator === 'undefined' || navigator.onLine) {
      void chargerConversations(true)
    }
  }

  // Depuis la liste des membres d'un groupe : ouvre la conversation privée existante
  // ou en crée une directement (style WhatsApp) sans forcer l'utilisateur à chercher le contact.
  const handleStartPrivateChat = async (target: {
    id: string
    firstName?: string
    lastName?: string
    role?: string
    staffTitle?: string | null
  }) => {
    // 1. Chercher si une conv PRIVATE existe déjà dans la liste
    const existante = conversations.find(
      (c) => c.type === 'PRIVATE' && c.participants.some((p) => p.id === target.id),
    )
    if (existante) {
      handleSelect(existante.id)
      return
    }

    // 2. Sinon : créer directement la conversation privée via l'API et l'ouvrir
    try {
      const res = await fetchApi('/api/v2/messagerie/conversations/privee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destinataireId: target.id }),
      })
      const payload = await res.json()
      if (payload.success && payload.data?.id) {
        // Insérer immédiatement la conversation dans l'état local pour ouvrir le fil à 0 ms
        const convCreee: ConversationSummary = {
          id: payload.data.id,
          type: 'PRIVATE',
          name: null,
          classId: null,
          announcementsOnly: false,
          participants: [
            ...(currentUser ? [{ id: currentUser.id, firstName: '', lastName: '', role: currentUser.role, staffTitle: null }] : []),
            {
              id: target.id,
              firstName: target.firstName ?? 'Contact',
              lastName: target.lastName ?? '',
              role: target.role ?? 'USER',
              staffTitle: target.staffTitle ?? null,
            },
          ],
          lastMessage: null,
          unreadCount: 0,
        }

        setConversations((prev) => {
          const sansDoublon = prev.filter((c) => c.id !== payload.data.id)
          const updated = [convCreee, ...sansDoublon]
          cachedConversationsStore = updated
          return updated
        })

        handleSelect(payload.data.id)

        // Rafraîchir silencieusement en arrière-plan sans bloquer l'affichage
        void chargerConversations(true)
        return
      }
    } catch (err) {
      console.error('Échec ouverture directe de la conversation privée:', err)
    }

    // Repli hors-ligne : créer une conversation virtuelle optimiste directement utilisable
    const virtualId = `direct-${target.id}`
    const optimisticConv: ConversationSummary = {
      id: virtualId,
      type: 'PRIVATE',
      name: null,
      classId: null,
      announcementsOnly: false,
      participants: [
        ...(currentUser ? [{ id: currentUser.id, firstName: '', lastName: '', role: currentUser.role, staffTitle: null }] : []),
        {
          id: target.id,
          firstName: target.firstName ?? 'Contact',
          lastName: target.lastName ?? '',
          role: target.role ?? 'USER',
          staffTitle: target.staffTitle ?? null,
        },
      ],
      lastMessage: null,
      unreadCount: 0,
    }
    handleCreated(virtualId, optimisticConv)
  }

  if (!currentUser) {
    return (
      <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text3)' }}>
        {t('messagerie.loading') ?? 'Chargement...'}
      </div>
    )
  }

  const conversationSelectionnee = conversations.find((c) => c.id === selectedId)

  return (
    <div className="messagerie-root" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <style>{`
        .messagerie-root {
          --msg-sidebar-w: 340px;
        }

        /* Desktop : grille deux colonnes */
        .messagerie-grid {
          flex: 1;
          display: grid;
          grid-template-columns: var(--msg-sidebar-w) 1fr;
          min-height: 0;
          overflow: hidden;
        }
        .messagerie-pane-liste,
        .messagerie-pane-fil {
          display: flex;
          flex-direction: column;
          min-height: 0;
        }

        /* Tablette */
        @media (min-width: 769px) and (max-width: 1024px) {
          .messagerie-root { --msg-sidebar-w: 280px; }
        }

        /* Mobile : une seule vue à la fois, comme WhatsApp */
        @media (max-width: 768px) {
          .messagerie-grid {
            display: flex !important;
            flex-direction: column;
          }
          /* Vue liste : on cache le fil */
          .messagerie-grid[data-vue="liste"] .messagerie-pane-fil {
            display: none !important;
          }
          .messagerie-grid[data-vue="liste"] .messagerie-pane-liste {
            display: flex !important;
            flex: 1;
          }
          /* Vue fil : on cache la liste */
          .messagerie-grid[data-vue="fil"] .messagerie-pane-liste {
            display: none !important;
          }
          .messagerie-grid[data-vue="fil"] .messagerie-pane-fil {
            display: flex !important;
            flex: 1;
          }
          /* Pas de bordure droite sur mobile */
          .messagerie-pane-liste {
            border-right: none !important;
          }
        }
      `}</style>

      <div className="messagerie-grid" data-vue={vueMobile}>
        {/* Panneau liste */}
        <div className="messagerie-pane-liste" style={{ borderRight: '1px solid var(--border)', background: 'var(--surface)' }}>
          <ListeConversations
            conversations={conversations}
            loading={loading}
            selectedId={selectedId}
            currentUser={currentUser}
            onSelect={handleSelect}
            onNewMessage={() => { setNouveauMessage(true); setVueMobile('fil') }}
          />
        </div>

        {/* Panneau fil / nouveau message */}
        <div className="messagerie-pane-fil" style={{ background: 'var(--bg)' }}>
          {nouveauMessage ? (
            <NouveauMessagePrive
              currentUser={currentUser}
              onCreated={handleCreated}
              onCancel={() => { setNouveauMessage(false); setVueMobile('liste') }}
              conversations={conversations}
              onSelectConversation={(id) => { setNouveauMessage(false); handleSelect(id) }}
            />
          ) : conversationSelectionnee ? (
            <FilConversation
              conversationId={conversationSelectionnee.id}
              conversation={conversationSelectionnee}
              currentUser={currentUser}
              onBack={() => setVueMobile('liste')}
              onMessageSent={chargerConversations}
              onStartPrivateChat={handleStartPrivateChat}
            />
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, color: 'var(--text3)', padding: 32 }}>
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg, rgba(37,99,235,0.12), rgba(16,185,129,0.12))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <MessageCircle size={30} strokeWidth={1.5} style={{ color: 'var(--blue, #2563eb)' }} />
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                  {t('messagerie.select_conversation') ?? 'Sélectionnez une conversation'}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text3)' }}>
                  {t('messagerie.select_conversation_hint') ?? 'Choisissez un contact pour démarrer la discussion'}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
