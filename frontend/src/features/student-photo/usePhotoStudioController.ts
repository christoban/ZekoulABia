'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { fetchApi } from '@/lib/fetchApi'
import { confirmAction } from '@/components/shell/ConfirmDialog'
import {
  processStudentPhotoDetailed,
  cropToPortraitIdentity,
  type PhotoStudioMode,
} from './imageBackgroundProcessor'
import { warmupPortraitSegmenter } from './selfieSegmenter'

export interface PhotoStudioStudent {
  id: string
  userId?: string
  firstName?: string
  lastName?: string
  name?: string
  matricule?: string | null
  className?: string
  photoUrl?: string | null
}

interface UsePhotoStudioControllerParams {
  student: PhotoStudioStudent
  t: (key: string) => string
  onClose: () => void
  onSuccess: (newPhotoUrl: string | null) => void
  onToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
}

export function usePhotoStudioController({
  student,
  t,
  onClose,
  onSuccess,
  onToast,
}: UsePhotoStudioControllerParams) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [mode, setMode] = useState<'WEBCAM' | 'UPLOAD'>('WEBCAM')
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment')
  const [autoWhitenBackground, setAutoWhitenBackground] = useState(true)
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [countdown, setCountdown] = useState<number | null>(null)

  const [rawImage, setRawImage] = useState<string | null>(null)
  const [finalImage, setFinalImage] = useState<string | null>(null)
  const [studioMode, setStudioMode] = useState<PhotoStudioMode>('WHITE_STUDIO')
  const [sensitivity, setSensitivity] = useState(50)
  const [processing, setProcessing] = useState(false)
  const [aiUnavailableWarning, setAiUnavailableWarning] = useState(false)
  const [showOriginal, setShowOriginal] = useState(false)
  const [showSensitivity, setShowSensitivity] = useState(false)
  const [saving, setSaving] = useState(false)

  const displayName =
    student.name?.trim() ||
    `${student.firstName ?? ''} ${student.lastName ?? ''}`.trim() ||
    'Élève'

  useEffect(() => {
    warmupPortraitSegmenter()
  }, [])

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    setCameraActive(false)
  }, [])

  const startCamera = useCallback(async (requestedFacing: 'user' | 'environment') => {
    setCameraError(null)
    setCameraActive(false)
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { ideal: requestedFacing } },
          audio: false,
        })
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
        setCameraActive(true)
      }
    } catch (err: unknown) {
      setCameraActive(false)
      const errName = err instanceof DOMException || err instanceof Error ? err.name : ''
      const msg =
        errName === 'NotAllowedError'
          ? t('photoStudio.cameraDenied')
          : t('photoStudio.cameraUnavailable')
      setCameraError(msg)
      setMode('UPLOAD')
    }
  }, [t])

  useEffect(() => {
    if (mode === 'WEBCAM' && !rawImage) {
      void startCamera(facingMode)
    } else {
      stopCamera()
    }
    return () => { stopCamera() }
  }, [mode, rawImage, facingMode, startCamera, stopCamera])

  const applyStudioEffect = useCallback(
    async (sourceUrl: string, targetMode: PhotoStudioMode, sens = sensitivity) => {
      setStudioMode(targetMode)
      setAiUnavailableWarning(false)
      if (targetMode === 'ORIGINAL') {
        setFinalImage(sourceUrl)
        return
      }
      setProcessing(true)
      try {
        const res = await processStudentPhotoDetailed(sourceUrl, { mode: targetMode, sensitivity: sens })
        setFinalImage(res.dataUrl)
        if (targetMode === 'WHITE_STUDIO' && !res.usedAiSegmentation) {
          setAiUnavailableWarning(true)
        }
      } catch {
        setFinalImage(sourceUrl)
        if (targetMode === 'WHITE_STUDIO') setAiUnavailableWarning(true)
      } finally {
        setProcessing(false)
      }
    },
    [sensitivity],
  )

  const captureFrame = useCallback(() => {
    if (!videoRef.current) return
    const mirror = facingMode === 'user'
    const dataUrl = cropToPortraitIdentity(videoRef.current, mirror)
    if (!dataUrl) return
    setRawImage(dataUrl)
    setShowOriginal(false)
    stopCamera()
    const targetMode: PhotoStudioMode = autoWhitenBackground ? 'WHITE_STUDIO' : 'ORIGINAL'
    void applyStudioEffect(dataUrl, targetMode)
  }, [facingMode, autoWhitenBackground, stopCamera, applyStudioEffect])

  useEffect(() => {
    if (countdown === null) return
    if (countdown <= 0) {
      setCountdown(null)
      captureFrame()
      return
    }
    const timer = setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000)
    return () => clearTimeout(timer)
  }, [countdown, captureFrame])

  const triggerCapture = (instant = false) => {
    if (!cameraActive || countdown !== null) return
    if (instant) {
      captureFrame()
      return
    }
    setCountdown(3)
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onToast(t('photoStudio.invalidFormat'), 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new Image()
      img.onload = () => {
        const dataUrl = cropToPortraitIdentity(img, false)
        if (dataUrl) {
          setRawImage(dataUrl)
          setShowOriginal(false)
          const targetMode: PhotoStudioMode = autoWhitenBackground ? 'WHITE_STUDIO' : 'ORIGINAL'
          void applyStudioEffect(dataUrl, targetMode)
        }
      }
      img.src = ev.target?.result as string
    }
    reader.readAsDataURL(file)
  }

  const handleSave = async () => {
    const imageToSave = studioMode === 'ORIGINAL' ? rawImage : (finalImage || rawImage)
    if (!imageToSave) return
    setSaving(true)
    const studentTargetId = student.userId || student.id

    try {
      const res = await fetchApi(`/api/v2/students/${studentTargetId}/official-photo`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ photoUrl: imageToSave }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        onToast(`${t('photoStudio.savedToast')} (${displayName})`, 'success')
        onSuccess(json.data?.photoUrl || imageToSave)
        onClose()
      } else {
        onToast(json.message || t('photoStudio.saveError'), 'error')
      }
    } catch {
      onToast(t('photoStudio.networkError'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleRemovePhoto = async () => {
    const ok = await confirmAction({
      message: `${t('photoStudio.confirmDelete')} (${displayName}) ?`,
      danger: true,
    })
    if (!ok) return
    setSaving(true)
    const studentTargetId = student.userId || student.id

    try {
      const res = await fetchApi(`/api/v2/students/${studentTargetId}/official-photo`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ photoUrl: null }),
      })
      const json = await res.json()
      if (res.ok && json.success) {
        onToast(t('photoStudio.deletedToast'), 'success')
        onSuccess(null)
        onClose()
      } else {
        onToast(json.message || t('photoStudio.deleteError'), 'error')
      }
    } catch {
      onToast(t('photoStudio.networkError'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const resetCapture = () => {
    setRawImage(null)
    setFinalImage(null)
    setShowOriginal(false)
    setAiUnavailableWarning(false)
  }

  return {
    videoRef,
    fileInputRef,
    displayName,
    mode,
    setMode,
    facingMode,
    toggleFacingMode: () => setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user')),
    autoWhitenBackground,
    setAutoWhitenBackground,
    cameraActive,
    cameraError,
    countdown,
    rawImage,
    displayImage: showOriginal ? rawImage : (finalImage || rawImage),
    studioMode,
    sensitivity,
    setSensitivity,
    processing,
    aiUnavailableWarning,
    showOriginal,
    setShowOriginal,
    showSensitivity,
    setShowSensitivity,
    saving,
    applyStudioEffect,
    triggerCapture,
    handleFileUpload,
    handleSave,
    handleRemovePhoto,
    resetCapture,
  }
}

