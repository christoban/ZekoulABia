/**
 * Source unique de vérité pour les langues vivantes II (LV2 / série A4)
 * partagée entre l'onboarding Phase 1, la configuration Phase 2 et les récapitulatifs.
 */

export const STANDARD_LV2_OPTIONS = [
  'Espagnol',
  'Allemand',
  'Chinois',
  'Arabe',
  'Latin',
  'Italien',
  'Grec',
] as const

export const LV2_PHASE2_KEYS = [
  { value: 'Allemand', key: 'phase2.lv2.allemand' },
  { value: 'Espagnol', key: 'phase2.lv2.espagnol' },
  { value: 'Arabe', key: 'phase2.lv2.arabe' },
  { value: 'Chinois', key: 'phase2.lv2.chinois' },
  { value: 'Italien', key: 'phase2.lv2.italien' },
  { value: 'Latin', key: 'phase2.lv2.latin' },
  { value: 'Grec', key: 'phase2.lv2.grec' },
] as const

/**
 * Retourne le libellé traduit d'une langue LV2/A4, avec repli sûr sur son nom brut.
 * Note critique : `useT()` retourne `""` (chaîne vide) pour les clés absentes, donc
 * il faut utiliser `||` (et jamais `??`) afin que les langues libres (ex. "Portugais")
 * ne s'affichent jamais comme des boutons ou options vides.
 */
export function formatLv2Label(lang: string, t: (key: string) => string): string {
  const trimmed = lang.trim()
  if (!trimmed) return ''
  const lower = trimmed.toLowerCase()
  const fromPhase2 = t(`phase2.lv2.${lower}`)
  if (fromPhase2) return fromPhase2
  const fromPhase1 = t(`phase1.lv2Languages.${trimmed}`)
  if (fromPhase1) return fromPhase1
  return trimmed
}

/**
 * Normalise une saisie libre (langue, filière, métier) et vérifie qu'elle n'existe pas
 * déjà (insensible à la casse). Met en majuscule la première lettre si toute en minuscules.
 */
export function normalizeCustomEntry(raw: string, existing: string[]): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ')
  if (!cleaned) return null
  const normalized =
    cleaned === cleaned.toLowerCase()
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : cleaned
  const exists = existing.some((item) => item.trim().toLowerCase() === normalized.toLowerCase())
  return exists ? null : normalized
}

/**
 * Fusionne une liste d'options standards avec les valeurs libres déjà présentes dans `selected`,
 * afin que toute valeur ajoutée via « Autre » apparaisse immédiatement comme case cochée visible
 * et puisse être décochée.
 */
export function mergeOptionsWithCustom(
  standardOptions: { value: string; label: string }[],
  selectedValues: string[],
  formatCustom?: (val: string) => string,
): { value: string; label: string }[] {
  const known = new Set(standardOptions.map((o) => o.value))
  const extras = selectedValues
    .filter((v) => !known.has(v))
    .map((v) => ({ value: v, label: formatCustom ? formatCustom(v) : v }))
  return [...standardOptions, ...extras]
}

/**
 * Extrait un code de combinaison anglophone (A1..A5, S1..S4) depuis un libellé Phase 1
 * comme `"A1 — Arts 1 (Lit, Hist, Geo)"` ou `"S2"`.
 */
export function extractAngloComboCode(label: string): string | null {
  const m = label.trim().toUpperCase().match(/^([AS][1-5])\b/)
  return m ? m[1] : null
}

