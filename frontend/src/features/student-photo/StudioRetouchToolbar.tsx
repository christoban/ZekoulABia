'use client'

import { Sparkles, Eye, SlidersHorizontal, AlertTriangle } from 'lucide-react'
import { useT } from '@/lib/i18n'
import { PHOTO_SECRETARY_TIP, type PhotoStudioMode } from './imageBackgroundProcessor'

interface Props {
  studioMode: PhotoStudioMode
  sensitivity: number
  showOriginal: boolean
  showSensitivity: boolean
  aiUnavailableWarning?: boolean
  onSelectMode: (mode: PhotoStudioMode) => void
  onToggleShowOriginal: (show: boolean) => void
  onToggleSensitivity: () => void
  onChangeSensitivity: (val: number) => void
}

export default function StudioRetouchToolbar({
  studioMode,
  sensitivity,
  showOriginal,
  showSensitivity,
  aiUnavailableWarning = false,
  onSelectMode,
  onToggleShowOriginal,
  onToggleSensitivity,
  onChangeSensitivity,
}: Props) {
  const t = useT('staff')

  return (
    <div className="w-full max-w-sm mt-3 flex flex-col gap-2">
      {/* Sélecteur de mode */}
      <div
        className="flex items-center justify-between gap-1 p-1 rounded-xl border"
        style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => onSelectMode('WHITE_STUDIO')}
          className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-black border-0 cursor-pointer transition-all flex items-center justify-center gap-1"
          style={{
            background: studioMode === 'WHITE_STUDIO' && !showOriginal ? 'var(--surface)' : 'transparent',
            color: studioMode === 'WHITE_STUDIO' && !showOriginal ? 'var(--primary)' : 'var(--text3)',
            boxShadow: studioMode === 'WHITE_STUDIO' && !showOriginal ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          <Sparkles size={11} />
          <span>{t('photoStudio.modeWhiteBg')}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('OVAL_MEDALLION')}
          className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-black border-0 cursor-pointer transition-all flex items-center justify-center gap-1"
          style={{
            background: studioMode === 'OVAL_MEDALLION' && !showOriginal ? 'var(--surface)' : 'transparent',
            color: studioMode === 'OVAL_MEDALLION' && !showOriginal ? 'var(--primary)' : 'var(--text3)',
            boxShadow: studioMode === 'OVAL_MEDALLION' && !showOriginal ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          <span>{t('photoStudio.modeMedallion')}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectMode('ORIGINAL')}
          className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-black border-0 cursor-pointer transition-all flex items-center justify-center gap-1"
          style={{
            background: studioMode === 'ORIGINAL' || showOriginal ? 'var(--surface)' : 'transparent',
            color: studioMode === 'ORIGINAL' || showOriginal ? 'var(--text)' : 'var(--text3)',
            boxShadow: studioMode === 'ORIGINAL' || showOriginal ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
          }}
        >
          <span>{t('photoStudio.modeOriginal')}</span>
        </button>
      </div>

      {aiUnavailableWarning && studioMode === 'WHITE_STUDIO' && (
        <div
          className="p-2 rounded-xl border flex items-start gap-2 text-[11px] font-semibold"
          style={{ background: 'var(--amber-light)', borderColor: 'var(--amber)', color: 'var(--amber)' }}
        >
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>{t('photoStudio.aiUnavailableWarning')}</span>
        </div>
      )}

      {/* Bouton Voir Original (protégé contre mouseLeave/touchCancel) + Réglage précision */}
      <div className="flex items-center justify-between text-[11px] px-1" style={{ color: 'var(--text3)' }}>
        <button
          type="button"
          onMouseDown={() => onToggleShowOriginal(true)}
          onMouseUp={() => onToggleShowOriginal(false)}
          onMouseLeave={() => onToggleShowOriginal(false)}
          onTouchStart={() => onToggleShowOriginal(true)}
          onTouchEnd={() => onToggleShowOriginal(false)}
          onTouchCancel={() => onToggleShowOriginal(false)}
          className="inline-flex items-center gap-1 text-[11px] font-bold bg-transparent border-0 cursor-pointer select-none"
          style={{ color: 'var(--text2)' }}
        >
          <Eye size={12} />
          <span>{t('photoStudio.holdToSeeOriginal')}</span>
        </button>

        {studioMode === 'WHITE_STUDIO' && (
          <button
            type="button"
            onClick={onToggleSensitivity}
            className="inline-flex items-center gap-1 text-[11px] font-semibold bg-transparent border-0 cursor-pointer"
            style={{ color: 'var(--text3)' }}
          >
            <SlidersHorizontal size={11} />
            <span>{t('photoStudio.edgePrecision')}</span>
          </button>
        )}
      </div>

      {showSensitivity && studioMode === 'WHITE_STUDIO' && (
        <div
          className="p-2 rounded-lg border flex items-center gap-2 text-xs"
          style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}
        >
          <span className="text-[10.5px] font-bold" style={{ color: 'var(--text3)' }}>
            {t('photoStudio.cutThreshold')}
          </span>
          <input
            type="range"
            min="20"
            max="80"
            value={sensitivity}
            onChange={(e) => onChangeSensitivity(Number(e.target.value))}
            className="flex-1 cursor-pointer"
            style={{ accentColor: 'var(--primary)' }}
          />
          <span className="text-[10px] font-mono font-bold w-6 text-right" style={{ color: 'var(--text)' }}>
            {sensitivity}
          </span>
        </div>
      )}

      {/* Astuce terrain */}
      <div
        className="p-2.5 rounded-xl border flex items-start gap-2 text-[11px] leading-relaxed"
        style={{ background: 'var(--amber-light)', borderColor: 'var(--border)', color: 'var(--text2)' }}
      >
        <Sparkles size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--amber)' }} />
        <span>{PHOTO_SECRETARY_TIP}</span>
      </div>
    </div>
  )
}
