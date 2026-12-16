import { getPasswordStrength } from '@/components/PasswordStrengthBar'
import type { OfferFlag, Phase1Profile } from '@/lib/onboarding/phase1Profile'
import type { TemplateCatalogEntry } from '@/lib/onboarding/templateCatalogTypes'
import { showPremierCycle, showDeuxiemeCycle, showSeriesFr, showStreamsEn } from '@/lib/onboarding/templateGates'
import type { EnGradingSystem, EnStreamStartLevel, FormData } from './types'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_ALLOWED_CHARS_REGEX = /^[+\d\s().-]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim())
}

export function isValidOptionalPhone(phone: string): boolean {
  const trimmed = phone.trim()
  if (trimmed.length === 0) return true
  if (!PHONE_ALLOWED_CHARS_REGEX.test(trimmed)) return false
  const digits = trimmed.replace(/\D/g, '')
  return digits.length >= 8 && digits.length <= 15
}

export function validateStep1Data(params: {
  form: FormData
  profile: Phase1Profile
  effectiveCode: string | null
  templateCatalog: TemplateCatalogEntry[]
  t: (key: string) => string
}): string {
  const { form, profile, effectiveCode, templateCatalog, t } = params
  if (!form.nom.trim()) return t('phase1.step1.validation.nameRequired')
  if (!form.subdomain.trim()) return t('phase1.step1.validation.subdomainRequired')
  if (!/^[a-z0-9-]+$/.test(form.subdomain)) return t('phase1.step1.validation.subdomainFormat')
  if (form.subdomain.length < 3) return t('phase1.step1.validation.subdomainMinLength')
  if (!profile.subsystem) return t('phase1.step1.validation.subsystem')
  if (!profile.structure) return t('phase1.step1.validation.structure')
  if (profile.structure === 'MONO' && !profile.levelFamily) return t('phase1.step1.validation.levelFamily')
  const needsOffers =
    profile.structure === 'COMPLEX' || profile.levelFamily === 'SECONDARY'
  if (needsOffers && profile.offers.length === 0) return t('phase1.step1.validation.offers')
  if (profile.levelFamily === 'SECONDARY' && profile.offers.length > 0 && profile.secondarySpan === null) {
    return t('phase1.step1.validation.secondarySpan')
  }
  if (!profile.ownership) return t('phase1.step1.validation.ownership')
  if (!effectiveCode || !templateCatalog.some((candidate) => candidate.code === effectiveCode)) {
    return t('phase1.step1.validation.template')
  }
  return ''
}

export function validateStep2Data(form: FormData, t: (key: string) => string): string {
  if (!form.adminPrenom.trim()) return t('phase1.step2.validation.firstNameRequired')
  if (!form.adminNom.trim()) return t('phase1.step2.validation.lastNameRequired')
  if (!isValidEmail(form.adminEmail)) return t('phase1.step2.validation.emailInvalid')
  if (!isValidOptionalPhone(form.adminTelephone)) return t('phase1.step2.validation.phoneInvalid')
  if (getPasswordStrength(form.password) < 5) {
    return t('phase1.step2.validation.passwordWeak')
  }
  if (form.password !== form.confirmPassword) return t('phase1.step2.validation.passwordMismatch')
  return ''
}

export function validateStep3Data(params: {
  template: TemplateCatalogEntry | null
  form: FormData
  offers: OfferFlag[]
  maternelleSections: string[]
  bilingualEnLevels: string[]
  bilingualEnFilieres: string[]
  sarMetiers: string[]
  cfmFilieres: string[]
  enStreamStartLevel: EnStreamStartLevel
  enGradingSystem: EnGradingSystem
  t: (key: string) => string
}): string {
  const {
    template,
    form,
    offers,
    maternelleSections,
    bilingualEnLevels,
    bilingualEnFilieres,
    sarMetiers,
    cfmFilieres,
    enStreamStartLevel,
    enGradingSystem,
    t,
  } = params

  if (!template) return t('phase1.step3.validation.noTemplate')

  if (template.isComplexe) {
    const hasPrimaireCfg = form.niveauxPrimaire.length > 0 || maternelleSections.length > 0
    const has1erCfg = form.niveaux1erCycle.length > 0
    const has2eCfg = form.niveaux2eCycle.length > 0
    if (!hasPrimaireCfg && !has1erCfg && !has2eCfg) {
      return t('phase1.step3.validation.complexNeedCycle')
    }
    if (has1erCfg && Object.keys(form.classesParNiveau).length < form.niveaux1erCycle.length) {
      return t('phase1.step3.validation.complexNeedFirstCycleCount')
    }
    if (has2eCfg && form.filieres.length === 0 && !bilingualEnLevels.length && !bilingualEnFilieres.length) {
      return t('phase1.step3.validation.complexNeedSecondCycle')
    }
    if (form.niveauxPrimaire.length > 0 && Object.keys(form.classesParNiveauPrimaire).length < form.niveauxPrimaire.length) {
      return t('phase1.step3.validation.complexNeedPrimaryCount')
    }
    if (offers.includes('TECHNICAL') && form.filieresTechniques.length === 0) {
      return t('phase1.step1.validation.technicalOffers')
    }
    if (offers.includes('PROFESSIONAL') && sarMetiers.length === 0 && cfmFilieres.length === 0) {
      return t('phase1.step1.validation.professionalOffers')
    }
    return ''
  }

  if (showPremierCycle(template) && form.niveaux1erCycle.length === 0) {
    return t('phase1.step3.validation.firstCycleRequired')
  }
  if (showPremierCycle(template) && Object.keys(form.classesParNiveau).length < form.niveaux1erCycle.length) {
    return t('phase1.step3.validation.firstCycleCountRequired')
  }
  if (showDeuxiemeCycle(template) && form.niveaux2eCycle.length === 0) {
    return t('phase1.step3.validation.secondCycleRequired')
  }
  if (showSeriesFr(template) && form.filieres.length === 0) {
    return t('phase1.step3.validation.filieresRequired')
  }
  if (showStreamsEn(template)) {
    if (template.code === 'LYCEE_BILINGUE') {
      if (bilingualEnLevels.length > 0 && !enGradingSystem) {
        return t('phase1.step3.validation.bilingualGradingRequired')
      }
    } else {
      if (template.code !== 'GSS_EN' && !enStreamStartLevel) return t('phase1.step3.validation.enStreamStartRequired')
      if (!enGradingSystem) return t('phase1.step3.validation.enGradingRequired')
    }
  }
  return ''
}
