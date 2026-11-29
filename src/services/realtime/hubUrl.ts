// Địa chỉ hub realtime. Hub nằm ở /hubs/realtime của backend, KHÔNG nằm dưới /api
// Bật bằng VITE_REALTIME_ENABLED=true (đọc lúc build). Không ra được địa chỉ an toàn thì trả null: không kết nối, polling chạy như cũ
//   VITE_REALTIME_HUB_URL khai rõ (ưu tiên): https://host/hubs/realtime; '/hubs/realtime' chỉ khi dev (proxy của Vite)
//   Để trống: suy từ địa chỉ REST đã chuẩn hoá. '/api' chỉ dùng được khi dev, vì vercel.json không chuyển tiếp /hubs
//   https://host/api -> https://host/hubs/realtime, https://host/x/api -> https://host/x/hubs/realtime, /api/v2 thì không đoán

export const HUB_PATH = '/hubs/realtime'

export type HubUrlInput = {
  enabled: string | undefined
  hubUrl: string | undefined
  /** Kết quả apiBaseUrl() */
  apiBase: string
  dev: boolean
  /** location.protocol của trang, để chặn gọi http từ trang https */
  pageProtocol?: string
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

function trimSlashes(path: string) {
  return path.replace(/\/+$/, '')
}

/** Địa chỉ tuyệt đối hợp lệ thì trả origin + path, không thì null */
function checkAbsolute(
  raw: string,
  dev: boolean,
  pageProtocol: string | undefined,
  expectPath: (path: string) => string | null,
) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.username || url.password || url.search || url.hash || raw.includes('#') || raw.includes('?')) return null
  const secure = url.protocol === 'https:'
  // Không gửi JWT qua http công khai; http chỉ cho máy của mình khi dev
  if (!secure && !(url.protocol === 'http:' && dev && LOCAL_HOSTS.has(url.hostname))) return null
  if (!secure && pageProtocol === 'https:') return null
  const path = expectPath(trimSlashes(url.pathname))
  return path === null ? null : url.origin + path
}

export function resolveHubUrl({ enabled, hubUrl, apiBase, dev, pageProtocol }: HubUrlInput): string | null {
  if (enabled?.trim().toLowerCase() !== 'true') return null

  const explicit = hubUrl?.trim()
  if (explicit) {
    if (explicit.startsWith('/')) return dev && trimSlashes(explicit) === HUB_PATH ? HUB_PATH : null
    return checkAbsolute(explicit, dev, pageProtocol, (path) =>
      path.endsWith(HUB_PATH) && !/(^|\/)api(\/|$)/i.test(path.slice(0, -HUB_PATH.length)) ? path : null,
    )
  }

  if (!/^https?:\/\//i.test(apiBase)) return dev && trimSlashes(apiBase) === '/api' ? HUB_PATH : null
  return checkAbsolute(apiBase, dev, pageProtocol, (path) => {
    const prefix = /^(.*)\/api$/i.exec(path)?.[1]
    // Tiền tố triển khai giữ nguyên, nhưng tiền tố còn chứa "api" (vd /api/v1/api) là mơ hồ
    if (prefix === undefined || /(^|\/)api(\/|$)/i.test(prefix)) return null
    return prefix + HUB_PATH
  })
}
