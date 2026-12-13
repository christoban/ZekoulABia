'use client'

import { Image as ImageIcon, Upload } from 'lucide-react'

interface Props {
  photoPreviewUrl: string | null
  photoZoom: number
  onZoomChange: (zoom: number) => void
  onSelectFile: (file: File) => void
}

export default function AtelierReferenceSpecimenCard({
  photoPreviewUrl,
  photoZoom,
  onZoomChange,
  onSelectFile,
}: Props) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ImageIcon size={14} /> Photo témoin du bulletin papier (locale)
        </span>
        <label style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <Upload size={12} /> Charger image locale
          <input
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onSelectFile(f)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {photoPreviewUrl && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--text3)' }}>
            <span>Zoom : {photoZoom}%</span>
            <input type="range" min={50} max={200} value={photoZoom} onChange={(e) => onZoomChange(Number(e.target.value))} />
          </div>
          <div style={{ maxHeight: 220, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg)', padding: 6 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoPreviewUrl} alt="Photo témoin" style={{ width: `${photoZoom}%`, maxWidth: 'none', borderRadius: 4 }} />
          </div>
        </div>
      )}
    </div>
  )
}

