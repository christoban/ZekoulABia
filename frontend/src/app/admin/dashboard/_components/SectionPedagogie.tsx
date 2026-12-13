'use client'

import PedagogieView from '@/features/pedagogie/PedagogieView'
import type { OnToast } from '@/features/pedagogie/types'
import type { AdminSection } from '../_types'

interface Props {
  onToast: OnToast
  onNav?: (section: AdminSection) => void
}

export default function SectionPedagogie({ onToast }: Props) {
  return <PedagogieView onToast={onToast} />
}
