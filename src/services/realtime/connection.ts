// Vòng đời một kết nối hub cho một phiên đăng nhập. Không import runtime từ '@/' hay SDK: RealtimeProvider truyền hub thật vào,
// test truyền hub giả. Kết nối hỏng không bao giờ làm đăng xuất hay hiện lỗi: polling vẫn chạy như cũ
// - withAutomaticReconnect của SDK lo việc nối lại sau khi đã kết nối; ở đây chỉ lo lần start đầu thất bại và khi SDK bỏ cuộc
// - Hai cơ chế không chạy cùng lúc: chỉ hẹn giờ thử lại sau khi start bị từ chối hoặc sau onclose

import { HUB_METHOD, parseEnvelope, type RealtimeEnvelope } from './contract.ts'

/** Phần của HubConnection (@microsoft/signalr) mà phiên dùng tới */
export type HubLike = {
  on(method: string, handler: (arg: unknown) => void): void
  off(method: string, handler: (arg: unknown) => void): void
  onreconnecting(callback: (error?: Error) => void): void
  onreconnected(callback: () => void): void
  onclose(callback: (error?: Error) => void): void
  start(): Promise<void>
  stop(): Promise<void>
}

export type SessionDeps = {
  hub: HubLike
  onEnvelope: (e: RealtimeEnvelope) => void
  /** Gọi sau mỗi lần kết nối / nối lại thành công để tải lại theo REST; `since` là lúc bắt đầu lần kết nối đó */
  onSynced: (since: number) => void
  /** Chờ phiên trước dừng hẳn (StrictMode, đổi tài khoản) để mỗi tab chỉ có một kết nối */
  after?: Promise<unknown>
  setTimer?: (run: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
  random?: () => number
  now?: () => number
  /** Đăng ký nghe sự kiện có mạng lại, trả hàm huỷ */
  onOnline?: (run: () => void) => () => void
}

// Thử lại lần start: 2, 5, 10, 30 giây rồi mỗi phút, lệch ngẫu nhiên ±20% để các tab không gọi cùng lúc
const START_DELAYS = [2_000, 5_000, 10_000, 30_000]
const SLOW_MS = 60_000
// Hub tắt / sai đường dẫn (404) hay bị từ chối xác thực (401/403) thì không thử dồn: chờ lâu, hoặc chờ có mạng lại / phiên mới
const NOT_FOUND_MS = 15 * 60_000
const AUTH_MS = 5 * 60_000
const TOO_MANY_MS = 2 * 60_000

/** Mã HTTP trong lỗi của SDK (HttpError.statusCode hoặc chuỗi "Status code 'NNN'"), không có thì null */
export function errorStatus(error: unknown): number | null {
  const code = (error as { statusCode?: unknown } | null)?.statusCode
  if (typeof code === 'number') return code
  const match = /Status code '(\d{3})'/.exec(String((error as { message?: unknown } | null)?.message ?? ''))
  return match ? Number(match[1]) : null
}

/** Thời gian chờ trước lần thử thứ `attempt` (tính từ 0), chưa cộng lệch ngẫu nhiên */
export function retryDelayMs(error: unknown, attempt: number): number {
  const status = errorStatus(error)
  if (status === 404) return NOT_FOUND_MS
  if (status === 401 || status === 403) return AUTH_MS
  if (status === 429) return TOO_MANY_MS
  return START_DELAYS[attempt] ?? SLOW_MS
}

export function startRealtimeSession(deps: SessionDeps) {
  const {
    hub,
    setTimer = (run, ms) => setTimeout(run, ms),
    clearTimer = (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    random = Math.random,
    now = Date.now,
  } = deps
  let disposed = false
  let connected = false
  let starting = false
  let attempt = 0
  let timer: unknown = null
  /** Lúc bắt đầu lần kết nối / nối lại hiện tại: gói tin trước đó có thể đã lỡ */
  let attemptAt = 0

  const onMessage = (raw: unknown) => {
    if (disposed) return
    const envelope = parseEnvelope(raw)
    if (envelope) deps.onEnvelope(envelope)
  }

  function schedule(error: unknown) {
    if (disposed || timer !== null || starting) return
    const base = retryDelayMs(error, attempt)
    attempt += 1
    timer = setTimer(
      () => {
        timer = null
        connect()
      },
      Math.round(base * (0.8 + random() * 0.4)),
    )
  }

  function connect() {
    if (disposed || connected || starting) return
    starting = true
    attemptAt = now()
    hub.start().then(
      () => {
        starting = false
        if (disposed) return
        connected = true
        attempt = 0
        deps.onSynced(attemptAt)
      },
      (error: unknown) => {
        starting = false
        schedule(error)
      },
    )
  }

  hub.on(HUB_METHOD, onMessage)
  hub.onreconnecting(() => {
    attemptAt = now()
  })
  hub.onreconnected(() => {
    if (!disposed) deps.onSynced(attemptAt)
  })
  hub.onclose((error) => {
    connected = false
    schedule(error)
  })
  const offOnline = deps.onOnline?.(() => {
    // Có mạng lại: thử ngay thay vì chờ hết hẹn (navigator.onLine chỉ là gợi ý, thất bại thì lại hẹn giờ)
    if (disposed || connected || starting || timer === null) return
    clearTimer(timer)
    timer = null
    attempt = 0
    connect()
  })

  // Phiên trước lỗi khi dừng cũng không chặn phiên này
  void (deps.after ?? Promise.resolve()).catch(() => undefined).then(connect)

  return {
    /** Dừng hẳn: huỷ hẹn giờ, bỏ nghe, đóng kết nối (kể cả khi đang start). Không bao giờ ném lỗi */
    stop(): Promise<void> {
      disposed = true
      if (timer !== null) clearTimer(timer)
      timer = null
      offOnline?.()
      hub.off(HUB_METHOD, onMessage)
      return hub.stop().catch(() => undefined)
    },
  }
}
