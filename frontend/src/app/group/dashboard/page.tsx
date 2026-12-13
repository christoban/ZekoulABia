'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, Lock, LogOut, Plus, Wifi, WifiOff } from 'lucide-react'
import ZekoulLogo from '@/components/brand/ZekoulLogo'
import ThemeToggle from '@/components/ThemeToggle'
import GroupPortalSwitcher, { type ManagedCompartmentOption } from '@/features/school-group/GroupPortalSwitcher'
import { deleteCachedData, getCachedData, putCachedData } from '@/lib/offline/db'
import { clearOfflineVault, getOfflineVaultMeta, setOfflineVaultLocked } from '@/lib/offline/offlineVault'
import SectionGroupOverview, { type KpisGroupe } from './_components/SectionGroupOverview'
import SectionGroupSchools, { type EcoleMembre } from './_components/SectionGroupSchools'
import SectionGroupTransfers from './_components/SectionGroupTransfers'
import GroupMfaSettings from './_components/GroupMfaSettings'
import AddCompartmentModal from './_components/AddCompartmentModal'

const API_BASE = ''
const CACHE_OWNER_KEY = 'group_portal:owner'
const CACHE_KPIS_KEY = 'group_portal:kpis'
const CACHE_SCHOOLS_KEY = 'group_portal:schools'

type GroupOwner = {
  id: string
  email: string
  name: string
  groupId: string | null
  groupName?: string | null
  groupStatus?: string | null
  schoolIds: string[]
  managedSchools?: ManagedCompartmentOption[]
}

