import { describe, it, expect } from 'bun:test'
import {
  appliquerMessageDansListeConversations,
  calculerEcartJoursCalendaire,
  construirePayloadEnvoiMessage,
  filtrerMessagesPourConversation,
  fusionnerConversationsAvecOptimistes,
  fusionnerMessages,
} from '@/features/messagerie/filConversationHelpers'
import type { ConversationSummary, DisplayMessage } from '@/features/messagerie/types'
import { createSyncEngine } from '@/lib/offline/syncEngine'
import type { PendingAction } from '@/lib/offline/db'

function mkMessage(partial: Partial<DisplayMessage> & Pick<DisplayMessage, 'id' | 'conversationId'>): DisplayMessage {
  return {
    senderId: 'user-1',
    content: 'Bonjour',
    createdAt: '2026-12-14T10:00:00.000Z',
    status: 'SENT',
    ...partial,
  }
}

function mkConversation(partial: Partial<ConversationSummary> & Pick<ConversationSummary, 'id'>): ConversationSummary {
  return {
    type: 'PRIVATE',
    name: null,
    classId: null,
    announcementsOnly: false,
    participants: [
      { id: 'user-1', firstName: 'Moi', lastName: 'User', role: 'TEACHER', staffTitle: null },
      { id: 'user-2', firstName: 'Paul', lastName: 'Mbarga', role: 'PARENT', staffTitle: null },
    ],
    lastMessage: null,
    unreadCount: 0,
    ...partial,
  }
}

