import { describe, expect, it } from 'bun:test'
import frOnboarding from '@/locales/fr/onboarding.json'
import enOnboarding from '@/locales/en/onboarding.json'
import { INITIAL_FORM } from '@/app/onboarding/[token]/_helpers/constants'
import { isValidEmail, isValidOptionalPhone, validateStep2Data } from '@/app/onboarding/[token]/_helpers/validation'
import type { FormData } from '@/app/onboarding/[token]/_helpers/types'

const identityT = (key: string) => key

function buildValidStep2Form(overrides: Partial<FormData> = {}): FormData {
  return {
    ...INITIAL_FORM,
    adminPrenom: 'Jean',
    adminNom: 'Ngono',
    adminEmail: 'ndzanachristophe11@gmail.com',
    adminTelephone: '+237 695 557 891',
    password: 'StrongPassword1!',
    confirmPassword: 'StrongPassword1!',
    ...overrides,
  }
}

describe('Onboarding Étape 2 — validation email, téléphone & i18n', () => {
  it('valide strictement les adresses email (rejette jean@gmail et a@)', () => {
    expect(isValidEmail('ndzanachristophe11@gmail.com')).toBe(true)
    expect(isValidEmail('admin.bilingue+test@lycee-kollere.cm')).toBe(true)
    expect(isValidEmail('jean@gmail')).toBe(false)
    expect(isValidEmail('a@')).toBe(false)
    expect(isValidEmail('@domaine.cm')).toBe(false)
    expect(isValidEmail('jean ngono@gmail.com')).toBe(false)
    expect(isValidEmail('')).toBe(false)
  })

  it('valide le téléphone administrateur facultatif (vide autorisé, 8 à 15 chiffres sinon)', () => {
    expect(isValidOptionalPhone('')).toBe(true)
    expect(isValidOptionalPhone('   ')).toBe(true)
    expect(isValidOptionalPhone('+237 695 557 891')).toBe(true)
    expect(isValidOptionalPhone('695557891')).toBe(true)
    expect(isValidOptionalPhone('(+237) 695-557-891')).toBe(true)
    expect(isValidOptionalPhone('12345')).toBe(false)
    expect(isValidOptionalPhone('abc695557891')).toBe(false)
    expect(isValidOptionalPhone('1234567890123456')).toBe(false)
  })

  it('retourne les clés i18n attendues sur chaque erreur de validateStep2Data', () => {
    expect(validateStep2Data(buildValidStep2Form(), identityT)).toBe('')
    expect(validateStep2Data(buildValidStep2Form({ adminTelephone: '' }), identityT)).toBe('')

    expect(validateStep2Data(buildValidStep2Form({ adminPrenom: '  ' }), identityT)).toBe(
      'phase1.step2.validation.firstNameRequired'
    )
    expect(validateStep2Data(buildValidStep2Form({ adminNom: '' }), identityT)).toBe(
      'phase1.step2.validation.lastNameRequired'
    )
    expect(validateStep2Data(buildValidStep2Form({ adminEmail: 'jean@gmail' }), identityT)).toBe(
      'phase1.step2.validation.emailInvalid'
    )
    expect(validateStep2Data(buildValidStep2Form({ adminTelephone: '12345' }), identityT)).toBe(
      'phase1.step2.validation.phoneInvalid'
    )
    expect(validateStep2Data(buildValidStep2Form({ password: 'short', confirmPassword: 'short' }), identityT)).toBe(
      'phase1.step2.validation.passwordWeak'
    )
    expect(validateStep2Data(buildValidStep2Form({ confirmPassword: 'OtherPassword1!' }), identityT)).toBe(
      'phase1.step2.validation.passwordMismatch'
    )
  })

  it('garantit la parité FR / EN pour toutes les clés de validation et de step2', () => {
    expect(Object.keys(frOnboarding.phase1.step1.validation).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step1.validation).sort()
    )
    expect(Object.keys(frOnboarding.phase1.step2.validation).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step2.validation).sort()
    )
    expect(Object.keys(frOnboarding.phase1.step2.phone).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step2.phone).sort()
    )
    expect(Object.keys(frOnboarding.phase1.step2.password).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step2.password).sort()
    )
    expect(Object.keys(frOnboarding.phase1.step2.confirmPassword).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step2.confirmPassword).sort()
    )
    expect(Object.keys(frOnboarding.phase1.step3.validation).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step3.validation).sort()
    )
    expect(Object.keys(frOnboarding.phase1.step4.fields).sort()).toEqual(
      Object.keys(enOnboarding.phase1.step4.fields).sort()
    )
  })
})

