import type { Step } from './types'

export type NavigableStep = 1 | 2 | 3 | 4

export function isStepNavigable(
  targetStep: NavigableStep,
  currentStep: Step,
  maxReachedStep: NavigableStep
): boolean {
  return targetStep <= maxReachedStep && targetStep !== currentStep
}

export type StepNavigationDecision =
  | { allowed: true; nextStep: NavigableStep }
  | { allowed: false; blockedAtStep?: NavigableStep; error?: string }

/**
 * Règles de navigation entre les 4 étapes de l'onboarding :
 * - Reculer vers n'importe quelle étape précédente (target < current) : toujours autorisé immédiatement.
 * - Sauter vers une étape non encore débloquée (target > maxReachedStep) : interdit.
 * - Revenir vers une étape déjà atteinte (current < target <= maxReachedStep) :
 *   re-valide séquentiellement chaque étape traversée afin d'empêcher de contourner
 *   une modification qui aurait invalidé une étape précédente.
 */
export function resolveStepNavigation(params: {
  targetStep: NavigableStep
  currentStep: NavigableStep
  maxReachedStep: NavigableStep
  validateStep: (step: 1 | 2 | 3) => string
}): StepNavigationDecision {
  const { targetStep, currentStep, maxReachedStep, validateStep } = params

  if (targetStep === currentStep) {
    return { allowed: false }
  }

  if (targetStep < currentStep) {
    return { allowed: true, nextStep: targetStep }
  }

  if (targetStep > maxReachedStep) {
    return { allowed: false }
  }

  for (let s = currentStep; s < targetStep; s += 1) {
    if (s === 1 || s === 2 || s === 3) {
      const err = validateStep(s)
      if (err) {
        return { allowed: false, blockedAtStep: s, error: err }
      }
    }
  }

  return { allowed: true, nextStep: targetStep }
}