describe('Messagerie — Isolation inter-conversations & Mode Offline-First', () => {
  it('quarantaine strictement les messages appartenant à une autre conversation (auto-guérison cache empoisonné)', () => {
    const cacheEmpoisonne: DisplayMessage[] = [
      mkMessage({ id: 'm-a1', conversationId: 'conv-A', content: 'Message de A' }),
      mkMessage({ id: 'm-b1', conversationId: 'conv-B', content: 'Message de B' }),
      mkMessage({ id: 'm-c1', conversationId: 'conv-C', content: 'Message de C' }),
    ]

    const resultB = filtrerMessagesPourConversation(cacheEmpoisonne, 'conv-B')
    expect(resultB).toHaveLength(1)
    expect(resultB[0].id).toBe('m-b1')

    const resultVide = filtrerMessagesPourConversation(cacheEmpoisonne, 'conv-D')
    expect(resultVide).toHaveLength(0)
  })

  it('fusionnerMessages rejette les messages d’une autre conversation aussi bien serveur que locaux', () => {
    const serveur: DisplayMessage[] = [
      mkMessage({ id: 'm-1', conversationId: 'conv-B', createdAt: '2026-12-14T10:00:00.000Z' }),
      mkMessage({ id: 'm-intrus-srv', conversationId: 'conv-A', createdAt: '2026-12-14T10:01:00.000Z' }),
    ]
    const locaux: DisplayMessage[] = [
      mkMessage({ id: 'm-2', conversationId: 'conv-B', createdAt: '2026-12-14T10:02:00.000Z', status: 'PENDING' }),
      mkMessage({ id: 'm-intrus-loc', conversationId: 'conv-A', createdAt: '2026-12-14T10:03:00.000Z', status: 'PENDING' }),
    ]

    const merged = fusionnerMessages(serveur, locaux, 'conv-B')
    expect(merged.map((m) => m.id)).toEqual(['m-1', 'm-2'])
    expect(merged[0].status).toBe('SENT')
    expect(merged[1].status).toBe('PENDING')
  })

  it('construit un payload avec destinataireId (sans conversationId) pour une conversation virtuelle hors-ligne direct-*', () => {
    const virtuel = construirePayloadEnvoiMessage('direct-parent-77', 'cid-1', 'Message hors-ligne')
    expect(virtuel).toEqual({
      clientMessageId: 'cid-1',
      content: 'Message hors-ligne',
      destinataireId: 'parent-77',
    })
    expect('conversationId' in virtuel).toBe(false)

    const reel = construirePayloadEnvoiMessage('conv-real-5', 'cid-2', 'Message normal')
    expect(reel).toEqual({
      clientMessageId: 'cid-2',
      content: 'Message normal',
      conversationId: 'conv-real-5',
    })
  })

  it('préserve l’aperçu lastMessage optimiste plus récent et déduplique les conversations direct-* après synchro', () => {
    const convLocaleAvecOptimiste = mkConversation({
      id: 'conv-1',
      lastMessage: {
        id: 'pending-1',
        content: 'Message envoyé à l’instant',
        createdAt: '2026-12-14T12:05:00.000Z',
        senderId: 'user-1',
      },
    })
    const convVirtuelleNonSync = mkConversation({
      id: 'direct-user-3',
      participants: [
        { id: 'user-1', firstName: 'Moi', lastName: 'User', role: 'TEACHER', staffTitle: null },
        { id: 'user-3', firstName: 'Claire', lastName: 'Ngo', role: 'PARENT', staffTitle: null },
      ],
      lastMessage: {
        id: 'pending-2',
        content: 'Premier message offline',
        createdAt: '2026-12-14T12:06:00.000Z',
        senderId: 'user-1',
      },
    })
    const convVirtuelleDejaSync = mkConversation({
      id: 'direct-user-2',
      lastMessage: {
        id: 'pending-3',
        content: 'Déjà synchro',
        createdAt: '2026-12-14T12:00:00.000Z',
        senderId: 'user-1',
      },
    })

    // Le serveur renvoie conv-1 avec lastMessage null (pas encore indexé / latence) + conv-real-2 avec user-2
    const serveur: ConversationSummary[] = [
      mkConversation({ id: 'conv-1', lastMessage: null }),
      mkConversation({
        id: 'conv-real-2',
        lastMessage: {
          id: 'srv-3',
          content: 'Déjà synchro',
          createdAt: '2026-12-14T12:00:01.000Z',
          senderId: 'user-1',
        },
      }),
    ]

    const fusion = fusionnerConversationsAvecOptimistes(serveur, [
      convLocaleAvecOptimiste,
      convVirtuelleNonSync,
      convVirtuelleDejaSync,
    ])

    // direct-user-2 doit être dédupliquée au profit de conv-real-2 ; direct-user-3 conservée ; conv-1 garde son aperçu
    expect(fusion.map((c) => c.id)).toEqual(['direct-user-3', 'conv-1', 'conv-real-2'])
    expect(fusion.find((c) => c.id === 'conv-1')?.lastMessage?.content).toBe('Message envoyé à l’instant')
  })

  it('n’incrémente jamais unreadCount pour ses propres messages et met à jour l’aperçu immédiatement', () => {
    const liste = [
      mkConversation({ id: 'conv-1', unreadCount: 0, lastMessage: null }),
      mkConversation({ id: 'conv-2', unreadCount: 1, lastMessage: null }),
    ]

    const apresMonMessage = appliquerMessageDansListeConversations(
      liste,
      { id: 'm-me', conversationId: 'conv-1', senderId: 'user-1', content: 'Salut', createdAt: '2026-12-14T13:00:00.000Z' },
      { currentUserId: 'user-1', selectedId: null },
    )
    expect(apresMonMessage[0].id).toBe('conv-1')
    expect(apresMonMessage[0].lastMessage?.content).toBe('Salut')
    expect(apresMonMessage[0].unreadCount).toBe(0)

    const apresMessageAutre = appliquerMessageDansListeConversations(
      apresMonMessage,
      { id: 'm-other', conversationId: 'conv-2', senderId: 'user-2', content: 'Réponse', createdAt: '2026-12-14T13:05:00.000Z' },
      { currentUserId: 'user-1', selectedId: 'conv-1' },
    )
    expect(apresMessageAutre[0].id).toBe('conv-2')
    expect(apresMessageAutre[0].unreadCount).toBe(2)
  })

  it('calcule l’écart en jours calendaires (hier 23h30 -> aujourd’hui 08h00 = 1 jour, jamais 0)', () => {
    const hierSoir = new Date(2026, 11, 13, 23, 30, 0)
    const ceMatin = new Date(2026, 11, 14, 8, 0, 0)
    expect(calculerEcartJoursCalendaire(hierSoir, ceMatin)).toBe(1)
    expect(calculerEcartJoursCalendaire(ceMatin, ceMatin)).toBe(0)
  })

  it('syncEngine réconcilie une conversation virtuelle direct-* envoyée via destinataireId', async () => {
    let seq = 1
    const actions: PendingAction[] = []
    const events: Array<{ name: string; detail?: unknown }> = []
    const updatedStatuses: Array<{ id: string; status: string }> = []

    const engine = createSyncEngine({
      fetchFn: async () =>
        new Response(JSON.stringify({ success: true, data: { id: 'cid-offline-1', conversationId: 'conv-real-99' } }), {
          status: 201,
        }),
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
          createdAt: Date.now(),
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
      saveConflict: async () => {},
      updateMessageStatus: async (id, status) => {
        updatedStatuses.push({ id, status })
      },
      isOnline: () => true,
      now: () => Date.now(),
      dispatchEvent: (name, detail) => events.push({ name, detail }),
    })

    await engine.enqueue({
      type: 'MESSAGE_SEND',
      endpoint: '/api/v2/messagerie/messages',
      method: 'POST',
      payload: construirePayloadEnvoiMessage('direct-parent-99', 'cid-offline-1', 'Bonjour hors-ligne'),
      idempotencyKey: 'cid-offline-1',
    })

    const synced = await engine.runSync()
    expect(synced).toBe(1)
    expect(updatedStatuses).toEqual([{ id: 'cid-offline-1', status: 'SENT' }])

    const reconcileEvent = events.find((e) => e.name === 'zekoulabia:conversations-synced')
    expect(reconcileEvent?.detail).toEqual({
      virtualConversationId: 'direct-parent-99',
      realConversationId: 'conv-real-99',
    })
  })
})

