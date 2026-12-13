'use client'

import { useEffect, useState } from 'react'
import { WifiOff, RefreshCw, ArrowLeft } from 'lucide-react'

const ROLE_DEST: Record<string, string> = {
  ADMIN: '/admin/dashboard',
  STAFF: '/staff/dashboard',
  TEACHER: '/teacher/dashboard',
  STUDENT: '/student/dashboard',
  PARENT: '/parent/dashboard',
}

export default function OfflineFallbackPage() {
  const [dashboardPath, setDashboardPath] = useState<string | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem('zekoulabia_user')
      if (raw) {
        const parsed = JSON.parse(raw) as { role?: string }
        if (parsed.role && ROLE_DEST[parsed.role]) {
          setDashboardPath(ROLE_DEST[parsed.role])
        }
      }
    } catch {
      // ignore
    }
  }, [])

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'var(--bg)',
        color: 'var(--text)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          background: 'var(--surface)',
          border: '1.5px solid var(--border)',
          borderRadius: 18,
          padding: 28,
          textAlign: 'center',
          boxShadow: '0 12px 32px rgba(0,0,0,0.08)',
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            background: 'var(--red-light)',
            color: 'var(--red)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
          }}
        >
          <WifiOff size={26} strokeWidth={2.2} />
        </div>
        <h1 style={{ fontSize: 21, fontWeight: 800, margin: '0 0 8px', color: 'var(--text)' }}>
          Connexion indisponible
        </h1>
        <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text3)', margin: '0 0 22px' }}>
          Cette page n’a pas encore été mise en cache sur cet appareil. Vérifiez votre connexion ou retournez sur votre tableau de bord déjà chargé hors ligne.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {dashboardPath && (
            <button
              type="button"
              onClick={() => { window.location.href = dashboardPath }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '11px 16px',
                borderRadius: 11,
                border: 'none',
                background: 'var(--primary)',
                color: '#fff',
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <ArrowLeft size={16} />
              Retour au tableau de bord
            </button>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '11px 16px',
              borderRadius: 11,
              border: '1px solid var(--border)',
              background: 'var(--bg2)',
              color: 'var(--text)',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <RefreshCw size={15} />
            Réessayer
          </button>
        </div>
      </div>
    </main>
  )
}

