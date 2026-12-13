// Nhịp hỏi lại trạng thái thanh toán khi bị giới hạn số lần (429). Không import giá trị qua "@/" để chạy được bằng node --test

/** Hỏi lại khi bị giới hạn số lần (429) mà backend không gửi Retry-After */
export const RATE_LIMIT_BACKOFF_MS = 60_000

type ErrorLike = { status?: number; retryAfter?: number | null }

const asError = (error: unknown): ErrorLike => (typeof error === 'object' && error !== null ? (error as ErrorLike) : {})

/**
 * Nhịp hỏi lại: `base` khi bình thường; bị giới hạn số lần thì chờ theo Retry-After (ít nhất 60 giây) để không dồn thêm lệnh;
 * `false` là không hỏi
 */
export function pollWithBackoff(base: number | false, error: unknown) {
  if (base === false) return false
  const e = asError(error)
  if (e.status !== 429) return base
  return Math.max(base, (e.retryAfter ?? 0) * 1000, RATE_LIMIT_BACKOFF_MS)
}
