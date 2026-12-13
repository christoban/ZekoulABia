'use client'

import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { useT } from '@/lib/i18n'
import { formatLv2Label } from '@/lib/onboarding/languages'
import { getTemplateAlternatives } from './onboardingFlowHelpers'
import { OnboardingBubble, OnboardingNav } from './OnboardingPrimitives'
import {
  ANGLO_STREAM_KEYS,
  CYCLE_KEYS,
  MATERNELLE_OPTIONS_FR,
  NURSERY_OPTIONS_EN,
  ONBOARDING_STYLES as S,
  PRIMARY_OPTIONS_EN,
  PRIMARY_OPTIONS_FR,
  SERIES_KEYS,
  SUBSYSTEM_KEYS,
  TECH_KEYS,
  TEMPLATE_LABELS,
  type AngloCombo,
  type AngloStreamsData,
  type OnboardingState,
} from './onboardingData'

interface Props {
  stepKey: string
  state: OnboardingState
  reconciled: boolean
  detectedTemplate: string
  angloCombos: AngloStreamsData | null
  angloState: 'idle' | 'loading' | 'ready' | 'error'
  loadAngloCombos: () => void
  patch: (p: Partial<OnboardingState>) => void
  toggleIn: (key: keyof OnboardingState, value: string) => void
  canBack: boolean
  goBack: () => void
  goNext: () => void
}

