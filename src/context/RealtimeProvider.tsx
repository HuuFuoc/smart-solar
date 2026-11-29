import { useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { useAuth } from '@/context/AuthProvider'
import { refreshAccessToken } from '@/services/api/client'
import { getAccessToken, getAccessTokenExpiresAt, getRefreshToken } from '@/services/api/tokens'
import { apiBaseUrl } from '@/services/api/url'
import { createBatcher, createDedupe, mergeKeys, refreshActive, resyncActive } from '@/services/realtime/batcher'
import { startRealtimeSession } from '@/services/realtime/connection'
import { resolveHubUrl } from '@/services/realtime/hubUrl'
import { FAMILY_KEYS } from '@/services/realtime/queryFamilies'
import { familiesFor, resyncFamilies, type Family } from '@/services/realtime/routing'
import { decodeToken, userIdFromToken } from '@/utils/jwt'

// Realtime không có giao diện: nhận gói tin từ hub thì tải lại query đang mở qua REST, không hiện gì thêm
// Tắt (mặc định), thiếu địa chỉ an toàn hay chưa đăng nhập thì không kết nối, không hẹn giờ: app chạy y như trước
// Gói tin không bao giờ xác nhận thanh toán, đổi trạng thái hay thêm thông báo; polling cũ vẫn giữ nguyên

const HUB_URL = resolveHubUrl({
  enabled: import.meta.env.VITE_REALTIME_ENABLED,
  hubUrl: import.meta.env.VITE_REALTIME_HUB_URL,
  apiBase: apiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  dev: import.meta.env.DEV,
  pageProtocol: typeof location === 'undefined' ? undefined : location.protocol,
})

/** Còn dưới chừng này thì refresh trước khi nối, vì hub đóng kết nối khi token hết hạn */
const EXPIRY_MARGIN_MS = 30_000

function expiresSoon(token: string) {
  const at = Date.parse(getAccessTokenExpiresAt() ?? '') || (decodeToken(token)?.exp ?? 0) * 1000
  return !at || at - Date.now() < EXPIRY_MARGIN_MS
}

const sameId = (a: string | null, b: string) => a === null || a.toLowerCase() === b.toLowerCase()

/** Mỗi tab một kết nối: phiên mới chờ phiên cũ dừng hẳn */
let previousStop: Promise<unknown> = Promise.resolve()

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user, status, isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.userId ?? null
  const role = user?.role ?? null

  useEffect(() => {
    if (!HUB_URL || status !== 'ready' || !isAuthenticated || !userId || !role) return
    let current = true

    // Dùng lại token và bộ refresh (single-flight + Web Locks) của client.ts; refresh hỏng thì chỉ kết nối hỏng,
    // việc đăng xuất vẫn do REST quyết như cũ
    const accessTokenFactory = async () => {
      let token = getAccessToken()
      if (!token || expiresSoon(token)) {
        if (!getRefreshToken()) throw new Error('no session')
        token = await refreshAccessToken()
      }
      if (!current || !sameId(userIdFromToken(token), userId)) throw new Error('session changed')
      return token
    }

    const toKeys = (families: Family[]) => families.flatMap((f) => FAMILY_KEYS[f])
    const batcher = createBatcher((keys) => {
      if (!current) return
      for (const queryKey of keys) void refreshActive(queryClient, queryKey)
    })
    const dedupe = createDedupe()

    const after = previousStop
    let session: ReturnType<typeof startRealtimeSession> | null = null

    // SDK chỉ tải khi bật: tắt thì bundle chính không có SignalR
    void import('@microsoft/signalr')
      .then(({ HubConnectionBuilder, LogLevel }) => {
        if (!current) return
        const hub = new HubConnectionBuilder()
          .withUrl(HUB_URL, { accessTokenFactory, withCredentials: false })
          .withAutomaticReconnect([0, 2_000, 5_000, 10_000, 30_000])
          // Không ghi log: URL của SDK có thể chứa access_token
          .configureLogging(LogLevel.None)
          .build()
        session = startRealtimeSession({
          hub,
          after,
          onEnvelope: (e) => {
            if (current && !dedupe.check(e)) batcher.add(toKeys(familiesFor(role, e)))
          },
          onSynced: (since) => {
            if (!current) return
            dedupe.clear()
            for (const queryKey of mergeKeys(toKeys(resyncFamilies(role))))
              void resyncActive(queryClient, queryKey, since)
          },
          onOnline: (run) => {
            window.addEventListener('online', run)
            return () => window.removeEventListener('online', run)
          },
        })
      })
      // Không tải được SDK (mất mạng giữa chừng): không realtime, polling vẫn chạy
      .catch(() => undefined)

    return () => {
      current = false
      batcher.dispose()
      previousStop = session?.stop() ?? after
    }
  }, [status, isAuthenticated, userId, role, queryClient])

  return children
}
