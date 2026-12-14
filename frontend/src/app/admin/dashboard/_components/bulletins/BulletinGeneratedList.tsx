'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Eye, Search } from 'lucide-react'
import {
  filterAndPaginateReportCards,
  type PaginableReportCard,
} from '@/features/bulletins/filterAndPaginateReportCards'
import BulletinAiCommentBtn from '../BulletinAiCommentBtn'
import type { ReprintTarget } from './BulletinSchoolPreviewAndReprintModal'

interface Props {
  reportCards: PaginableReportCard[]
  className: string
  onReprint: (target: ReprintTarget) => void
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void
}

const PAGE_SIZE = 15

export default function BulletinGeneratedList({
  reportCards,
  className,
  onReprint,
  onToast,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [searchQuery, reportCards])

  const paged = useMemo(
    () => filterAndPaginateReportCards(reportCards, searchQuery, page, PAGE_SIZE),
    [reportCards, searchQuery, page],
  )

  if (reportCards.length === 0) {
    return (
      <div className="text-[12px] md:text-[13px] px-[14px] py-[24px] md:px-[16px] md:py-[28px]" style={{ textAlign: 'center', color: 'var(--text3)' }}>
        Aucun bulletin généré pour cette classe
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Barre de recherche & compteur */}
      <div className="px-[12px] pt-[8px] md:px-[14px]" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 180px', maxWidth: 280 }}>
          <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un élève…"
            aria-label="Rechercher un élève"
            style={{
              width: '100%',
              padding: '5.5px 10px 5.5px 28px',
              borderRadius: 7,
              border: '1px solid var(--border2)',
              background: 'var(--bg)',
              color: 'var(--text)',
              fontSize: 12,
              fontFamily: 'inherit',
              boxSizing: 'border-box',
            }}
          />
        </div>
        <span style={{ fontSize: 11.5, color: 'var(--text3)', fontWeight: 600 }}>
          {paged.totalFiltered === 0
            ? '0 résultat'
            : `${paged.startIndex}–${paged.endIndex} sur ${paged.totalFiltered}${searchQuery.trim() ? ` (total ${paged.totalAll})` : ''}`}
        </span>
      </div>

      {paged.items.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 12.5, padding: '18px 12px' }}>
          Aucun élève ne correspond à « {searchQuery} ».
        </div>
      ) : (
        <>
          {/* Cartes empilées — mobile */}
          <div className="md:hidden flex flex-col px-[10px]" style={{ gap: 7 }}>
            {paged.items.map((b) => {
              const studentName = b.student ? `${b.student.firstName} ${b.student.lastName}` : 'Élève'
              return (
                <div key={b.id} className="rounded-[10px] shadow-[0_1px_2px_rgba(20,20,15,0.05),0_1px_6px_rgba(20,20,15,0.06)]" style={{ background: 'var(--surface)', padding: 9, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text)', fontSize: 13 }}>{studentName}</div>
                    <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1.5 }}>
                      {b.generalAverage != null ? `${b.generalAverage.toFixed(2)}/20` : '—'} · {b.rank != null ? `${b.rank}e` : '—'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="text-[10.5px] px-[9px] py-[4.5px] rounded-[6px] border-0"
                      style={{ background: 'var(--bg2)', color: 'var(--text2)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => window.open(`/api/v2/report-cards/${b.id}/pdf`, '_blank')}
                    >
                      <Eye size={12} /> PDF
                    </button>
                    <button
                      type="button"
                      className="text-[10.5px] px-[9px] py-[4.5px] rounded-[6px] border-0"
                      style={{ background: 'var(--amber-light)', color: 'var(--amber)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => onReprint({ id: b.id, studentName })}
                    >
                      <Copy size={12} /> Duplicata
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Tableau — desktop */}
          <div className="hidden md:block" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 440 }}>
              <thead>
                <tr>{['Élève', 'Moy. gén.', 'Rang', 'PDF'].map((h) => (
                  <th key={h} style={thSt}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {paged.items.map((b) => {
                  const studentName = b.student ? `${b.student.firstName} ${b.student.lastName}` : 'Élève'
                  return (
                    <tr
                      key={b.id}
                      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = 'var(--bg)')}
                      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = 'var(--surface)')}
                    >
                      <td style={tdSt}><strong style={{ color: 'var(--text)' }}>{studentName}</strong></td>
                      <td style={tdSt}>
                        <strong style={{ color: (b.generalAverage ?? 0) < 10 ? 'var(--red)' : 'var(--green)', fontSize: 14.5 }}>
                          {b.generalAverage != null ? b.generalAverage.toFixed(2) : '—'}
                        </strong>
                      </td>
                      <td style={tdSt}>{b.rank != null ? `${b.rank}e` : '—'}</td>
                      <td style={tdSt}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                          <button type="button" style={{ ...btnSec, display: 'inline-flex', alignItems: 'center', gap: 5 }} onClick={() => window.open(`/api/v2/report-cards/${b.id}/pdf`, '_blank')}>
                            <Eye size={13} /> PDF
                          </button>
                          <button type="button" style={{ ...btnSec, display: 'inline-flex', alignItems: 'center', gap: 5 }} onClick={() => onReprint({ id: b.id, studentName })}>
                            <Copy size={13} /> Duplicata
                          </button>
                          <BulletinAiCommentBtn studentName={studentName} average={b.generalAverage ?? null} className={className} onToast={onToast} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Pagination */}
      {paged.totalPages > 1 && (
        <div className="px-[12px] pb-[10px] md:px-[14px]" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <button
            type="button"
            disabled={paged.currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            style={{ ...btnSec, opacity: paged.currentPage <= 1 ? 0.45 : 1, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <ChevronLeft size={13} /> Précédent
          </button>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)' }}>
            Page {paged.currentPage} / {paged.totalPages}
          </span>
          <button
            type="button"
            disabled={paged.currentPage >= paged.totalPages}
            onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
            style={{ ...btnSec, opacity: paged.currentPage >= paged.totalPages ? 0.45 : 1, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            Suivant <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  )
}

const btnSec: React.CSSProperties = {
  padding: '4.5px 10px',
  borderRadius: 7,
  fontSize: 12,
  fontWeight: 700,
  background: 'var(--surface)',
  color: 'var(--text2)',
  border: '1.5px solid var(--border2)',
  cursor: 'pointer',
  fontFamily: 'inherit',
}
const thSt: React.CSSProperties = {
  padding: '8px 12px',
  textAlign: 'left',
  fontSize: 11,
  fontWeight: 800,
  color: 'var(--text3)',
  background: 'var(--bg2)',
  borderBottom: '1px solid var(--border)',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
}
const tdSt: React.CSSProperties = {
  padding: '8.5px 12px',
  fontSize: 12.5,
  color: 'var(--text2)',
  borderBottom: '1px solid var(--border)',
  verticalAlign: 'middle',
}

