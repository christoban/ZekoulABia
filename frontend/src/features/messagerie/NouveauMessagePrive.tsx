'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { ArrowLeft, Search, Send, User, Users, GraduationCap } from 'lucide-react'
import { fetchApi } from '@/lib/fetchApi'
import { useT } from '@/lib/i18n'
import type { ContactUser, ConversationSummary } from './types'

import { getCachedData, putCachedData, putCachedMessage } from '@/lib/offline/db'
import { useSyncQueue } from '@/hooks/useSyncQueue'

interface Props {
  onCreated: (conversationId: string, optimisticConversation?: ConversationSummary) => void
  onCancel: () => void
  /** Les conversations déjà chargées — pour afficher les canaux de groupe accessibles */
  conversations?: ConversationSummary[]
  /** Quand on clique sur un canal de groupe, on ouvre directement la conversation */
  onSelectConversation?: (id: string) => void
  currentUser?: { id: string; role: string } | null
}

/** Couleur déterministe basée sur l'id */
function avatarColor(id: string): string {
  const colors = [
    'linear-gradient(135deg, #6366f1, #8b5cf6)',
    'linear-gradient(135deg, #3b82f6, #06b6d4)',
    'linear-gradient(135deg,var(--primary),var(--primary-hover))',
    'linear-gradient(135deg, #f59e0b, #f97316)',
    'linear-gradient(135deg, #ec4899, #f43f5e)',
    'linear-gradient(135deg, #8b5cf6, #ec4899)',
    'linear-gradient(135deg,var(--primary),var(--blue))',
    'linear-gradient(135deg, #f97316, #ef4444)',
  ]
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

export default function NouveauMessagePrive({ onCreated, onCancel, conversations, onSelectConversation, currentUser }: Props) {
  const t = useT('common')
  const { addToQueue, syncQueue, isOnline } = useSyncQueue()
  const [recherche, setRecherche] = useState('')
  const [resultats, setResultats] = useState<ContactUser[]>([])
  const [loading, setLoading] = useState(false)
  const [destinataire, setDestinataire] = useState<ContactUser | null>(null)
  const [contenu, setContenu] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [aEffectueRecherche, setAEffectueRecherche] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Canaux de groupe accessibles (extraits des conversations déjà chargées)
  const canaux = (conversations ?? []).filter(
    (c) => c.type === 'CLASS_CHANNEL' || c.type === 'PARENT_CHANNEL'
  )

  // Recherche textuelle côté serveur avec debounce et repli hors-ligne multi-rôles
  const rechercherContacts = useCallback(async (q: string) => {
    const terme = q.trim()
    if (terme.length < 2) {
      setResultats([])
      setAEffectueRecherche(false)
      return
    }
    setLoading(true)
    const contactsCacheKey = currentUser?.id ? `messagerie:contacts:${currentUser.id}` : 'messagerie:contacts'
    try {
      if (isOnline && (typeof navigator === 'undefined' || navigator.onLine)) {
        const res = await fetchApi(`/api/v2/messagerie/contacts?q=${encodeURIComponent(terme)}`)
        const data = await res.json()
        if (data.success && Array.isArray(data.data)) {
          const found = data.data as ContactUser[]
          setResultats(found)
          // Fusionner dans le cache local contacts (accessible hors-ligne pour tous les rôles)
          const existing = (await getCachedData<ContactUser[]>(contactsCacheKey).catch(() => null))?.data ?? []
          const byId = new Map<string, ContactUser>()
          for (const c of [...existing, ...found]) byId.set(c.id, c)
          await putCachedData(contactsCacheKey, Array.from(byId.values()).slice(0, 200)).catch(() => {})
          setLoading(false)
          setAEffectueRecherche(true)
          return
        }
      }
    } catch { /* silencieux — bascule sur le cache */ }

    // Repli multi-sources : cache contacts du rôle + participants des conversations + admin:users:ALL
    try {
      const pool = new Map<string, ContactUser>()
      for (const conv of conversations ?? []) {
        for (const p of conv.participants ?? []) {
          if (p.id && p.id !== currentUser?.id) {
            pool.set(p.id, { id: p.id, firstName: p.firstName ?? '', lastName: p.lastName ?? '', role: p.role ?? 'USER', staffTitle: p.staffTitle ?? null })
          }
        }
      }
      const cachedContacts = await getCachedData<ContactUser[]>(contactsCacheKey).catch(() => null)
      for (const c of cachedContacts?.data ?? []) {
        if (c.id && c.id !== currentUser?.id) pool.set(c.id, c)
      }
      interface CachedUserItem { id: string; firstName?: string; lastName?: string; email?: string; role?: string }
      const cachedUsers = await getCachedData<CachedUserItem[]>('admin:users:ALL').catch(() => null)
      for (const u of cachedUsers?.data ?? []) {
        if (u.id && u.id !== currentUser?.id && !pool.has(u.id)) {
          pool.set(u.id, { id: u.id, firstName: u.firstName || '', lastName: u.lastName || '', role: u.role || 'USER', staffTitle: null })
        }
      }
      const lower = terme.toLowerCase()
      const filtres = Array.from(pool.values())
        .filter((u) => `${u.firstName} ${u.lastName} ${u.role}`.toLowerCase().includes(lower))
        .slice(0, 20)
      setResultats(filtres)
    } catch { /* silencieux */ }
    finally {
      setLoading(false)
      setAEffectueRecherche(true)
    }
  }, [conversations, currentUser?.id, isOnline])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (recherche.trim().length < 2) {
      setResultats([])
      setAEffectueRecherche(false)
      return
    }
    debounceRef.current = setTimeout(() => void rechercherContacts(recherche), 300)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [recherche, rechercherContacts])

  const handleEnvoyer = async () => {
    if (!destinataire || !contenu.trim() || envoi) return
    setEnvoi(true)
    setErreur(null)
    const clientMessageId = crypto.randomUUID()
    const myId = currentUser?.id || (() => {
      try {
        if (typeof window !== 'undefined') {
          const raw = localStorage.getItem('zekoulabia_user')
          if (raw) return JSON.parse(raw)?.userId || JSON.parse(raw)?.id || ''
        }
      } catch {}
      return ''
    })()

    // Vérifier si une conversation directe existe déjà avec ce destinataire
    const existante = conversations?.find((c) =>
      c.type === 'PRIVATE' &&
      Array.isArray(c.participants) &&
      c.participants.some((p) => p.id === destinataire.id)
    )

    const convId = existante ? existante.id : `direct-${destinataire.id}`
    const trimmed = contenu.trim()
    const nowIso = new Date().toISOString()
    const optimisticConv: ConversationSummary = existante
      ? {
          ...existante,
          lastMessage: { id: clientMessageId, content: trimmed, createdAt: nowIso, senderId: myId },
          unreadCount: 0,
        }
      : {
          id: convId,
          type: 'PRIVATE',
          name: null,
          classId: null,
          announcementsOnly: false,
          participants: [
            ...(myId ? [{ id: myId, firstName: '', lastName: '', role: currentUser?.role ?? 'USER', staffTitle: null }] : []),
            { id: destinataire.id, firstName: destinataire.firstName, lastName: destinataire.lastName, role: destinataire.role, staffTitle: destinataire.staffTitle ?? null },
          ],
          lastMessage: { id: clientMessageId, content: trimmed, createdAt: nowIso, senderId: myId },
          unreadCount: 0,
        }
    const reqPayload = existante
      ? { clientMessageId, content: trimmed, conversationId: existante.id }
      : { clientMessageId, content: trimmed, destinataireId: destinataire.id }

    const enqueueFallback = async () => {
      await putCachedMessage({ id: clientMessageId, conversationId: convId, senderId: myId, content: trimmed, createdAt: Date.now(), status: 'PENDING' }).catch(() => {})
      await addToQueue({ type: 'MESSAGE_SEND', endpoint: '/api/v2/messagerie/messages', method: 'POST', payload: reqPayload, idempotencyKey: clientMessageId }).catch(() => {})
    }

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      await enqueueFallback()
      setEnvoi(false)
      onCreated(convId, optimisticConv)
      return
    }

    // En ligne : envoi direct unique avec Idempotency-Key (zéro double envoi), repli file sur erreur/timeout
    try {
      const controller = new AbortController()
      const tId = setTimeout(() => controller.abort(), 4000)
      const response = await fetchApi('/api/v2/messagerie/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': clientMessageId },
        body: JSON.stringify(reqPayload),
        signal: controller.signal,
      }).finally(() => clearTimeout(tId))
      const payload = await response.json()
      if (response.ok && payload.success && payload.data?.conversationId) {
        const realId = String(payload.data.conversationId)
        onCreated(realId, { ...optimisticConv, id: realId })
        return
      }
      await enqueueFallback()
      onCreated(convId, optimisticConv)
    } catch {
      await enqueueFallback()
      onCreated(convId, optimisticConv)
    } finally {
      setEnvoi(false)
      void syncQueue().catch(() => {})
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* En-tête */}
      <div style={{
        padding: '10px 12px', borderBottom: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', gap: 10,
        background: 'var(--surface)', flexShrink: 0,
      }}>
        <button type="button" onClick={onCancel} style={{
          border: 'none', background: 'transparent', color: 'var(--text2)',
          cursor: 'pointer', display: 'inline-flex', padding: 4, borderRadius: 8,
        }}>
          <ArrowLeft size={20} />
        </button>
        <div style={{
          width: 38, height: 38, borderRadius: 12, flexShrink: 0,
          background: 'linear-gradient(135deg,var(--primary),var(--primary-hover))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'white',
        }}>
          <Send size={16} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
            {t('messagerie.new_message') ?? 'Nouveau message'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)' }}>
            {destinataire
              ? `${t('messagerie.to') ?? 'À'} ${destinataire.firstName} ${destinataire.lastName}`
              : (t('messagerie.select_recipient') ?? 'Sélectionnez un destinataire')}
          </div>
        </div>
      </div>

      {!destinataire ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          {/* Barre de recherche contacts */}
          <div style={{ padding: '12px 12px 8px', flexShrink: 0 }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)' }} />
              <input
                value={recherche}
                onChange={(event) => setRecherche(event.target.value)}
                placeholder={t('messagerie.search_contact') ?? 'Rechercher un contact...'}
                autoFocus
                style={{
                  width: '100%', padding: '9px 12px 9px 34px', borderRadius: 12,
                  border: '1.5px solid var(--border)', background: 'var(--bg)',
                  color: 'var(--text)', fontSize: 13, fontWeight: 500,
                  outline: 'none', fontFamily: 'inherit',
                }}
              />
            </div>
            {recherche.trim().length > 0 && recherche.trim().length < 2 && (
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4, paddingLeft: 4 }}>
                {t('messagerie.search_contact_hint') ?? 'Tapez au moins 2 caractères...'}
              </div>
            )}
          </div>

          {/* Liste scrollable */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0 6px 8px' }}>
            {/* Section canaux de groupe (quand pas de recherche active) */}
            {!recherche.trim() && canaux.length > 0 && (
              <>
                <div style={{
                  padding: '6px 10px 4px', fontSize: 10.5, fontWeight: 700,
                  textTransform: 'uppercase', letterSpacing: 0.8,
                  color: 'var(--text3)',
                }}>
                  {t('messagerie.channels_accessible') ?? 'Canaux de groupe'}
                </div>
                {canaux.map((canal) => (
                  <button
                    key={canal.id}
                    type="button"
                    onClick={() => onSelectConversation?.(canal.id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      width: '100%', textAlign: 'left',
                      padding: '10px 10px', borderRadius: 14, border: 'none',
                      background: 'transparent', cursor: 'pointer', marginBottom: 2,
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg2, rgba(0,0,0,0.04))' }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                  >
                    <div style={{
                      width: 42, height: 42, borderRadius: 14, flexShrink: 0,
                      background: 'var(--bg2)', border: '1.5px solid var(--border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: 'var(--text3)',
                    }}>
                      {canal.type === 'CLASS_CHANNEL' ? <GraduationCap size={18} /> : <Users size={18} />}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>
                        {canal.name ?? 'Canal'}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text3)', marginTop: 1 }}>
                        {canal.type === 'CLASS_CHANNEL'
                          ? (t('messagerie.class_channel') ?? 'Canal de classe')
                          : (t('messagerie.parent_channel') ?? 'Canal parents')}
                      </div>
                    </div>
                  </button>
                ))}
              </>
            )}

            {/* Résultats de recherche */}
            {recherche.trim().length >= 2 && (
              <>
                {loading ? (
                  <div style={{ padding: 32, textAlign: 'center', color: 'var(--text3)', fontSize: 13 }}>
                    <div className="animate-pulse" style={{ width: 32, height: 32, margin: '0 auto 12px', borderRadius: '50%', background: 'var(--border)' }} />
                    {t('messagerie.loading') ?? 'Chargement...'}
                  </div>
                ) : resultats.length === 0 && aEffectueRecherche ? (
                  <div style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}>
                    <User size={28} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                    <div style={{ fontSize: 13 }}>
                      {t('messagerie.no_search_results') ?? 'Aucun contact trouvé'}
                    </div>
                  </div>
                ) : resultats.map((contact) => {
                  const initiales = `${contact.firstName?.[0] ?? ''}${contact.lastName?.[0] ?? ''}`.toUpperCase()
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => setDestinataire(contact)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12,
                        width: '100%', textAlign: 'left',
                        padding: '10px 10px', borderRadius: 14, border: 'none',
                        background: 'transparent', cursor: 'pointer', marginBottom: 2,
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg2, rgba(0,0,0,0.04))' }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                    >
                      {/* Avatar */}
                      <div style={{
                        width: 42, height: 42, borderRadius: 14, flexShrink: 0,
                        background: avatarColor(contact.id),
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: 'white', fontWeight: 800, fontSize: 14, letterSpacing: 0.5,
                      }}>
                        {initiales}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>
                          {contact.firstName} {contact.lastName}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text3)', marginTop: 1 }}>
                          {contact.role === 'STAFF' && contact.staffTitle
                            ? contact.staffTitle
                            : (t(`messagerie.role_options.${contact.role.toLowerCase()}`) ?? contact.role)}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </>
            )}

            {/* État initial : pas de recherche et pas de canaux */}
            {!recherche.trim() && canaux.length === 0 && (
              <div style={{ padding: 32, textAlign: 'center', color: 'var(--text3)' }}>
                <Search size={28} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                <div style={{ fontSize: 13 }}>
                  {t('messagerie.search_contact_hint') ?? 'Tapez au moins 2 caractères pour rechercher un contact'}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Destinataire sélectionné */}
          <div style={{ padding: '10px 12px', flexShrink: 0 }}>
            <div style={{
              padding: '10px 14px', borderRadius: 14,
              background: 'linear-gradient(135deg, rgba(16,185,129,0.08), rgba(5,150,105,0.06))',
              border: '1px solid rgba(16,185,129,0.2)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 12, flexShrink: 0,
                  background: avatarColor(destinataire.id),
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'white', fontWeight: 800, fontSize: 13,
                }}>
                  {`${destinataire.firstName?.[0] ?? ''}${destinataire.lastName?.[0] ?? ''}`.toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>
                    {destinataire.firstName} {destinataire.lastName}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)' }}>
                    {destinataire.role === 'STAFF' && destinataire.staffTitle
                      ? destinataire.staffTitle
                      : (t(`messagerie.role_options.${destinataire.role.toLowerCase()}`) ?? destinataire.role)}
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setDestinataire(null)} style={{
                border: 'none', background: 'rgba(16,185,129,0.15)',
                color: 'var(--primary)', fontWeight: 700, cursor: 'pointer',
                padding: '5px 12px', borderRadius: 8, fontSize: 12,
              }}>
                {t('messagerie.change_contact') ?? 'Changer'}
              </button>
            </div>
          </div>

          {/* Zone de rédaction */}
          <div style={{
            flex: 1, display: 'flex', flexDirection: 'column', padding: '0 12px',
            minHeight: 0,
          }}>
            {erreur && (
              <div style={{
                marginBottom: 10, padding: '8px 12px', borderRadius: 12,
                background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)',
                color: 'var(--red, #ef4444)', fontSize: 12.5, fontWeight: 600,
              }}>
                {erreur}
              </div>
            )}

            <textarea
              value={contenu}
              onChange={(event) => setContenu(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && contenu.trim()) { event.preventDefault(); handleEnvoyer() } }}
              placeholder={t('messagerie.write_message') ?? 'Écrire votre message...'}
              rows={5}
              style={{
                width: '100%', flex: 1, minHeight: 80, padding: '12px 14px',
                borderRadius: 16, border: '1.5px solid var(--border)',
                background: 'var(--bg)', color: 'var(--text)',
                resize: 'none', fontSize: 13.5, lineHeight: 1.5,
                fontFamily: 'inherit', outline: 'none',
              }}
            />
          </div>

          {/* Bouton envoyer — collé en bas */}
          <div style={{
            padding: '10px 12px', flexShrink: 0,
            display: 'flex', justifyContent: 'flex-end',
          }}>
            <button
              type="button"
              onClick={handleEnvoyer}
              disabled={!contenu.trim() || envoi}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '10px 20px', borderRadius: 14, border: 'none',
                background: contenu.trim() && !envoi
                  ? 'linear-gradient(135deg,var(--primary),var(--primary-hover))'
                  : 'var(--bg2)',
                color: contenu.trim() && !envoi ? 'white' : 'var(--text3)',
                fontWeight: 700, fontSize: 13.5,
                cursor: contenu.trim() && !envoi ? 'pointer' : 'default',
                transition: 'all 0.2s',
              }}
            >
              <Send size={15} />
              {envoi ? (t('messagerie.sending') ?? 'Envoi...') : (t('messagerie.send') ?? 'Envoyer')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
