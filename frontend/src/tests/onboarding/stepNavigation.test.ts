import { describe, expect, it } from 'bun:test'
import frOnboarding from '@/locales/fr/onboarding.json'
import enOnboarding from '@/locales/en/onboarding.json'
import { isStepNavigable, resolveStepNavigation } from '@/app/onboarding/[token]/_helpers/stepNavigation'

describe('Onboarding — navigation entre étapes', () => {
  it('interdit de sauter vers une étape non encore débloquée', () => {
    expect(isStepNavigable(2, 1, 1)).toBe(false)
    expect(isStepNavigable(3, 1, 1)).toBe(false)
    expect(isStepNavigable(4, 1, 1)).toBe(false)
    expect(isStepNavigable(1, 1, 1)).toBe(false)

    const res = resolveStepNavigation({
      targetStep: 2,
      currentStep: 1,
      maxReachedStep: 1,
      validateStep: () => '',
    })
    expect(res).toEqual({ allowed: false })
  })

  it('autorise toujours le retour direct vers n importe quelle étape précédente', () => {
    expect(isStepNavigable(1, 2, 2)).toBe(true)
    expect(isStepNavigable(1, 4, 4)).toBe(true)
    expect(isStepNavigable(2, 4, 4)).toBe(true)
    expect(isStepNavigable(3, 4, 4)).toBe(true)

    const backFrom4To1 = resolveStepNavigation({
      targetStep: 1,
      currentStep: 4,
      maxReachedStep: 4,
      validateStep: () => 'Ne doit pas bloquer un retour arrière',
    })
    expect(backFrom4To1).toEqual({ allowed: true, nextStep: 1 })
  })

  it('autorise de revenir directement à une étape déjà atteinte si les étapes intermédiaires restent valides', () => {
    const validated: number[] = []
    const forward = resolveStepNavigation({
      targetStep: 4,
      currentStep: 1,
      maxReachedStep: 4,
      validateStep: (s) => {
        validated.push(s)
        return ''
      },
    })
    expect(forward).toEqual({ allowed: true, nextStep: 4 })
    expect(validated).toEqual([1, 2, 3])
  })

  it('bloque le retour en avant si une modification a rendu une étape invalide', () => {
    const blockedOnStep1 = resolveStepNavigation({
      targetStep: 4,
      currentStep: 1,
      maxReachedStep: 4,
      validateStep: (s) => (s === 1 ? 'Nom requis' : ''),
    })
    expect(blockedOnStep1).toEqual({ allowed: false, blockedAtStep: 1, error: 'Nom requis' })

    const blockedOnStep3 = resolveStepNavigation({
      targetStep: 4,
      currentStep: 1,
      maxReachedStep: 4,
      validateStep: (s) => (s === 3 ? 'Sélectionnez au moins un niveau' : ''),
    })
    expect(blockedOnStep3).toEqual({
      allowed: false,
      blockedAtStep: 3,
      error: 'Sélectionnez au moins un niveau',
    })
  })

  it('garantit la parité FR / EN pour les clés du stepper et du bouton Modifier', () => {
    expect(Object.keys(frOnboarding.phase1.stepper).sort()).toEqual(
      Object.keys(enOnboarding.phase1.stepper).sort()
    )
    expect(frOnboarding.phase1.step4.edit).toBeTruthy()
    expect(enOnboarding.phase1.step4.edit).toBeTruthy()
  })
})

