// Business V4 (backend 0b95388): kỹ thuật viên được giao xác nhận đã nhận đủ tiền mặt bằng một lệnh, khoản thành đã trả ngay. Dùng
// chung cho khoản 30% / 70% của hợp đồng và báo giá sửa chữa (TechnicianCashConfirmRequest). Số tiền là số phải thu backend trả,
// gửi nguyên; không gửi mã tham chiếu hay ghi chú (backend tự ghi mã). Gửi lại đúng lệnh đã thành công thì backend trả lại đúng
// khoản đã trả, không ghi hai lần
// import giá trị qua "@/" để chạy được bằng node --test

export type TechnicianCashBody = { paymentAttemptId: string; amount: number }

export const technicianCashBody = (paymentAttemptId: string, amount: number): TechnicianCashBody => ({
  paymentAttemptId,
  amount,
})

/** Khoản đã đổi so với màn đang mở (bỏ chọn, hết hạn, đã trả, số tiền khác): đọc lại, không gửi lại lệnh cũ */
const RELOAD_CODES = new Set([
  'PAYMENT_CASH_NOT_SELECTED',
  'PAYMENT_ALREADY_PAID',
  'PAYMENT_CASH_AMOUNT_MISMATCH',
  'PAYMENT_CASH_RECEIPT_CONTEXT_MISMATCH',
])

export type CashConfirmFailure =
  /** Đọc lại khoản: đã trả thì coi như xong, chưa thì báo câu lỗi */
  | { action: 'reload' }
  /** Lệnh có thể đã tới backend (mất mạng, lỗi máy chủ): đọc lại trước khi cho bấm lại */
  | { action: 'ambiguous' }
  | { action: 'rate-limited'; seconds: number }
  | { action: 'message' }

type ErrorLike = {
  status?: number
  code?: string | null
  fieldErrors?: unknown
  details?: unknown
  retryAfter?: number | null
}

const keysOf = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value).map((k) => k.toLowerCase()) : []

export function cashConfirmFailure(error: unknown): CashConfirmFailure {
  const e = (typeof error === 'object' && error !== null ? error : {}) as ErrorLike
  const status = e.status ?? 0
  if (status === 429) return { action: 'rate-limited', seconds: e.retryAfter ?? 60 }
  if (e.code && RELOAD_CODES.has(e.code)) return { action: 'reload' }
  if (status === 400 || e.code === 'VALIDATION_FAILED') {
    // Lần trả hoặc số tiền không còn khớp khoản đang mở
    const keys = [...keysOf(e.fieldErrors), ...keysOf(e.details)]
    return keys.includes('paymentattemptid') || keys.includes('amount') ? { action: 'reload' } : { action: 'message' }
  }
  if (status === 0 || status >= 500) return { action: 'ambiguous' }
  return { action: 'message' }
}
