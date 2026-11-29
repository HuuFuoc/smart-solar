// Gộp gói tin dồn dập (một commit có thể bắn tới 500) thành một lượt tải lại, và bỏ gói tin lặp trong phiên

export type Key = readonly unknown[]

type Timers = {
  setTimer: (run: () => void, ms: number) => unknown
  clearTimer: (handle: unknown) => void
}

const defaultTimers: Timers = {
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

function isPrefix(prefix: Key, key: Key) {
  return prefix.length < key.length && prefix.every((part, i) => part === key[i])
}

/** Bỏ khoá trùng và khoá con khi đã có khoá cha (invalidate theo tiền tố đã gồm khoá con) */
export function mergeKeys(keys: readonly Key[]): Key[] {
  const unique = [...new Map(keys.map((k) => [JSON.stringify(k), k])).values()]
  return unique.filter((k) => !unique.some((other) => isPrefix(other, k)))
}

/**
 * Gom khoá trong `windowMs` rồi gọi `flush` một lần. Khoá đến trong lúc đang tải lại sẽ vào lượt sau (tải lại cuối), nên dữ liệu
 * cuối cùng luôn mới hơn gói tin cuối. Số khoá khác nhau bị chặn bởi số nhóm query, không lớn theo số gói tin
 */
export function createBatcher(flush: (keys: Key[]) => void, windowMs = 150, timers: Timers = defaultTimers) {
  let pending: Key[] = []
  let handle: unknown = null
  return {
    add(keys: readonly Key[]) {
      if (!keys.length) return
      pending = mergeKeys([...pending, ...keys])
      handle ??= timers.setTimer(() => {
        handle = null
        const batch = pending
        pending = []
        flush(batch)
      }, windowMs)
    },
    dispose() {
      if (handle !== null) timers.clearTimer(handle)
      handle = null
      pending = []
    },
  }
}

/** Phần của QueryClient (@tanstack/query-core) mà refreshActive dùng tới */
type QueryState = { data: unknown; fetchStatus: string; dataUpdatedAt: number }
type QueryClientLike = {
  invalidateQueries(filters: {
    queryKey: Key
    refetchType: 'active'
    exact?: boolean
    predicate?: (query: { state: QueryState }) => boolean
  }): Promise<void>
  getQueryCache(): {
    findAll(filters: { queryKey: Key; type: 'active' }): { queryKey: Key; state: QueryState }[]
  }
}

/**
 * Đồng bộ lại sau khi kết nối / nối lại: chỉ tải lại query có dữ liệu cũ hơn lúc bắt đầu kết nối và không đang tải. Query vừa tải
 * khi đăng nhập không bị gọi lần hai (API điều phối của khách chỉ cho 20 lượt mỗi phút). Thay đổi rơi vào lúc đang bắt tay
 * (vài trăm ms) thì polling lo
 */
export function resyncActive(client: QueryClientLike, queryKey: Key, since: number) {
  return client
    .invalidateQueries({
      queryKey,
      refetchType: 'active',
      predicate: (q) => q.state.fetchStatus !== 'fetching' && q.state.dataUpdatedAt < since,
    })
    .catch(() => undefined)
}

/**
 * Tải lại query đang mở theo tiền tố. Query đang tải lần đầu (chưa có dữ liệu) thì React Query gộp vào lần tải đang chạy, mà
 * lần đó có thể bắt đầu trước commit: tải thêm đúng một lần sau khi nó xong. Query đã có dữ liệu thì lần tải cũ bị huỷ và gọi lại
 */
export async function refreshActive(client: QueryClientLike, queryKey: Key) {
  const loading = client
    .getQueryCache()
    .findAll({ queryKey, type: 'active' })
    .filter((q) => q.state.fetchStatus === 'fetching' && q.state.data === undefined)
    .map((q) => q.queryKey)
  await client.invalidateQueries({ queryKey, refetchType: 'active' }).catch(() => undefined)
  await Promise.all(
    loading.map((key) =>
      client.invalidateQueries({ queryKey: key, refetchType: 'active', exact: true }).catch(() => undefined),
    ),
  )
}

/**
 * Nhớ gói tin đã xử lý theo (source, eventType, eventId): tạo và đã đọc dùng chung eventId nên không khoá theo eventId một mình.
 * Giữ tối đa `max` mục, bỏ mục cũ nhất; xoá khi nối lại / đổi phiên
 */
export function createDedupe(max = 1000) {
  const seen = new Set<string>()
  return {
    /** true nếu gói tin này đã gặp */
    check(e: { source: string; eventType: string; eventId: string }) {
      const key = `${e.source}|${e.eventType}|${e.eventId}`
      if (seen.has(key)) return true
      seen.add(key)
      if (seen.size > max) seen.delete(seen.values().next().value as string)
      return false
    },
    clear: () => seen.clear(),
  }
}
