'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Check, WifiOff } from 'lucide-react'
import LanguageSwitch from '@/components/LanguageSwitch'
import ThemeToggle from '@/components/ThemeToggle'
import ZekoulLogo from '@/components/brand/ZekoulLogo'
import {
  getOfflineVaultMeta,
  registerOfflineCredentials,
  setOfflineVaultLocked,
  verifyOfflineUnlock,
} from '@/lib/offline/offlineVault'
import type { AlertState } from './_components/GroupLoginPrimitives'
import {
  GroupStep1Credentials,
  GroupStep2Otp,
  GroupStep3Mfa,
} from './_components/GroupLoginSteps'

const API_BASE = ''

export default function GroupOwnerLogin() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2 | 3>(1)

  // Step 1
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [loading1, setLoading1] = useState(false)
  const [alert1, setAlert1] = useState<AlertState | null>(null)
  const [isOffline, setIsOffline] = useState(false)
  const [hasOfflineVault, setHasOfflineVault] = useState(false)

  useEffect(() => {
    const syncNet = () => {
      setIsOffline(typeof navigator !== 'undefined' && !navigator.onLine)
      setHasOfflineVault(Boolean(getOfflineVaultMeta('group')))
    }
    syncNet()
    window.addEventListener('online', syncNet)
    window.addEventListener('offline', syncNet)
    return () => {
      window.removeEventListener('online', syncNet)
      window.removeEventListener('offline', syncNet)
    }
  }, [])

  // Step 2
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [timerSecs, setTimerSecs] = useState(600)
  const [resendEnabled, setResendEnabled] = useState(false)
  const [loading2, setLoading2] = useState(false)
  const [alert2, setAlert2] = useState<AlertState | null>(null)
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const timerSecsRef = useRef(600)

  // Step 3
  const [totpSecs, setTotpSecs] = useState(30)
  const [isRecovery, setIsRecovery] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [loading3, setLoading3] = useState(false)
  const [alert3, setAlert3] = useState<AlertState | null>(null)
  const totpRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Stable refs for Enter key handler
  const stepRef = useRef<1 | 2 | 3>(1)
  const handlersRef = useRef({ s1: () => {}, s2: () => {}, s3: () => {} })
  useEffect(() => { stepRef.current = step }, [step])

  useEffect(() => {
    const t = setTimeout(() => { setEmail(''); setPassword('') }, 50)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (step === 3 && !isRecovery) {
      setTotpSecs(30)
      totpRef.current = setInterval(() => setTotpSecs(s => (s > 1 ? s - 1 : 30)), 1000)
      return () => { if (totpRef.current) clearInterval(totpRef.current) }
    }
    if (totpRef.current) clearInterval(totpRef.current)
  }, [step, isRecovery])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        if (stepRef.current === 1) handlersRef.current.s1()
        else if (stepRef.current === 2) handlersRef.current.s2()
        else handlersRef.current.s3()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerSecsRef.current = 600
    setTimerSecs(600)
    setResendEnabled(false)
    timerRef.current = setInterval(() => {
      timerSecsRef.current -= 1
      setTimerSecs(timerSecsRef.current)
      if (timerSecsRef.current === 120) setResendEnabled(true)
      if (timerSecsRef.current <= 0) {
        if (timerRef.current) clearInterval(timerRef.current)
        setAlert2({ msg: 'Le code a expiré', type: 'error' })
      }
    }, 1000)
  }

  const persistGroupVaultAndRedirect = async (targetAlert: (a: AlertState) => void) => {
    try {
      const meRes = await fetch(`${API_BASE}/api/v2/group/auth/me`, { credentials: 'include' })
      const meData = await meRes.json()
      if (meRes.ok && meData.success && meData.data?.id) {
        await registerOfflineCredentials(
          {
            userId: meData.data.id,
            email,
            password,
            role: 'GROUP_OWNER',
            nomComplet: meData.data.name || email,
            dest: '/group/dashboard',
          },
          'group',
        )
      }
    } catch {
      // Non bloquant
    }
    targetAlert({ msg: 'Authentification réussie — Redirection...', type: 'success' })
    setTimeout(() => router.push('/group/dashboard'), 900)
  }

  const tryOfflineGroupUnlock = async (): Promise<boolean> => {
    const res = await verifyOfflineUnlock(password, email, 'group')
    if (res.ok) {
      setOfflineVaultLocked(false, 'group')
      setAlert1({ msg: 'Déverrouillage hors-ligne réussi — Accès à vos données locales…', type: 'success' })
      setTimeout(() => router.push('/group/dashboard'), 600)
      return true
    }
    if (res.reason === 'NO_VAULT') {
      setAlert1({
        msg: 'Mode hors-ligne : connectez-vous au moins une fois en ligne sur cet appareil pour activer l’accès hors-ligne.',
        type: 'error',
      })
    } else {
      setAlert1({ msg: 'Identifiants hors-ligne incorrects pour le compte enregistré sur cet appareil.', type: 'error' })
    }
    return false
  }

  const handleStep1 = async () => {
    setAlert1(null)
    if (!email || !password) { setAlert1({ msg: 'Email et mot de passe requis', type: 'error' }); return }
    if (!email.includes('@')) { setAlert1({ msg: 'Format email invalide', type: 'error' }); return }
    setLoading1(true)
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await tryOfflineGroupUnlock()
        return
      }
      const res = await fetch(`${API_BASE}/api/v2/group/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.message)
      startTimer()
      setStep(2)
      setTimeout(() => otpRefs.current[0]?.focus(), 100)
    } catch (err: unknown) {
      const isNet = err instanceof TypeError || (typeof navigator !== 'undefined' && !navigator.onLine)
      if (isNet) {
        await tryOfflineGroupUnlock()
      } else {
        setAlert1({ msg: err instanceof Error ? err.message : 'Erreur', type: 'error' })
      }
    } finally {
      setLoading1(false)
    }
  }

  const submitVerifyOtp = async (code: string) => {
    setAlert2(null)
    setLoading2(true)
    try {
      const res = await fetch(`${API_BASE}/api/v2/group/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, otp: code }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.message)
      if (timerRef.current) clearInterval(timerRef.current)
      if (data.mfaRequired) {
        setStep(3)
      } else {
        await persistGroupVaultAndRedirect(setAlert2)
      }
    } catch (err: unknown) {
      setAlert2({ msg: err instanceof Error ? err.message : 'Erreur', type: 'error' })
    } finally {
      setLoading2(false)
    }
  }

  const handleOtpInput = (idx: number, val: string) => {
    const digit = val.replace(/\D/g, '').slice(-1)
    const next = [...otp]
    next[idx] = digit
    setOtp(next)
    if (digit && idx < 5) setTimeout(() => otpRefs.current[idx + 1]?.focus(), 0)
    if (digit && idx === 5 && next.join('').length === 6) setTimeout(() => void submitVerifyOtp(next.join('')), 50)
  }

  const handleOtpKey = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[idx] && idx > 0) {
      const next = [...otp]
      next[idx - 1] = ''
      setOtp(next)
      otpRefs.current[idx - 1]?.focus()
    }
  }

  const handleStep2 = async () => {
    const code = otp.join('')
    if (code.length !== 6) {
      setAlert2({ msg: 'Code invalide — 6 chiffres requis', type: 'error' })
      return
    }
    await submitVerifyOtp(code)
  }

  const resendOtp = async () => {
    setOtp(['', '', '', '', '', ''])
    setAlert2(null)
    try {
      const res = await fetch(`${API_BASE}/api/v2/group/auth/resend-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.message)
      startTimer()
      setTimeout(() => otpRefs.current[0]?.focus(), 50)
    } catch (err: unknown) {
      setAlert2({ msg: err instanceof Error ? err.message : 'Erreur', type: 'error' })
    }
  }

  const handleStep3 = async () => {
    setAlert3(null)
    const code = isRecovery ? recoveryCode.trim() : totpCode.trim()
    if (!code) { setAlert3({ msg: 'Code MFA requis', type: 'error' }); return }
    if (!isRecovery && code.length !== 6) { setAlert3({ msg: 'Code invalide — 6 chiffres requis', type: 'error' }); return }
    setLoading3(true)
    try {
      const res = await fetch(`${API_BASE}/api/v2/group/auth/verify-mfa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.message)
      if (totpRef.current) clearInterval(totpRef.current)
      await persistGroupVaultAndRedirect(setAlert3)
    } catch (err: unknown) {
      setAlert3({ msg: err instanceof Error ? err.message : 'Erreur', type: 'error' })
    } finally {
      setLoading3(false)
    }
  }

  handlersRef.current.s1 = handleStep1
  handlersRef.current.s2 = handleStep2
  handlersRef.current.s3 = handleStep3

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      background: 'var(--bg)',
      position: 'relative',
      overflowX: 'hidden',
      paddingTop: 5,
      paddingBottom: 32,
      fontFamily: 'var(--font-nunito), Nunito, sans-serif',
    }}>
      {/* Motif géométrique discret */}
      <div className="login-bg" />

      {/* Bande multicolore camerounaise */}
      <div className="deco-band" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, height: 5 }} />

      {/* En-tête commun (dans le flux pour éviter tout chevauchement sur 360px) */}
      <header
        className="w-full px-4 py-3 sm:px-6 sm:py-4"
        style={{
          position: 'relative', zIndex: 10,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <ZekoulLogo variant="horizontal" surface="auto" height={32} priority />
          <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
            Espace Fondateur de Groupe
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <ThemeToggle />
          <LanguageSwitch compact />
        </div>
      </header>

      {isOffline && (
        <div className="w-[calc(100%-32px)] max-w-[440px] mb-2 px-3.5 py-2.5 rounded-xl flex items-center gap-2 text-xs font-bold relative z-10" style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)', color: 'var(--amber)' }}>
          <WifiOff size={15} className="shrink-0" />
          <span>
            {hasOfflineVault
              ? 'Mode hors-ligne actif : entrez vos identifiants pour déverrouiller vos données locales.'
              : 'Mode hors-ligne : connectez-vous une première fois en ligne sur cet appareil.'}
          </span>
        </div>
      )}

      {/* Form Card */}
      <main className="my-auto py-2" style={{
        position: 'relative',
        zIndex: 1,
        maxWidth: 480,
        width: 'calc(100% - 32px)',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 16,
        padding: '32px 28px',
        boxShadow: 'var(--shadow-card-lg)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
          <ZekoulLogo variant="vertical" surface="auto" height={82} priority />
        </div>
        {/* Stepper */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {([{ n: 1, label: 'Identifiants' }, { n: 2, label: 'Vérif. email' }, { n: 3, label: 'Double auth.' }] as { n: 1 | 2 | 3; label: string }[]).map(({ n, label }) => {
              const active = step === n, done = step > n
              return (
                <div key={n} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 1, position: 'relative' }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: 800, zIndex: 1,
                    border: `2px solid ${done || active ? 'var(--primary)' : 'var(--border)'}`,
                    color: done ? 'white' : active ? 'var(--primary)' : 'var(--text3)',
                    background: done ? 'var(--primary)' : active ? 'var(--primary-light)' : 'var(--surface)',
                    transition: 'all 0.3s',
                  }}>
                    {done ? <Check size={16} /> : n}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, textAlign: 'center', color: done || active ? 'var(--primary)' : 'var(--text3)' }}>{label}</div>
                </div>
              )
            })}
          </div>
        </div>

        {step === 1 && (
          <GroupStep1Credentials
            email={email}
            password={password}
            showPwd={showPwd}
            loading={loading1}
            alert={alert1}
            onEmailChange={val => { setEmail(val); setAlert1(null) }}
            onPasswordChange={val => { setPassword(val); setAlert1(null) }}
            onToggleShowPwd={() => setShowPwd(s => !s)}
            onSubmit={handleStep1}
          />
        )}

        {step === 2 && (
          <GroupStep2Otp
            email={email}
            otp={otp}
            timerSecs={timerSecs}
            resendEnabled={resendEnabled}
            loading={loading2}
            alert={alert2}
            setOtpRef={(i, el) => { otpRefs.current[i] = el }}
            onBack={() => { setStep(1); if (timerRef.current) clearInterval(timerRef.current) }}
            onOtpInput={handleOtpInput}
            onOtpKey={handleOtpKey}
            onResend={resendOtp}
            onSubmit={handleStep2}
          />
        )}

        {step === 3 && (
          <GroupStep3Mfa
            totpSecs={totpSecs}
            isRecovery={isRecovery}
            totpCode={totpCode}
            recoveryCode={recoveryCode}
            loading={loading3}
            alert={alert3}
            onBack={() => setStep(2)}
            onTotpChange={val => { setTotpCode(val); setAlert3(null) }}
            onRecoveryChange={val => { setRecoveryCode(val); setAlert3(null) }}
            onToggleRecovery={() => setIsRecovery(r => !r)}
            onSubmit={handleStep3}
          />
        )}
      </main>
    </div>
  )
}
