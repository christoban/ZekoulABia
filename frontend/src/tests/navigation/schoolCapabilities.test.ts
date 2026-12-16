import { describe, it, expect } from 'bun:test'
import { resolveSchoolCapabilities } from '@/lib/schoolCapabilities'

describe('resolveSchoolCapabilities — Étanchéité frontend & offline-first', () => {
  it('masque le Carnet de liaison par défaut avant chargement (zéro clignotement sur un lycée)', () => {
    const caps = resolveSchoolCapabilities(null)
    expect(caps.carnetLiaison).toBe(false)
  })

  it('active le Carnet de liaison et masque Matricules / Correction anonyme / Orientation sur tous les templates primaires', () => {
    for (const code of ['PRIMAIRE_FR', 'MATERNELLE_FR', 'PRIMARY_EN', 'NURSERY_EN', 'PRIMARY_BILINGUAL']) {
      const caps = resolveSchoolCapabilities({ templateCode: code })
      expect(caps.carnetLiaison).toBe(true)
      expect(caps.statistiquesMinedub).toBe(true)
      expect(caps.statistiquesMinesec).toBe(false)
      expect(caps.correctionAnonyme).toBe(false)
      expect(caps.orientation).toBe(false)
      expect(caps.matriculesMinesec).toBe(false)
      expect(caps.allowedAcademicEventTypes).toEqual(['CLOTURE_ANNEE', 'AUTRE'])
    }
  })

  it('masque strictement le Carnet de liaison sur Secondaire Général, Technique et Professionnel', () => {
    for (const code of [
      'LYCEE_FR', 'CES_FR', 'PRIVE_FR', 'LYCEE_BILINGUE', 'GHS_EN', 'GSS_EN', 'PRIVE_EN',
      'LYCEE_TECHNIQUE_FR', 'CETIC', 'GTC_GTHS_EN', 'GTC_EN',
      'SAR_SM', 'CFM',
    ]) {
      const caps = resolveSchoolCapabilities({ templateCode: code })
      expect(caps.carnetLiaison).toBe(false)
      expect(caps.statistiquesMinedub).toBe(false)
      expect(caps.statistiquesMinesec).toBe(true)
      expect(caps.matriculesMinesec).toBe(true)
    }
  })

  it('respecte directement capabilities renvoyé par GET /api/v2/school/me (y compris COMPLEXE_SCOLAIRE)', () => {
    const mixte = resolveSchoolCapabilities({
      templateCode: 'COMPLEXE_SCOLAIRE',
      capabilities: {
        hasPrimaire: true,
        hasSecondaire: true,
        isTechnique: false,
        isProfessionnel: false,
        carnetLiaison: true,
        correctionAnonyme: true,
        orientation: true,
        matriculesMinesec: true,
        concoursEntree: true,
        choixLv2: true,
        pebs: false,
        statistiquesMinedub: true,
        statistiquesMinesec: true,
        allowedAcademicEventTypes: ['CONCOURS_ENTREE', 'CHOIX_LV2', 'RENTREE_6E_5E', 'CLOTURE_ANNEE', 'AUTRE'],
      },
    })
    expect(mixte.carnetLiaison).toBe(true)
    expect(mixte.statistiquesMinedub).toBe(true)
    expect(mixte.statistiquesMinesec).toBe(true)

    const complexeSansPrimaire = resolveSchoolCapabilities({
      templateCode: 'COMPLEXE_SCOLAIRE',
      onboardingConfig: { niveauxSecondaire: ['6e', '5e'] },
    })
    expect(complexeSansPrimaire.carnetLiaison).toBe(false)
    expect(complexeSansPrimaire.statistiquesMinedub).toBe(false)
  })
})

