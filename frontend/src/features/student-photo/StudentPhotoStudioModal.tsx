'use client'

import { X, Camera, Upload, Check, AlertCircle, Video, Sparkles, RotateCcw, SwitchCamera } from 'lucide-react'
import { useT } from '@/lib/i18n'
import StudioRetouchToolbar from './StudioRetouchToolbar'
import { usePhotoStudioController, type PhotoStudioStudent } from './usePhotoStudioController'

export type { PhotoStudioStudent }

interface Props {
  student: PhotoStudioStudent
  onClose: () => void
  onSuccess: (newPhotoUrl: string | null) => void
  onToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
}

export default function StudentPhotoStudioModal({ student, onClose, onSuccess, onToast }: Props) {
  const t = useT('staff')
  const ctrl = usePhotoStudioController({ student, t, onClose, onSuccess, onToast })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      style={{ background: 'rgba(0, 0, 0, 0.78)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl flex flex-col overflow-hidden max-h-[95dvh]"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* En-tête */}
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white" style={{ background: 'var(--primary)' }}>
              <Camera size={17} strokeWidth={2.2} />
            </div>
            <div>
              <h3 className="text-sm font-black m-0 leading-tight" style={{ color: 'var(--text)' }}>
                {t('photoStudio.title')}
              </h3>
              <p className="text-[11.5px] font-semibold m-0 mt-0.5" style={{ color: 'var(--text3)' }}>
                {ctrl.displayName} · {student.className || 'Élève'} {student.matricule ? `(${student.matricule})` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('photoStudio.close')}
            className="p-1 rounded-lg bg-transparent border-0 cursor-pointer"
            style={{ color: 'var(--text3)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Corps Studio */}
        <div className="p-4 sm:p-5 flex flex-col items-center overflow-y-auto">
          {!ctrl.rawImage && (
            <>
              <div className="flex p-1 rounded-xl border mb-2.5 w-full max-w-xs" style={{ background: 'var(--bg2)', borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => ctrl.setMode('WEBCAM')}
                  className="flex-1 py-1.5 px-3 rounded-lg text-xs font-extrabold border-0 cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  style={{
                    background: ctrl.mode === 'WEBCAM' ? 'var(--surface)' : 'transparent',
                    color: ctrl.mode === 'WEBCAM' ? 'var(--text)' : 'var(--text3)',
                  }}
                >
                  <Video size={13} />
                  <span>{t('photoStudio.webcamTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => ctrl.setMode('UPLOAD')}
                  className="flex-1 py-1.5 px-3 rounded-lg text-xs font-extrabold border-0 cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  style={{
                    background: ctrl.mode === 'UPLOAD' ? 'var(--surface)' : 'transparent',
                    color: ctrl.mode === 'UPLOAD' ? 'var(--text)' : 'var(--text3)',
                  }}
                >
                  <Upload size={13} />
                  <span>{t('photoStudio.uploadTab')}</span>
                </button>
              </div>

              {/* Interrupteur explicite : Blanchir le fond automatiquement */}
              <label
                className="mb-3 w-full max-w-xs px-3 py-2 rounded-xl border flex items-center justify-between gap-2 cursor-pointer select-none"
                style={{ background: 'var(--bg2)', borderColor: ctrl.autoWhitenBackground ? 'var(--primary)' : 'var(--border)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles size={14} style={{ color: ctrl.autoWhitenBackground ? 'var(--primary)' : 'var(--text3)', flexShrink: 0 }} />
                  <span className="text-xs font-bold truncate" style={{ color: 'var(--text)' }}>
                    {t('photoStudio.autoWhitenToggle')}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={ctrl.autoWhitenBackground}
                  onChange={(e) => ctrl.setAutoWhitenBackground(e.target.checked)}
                  style={{ accentColor: 'var(--primary)', width: 16, height: 16, cursor: 'pointer' }}
                />
              </label>
            </>
          )}

          {/* Zone d'affichage */}
          <div
            className="relative w-64 h-80 sm:w-72 sm:h-96 rounded-2xl overflow-hidden border-2 shadow-inner flex items-center justify-center bg-black"
            style={{ borderColor: 'var(--border2)' }}
          >
            {ctrl.displayImage ? (
              <>
                <img src={ctrl.displayImage} alt={ctrl.displayName} className="w-full h-full object-cover" />
                {ctrl.processing && (
                  <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white gap-2 backdrop-blur-[2px]">
                    <Sparkles className="animate-spin" size={28} style={{ color: 'var(--accent)' }} />
                    <span className="text-xs font-extrabold tracking-wide">{t('photoStudio.processingWhiteBg')}</span>
                  </div>
                )}
                {ctrl.showOriginal && (
                  <div className="absolute top-2.5 left-2.5 bg-black/70 text-white text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider">
                    {t('photoStudio.modeOriginal')}
                  </div>
                )}
              </>
            ) : ctrl.mode === 'WEBCAM' ? (
              <>
                <video
                  ref={ctrl.videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                  style={{ transform: ctrl.facingMode === 'user' ? 'scaleX(-1)' : 'none' }}
                />
                <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                  <div className="w-40 h-52 sm:w-44 sm:h-60 rounded-[50%/60%] border-2 border-dashed border-white/60 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  <div className="text-[10.5px] font-extrabold text-white/90 uppercase tracking-widest mt-3 drop-shadow">
                    {t('photoStudio.centerFace')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={ctrl.toggleFacingMode}
                  title={t('photoStudio.switchCamera')}
                  aria-label={t('photoStudio.switchCamera')}
                  className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/60 text-white border-0 cursor-pointer flex items-center justify-center"
                >
                  <SwitchCamera size={16} />
                </button>
                {ctrl.countdown !== null && ctrl.countdown > 0 && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 z-20">
                    <span className="text-7xl font-black text-white animate-ping">{ctrl.countdown}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="p-6 text-center text-white/80 space-y-3">
                <Upload size={36} className="mx-auto text-white/50" />
                <div className="text-xs font-bold">{t('photoStudio.selectPortraitPrompt')}</div>
                <button
                  type="button"
                  onClick={() => ctrl.fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white border-0 cursor-pointer shadow-sm"
                  style={{ background: 'var(--primary)' }}
                >
                  {t('photoStudio.chooseFile')}
                </button>
              </div>
            )}
          </div>

          <input
            ref={ctrl.fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={ctrl.handleFileUpload}
            className="hidden"
          />

          {ctrl.cameraError && ctrl.mode === 'WEBCAM' && (
            <div className="mt-3 p-2.5 rounded-xl border flex items-center gap-2 text-xs font-semibold max-w-sm" style={{ background: 'var(--amber-light)', borderColor: 'var(--amber)', color: 'var(--amber)' }}>
              <AlertCircle size={15} className="shrink-0" />
              <span>{ctrl.cameraError}</span>
            </div>
          )}

          {ctrl.rawImage && (
            <StudioRetouchToolbar
              studioMode={ctrl.studioMode}
              sensitivity={ctrl.sensitivity}
              showOriginal={ctrl.showOriginal}
              showSensitivity={ctrl.showSensitivity}
              aiUnavailableWarning={ctrl.aiUnavailableWarning}
              onSelectMode={(m) => {
                ctrl.setShowOriginal(false)
                void ctrl.applyStudioEffect(ctrl.rawImage!, m)
              }}
              onToggleShowOriginal={ctrl.setShowOriginal}
              onToggleSensitivity={() => ctrl.setShowSensitivity(!ctrl.showSensitivity)}
              onChangeSensitivity={(val) => {
                ctrl.setSensitivity(val)
                void ctrl.applyStudioEffect(ctrl.rawImage!, 'WHITE_STUDIO', val)
              }}
            />
          )}

          {/* Actions principales */}
          <div className="mt-3.5 flex items-center gap-2.5 w-full justify-center">
            {ctrl.rawImage ? (
              <>
                <button
                  type="button"
                  onClick={ctrl.resetCapture}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5"
                  style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <RotateCcw size={13} />
                  <span>{t('photoStudio.retake')}</span>
                </button>
                <button
                  type="button"
                  disabled={ctrl.saving || ctrl.processing}
                  onClick={ctrl.handleSave}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white border-0 cursor-pointer flex items-center gap-1.5 shadow-md disabled:opacity-50"
                  style={{ background: 'var(--primary)' }}
                >
                  <Check size={14} />
                  <span>{ctrl.saving ? t('photoStudio.saving') : t('photoStudio.validate')}</span>
                </button>
              </>
            ) : ctrl.mode === 'WEBCAM' ? (
              <>
                <button
                  type="button"
                  disabled={!ctrl.cameraActive || ctrl.countdown !== null}
                  onClick={() => ctrl.triggerCapture(true)}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white border-0 cursor-pointer flex items-center gap-1.5 shadow-md disabled:opacity-50"
                  style={{ background: 'var(--primary)' }}
                >
                  <Camera size={14} />
                  <span>{t('photoStudio.captureInstant')}</span>
                </button>
                <button
                  type="button"
                  disabled={!ctrl.cameraActive || ctrl.countdown !== null}
                  onClick={() => ctrl.triggerCapture(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text2)' }}
                >
                  <span>{t('photoStudio.captureTimer')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => ctrl.fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer flex items-center gap-1.5"
                style={{ background: 'var(--bg2)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <Upload size={13} />
                <span>{t('photoStudio.browseFiles')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Pied de modale */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--border)', background: 'var(--bg2)' }}>
          <div>
            {student.photoUrl && (
              <button
                type="button"
                disabled={ctrl.saving}
                onClick={ctrl.handleRemovePhoto}
                className="text-[11px] font-bold bg-transparent border-0 cursor-pointer hover:underline"
                style={{ color: 'var(--red)' }}
              >
                {t('photoStudio.deleteCurrent')}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text2)' }}
          >
            {t('photoStudio.close')}
          </button>
        </div>
      </div>
    </div>
  )
}
