import { fetchApi } from '@/lib/fetchApi'
import { getCachedData, putCachedData } from '@/lib/offline/db'
import type {
  CarnetClassOption,
  CarnetStudentOption,
  CarnetTemplateItem,
  LiaisonEntryUi,
  UnifiedInboxItemUi,
} from './carnetTypes'

export interface ParentInboxPayload {
  items: UnifiedInboxItemUi[]
  unreadCarnetCount: number
  pendingConfirmationsCount: number
}

export async function readCarnetBootstrapCache(isParent: boolean): Promise<{
  templates: CarnetTemplateItem[] | null
  students: CarnetStudentOption[] | null
  classes: CarnetClassOption[] | null
}> {
  const [cachedTpls, cachedKids, cachedClasses] = await Promise.all([
    getCachedData<CarnetTemplateItem[]>('carnet:templates').catch(() => null),
    isParent ? getCachedData<CarnetStudentOption[]>('carnet:parent:children').catch(() => null) : Promise.resolve(null),
    !isParent ? getCachedData<CarnetClassOption[]>('carnet:classes').catch(() => null) : Promise.resolve(null),
  ])
  return {
    templates: cachedTpls?.data ?? null,
    students: cachedKids?.data ?? null,
    classes: cachedClasses?.data ?? null,
  }
}

export async function fetchAndCacheCarnetBootstrap(isParent: boolean): Promise<{
  templates: CarnetTemplateItem[] | null
  students: CarnetStudentOption[] | null
  classes: CarnetClassOption[] | null
}> {
  let templates: CarnetTemplateItem[] | null = null
  let students: CarnetStudentOption[] | null = null
  let classes: CarnetClassOption[] | null = null

  const tplRes = await fetchApi('/api/v2/carnet-liaison/templates', { credentials: 'include' }).then((r) => r.json())
  if (tplRes.success && Array.isArray(tplRes.data)) {
    templates = tplRes.data as CarnetTemplateItem[]
    await putCachedData('carnet:templates', templates).catch(() => {})
  }

  if (isParent) {
    const kidsRes = await fetchApi('/api/v2/parent/children', { credentials: 'include' }).then((r) => r.json())
    if (kidsRes.success && Array.isArray(kidsRes.data)) {
      students = kidsRes.data.map((k: { studentId: string; prenom?: string; nom?: string }) => ({
        id: k.studentId,
        name: `${k.prenom || ''} ${k.nom || ''}`.trim() || 'Élève',
      }))
      await putCachedData('carnet:parent:children', students).catch(() => {})
    }
  } else {
    const clsRes = await fetchApi('/api/v2/classes', { credentials: 'include' }).then((r) => r.json())
    if (clsRes.success && Array.isArray(clsRes.data)) {
      classes = clsRes.data as CarnetClassOption[]
      await putCachedData('carnet:classes', classes).catch(() => {})
    }
  }

  return { templates, students, classes }
}

export async function loadCarnetClassStudents(
  classId: string,
  isOnline: boolean,
  onData: (students: CarnetStudentOption[]) => void,
): Promise<void> {
  const cacheKey = `carnet:students:${classId}`
  const cached = await getCachedData<CarnetStudentOption[]>(cacheKey).catch(() => null)
  if (cached?.data) onData(cached.data)
  if (!isOnline) return
  try {
    const json = await fetchApi(`/api/v2/classes/${classId}/students`, { credentials: 'include' }).then((r) => r.json())
    if (json.success && Array.isArray(json.data)) {
      const list: CarnetStudentOption[] = json.data.map((s: { id: string; firstName?: string; lastName?: string }) => ({
        id: s.id,
        name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Élève',
      }))
      onData(list)
      await putCachedData(cacheKey, list).catch(() => {})
    }
  } catch { /* offline tolerated */ }
}

export async function readCarnetEntriesCache(params: {
  isParent: boolean
  selectedStudentId: string
  selectedClassId: string
}): Promise<{ parentInbox: ParentInboxPayload | null; entries: LiaisonEntryUi[] | null }> {
  if (params.isParent) {
    const key = `carnet:parent:inbox:${params.selectedStudentId || 'ALL'}`
    const cached = await getCachedData<ParentInboxPayload>(key).catch(() => null)
    return { parentInbox: cached?.data ?? null, entries: null }
  }
  const key = params.selectedStudentId
    ? `carnet:entries:student:${params.selectedStudentId}`
    : params.selectedClassId
    ? `carnet:entries:class:${params.selectedClassId}`
    : ''
  if (!key) return { parentInbox: null, entries: null }
  const cached = await getCachedData<LiaisonEntryUi[]>(key).catch(() => null)
  return { parentInbox: null, entries: cached?.data ?? null }
}

export async function fetchAndCacheCarnetEntries(params: {
  isParent: boolean
  selectedStudentId: string
  selectedClassId: string
}): Promise<{ parentInbox: ParentInboxPayload | null; entries: LiaisonEntryUi[] | null }> {
  if (params.isParent) {
    const q = params.selectedStudentId ? `?studentId=${params.selectedStudentId}` : ''
    const res = await fetchApi(`/api/v2/carnet-liaison/parent/inbox${q}`, { credentials: 'include' }).then((r) => r.json())
    if (res.success && res.data) {
      const payload: ParentInboxPayload = {
        items: Array.isArray(res.data.items) ? res.data.items : [],
        unreadCarnetCount: Number(res.data.unreadCarnetCount ?? 0),
        pendingConfirmationsCount: Number(res.data.pendingConfirmationsCount ?? 0),
      }
      await putCachedData(`carnet:parent:inbox:${params.selectedStudentId || 'ALL'}`, payload).catch(() => {})
      return { parentInbox: payload, entries: null }
    }
    return { parentInbox: null, entries: null }
  }

  if (params.selectedStudentId) {
    const res = await fetchApi(`/api/v2/carnet-liaison/students/${params.selectedStudentId}`, { credentials: 'include' }).then((r) => r.json())
    const list: LiaisonEntryUi[] = res.success && Array.isArray(res.data) ? res.data : []
    await putCachedData(`carnet:entries:student:${params.selectedStudentId}`, list).catch(() => {})
    return { parentInbox: null, entries: list }
  }

  if (params.selectedClassId) {
    const res = await fetchApi(`/api/v2/carnet-liaison/classes/${params.selectedClassId}`, { credentials: 'include' }).then((r) => r.json())
    const list: LiaisonEntryUi[] = res.success && Array.isArray(res.data) ? res.data : []
    await putCachedData(`carnet:entries:class:${params.selectedClassId}`, list).catch(() => {})
    return { parentInbox: null, entries: list }
  }

  return { parentInbox: null, entries: [] }
}

