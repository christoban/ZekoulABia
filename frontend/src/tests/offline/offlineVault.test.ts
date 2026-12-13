import { describe, it, expect, beforeEach } from 'bun:test'
import {
  clearOfflineVault,
  getOfflineVaultMeta,
  registerOfflineCredentials,
  setOfflineVaultLocked,
  verifyOfflineUnlock,
} from '@/lib/offline/offlineVault'

function installMemoryLocalStorage() {
  const store = new Map<string, string>()
  const mockStorage: Storage = {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true })
  Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true })
  return store
}

describe('offlineVault (PBKDF2-SHA256)', () => {
  let store: Map<string, string>

  beforeEach(() => {
    store = installMemoryLocalStorage()
    clearOfflineVault()
  })

  it('ne stocke jamais le mot de passe en clair et valide le déverrouillage hors-ligne', async () => {
    await registerOfflineCredentials({
      userId: 'user-1',
      email: 'Prof@Ecole.CM ',
      password: 'MonSuperPassword!2026',
      role: 'TEACHER',
      nomComplet: 'Paul Biya Prof',
      dest: '/teacher/dashboard',
    })

    const raw = store.get('zekoulabia_offline_vault') ?? ''
    expect(raw).not.toContain('MonSuperPassword!2026')
    expect(raw).not.toContain('prof@ecole.cm')

    const ok = await verifyOfflineUnlock('MonSuperPassword!2026', 'prof@ecole.cm')
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.entry.userId).toBe('user-1')
      expect(ok.entry.dest).toBe('/teacher/dashboard')
    }
  })

  it('rejette un mauvais mot de passe ou un mauvais email (non-régression faille bypass S1)', async () => {
    await registerOfflineCredentials({
      userId: 'user-1',
      email: 'prof@ecole.cm',
      password: 'BonPassword123',
      role: 'TEACHER',
      nomComplet: 'Enseignant Test',
      dest: '/teacher/dashboard',
    })

    const wrongPwd = await verifyOfflineUnlock('MauvaisPassword', 'prof@ecole.cm')
    expect(wrongPwd.ok).toBe(false)
    if (!wrongPwd.ok) expect(wrongPwd.reason).toBe('INVALID_CREDENTIALS')

    const wrongEmail = await verifyOfflineUnlock('BonPassword123', 'autre@ecole.cm')
    expect(wrongEmail.ok).toBe(false)
    if (!wrongEmail.ok) expect(wrongEmail.reason).toBe('INVALID_CREDENTIALS')
  })

  it('gère le verrouillage manuel et la purge complète au logout', async () => {
    await registerOfflineCredentials({
      userId: 'user-2',
      email: 'admin@ecole.cm',
      password: 'AdminPassword!1',
      role: 'ADMIN',
      nomComplet: 'Proviseur',
      dest: '/admin/dashboard',
    })

    setOfflineVaultLocked(true)
    expect(getOfflineVaultMeta()?.locked).toBe(true)

    clearOfflineVault()
    expect(getOfflineVaultMeta()).toBeNull()
    const afterClear = await verifyOfflineUnlock('AdminPassword!1', 'admin@ecole.cm')
    expect(afterClear.ok).toBe(false)
    if (!afterClear.ok) expect(afterClear.reason).toBe('NO_VAULT')
  })

  it('isole strictement le coffre hors-ligne Groupe Scolaire (scope group) du coffre utilisateur', async () => {
    await registerOfflineCredentials({
      userId: 'admin-ecole-1',
      email: 'fondateur@etoiles.cm',
      password: 'Password!2026',
      role: 'ADMIN',
      nomComplet: 'Paul Mbarga',
      dest: '/admin/dashboard',
    }, 'user')

    await registerOfflineCredentials({
      userId: 'group-owner-1',
      email: 'fondateur@etoiles.cm',
      password: 'Password!2026',
      role: 'GROUP_OWNER',
      nomComplet: 'Paul Mbarga',
      dest: '/group/dashboard',
    }, 'group')

    setOfflineVaultLocked(true, 'group')
    expect(getOfflineVaultMeta('group')?.locked).toBe(true)
    expect(getOfflineVaultMeta('user')?.locked).toBe(false)

    const groupOk = await verifyOfflineUnlock('Password!2026', 'fondateur@etoiles.cm', 'group')
    expect(groupOk.ok).toBe(true)
    if (groupOk.ok) expect(groupOk.entry.dest).toBe('/group/dashboard')

    clearOfflineVault('group')
    expect(getOfflineVaultMeta('group')).toBeNull()
    expect(getOfflineVaultMeta('user')?.userId).toBe('admin-ecole-1')
  })
})

