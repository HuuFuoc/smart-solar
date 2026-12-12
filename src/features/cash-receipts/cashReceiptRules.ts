import type { Tone } from '@/components/common/ui/badge'
import type { CashReceiptView, InstallmentPaymentView, StaffCashReceiptView } from '@/types/res/paymentPlanRes'

// Luật đọc phiếu thu tiền mặt gửi trước Business V4 (backend 0b95388). Không còn tạo, xác nhận hay yêu cầu bổ sung phiếu thu: kỹ
// thuật viên được giao xác nhận đã nhận tiền mặt trên ứng dụng. Một phiếu cũ còn SUBMITTED giữ khoản ở AWAITING_CASH_CONFIRMATION,
// chặn bỏ chọn tiền mặt (409 PAYMENT_CASH_RECEIPT_UNDER_REVIEW) và tự đóng (WITHDRAWN) khi kỹ thuật viên xác nhận. Không import giá
// trị qua "@/" để chạy được bằng node --test

/** Hỏi lại khoản khi còn phiếu thu cũ đang mở */
export const RECEIPT_SUBMITTED_POLL_MS = 15_000
/** Hỏi lại danh sách và chi tiết phiếu thu khi đang mở trang */
export const RECEIPT_QUEUE_POLL_MS = 30_000
/** Hỏi lại khi bị giới hạn số lần (429) mà backend không gửi Retry-After */
export const RATE_LIMIT_BACKOFF_MS = 60_000

export const CASH_RECEIPT_STATUSES: Record<string, { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Còn mở', tone: 'warn' },
  ACCEPTED: { label: 'Đã xác nhận', tone: 'ok' },
  REJECTED: { label: 'Đã yêu cầu bổ sung', tone: 'danger' },
  WITHDRAWN: { label: 'Đã đóng', tone: 'neutral' },
}

/** Bộ lọc danh sách phiếu thu; ALL (mặc định) là không gửi `status` */
export const RECEIPT_QUEUE_FILTERS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'SUBMITTED', label: 'Còn mở' },
  { value: 'ACCEPTED', label: 'Đã xác nhận' },
  { value: 'REJECTED', label: 'Đã yêu cầu bổ sung' },
] as const

export type ReceiptQueueFilter = (typeof RECEIPT_QUEUE_FILTERS)[number]['value']

export const readQueueFilter = (raw: string | null | undefined): ReceiptQueueFilter =>
  RECEIPT_QUEUE_FILTERS.find((f) => f.value === raw)?.value ?? 'ALL'

export const receiptStatusMeta = (status: string | null | undefined) =>
  (status ? CASH_RECEIPT_STATUSES[status] : undefined) ?? { label: status ?? '—', tone: 'neutral' as Tone }

// ---------- Khoản thanh toán ----------

type PaymentView = Pick<InstallmentPaymentView, 'paymentState' | 'current' | 'currentCashReceipt' | 'cashReceipts'>

/**
 * Máy chủ có phiếu thu: đọc của kỹ thuật viên / nhân viên luôn trả `cashReceipts` là mảng (rỗng khi chưa gửi). Thiếu trường
 * (undefined) là bản cũ, null là đường của khách: không hiện gì về phiếu thu
 */
export const receiptsSupported = (view: Pick<InstallmentPaymentView, 'cashReceipts'> | null | undefined) =>
  Array.isArray(view?.cashReceipts)

/** Phiếu thu của lần thanh toán đang mở (bỏ phiếu của lần khác nếu có) */
export function currentReceipt(view: PaymentView | null | undefined): CashReceiptView | null {
  const receipt = view?.currentCashReceipt ?? null
  if (!receipt) return null
  const attemptId = view?.current?.paymentAttemptId
  return attemptId && receipt.paymentAttemptId !== attemptId ? null : receipt
}

