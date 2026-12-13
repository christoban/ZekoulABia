import { io, type Socket } from 'socket.io-client'

let socket: Socket | null = null
let networkListenersBound = false

function handleOffline(): void {
  if (socket && (socket.connected || socket.active)) {
    socket.disconnect()
  }
}

function handleOnline(): void {
  if (socket && !socket.connected) {
    socket.connect()
  }
}

function bindNetworkListeners(): void {
  if (networkListenersBound || typeof window === 'undefined') return
  window.addEventListener('offline', handleOffline)
  window.addEventListener('online', handleOnline)
  networkListenersBound = true
}

function unbindNetworkListeners(): void {
  if (!networkListenersBound || typeof window === 'undefined') return
  window.removeEventListener('offline', handleOffline)
  window.removeEventListener('online', handleOnline)
  networkListenersBound = false
}

/**
 * Connexion Socket.io partagée (un seul socket par onglet, réutilisé par tous les composants
 * qui en ont besoin) — cible directement l'origine du backend (NEXT_PUBLIC_API_URL), pas le
 * proxy Next.js `rewrites()` qui ne couvre que /api/v2/* en HTTP, pas les upgrades WebSocket.
 * L'authentification se fait via le cookie access_token (withCredentials), voir socket/io.ts
 * côté backend. Mis en pause automatiquement hors ligne pour éviter les boucles de reconnexion.
 */
export function getNotificationSocket(): Socket {
  bindNetworkListeners()

  if (socket) {
    if (socket.connected) {
      socket.emit('auth:refresh')
    } else if (typeof navigator === 'undefined' || navigator.onLine) {
      socket.connect()
    }
    return socket
  }

  const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine
  socket = io(backendUrl, {
    withCredentials: true,
    autoConnect: isOnline,
    reconnection: true,
  })

  socket.on('connect', () => {
    socket?.emit('auth:refresh')
  })

  return socket
}

export function resetNotificationSocket(): void {
  unbindNetworkListeners()
  if (socket) {
    socket.disconnect()
    socket = null
  }
}

