'use client'

import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import PasswordStrengthBar from '@/components/PasswordStrengthBar'
import { useT } from '@/lib/i18n'
import type { FormData } from '../_helpers/types'
import { Field, INPUT, SubmitBtn } from './OnboardingPrimitives'

interface Props {
  form: FormData
  set: (k: keyof FormData) => (v: string) => void
  showPwd: boolean
  setShowPwd: (fn: (prev: boolean) => boolean) => void
  showConfirm: boolean
  setShowConfirm: (fn: (prev: boolean) => boolean) => void
  onBack: () => void
  onNext: () => void
}

export default function OnboardingStep2({
  form,
  set,
  showPwd,
  setShowPwd,
  showConfirm,
  setShowConfirm,
  onBack,
  onNext,
}: Props) {
  const t = useT('onboarding')
  const [pwdFocused, setPwdFocused] = useState(false)

  const schoolPhone = form.telephone.trim()
  const sameAsSchoolPhone = schoolPhone.length > 0 && form.adminTelephone.trim() === schoolPhone

  function handleToggleSamePhone(checked: boolean) {
    set('adminTelephone')(checked ? schoolPhone : '')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      <button
        type="button"
        onClick={onBack}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          alignSelf: 'flex-start',
          gap: 6,
          fontSize: 13,
          fontWeight: 700,
          color: 'var(--text2)',
          cursor: 'pointer',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          fontFamily: 'inherit',
          marginBottom: 16,
          padding: '6px 12px',
        }}
      >
        <ArrowLeft size={15} strokeWidth={2.2} />
        <span>{t('phase1.step2.back')}</span>
      </button>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
        <Field label={t('phase1.step2.firstName.label')} required>
          <input
            className="edu-field"
            autoComplete="given-name"
            value={form.adminPrenom}
            style={INPUT}
            onChange={(e) => set('adminPrenom')(e.target.value)}
            placeholder={t('phase1.step2.firstName.placeholder')}
          />
        </Field>
        <Field label={t('phase1.step2.lastName.label')} required>
          <input
            className="edu-field"
            autoComplete="family-name"
            value={form.adminNom}
            style={INPUT}
            onChange={(e) => set('adminNom')(e.target.value)}
            placeholder={t('phase1.step2.lastName.placeholder')}
          />
        </Field>
      </div>

      <Field label={t('phase1.step2.email.label')} required>
        <input
          className="edu-field"
          type="email"
          autoComplete="email"
          value={form.adminEmail}
          style={INPUT}
          onChange={(e) => set('adminEmail')(e.target.value)}
          placeholder={t('phase1.step2.email.placeholder')}
        />
        <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4, fontWeight: 600 }}>{t('phase1.step2.email.hint')}</div>
      </Field>

      <Field label={t('phase1.step2.phone.label')}>
        {schoolPhone.length > 0 && (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--text2)',
              cursor: 'pointer',
              marginBottom: 8,
            }}
          >
            <input
              type="checkbox"
              checked={sameAsSchoolPhone}
              onChange={(e) => handleToggleSamePhone(e.target.checked)}
              style={{ width: 16, height: 16, accentColor: 'var(--primary)', cursor: 'pointer' }}
            />
            <span>
              {t('phase1.step2.phone.sameAsSchool')} ({schoolPhone})
            </span>
          </label>
        )}
        <input
          className="edu-field"
          type="tel"
          autoComplete="tel"
          value={form.adminTelephone}
          style={INPUT}
          onChange={(e) => set('adminTelephone')(e.target.value)}
          placeholder={t('phase1.step2.phone.placeholder')}
        />
        <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4, fontWeight: 600 }}>{t('phase1.step2.phone.hint')}</div>
      </Field>

      <Field label={t('phase1.step2.password.label')} required>
        <div style={{ position: 'relative' }}>
          <input
            className="edu-field"
            type={showPwd ? 'text' : 'password'}
            autoComplete="new-password"
            value={form.password}
            style={{ ...INPUT, paddingRight: 44 }}
            onFocus={() => setPwdFocused(true)}
            onChange={(e) => set('password')(e.target.value)}
            placeholder={t('phase1.step2.password.placeholder')}
          />
          <button
            type="button"
            aria-label={showPwd ? t('phase1.step2.password.hide') : t('phase1.step2.password.show')}
            aria-pressed={showPwd}
            onClick={() => setShowPwd((s) => !s)}
            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', color: 'var(--text3)' }}
          >
            {showPwd ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
          </button>
        </div>
        {pwdFocused || form.password.length > 0 ? (
          <PasswordStrengthBar password={form.password} alwaysShowRules />
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4, fontWeight: 600 }}>{t('phase1.step2.password.hint')}</div>
        )}
      </Field>

      <Field label={t('phase1.step2.confirmPassword.label')} required>
        <div style={{ position: 'relative' }}>
          <input
            className="edu-field"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            value={form.confirmPassword}
            style={{ ...INPUT, paddingRight: 44, borderColor: form.confirmPassword && form.confirmPassword !== form.password ? 'var(--red)' : 'var(--border2)' }}
            onChange={(e) => set('confirmPassword')(e.target.value)}
            placeholder={t('phase1.step2.confirmPassword.placeholder')}
          />
          <button
            type="button"
            aria-label={showConfirm ? t('phase1.step2.confirmPassword.hide') : t('phase1.step2.confirmPassword.show')}
            aria-pressed={showConfirm}
            onClick={() => setShowConfirm((s) => !s)}
            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', color: 'var(--text3)' }}
          >
            {showConfirm ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
          </button>
        </div>
        {form.confirmPassword && form.confirmPassword !== form.password && (
          <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 4, fontWeight: 700 }}>{t('phase1.step2.confirmPassword.mismatch')}</div>
        )}
      </Field>

      <SubmitBtn onClick={onNext}>{t('phase1.buttons.step2Submit')}</SubmitBtn>
    </div>
  )
}
