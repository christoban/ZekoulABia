import { describe, it, expect } from 'bun:test'
import {
  CAMEROON_CITIES_BY_REGION,
  CAMEROON_REGIONS,
  findRegionForCameroonCity,
  isKnownCameroonCity,
  type CameroonRegion,
} from '@/lib/cameroonCities'

const CHEFS_LIEUX_58_DEPARTEMENTS: Array<[string, CameroonRegion]> = [
  // Adamaoua (5)
  ['Ngaoundéré', 'Adamaoua'], ['Tibati', 'Adamaoua'], ['Tignère', 'Adamaoua'], ['Banyo', 'Adamaoua'], ['Meiganga', 'Adamaoua'],
  // Centre (10)
  ['Yaoundé', 'Centre'], ['Nanga-Eboko', 'Centre'], ['Monatélé', 'Centre'], ['Bafia', 'Centre'], ['Ntui', 'Centre'],
  ['Mfou', 'Centre'], ['Ngoumou', 'Centre'], ['Éséka', 'Centre'], ['Akonolinga', 'Centre'], ['Mbalmayo', 'Centre'],
  // Est (4)
  ['Bertoua', 'Est'], ['Yokadouma', 'Est'], ['Abong-Mbang', 'Est'], ['Batouri', 'Est'],
  // Extrême-Nord (6)
  ['Maroua', 'Extrême-Nord'], ['Kousséri', 'Extrême-Nord'], ['Yagoua', 'Extrême-Nord'], ['Kaélé', 'Extrême-Nord'], ['Mora', 'Extrême-Nord'], ['Mokolo', 'Extrême-Nord'],
  // Littoral (4)
  ['Douala', 'Littoral'], ['Nkongsamba', 'Littoral'], ['Yabassi', 'Littoral'], ['Édéa', 'Littoral'],
  // Nord (4)
  ['Garoua', 'Nord'], ['Poli', 'Nord'], ['Guider', 'Nord'], ['Tcholliré', 'Nord'],
  // Nord-Ouest (7)
  ['Bamenda', 'Nord-Ouest'], ['Fundong', 'Nord-Ouest'], ['Kumbo', 'Nord-Ouest'], ['Nkambé', 'Nord-Ouest'], ['Wum', 'Nord-Ouest'], ['Mbengwi', 'Nord-Ouest'], ['Ndop', 'Nord-Ouest'],
  // Ouest (8)
  ['Bafoussam', 'Ouest'], ['Mbouda', 'Ouest'], ['Bafang', 'Ouest'], ['Baham', 'Ouest'], ['Bandjoun', 'Ouest'], ['Dschang', 'Ouest'], ['Bangangté', 'Ouest'], ['Foumban', 'Ouest'],
  // Sud (4)
  ['Ebolowa', 'Sud'], ['Sangmélima', 'Sud'], ['Kribi', 'Sud'], ['Ambam', 'Sud'],
  // Sud-Ouest (6)
  ['Buéa', 'Sud-Ouest'], ['Limbé', 'Sud-Ouest'], ['Bangem', 'Sud-Ouest'], ['Menji', 'Sud-Ouest'], ['Mamfé', 'Sud-Ouest'], ['Kumba', 'Sud-Ouest'], ['Mundemba', 'Sud-Ouest'],
]

describe('cameroonCities — Référentiel complet des villes & régions du Cameroun', () => {
  it('couvre les 10 régions et les 58 chefs-lieux de départements sans ambiguïté', () => {
    expect(CAMEROON_REGIONS).toHaveLength(10)

    for (const [city, expectedRegion] of CHEFS_LIEUX_58_DEPARTEMENTS) {
      expect(findRegionForCameroonCity(city)).toBe(expectedRegion)
      expect(isKnownCameroonCity(city)).toBe(true)
    }
  })

  it('ne contient aucun doublon de ville entre deux régions différentes', () => {
    const seen = new Map<string, CameroonRegion>()
    for (const region of CAMEROON_REGIONS) {
      for (const city of CAMEROON_CITIES_BY_REGION[region]) {
        const key = city.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        const existing = seen.get(key)
        expect(existing).toBeUndefined()
        seen.set(key, region)
      }
    }
  })

  it('résout automatiquement la région même sans accent ou avec casse différente', () => {
    expect(findRegionForCameroonCity('yaounde')).toBe('Centre')
    expect(findRegionForCameroonCity('EDEA')).toBe('Littoral')
    expect(findRegionForCameroonCity('Buea')).toBe('Sud-Ouest')
    expect(findRegionForCameroonCity('Ngaoundere')).toBe('Adamaoua')
    expect(findRegionForCameroonCity('Kousseri')).toBe('Extrême-Nord')
    expect(findRegionForCameroonCity('Garoua')).toBe('Nord')
    expect(findRegionForCameroonCity('Village Inconnu')).toBeNull()
  })
})

