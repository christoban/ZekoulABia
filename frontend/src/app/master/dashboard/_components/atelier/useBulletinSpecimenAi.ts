'use client'

import { useCallback, useState } from 'react'
import {
  deleteStoredBulletinSpecimen,
  extractBulletinModelFromSpecimen,
  getStoredBulletinSpecimenUrl,
  type AtelierAiProposalDto,
  type AtelierIdentityKitDto,
} from '../../_api/bulletinAtelier'
import {
  prepareBulletinSpecimenFile,
  type PreparedBulletinSpecimen,
} from '@/features/bulletins/specimenClientPrepare'
import type { Toast } from '../../_types'

export function useBulletinSpecimenAi(params: {
  schoolId: string
  onToast: (msg: string, type?: Toast['type']) => void
  onKitUpdated: (kit: AtelierIdentityKitDto | null) => void
}) {
  const { schoolId, onToast, onKitUpdated } = params
  const [preparedSpecimen, setPreparedSpecimen] = useState<PreparedBulletinSpecimen | null>(null)
  const [storedSpecimenUrl, setStoredSpecimenUrl] = useState<string | null>(null)
  const [preparingFile, setPreparingFile] = useState(false)
  const [extractingAi, setExtractingAi] = useState(false)
  const [aiProposal, setAiProposal] = useState<AtelierAiProposalDto | null>(null)

  const syncStoredSpecimenForSchool = useCallback(
    (sid: string, hasStoredKey: boolean) => {
      setPreparedSpecimen(null)
      setAiProposal(null)
      setStoredSpecimenUrl(hasStoredKey ? getStoredBulletinSpecimenUrl(sid, Date.now()) : null)
    },
    [],
  )

  const handleSelectSpecimenFile = useCallback(
    async (file: File) => {
      setPreparingFile(true)
      setAiProposal(null)
      try {
        const prepared = await prepareBulletinSpecimenFile(file)
        setPreparedSpecimen(prepared)
        onToast(
          prepared.isPdf
            ? 'PDF converti en image haute netteté — prêt pour l’analyse IA.'
            : 'Image chargée et optimisée — prête pour l’analyse IA.',
          'info',
        )
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Impossible de préparer ce document', 'error')
      } finally {
        setPreparingFile(false)
      }
    },
    [onToast],
  )

  const handleTriggerAiExtraction = useCallback(async () => {
    if (!schoolId || !preparedSpecimen) return
    setExtractingAi(true)
    try {
      const res = await extractBulletinModelFromSpecimen(schoolId, {
        imageDataUri: preparedSpecimen.dataUri,
        extractedPdfText: preparedSpecimen.extractedPdfText,
        dominantColorHex: preparedSpecimen.dominantColorHex,
        persistSpecimen: true,
      })
      setAiProposal(res.proposal)
      if (res.identityKit) onKitUpdated(res.identityKit)
      if (res.specimenAssetKey) {
        setStoredSpecimenUrl(getStoredBulletinSpecimenUrl(schoolId, Date.now()))
      }
      onToast(
        `Analyse IA terminée (confiance ${res.proposal.confidence.overall}%). Cliquez sur « Appliquer » pour prévisualiser.`,
        'success',
      )
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur lors de l’analyse IA du spécimen', 'error')
    } finally {
      setExtractingAi(false)
    }
  }, [schoolId, preparedSpecimen, onKitUpdated, onToast])

  const handlePurgeStoredSpecimen = useCallback(async () => {
    if (!schoolId) return
    try {
      const res = await deleteStoredBulletinSpecimen(schoolId)
      setStoredSpecimenUrl(null)
      setPreparedSpecimen(null)
      setAiProposal(null)
      onKitUpdated(res.identityKit)
      onToast('Spécimen témoin purgé du serveur.', 'info')
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Impossible de purger le spécimen', 'error')
    }
  }, [schoolId, onKitUpdated, onToast])

  return {
    specimenPreviewUrl: preparedSpecimen?.dataUri ?? storedSpecimenUrl,
    preparedSpecimen,
    preparingFile,
    extractingAi,
    aiProposal,
    syncStoredSpecimenForSchool,
    handleSelectSpecimenFile,
    handleTriggerAiExtraction,
    handlePurgeStoredSpecimen,
  }
}

