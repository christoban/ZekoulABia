'use client'

import { Check } from 'lucide-react'
import { useT } from '@/lib/i18n'
import { STEPPER_LABELS } from '../_helpers/constants'
import { isStepNavigable, type NavigableStep } from '../_helpers/stepNavigation'
import type { Step } from '../_helpers/types'

interface Props {
  step: Step
  maxReachedStep: NavigableStep
  onSelectStep: (target: NavigableStep) => void
}

export default function OnboardingStepper({ step, maxReachedStep, onSelectStep }: Props) {
  const t = useT('onboarding')

  return (
    <nav aria-label="Onboarding steps" style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text2)' }}>
          {t('phase1.stepper.step')} {step} / {STEPPER_LABELS.length}
        </span>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text3)' }}>
          {t(STEPPER_LABELS.find((s) => s.n === step)?.key ?? '')}
        </span>
      </div>

      <div style={{ height: 6, borderRadius: 3, background: 'var(--border)', overflow: 'hidden', marginBottom: 12 }}>
        <div
          style={{
            height: '100%',
            width: `${(step / STEPPER_LABELS.length) * 100}%`,
            background: 'linear-gradient(90deg,var(--primary),var(--primary-hover))',
            borderRadius: 3,
            transition: 'width 0.35s ease',
          }}
        />
      </div>

      <ol
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 6,
          listStyle: 'none',
          padding: 0,
          margin: 0,
        }}
      >
        {STEPPER_LABELS.map((item) => {
          const target = item.n as NavigableStep
          const isCurrent = step === target
          const isCompleted = target < step || (target <= maxReachedStep && !isCurrent)
          const clickable = isStepNavigable(target, step, maxReachedStep)
          const label = t(item.key)

          return (
            <li key={item.n} style={{ minWidth: 0 }}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => {
                  if (clickable) onSelectStep(target)
                }}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`${target}. ${label}`}
                title={
                  clickable
                    ? `${t('phase1.stepper.goToStep')} ${target} — ${label}`
                    : isCurrent
                      ? label
                      : t('phase1.stepper.lockedStep')
                }
                style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                  padding: '7px 4px',
                  borderRadius: 10,
                  border: `1.5px solid ${
                    isCurrent
                      ? 'var(--primary)'
                      : isCompleted
                        ? 'rgba(5, 150, 105, 0.35)'
                        : 'var(--border)'
                  }`,
                  background: isCurrent
                    ? 'rgba(5, 150, 105, 0.10)'
                    : isCompleted
                      ? 'var(--surface-2)'
                      : 'var(--surface)',
                  color: isCurrent
                    ? 'var(--primary)'
                    : isCompleted
                      ? 'var(--text)'
                      : 'var(--text3)',
                  opacity: !isCurrent && !isCompleted ? 0.55 : 1,
                  cursor: clickable ? 'pointer' : isCurrent ? 'default' : 'not-allowed',
                  fontFamily: 'inherit',
                  transition: 'all 0.15s',
                }}
              >
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 800,
                    background: isCurrent
                      ? 'var(--primary)'
                      : isCompleted
                        ? 'var(--green)'
                        : 'var(--border)',
                    color: isCurrent || isCompleted ? '#ffffff' : 'var(--text2)',
                    flexShrink: 0,
                  }}
                >
                  {isCompleted && target < step ? <Check size={13} strokeWidth={3} /> : target}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: isCurrent ? 800 : 700,
                    lineHeight: 1.2,
                    textAlign: 'center',
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

