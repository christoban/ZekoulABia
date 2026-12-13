/**
 * Coffre de verrouillage hors-ligne par appareil (WebCrypto PBKDF2-SHA256).
 *
 * Principes de sécurité :
 * - Ne stocke JAMAIS le mot de passe en clair.
 * - Stocke uniquement un sel aléatoire (16 octets), un hash PBKDF2-SHA256 (100 000 itérations)
 *   du mot de passe et un hash salé de l'identifiant normalisé, associés au DERNIER utilisateur
 *   s'étant authentifié EN LIGNE sur cet appareil.
 * - Permet de verrouiller la session (« Verrouiller » ou inactivité > 7 jours) puis de la
 *   déverrouiller hors-ligne en vérifiant réellement l'identité locale.
 * - Purgé immédiatement lors d'une déconnexion explicite (« Se déconnecter ») ou d'un
 *   changement de compte, protégeant ainsi les postes partagés.
 */

const VAULT_STORAGE_KEY = 'zekoulabia_offline_vault'
const GROUP_VAULT_STORAGE_KEY = 'zekoulabia_offline_group_vault'
const PBKDF2_ITERATIONS = 100_000

export type OfflineVaultScope = 'user' | 'group'

function vaultKey(scope: OfflineVaultScope): string {
  return scope === 'group' ? GROUP_VAULT_STORAGE_KEY : VAULT_STORAGE_KEY
}

export interface OfflineVaultEntry {
  version: 1
  userId: string
  role: string
  nomComplet: string
  dest: string
  emailHash: string
  passwordHash: string
  salt: string
  iterations: number
  locked: boolean
  updatedAt: number
}

export interface OfflineVaultMeta {
  userId: string
  role: string
  nomComplet: string
  dest: string
  locked: boolean
  updatedAt: number
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64)
  const buf = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function deriveHash(secret: string, saltBytes: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )
  return bytesToBase64(new Uint8Array(bits))
}

async function hashNormalizedEmail(email: string, salt: string): Promise<string> {
  const normalized = `${salt}:${email.trim().toLowerCase()}`
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized))
  return bytesToBase64(new Uint8Array(digest))
}

function readRawVault(scope: OfflineVaultScope = 'user'): OfflineVaultEntry | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(vaultKey(scope))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<OfflineVaultEntry>
    if (
      parsed.version !== 1 ||
      !parsed.userId ||
      !parsed.role ||
      !parsed.dest ||
      !parsed.emailHash ||
      !parsed.passwordHash ||
      !parsed.salt ||
      !parsed.iterations
    ) {
      return null
    }
    return parsed as OfflineVaultEntry
  } catch {
    return null
  }
}

export function getOfflineVaultMeta(scope: OfflineVaultScope = 'user'): OfflineVaultMeta | null {
  const entry = readRawVault(scope)
  if (!entry) return null
  return {
    userId: entry.userId,
    role: entry.role,
    nomComplet: entry.nomComplet,
    dest: entry.dest,
    locked: Boolean(entry.locked),
    updatedAt: entry.updatedAt,
  }
}

export async function registerOfflineCredentials(
  params: {
    userId: string
    email: string
    password: string
    role: string
    nomComplet: string
    dest: string
  },
  scope: OfflineVaultScope = 'user',
): Promise<void> {
  if (typeof window === 'undefined' || !crypto?.subtle) return
  if (!params.email.trim() || !params.password) return

  const saltBuf = new ArrayBuffer(16)
  const saltBytes = new Uint8Array(saltBuf)
  crypto.getRandomValues(saltBytes)
  const salt = bytesToBase64(saltBytes)
  const [emailHash, passwordHash] = await Promise.all([
    hashNormalizedEmail(params.email, salt),
    deriveHash(params.password, saltBytes, PBKDF2_ITERATIONS),
  ])

  const entry: OfflineVaultEntry = {
    version: 1,
    userId: params.userId,
    role: params.role,
    nomComplet: params.nomComplet,
    dest: params.dest,
    emailHash,
    passwordHash,
    salt,
    iterations: PBKDF2_ITERATIONS,
    locked: false,
    updatedAt: Date.now(),
  }

  try {
    localStorage.setItem(vaultKey(scope), JSON.stringify(entry))
  } catch {
    // Quota ou stockage privé : non bloquant
  }
}

export async function verifyOfflineUnlock(
  password: string,
  email?: string,
  scope: OfflineVaultScope = 'user',
): Promise<{ ok: true; entry: OfflineVaultMeta } | { ok: false; reason: 'NO_VAULT' | 'INVALID_CREDENTIALS' }> {
  if (typeof window === 'undefined' || !crypto?.subtle) {
    return { ok: false, reason: 'NO_VAULT' }
  }
  const entry = readRawVault(scope)
  if (!entry) {
    return { ok: false, reason: 'NO_VAULT' }
  }
  if (!password) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' }
  }

  if (email !== undefined) {
    const candidateEmailHash = await hashNormalizedEmail(email, entry.salt)
    if (!constantTimeEqual(candidateEmailHash, entry.emailHash)) {
      return { ok: false, reason: 'INVALID_CREDENTIALS' }
    }
  }

  const saltBytes = base64ToBytes(entry.salt)
  const candidatePasswordHash = await deriveHash(password, saltBytes, entry.iterations)
  if (!constantTimeEqual(candidatePasswordHash, entry.passwordHash)) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' }
  }

  return {
    ok: true,
    entry: {
      userId: entry.userId,
      role: entry.role,
      nomComplet: entry.nomComplet,
      dest: entry.dest,
      locked: false,
      updatedAt: entry.updatedAt,
    },
  }
}

export function setOfflineVaultLocked(locked: boolean, scope: OfflineVaultScope = 'user'): void {
  const entry = readRawVault(scope)
  if (!entry) return
  try {
    localStorage.setItem(
      vaultKey(scope),
      JSON.stringify({ ...entry, locked, updatedAt: Date.now() }),
    )
  } catch {
    // ignore
  }
}

export function clearOfflineVault(scope: OfflineVaultScope = 'user'): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(vaultKey(scope))
  } catch {
    // ignore
  }
}

