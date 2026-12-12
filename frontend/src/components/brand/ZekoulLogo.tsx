import type { CSSProperties } from 'react'

export type ZekoulLogoVariant = 'horizontal' | 'vertical' | 'mark'
export type ZekoulLogoSurface = 'auto' | 'light' | 'dark'

export interface ZekoulLogoProps {
  /** Format du logo : horizontal (en-têtes, sidebars), vertical (login, splash) ou mark (squircle seul). */
  variant?: ZekoulLogoVariant
  /**
   * Fond sur lequel le logo est posé :
   * - 'light' : variante vert forêt sur fond clair ;
   * - 'dark'  : variante claire/émeraude sur fond sombre (sidebar, footer, dark mode) ;
   * - 'auto'  : bascule automatiquement via la classe `.dark` (zéro flash SSR).
   */
  surface?: ZekoulLogoSurface
  /** Hauteur en pixels (la largeur s'adapte en conservant les proportions exactes). */
  height?: number
  alt?: string
  className?: string
  style?: CSSProperties
  priority?: boolean
}

export const ZEKOUL_LOGO_ASSETS: Record<ZekoulLogoVariant, { onLight: string; onDark: string }> = {
  horizontal: {
    onLight: '/brand/zekoulabia-horizontal-on-light.png',
    onDark: '/brand/zekoulabia-horizontal-on-dark.png',
  },
  vertical: {
    onLight: '/brand/zekoulabia-vertical-on-light.png',
    onDark: '/brand/zekoulabia-vertical-on-dark.png',
  },
  mark: {
    onLight: '/brand/zekoulabia-mark-on-light.png',
    onDark: '/brand/zekoulabia-mark-on-dark.png',
  },
}

const DEFAULT_HEIGHT: Record<ZekoulLogoVariant, number> = {
  horizontal: 34,
  vertical: 92,
  mark: 36,
}

export default function ZekoulLogo({
  variant = 'horizontal',
  surface = 'auto',
  height,
  alt = 'ZekoulABia',
  className = '',
  style,
  priority = false,
}: ZekoulLogoProps) {
  const resolvedHeight = height ?? DEFAULT_HEIGHT[variant]
  const assets = ZEKOUL_LOGO_ASSETS[variant]
  const imgStyle: CSSProperties = {
    height: resolvedHeight,
    width: 'auto',
    objectFit: 'contain',
    userSelect: 'none',
    flexShrink: 0,
    ...style,
  }
  const loading = priority ? 'eager' : 'lazy'
  const decoding = priority ? 'sync' : 'async'

  if (surface === 'light') {
    return (
      <img
        src={assets.onLight}
        alt={alt}
        loading={loading}
        decoding={decoding}
        className={`block ${className}`.trim()}
        style={imgStyle}
      />
    )
  }

  if (surface === 'dark') {
    return (
      <img
        src={assets.onDark}
        alt={alt}
        loading={loading}
        decoding={decoding}
        className={`block ${className}`.trim()}
        style={imgStyle}
      />
    )
  }

  return (
    <span className={`inline-flex items-center shrink-0 ${className}`.trim()}>
      <img
        src={assets.onLight}
        alt={alt}
        loading={loading}
        decoding={decoding}
        className="block dark:hidden"
        style={imgStyle}
      />
      <img
        src={assets.onDark}
        alt={alt}
        loading={loading}
        decoding={decoding}
        className="hidden dark:block"
        style={imgStyle}
      />
    </span>
  )
}

