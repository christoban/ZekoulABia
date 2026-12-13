'use client'

import { useState, useEffect, useRef } from 'react'
import { Wifi, WifiOff, RefreshCw, Loader2, CheckCircle2, Trash2, RotateCcw, AlertTriangle, Lock } from 'lucide-react'
import { useSyncQueue } from '@/hooks/useSyncQueue'
import { getPendingActions, type PendingAction } from '@/lib/offline/db'

interface Props {
  namespace?: 'staff' | 'teacher' | 'admin' | 'parent' | 'student' | 'common'
  onToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
}

export default function OfflineSyncButtonPopover({ onToast }: Props) {
  const {
    pendingCount,
    failedCount,
    conflictCount,
    syncing,
    sessionPaused,
    isOnline,
    syncQueue,
    retryAction,
    retryAllFailed,
    removeAction,
  } = useSyncQueue()
  const [open, setOpen] = useState(false)
  const [actions, setActions] = useState<PendingAction[]>([])
  const containerRef = useRef<HTMLDivElement>(null)

  const totalBadge = pendingCount + failedCount + conflictCount

  useEffect(() => {
    if (open) {
      getPendingActions().then(setActions).catch(() => {})
    }
  }, [open, pendingCount, failedCount, conflictCount, syncing])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const handleSync = async () => {
    if (!isOnline) {
      onToast?.('Aucune connexion internet', 'error')
      return
    }
    await syncQueue()
    onToast?.('Synchronisation terminée', 'success')
    setActions(await getPendingActions())
  }

  const handleRetryOne = async (id: number) => {
    if (!isOnline) {
      onToast?.('Connexion requise pour réessayer', 'warning')
      return
    }
    await retryAction(id)
    setActions(await getPendingActions())
  }

  const handleRetryAll = async () => {
    if (!isOnline) {
      onToast?.('Connexion requise pour réessayer', 'warning')
      return
    }
    await retryAllFailed()
    setActions(await getPendingActions())
  }

  const handleDelete = async (id: number) => {
    await removeAction(id)
    setActions((prev) => prev.filter((a) => a.id !== id))
    onToast?.('Action supprimée de la file', 'info')
  }

  const hasIssue = failedCount > 0 || conflictCount > 0 || sessionPaused

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        title={
          isOnline
            ? `En ligne · ${totalBadge} action(s) en file`
            : `Hors ligne · ${totalBadge} action(s) enregistrée(s)`
        }
        aria-label="État de synchronisation hors-ligne"
        className="h-[34px] px-2 md:h-9 md:px-2.5"
        style={{
          borderRadius: 9,
          background: !isOnline
            ? 'var(--red-light)'
            : hasIssue
            ? 'var(--red-light)'
            : pendingCount > 0
            ? 'var(--amber-light)'
            : 'var(--bg2)',
          border: `1px solid ${
            !isOnline || hasIssue ? 'var(--red)' : pendingCount > 0 ? 'var(--amber)' : 'var(--border)'
          }`,
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          cursor: 'pointer',
          color: !isOnline || hasIssue ? 'var(--red)' : pendingCount > 0 ? 'var(--amber)' : 'var(--text2)',
          fontSize: 13,
          fontWeight: 700,
          fontFamily: 'inherit',
          transition: 'all 0.15s ease',
        }}
      >
        {syncing ? (
          <Loader2 size={16} className="animate-spin" />
        ) : !isOnline ? (
          <WifiOff size={16} />
        ) : hasIssue ? (
          <AlertTriangle size={16} />
        ) : (
          <Wifi size={16} />
        )}

        <span className="hidden sm:inline">
          {!isOnline
            ? 'Hors ligne'
            : sessionPaused
            ? 'Reconnexion requise'
            : totalBadge > 0
            ? `${totalBadge} en file`
            : 'En ligne'}
        </span>

        {totalBadge > 0 && (
          <span
            style={{
              background: hasIssue ? 'var(--red)' : 'var(--amber)',
              color: 'white',
              borderRadius: 10,
              fontSize: 11,
              fontWeight: 800,
              padding: '1px 6px',
              lineHeight: 1,
            }}
          >
            {totalBadge}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-x-3 top-[58px] mx-auto w-auto max-w-[360px] md:absolute md:inset-x-auto md:top-[calc(100%+8px)] md:right-0 md:w-[340px]"
          style={{
            maxHeight: 'min(430px, calc(100dvh - 80px))',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 14,
            boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
            zIndex: 60,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--border)',
              background: 'var(--bg2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {isOnline ? <Wifi size={16} color="var(--green)" /> : <WifiOff size={16} color="var(--red)" />}
              <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text)' }}>
                {isOnline ? 'Connexion établie' : 'Mode hors ligne'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {isOnline && failedCount > 0 && (
                <button
                  type="button"
                  onClick={handleRetryAll}
                  disabled={syncing}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 9px',
                    borderRadius: 8,
                    background: 'var(--amber)',
                    color: 'white',
                    border: 'none',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: syncing ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <RotateCcw size={12} />
                  Réessayer
                </button>
              )}
              {isOnline && pendingCount > 0 && !sessionPaused && (
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={syncing}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 10px',
                    borderRadius: 8,
                    background: 'var(--green)',
                    color: 'white',
                    border: 'none',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: syncing ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {syncing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  {syncing ? 'Sync...' : 'Synchroniser'}
                </button>
              )}
            </div>
          </div>

          {sessionPaused && (
            <div
              style={{
                padding: '10px 14px',
                background: 'var(--amber-light)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--amber)', fontWeight: 700 }}>
                <Lock size={14} />
                <span>Session expirée : vos actions sont sauvegardées. Reconnectez-vous pour les envoyer.</span>
              </div>
              <button
                type="button"
                onClick={() => { window.location.href = '/login?reauth=1' }}
                style={{
                  padding: '4px 10px',
                  borderRadius: 7,
                  background: 'var(--amber)',
                  color: '#fff',
                  border: 'none',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Reconnecter
              </button>
            </div>
          )}

          <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
            {actions.length === 0 ? (
              <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text3)' }}>
                <CheckCircle2 size={36} color="var(--green)" style={{ margin: '0 auto 8px' }} />
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>Tout est à jour !</div>
                <div style={{ fontSize: 12, marginTop: 2 }}>Aucune modification en attente d’envoi.</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Actions stockées en local ({actions.length})
                </div>
                {actions.map((action) => (
                  <div
                    key={action.id}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      background: 'var(--bg)',
                      border: `1px solid ${action.status === 'FAILED' ? 'var(--red)' : action.status === 'CONFLICT' ? 'var(--amber)' : 'var(--border)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="truncate" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>
                          {action.type}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 8,
                            background:
                              action.status === 'FAILED'
                                ? 'var(--red-light)'
                                : action.status === 'CONFLICT'
                                ? 'var(--purple-light)'
                                : 'var(--amber-light)',
                            color:
                              action.status === 'FAILED'
                                ? 'var(--red)'
                                : action.status === 'CONFLICT'
                                ? 'var(--purple)'
                                : 'var(--amber)',
                          }}
                        >
                          {action.status}
                        </span>
                      </div>
                      <div className="truncate" style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text3)' }}>
                        {action.endpoint}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {action.status === 'FAILED' && isOnline && (
                        <button
                          type="button"
                          onClick={() => handleRetryOne(action.id!)}
                          title="Réessayer cette action"
                          style={{
                            background: 'var(--amber-light)',
                            border: 'none',
                            color: 'var(--amber)',
                            cursor: 'pointer',
                            padding: 5,
                            borderRadius: 6,
                          }}
                        >
                          <RotateCcw size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(action.id!)}
                        title="Supprimer cette action"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--red)',
                          cursor: 'pointer',
                          padding: 4,
                          borderRadius: 6,
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