export function OnboardingAcademicSteps({
  stepKey,
  state,
  reconciled,
  detectedTemplate,
  angloCombos,
  angloState,
  loadAngloCombos,
  patch,
  toggleIn,
  canBack,
  goBack,
  goNext,
}: Props) {
  const t = useT('onboarding')

  const cycleOptions = useMemo(() => CYCLE_KEYS.map((c) => ({ value: c.value, icon: c.icon, label: t(c.key) })), [t])
  const subsystemOptions = useMemo(() => SUBSYSTEM_KEYS.map((s) => ({ value: s.value, label: t(s.key) })), [t])
  const seriesOptions = useMemo(() => SERIES_KEYS.map((s) => ({ value: s.value, label: t(s.key) })), [t])
  const angloStreamOptions = useMemo(() => ANGLO_STREAM_KEYS.map((a) => ({ value: a.value, label: t(a.key) })), [t])
  const techOptions = useMemo(() => TECH_KEYS.map((tc) => ({ value: tc.value, label: t(tc.key) })), [t])

  const navProps = { canBack, onBack: goBack, onNext: goNext }

  const templateLabel = (code: string) => t(`phase2.templates.${code}`) || TEMPLATE_LABELS[code] || code

  switch (stepKey) {
    case 'intro': {
      const effectiveTpl = state.template ?? detectedTemplate
      return (
        <>
          <OnboardingBubble>
            <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: t('phase2.intro.bubble', { schoolName: state.schoolName ?? '' }) }} />
          </OnboardingBubble>
          {reconciled && (
            <div style={{ background: 'var(--bg)', border: '1.5px solid var(--border)', borderRadius: 12, padding: '13px 15px', marginBottom: 16 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                {t('phase2.intro.phase1SummaryTitle') || 'Déjà enregistré lors de votre inscription'}
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text2)', lineHeight: 1.65 }}>
                <div><strong>{t('phase2.recap.template')}&nbsp;:</strong> {templateLabel(effectiveTpl)}</div>
                {state.niveaux1erCycle?.length ? (
                  <div><strong>{t('phase2.cycles.premierCycle').split(' (')[0]}&nbsp;:</strong> {state.niveaux1erCycle.join(', ')}</div>
                ) : null}
                {state.niveaux2eCycle?.length ? (
                  <div><strong>{t('phase2.cycles.secondCycle').split(' (')[0]}&nbsp;:</strong> {state.niveaux2eCycle.join(', ')}</div>
                ) : null}
                {state.primaryLevels.length > 0 && (
                  <div><strong>{t('phase2.cycles.primaire').split(' (')[0]}&nbsp;:</strong> {state.primaryLevels.join(', ')}</div>
                )}
                {(state.maternelleSections?.length || state.nurseryLevels?.length) ? (
                  <div><strong>{t('phase2.cycles.maternelle').split(' (')[0]}&nbsp;:</strong> {(state.maternelleSections ?? state.nurseryLevels ?? []).join(', ')}</div>
                ) : null}
                {state.series.length > 0 && (
                  <div><strong>{t('phase2.recap.seriesFr')}&nbsp;:</strong> {state.series.join(', ')}</div>
                )}
                {state.anglophoneCombinations.length > 0 && (
                  <div><strong>{t('phase2.recap.streamsEn')}&nbsp;:</strong> {state.anglophoneCombinations.join(', ')}</div>
                )}
                {state.technicalFilieres.length > 0 && (
                  <div><strong>{t('phase2.recap.filieres')}&nbsp;:</strong> {state.technicalFilieres.join(', ')}</div>
                )}
                {state.lv2Languages.length > 0 && (
                  <div><strong>{t('phase2.recap.lv2')}&nbsp;:</strong> {state.lv2Languages.map((l) => formatLv2Label(l, t)).join(', ')}</div>
                )}
                {state.a4Languages?.length ? (
                  <div><strong>A4&nbsp;:</strong> {state.a4Languages.map((l) => formatLv2Label(l, t)).join(', ')}</div>
                ) : null}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 8 }}>{t('phase2.intro.reconciled')}</div>
            </div>
          )}
          <button style={{ ...S.primary, width: '100%' }} onClick={goNext}>
            {t('phase2.intro.start')}
          </button>
        </>
      )
    }

    case 'cycles':
      return (
        <>
          <OnboardingBubble>{t('phase2.cycles.title')}</OnboardingBubble>
          {cycleOptions.map((o) => (
            <button key={o.value} style={S.opt(state.cycles.includes(o.value))} onClick={() => toggleIn('cycles', o.value)}>
              <span style={{ display: 'flex', alignItems: 'center' }}><o.icon size={20} /></span>
              <span style={{ flex: 1 }}>{o.label}</span>
              {state.cycles.includes(o.value) && <Check size={16} color="var(--green)" strokeWidth={3} />}
            </button>
          ))}
          <OnboardingNav {...navProps} canNext={state.cycles.length > 0} />
        </>
      )

    case 'subsystem':
      return (
        <>
          <OnboardingBubble>{t('phase2.subsystem.title')}</OnboardingBubble>
          {subsystemOptions.map((o) => (
            <button key={o.value} style={S.opt(state.subSystem === o.value)} onClick={() => patch({ subSystem: o.value as OnboardingState['subSystem'] })}>
              <span style={{ flex: 1 }}>{o.label}</span>
              {state.subSystem === o.value && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
            </button>
          ))}
          <OnboardingNav {...navProps} canNext={!!state.subSystem} />
        </>
      )

    case 'templateConfirm': {
      const alternatives = getTemplateAlternatives(state, detectedTemplate)
      const currentTpl = state.template ?? detectedTemplate
      return (
        <>
          <OnboardingBubble>
            <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: t('phase2.template.bubble', { template: templateLabel(currentTpl) }) }} />
          </OnboardingBubble>
          {alternatives.map((code) => (
            <button
              key={code}
              type="button"
              style={S.opt(currentTpl === code)}
              onClick={() => patch({ template: code })}
            >
              <span style={{ flex: 1 }}>
                {templateLabel(code)}
                {code === detectedTemplate && (
                  <span style={{ marginLeft: 8, fontSize: 11.5, fontWeight: 700, color: 'var(--green)' }}>
                    ({t('phase2.template.recommended') || 'recommandé'})
                  </span>
                )}
              </span>
              {currentTpl === code && <Check size={16} color="var(--green)" strokeWidth={3} />}
            </button>
          ))}
          <OnboardingNav {...navProps} onNext={() => { patch({ template: currentTpl }); goNext() }} />
        </>
      )
    }

    case 'maternelleSections': {
      const isNursery = state.subSystem === 'ANGLOPHONE' || state.template === 'NURSERY_EN'
      const opts = isNursery ? NURSERY_OPTIONS_EN : MATERNELLE_OPTIONS_FR
      const selected = isNursery ? (state.nurseryLevels ?? []) : (state.maternelleSections ?? [])
      const fieldKey = isNursery ? 'nurseryLevels' : 'maternelleSections'
      return (
        <>
          <OnboardingBubble>{t(isNursery ? 'phase2.maternelle.titleEN' : 'phase2.maternelle.titleFR') || (isNursery ? 'Which nursery levels do you offer?' : 'Quelles sections de maternelle proposez-vous ?')}</OnboardingBubble>
          {opts.map((lvl) => (
            <button
              key={lvl}
              type="button"
              style={S.opt(selected.includes(lvl))}
              onClick={() => toggleIn(fieldKey, lvl)}
            >
              <span style={{ flex: 1 }}>{lvl}</span>
              {selected.includes(lvl) && <Check size={16} color="var(--green)" strokeWidth={3} />}
            </button>
          ))}
          <OnboardingNav {...navProps} canNext={selected.length > 0} />
        </>
      )
    }

    case 'enGrading':
      return (
        <>
          <OnboardingBubble>{t('phase2.enGrading.title') || 'Which grading scale do you use for the Anglophone section?'}</OnboardingBubble>
          {[
            { value: 'OVER_100', label: t('phase1.step3.secondCycle.marks100') || 'Out of 100 (GCE standard)' },
            { value: 'OVER_20', label: t('phase1.step3.secondCycle.marks20') || 'Out of 20' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              style={S.opt((state.enGradingSystem ?? 'OVER_100') === opt.value)}
              onClick={() => patch({ enGradingSystem: opt.value })}
            >
              <span style={{ flex: 1 }}>{opt.label}</span>
              {(state.enGradingSystem ?? 'OVER_100') === opt.value && <Check size={16} color="var(--green)" strokeWidth={3} />}
            </button>
          ))}
          <OnboardingNav {...navProps} />
        </>
      )

    case 'series':
      return (
        <>
          <OnboardingBubble>{t('phase2.series.title')}</OnboardingBubble>
          {seriesOptions.map((o) => (
            <button key={o.value} style={S.opt(state.series.includes(o.value))} onClick={() => toggleIn('series', o.value)}>
              <span style={{ flex: 1 }}>{o.label}</span>
              {state.series.includes(o.value) && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
            </button>
          ))}
          <div style={{ fontSize: 13, color: 'var(--amber)', background: 'var(--amber-light)', border: '1px solid var(--amber)', borderRadius: 9, padding: '9px 12px', marginTop: 4 }}>
            {t('phase2.series.note')}
          </div>
          <OnboardingNav {...navProps} canNext={state.series.length > 0} />
        </>
      )

    case 'enStreams':
      return (
        <>
          <OnboardingBubble>
            {state.subSystem === 'BILINGUAL' ? t('phase2.enStreams.titleBilingual') : t('phase2.enStreams.title')}
          </OnboardingBubble>
          {angloStreamOptions.map((o) => (
            <button key={o.value} style={S.opt(state.anglophoneStreams.includes(o.value))} onClick={() => toggleIn('anglophoneStreams', o.value)}>
              <span style={{ flex: 1 }}>{o.label}</span>
              {state.anglophoneStreams.includes(o.value) && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
            </button>
          ))}
          <OnboardingNav {...navProps} canNext={state.anglophoneStreams.length > 0} />
        </>
      )

    case 'enCombos': {
      const showArts = state.anglophoneStreams.includes('ARTS') || state.anglophoneStreams.includes('COMMERCIAL')
      const showSci = state.anglophoneStreams.includes('SCIENCES')
      const combos: AngloCombo[] = angloCombos
        ? [...(showArts ? angloCombos.arts : []), ...(showSci ? angloCombos.science : [])]
        : []
      return (
        <>
          <OnboardingBubble>{t('phase2.enCombos.title')}</OnboardingBubble>

          {angloState === 'loading' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '18px 4px', color: 'var(--text3)', fontSize: 14 }}>
              <div style={{ width: 20, height: 20, border: '3px solid var(--border)', borderTopColor: 'var(--green)', borderRadius: '50%', animation: 'edu-spin 0.7s linear infinite', flexShrink: 0 }} />
              {t('phase2.enCombos.loading')}
              <style>{`@keyframes edu-spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}

          {angloState === 'error' && (
            <div style={{ background: 'var(--red-light)', border: '1.5px solid rgba(220,38,38,0.2)', borderRadius: 10, padding: '12px 14px', marginBottom: 6 }}>
              <div style={{ color: 'var(--red)', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{t('phase2.enCombos.error')}</div>
              <button style={{ ...S.secondary, padding: '8px 16px', fontSize: 14 }} onClick={loadAngloCombos}>{t('phase2.enCombos.retry')}</button>
            </div>
          )}

          {angloState === 'ready' && combos.map((c) => (
            <button key={c.code} style={S.opt(state.anglophoneCombinations.includes(c.code))} onClick={() => toggleIn('anglophoneCombinations', c.code)}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700 }}>{c.code} — {c.label}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text3)', fontWeight: 500 }}>{c.subjects.join(', ')}</div>
              </div>
              {state.anglophoneCombinations.includes(c.code) && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
            </button>
          ))}

          <div style={{ fontSize: 13, color: 'var(--blue)', background: 'var(--blue-light)', border: '1px solid var(--blue-light)', borderRadius: 9, padding: '9px 12px', marginTop: 4 }}>
            {t('phase2.enCombos.info')}
          </div>
          <OnboardingNav {...navProps} />
        </>
      )
    }

    case 'technical':
      return (
        <>
          <OnboardingBubble>{t('phase2.technical.title')}</OnboardingBubble>
          {techOptions.map((o) => (
            <button key={o.value} style={S.opt(state.technicalFilieres.includes(o.value))} onClick={() => toggleIn('technicalFilieres', o.value)}>
              <span style={{ flex: 1 }}>{o.label}</span>
              {state.technicalFilieres.includes(o.value) && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
            </button>
          ))}
          <OnboardingNav {...navProps} canNext={state.technicalFilieres.length > 0} />
        </>
      )

    case 'primaryLevels': {
      const isBilingualPrimary = state.subSystem === 'BILINGUAL' || state.template === 'PRIMARY_BILINGUAL'
      const opts = state.subSystem === 'ANGLOPHONE' ? PRIMARY_OPTIONS_EN : PRIMARY_OPTIONS_FR
      const biEnSelected = state.bilingualEnLevels ?? []
      return (
        <>
          <OnboardingBubble>{t('phase2.primaryLevels.title')}</OnboardingBubble>
          {isBilingualPrimary && <div style={S.label}>{t('phase1.step3.primary.frSection') || 'Section francophone'}</div>}
          {opts.map((o) => (
            <button key={o.value} style={S.opt(state.primaryLevels.includes(o.value))} onClick={() => toggleIn('primaryLevels', o.value)}>
              <span style={{ flex: 1 }}>{o.label}</span>
              {state.primaryLevels.includes(o.value) && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
            </button>
          ))}
          {isBilingualPrimary && (
            <>
              <div style={{ ...S.label, marginTop: 12 }}>{t('phase1.step3.primary.enSection') || 'Section anglophone'}</div>
              {PRIMARY_OPTIONS_EN.map((o) => (
                <button key={o.value} style={S.opt(biEnSelected.includes(o.value))} onClick={() => toggleIn('bilingualEnLevels', o.value)}>
                  <span style={{ flex: 1 }}>{o.label}</span>
                  {biEnSelected.includes(o.value) && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><Check size={16} strokeWidth={3} /></span>}
                </button>
              ))}
            </>
          )}
          <OnboardingNav {...navProps} canNext={state.primaryLevels.length > 0 || biEnSelected.length > 0} />
        </>
      )
    }

    default:
      return null
  }
}