/** Còn phiếu thu cũ đang mở: ẩn "Bỏ chọn tiền mặt" (backend trả 409 PAYMENT_CASH_RECEIPT_UNDER_REVIEW) */
export const cashReceiptUnderReview = (view: PaymentView | null | undefined) =>
  view?.paymentState === 'AWAITING_CASH_CONFIRMATION' && currentReceipt(view)?.status === 'SUBMITTED'

/** Khoản đã trả bằng phiếu thu được xác nhận trước Business V4 */
export function acceptedReceipt(view: PaymentView | null | undefined) {
  const receipt = currentReceipt(view)
  return view?.paymentState === 'PAID' && receipt?.status === 'ACCEPTED' ? receipt : null
}

/** Lịch sử để hiện: mọi phiếu đã gửi, mới nhất trước */
export const receiptHistory = (view: Pick<InstallmentPaymentView, 'cashReceipts'> | null | undefined) =>
  [...(view?.cashReceipts ?? [])].sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))

// ---------- Danh sách phiếu thu ----------

/** Phiếu thu của đơn mua gói dịch vụ riêng (backend 1cc8805): có hợp đồng, không có khoản 30/70, báo giá hay yêu cầu hậu mãi */
export const isPackageReceipt = (row: Pick<StaffCashReceiptView, 'context'> & { receipt?: { kind?: string } }) =>
  row.context === 'AFTER_SALES_PACKAGE' || row.receipt?.kind === 'SERVICE_PACKAGE'

/** Nhãn ngữ cảnh của một dòng: đợt của hợp đồng 30/70, báo giá hậu mãi hoặc mua gói dịch vụ */
export function receiptContextLabel(
  row: Pick<
    StaffCashReceiptView,
    'context' | 'installmentSequence' | 'installmentKind' | 'serviceRequestNumber' | 'quotationVersion'
  > & { receipt?: { kind?: string } },
) {
  if (isPackageReceipt(row)) return 'Mua gói dịch vụ'
  if (row.context === 'AFTER_SALES_QUOTATION') {
    const version = row.quotationVersion ? `, báo giá lần ${row.quotationVersion}` : ''
    return `Hậu mãi ${row.serviceRequestNumber ?? ''}${version}`.trim()
  }
  if (row.context === 'INSTALLATION_BALANCE' || row.installmentKind === 'BALANCE' || row.installmentSequence === 2)
    return 'Đợt 2 (70%)'
  return 'Đợt 1 (30%)'
}

// ---------- Hỏi lại, thử lại ----------

type ErrorLike = { status?: number; code?: string | null; retryAfter?: number | null }

const asError = (error: unknown): ErrorLike => (typeof error === 'object' && error !== null ? (error as ErrorLike) : {})

const UNAVAILABLE_CODES = new Set(['SCHEMA_NOT_READY', 'FEATURE_PENDING_MIGRATION'])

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

/** Nhịp hỏi lại khoản khi còn phiếu thu cũ đang mở; null để luật chung quyết định */
export function receiptPollMs(view: PaymentView | null | undefined): number | false | null {
  if (!view || !receiptsSupported(view) || view.paymentState !== 'AWAITING_CASH_CONFIRMATION') return null
  return currentReceipt(view)?.status === 'SUBMITTED' ? RECEIPT_SUBMITTED_POLL_MS : null
}

/**
 * Thử lại có kiểm soát cho các lần đọc: 429, mất mạng và lỗi hệ thống tối đa 2 lần; 4xx khác và "hệ thống đang cập nhật" thì
 * không (thử lại vẫn vậy)
 */
export function retryReceiptRead(failureCount: number, error: unknown) {
  const e = asError(error)
  if (e.code && UNAVAILABLE_CODES.has(e.code)) return false
  const status = e.status ?? 0
  return (status === 429 || status === 0 || status >= 500) && failureCount < 2
}

/** Chờ trước lần thử lại: theo Retry-After khi có, không thì tăng dần (2, 4… giây, tối đa 30) */
export function retryDelayMs(attempt: number, error: unknown) {
  const after = asError(error).retryAfter
  return after ? after * 1000 : Math.min(30_000, 2_000 * 2 ** attempt)
}
