export interface PaginableReportCard {
  id: string
  generalAverage?: number | null
  rank?: number | null
  student?: { firstName: string; lastName: string }
}

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export interface PaginatedReportCardsResult<T extends PaginableReportCard> {
  items: T[]
  totalFiltered: number
  totalAll: number
  currentPage: number
  totalPages: number
  startIndex: number
  endIndex: number
}

export function filterAndPaginateReportCards<T extends PaginableReportCard>(
  cards: readonly T[],
  query: string,
  page: number,
  pageSize = 15,
): PaginatedReportCardsResult<T> {
  const safePageSize = Math.max(1, pageSize)
  const q = normalizeSearchText(query)

  const filtered = q
    ? cards.filter((c) => {
        const full = normalizeSearchText(
          `${c.student?.firstName ?? ''} ${c.student?.lastName ?? ''}`,
        )
        const reversed = normalizeSearchText(
          `${c.student?.lastName ?? ''} ${c.student?.firstName ?? ''}`,
        )
        return full.includes(q) || reversed.includes(q)
      })
    : [...cards]

  const totalFiltered = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalFiltered / safePageSize))
  const currentPage = Math.min(Math.max(1, page), totalPages)
  const start = (currentPage - 1) * safePageSize
  const items = filtered.slice(start, start + safePageSize)

  return {
    items,
    totalFiltered,
    totalAll: cards.length,
    currentPage,
    totalPages,
    startIndex: totalFiltered === 0 ? 0 : start + 1,
    endIndex: Math.min(start + items.length, totalFiltered),
  }
}