export default function GroupDashboardPage() {
  const router = useRouter()
  const [owner, setOwner] = useState<GroupOwner | null>(null)
  const [kpis, setKpis] = useState<KpisGroupe | null>(null)
  const [schools, setSchools] = useState<EcoleMembre[]>([])
  const [loading, setLoading] = useState(true)
  const [fromCache, setFromCache] = useState(false)
  const [cachedAt, setCachedAt] = useState<number | null>(null)
  const [isOnline, setIsOnline] = useState(true)
  const [offlineNoCache, setOfflineNoCache] = useState(false)
  const [tab, setTab] = useState<'overview' | 'transfers' | 'security'>('overview')
  const [addCompOpen, setAddCompOpen] = useState(false)
  const [bannerMsg, setBannerMsg] = useState<{ text: string; url?: string; type: 'success' | 'error' } | null>(null)

  const restoreFromCache = useCallback(async (): Promise<boolean> => {
    const vault = getOfflineVaultMeta('group')
    if (vault?.locked) {
      router.replace('/group/login')
      return false
    }
    const [cachedOwner, cachedKpis, cachedSchools] = await Promise.all([
      getCachedData<GroupOwner>(CACHE_OWNER_KEY),
      getCachedData<KpisGroupe>(CACHE_KPIS_KEY),
      getCachedData<EcoleMembre[]>(CACHE_SCHOOLS_KEY),
    ])
    if (!cachedOwner?.data) return false
    setOwner(cachedOwner.data)
    if (cachedKpis?.data) setKpis(cachedKpis.data)
    if (cachedSchools?.data) setSchools(cachedSchools.data)
    setFromCache(true)
    setCachedAt(cachedOwner.cachedAt)
    return true
  }, [router])

  const loadData = useCallback(async () => {
    setOfflineNoCache(false)
    const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine
    setIsOnline(onlineNow)

    if (!onlineNow) {
      const ok = await restoreFromCache()
      if (!ok) setOfflineNoCache(true)
      setLoading(false)
      return
    }

    try {
      const res = await fetch(`${API_BASE}/api/v2/group/auth/me`, { credentials: 'include' })
      if (res.status === 401 || res.status === 403) {
        router.replace('/group/login')
        return
      }
      const data = await res.json()
      if (!res.ok || !data.success || !data.data) {
        router.replace('/group/login')
        return
      }
      const ownerData = data.data as GroupOwner
      setOwner(ownerData)
      void putCachedData(CACHE_OWNER_KEY, ownerData)

      const [kpisRes, schoolsRes] = await Promise.all([
        fetch(`${API_BASE}/api/v2/group/dashboard/kpis`, { credentials: 'include' }),
        fetch(`${API_BASE}/api/v2/group/dashboard/schools`, { credentials: 'include' }),
      ])
      const kpisData = await kpisRes.json()
      const schoolsData = await schoolsRes.json()
      if (kpisData.success) {
        setKpis(kpisData.data)
        void putCachedData(CACHE_KPIS_KEY, kpisData.data)
      }
      if (schoolsData.success) {
        setSchools(schoolsData.data)
        void putCachedData(CACHE_SCHOOLS_KEY, schoolsData.data)
      }
      setFromCache(false)
      setCachedAt(Date.now())
    } catch {
      const ok = await restoreFromCache()
      if (!ok) setOfflineNoCache(true)
    } finally {
      setLoading(false)
    }
  }, [restoreFromCache, router])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      void loadData()
    }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [loadData])

  const handleLock = () => {
    setOfflineVaultLocked(true, 'group')
    router.replace('/group/login')
  }

  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE}/api/v2/group/auth/logout`, { method: 'POST', credentials: 'include' })
    } catch {
      // Hors-ligne : on purge quand même l'état local
    }
    clearOfflineVault('group')
    await Promise.all([
      deleteCachedData(CACHE_OWNER_KEY),
      deleteCachedData(CACHE_KPIS_KEY),
      deleteCachedData(CACHE_SCHOOLS_KEY),
    ]).catch(() => {})
    router.replace('/group/login')
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
        <div style={{ width: 32, height: 32, border: '3px solid var(--border2)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  if (offlineNoCache) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
        <div style={{ maxWidth: 420, width: '100%', background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 16, padding: 26, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 800, color: 'var(--text)' }}>Première connexion en ligne requise</h2>
          <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text3)', lineHeight: 1.5 }}>
            Aucune donnée locale n&apos;est encore en cache pour votre Groupe Scolaire sur cet appareil. Connectez-vous une fois en ligne pour activer la consultation hors-ligne.
          </p>
          <button type="button" onClick={() => router.replace('/group/login')} style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            Aller à la connexion
          </button>
        </div>
      </div>
    )
  }

  if (!owner) return null

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
      <header className="px-4 py-3 sm:px-8 sm:py-4" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface)', borderBottom: '1px solid var(--border)', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flexWrap: 'wrap' }}>
          <ZekoulLogo variant="horizontal" surface="auto" height={32} priority />
          <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: 12, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--text)' }}>
              {owner.groupName || 'Groupe Scolaire'}
            </div>
            <div className="truncate max-w-[220px] sm:max-w-none" style={{ fontSize: 12.5, color: 'var(--text2)' }}>
              {owner.name} — {owner.email}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold"
            style={{
              background: isOnline ? 'var(--green-light)' : 'var(--red-light)',
              color: isOnline ? 'var(--green)' : 'var(--red)',
              border: `1px solid ${isOnline ? 'var(--green)' : 'var(--red)'}`,
            }}
          >
            {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span className="hidden sm:inline">{isOnline ? 'En ligne' : 'Hors ligne'}</span>
          </span>

          <GroupPortalSwitcher
            mode="from-group"
            managedSchools={owner.managedSchools ?? []}
            onError={(msg) => setBannerMsg({ text: msg, type: 'error' })}
          />

          <ThemeToggle />

          <button
            type="button"
            onClick={handleLock}
            title="Verrouiller la session (conserve vos données hors-ligne)"
            className="px-2.5 py-2 rounded-[10px] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--bg2)', border: '1px solid var(--border)', color: 'var(--text2)', fontFamily: 'inherit' }}
          >
            <Lock size={14} />
            <span className="hidden sm:inline">Verrouiller</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="px-3 py-2 rounded-[10px] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'none', border: '1.5px solid var(--border2)', color: 'var(--text2)', fontFamily: 'inherit' }}
          >
            <LogOut size={14} />
            <span>Déconnexion</span>
          </button>
        </div>
      </header>

      <div className="px-4 sm:px-8" style={{ maxWidth: 1100, margin: '0 auto' }}>
        <div className="flex items-center justify-between gap-2 pt-4 flex-wrap">
          <div className="overflow-x-auto flex gap-1">
            {(['overview', 'transfers', 'security'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className="whitespace-nowrap shrink-0"
                style={{
                  padding: '10px 16px',
                  border: 'none',
                  borderRadius: '10px 10px 0 0',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontWeight: 700,
                  fontSize: 13.5,
                  background: tab === t ? 'var(--surface)' : 'transparent',
                  color: tab === t ? 'var(--primary)' : 'var(--text2)',
                }}
              >
                {t === 'overview' ? "Vue d'ensemble" : t === 'transfers' ? 'Transferts' : 'Sécurité & 2FA'}
              </button>
            ))}
          </div>

          {owner.groupStatus !== 'PENDING_APPROVAL' && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => setAddCompOpen(true)}
              title={!isOnline ? 'Connexion internet requise pour créer un compartiment' : undefined}
              className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-white border-none inline-flex items-center gap-1.5 cursor-pointer mb-2"
              style={{ background: 'var(--primary)', opacity: isOnline ? 1 : 0.55 }}
            >
              <Plus size={14} /> Ajouter un compartiment
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-5 sm:p-8" style={{ maxWidth: 1100, margin: '0 auto' }}>
        {fromCache && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2" style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)', color: 'var(--amber)' }}>
            <span>
              Mode hors-ligne · Données chiffrées en cache{cachedAt ? ` (mises à jour le ${new Date(cachedAt).toLocaleString('fr-FR')})` : ''}.
            </span>
          </div>
        )}

        {bannerMsg && (
          <div
            className="mb-4 px-3.5 py-3 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2"
            style={{
              background: bannerMsg.type === 'error' ? 'var(--red-light)' : 'var(--green-light)',
              color: bannerMsg.type === 'error' ? 'var(--red)' : 'var(--green)',
              border: `1px solid ${bannerMsg.type === 'error' ? 'var(--red)' : 'var(--green)'}`,
            }}
          >
            <span>{bannerMsg.text}</span>
            <div className="flex items-center gap-2">
              {bannerMsg.url && (
                <button
                  type="button"
                  onClick={() => { void navigator.clipboard.writeText(bannerMsg.url!) }}
                  className="px-2.5 py-1 rounded-md text-xs font-bold text-white border-none inline-flex items-center gap-1 cursor-pointer"
                  style={{ background: 'var(--primary)' }}
                >
                  <Copy size={12} /> Copier le lien d&apos;invitation
                </button>
              )}
              <button type="button" onClick={() => setBannerMsg(null)} className="bg-transparent border-none cursor-pointer font-extrabold" style={{ color: 'inherit' }}>
                ×
              </button>
            </div>
          </div>
        )}

        <div style={{ display: tab === 'overview' ? 'block' : 'none' }}>
          {kpis && <SectionGroupOverview kpis={kpis} />}
          <SectionGroupSchools schools={schools} />
        </div>
        <div style={{ display: tab === 'transfers' ? 'block' : 'none' }}>
          <SectionGroupTransfers schools={schools} isOnline={isOnline} />
        </div>
        {tab === 'security' && <GroupMfaSettings />}
      </div>

      {addCompOpen && (
        <AddCompartmentModal
          onClose={() => setAddCompOpen(false)}
          onCreated={(msg, url) => {
            setBannerMsg({ text: msg, url, type: 'success' })
            void loadData()
          }}
        />
      )}
    </div>
  )
}
