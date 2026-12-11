import type { Tone } from '@/components/common/ui/badge'
import type { RefundView } from '@/types/res/structuredAfterSalesRes'

// Hoàn tiền khi sửa thiết bị không thành công. Số tiền do backend tính hoặc do kinh doanh / quản trị xét; ở đây chỉ kiểm điều kiện ghi
// nhận đã hoàn (FailedRepairRefunds.SettleAsync)

export const REFUND_LIMITS = { reference: 100, note: 1000, reason: 1000 } as const

export const REFUND_STATUSES = ['APPROVED', 'PENDING_APPROVAL', 'REFUNDED', 'REJECTED'] as const

const META: Record<string, { label: string; tone: Tone }> = {
  APPROVED: { label: 'Chờ hoàn tiền', tone: 'warn' },
  PENDING_APPROVAL: { label: 'Chờ xét', tone: 'info' },
  REFUNDED: { label: 'Đã hoàn', tone: 'ok' },
  REJECTED: { label: 'Không hoàn', tone: 'neutral' },
}

export const refundStatusMeta = (status: string) => META[status] ?? { label: status, tone: 'neutral' as Tone }

/** Chỉ ghi nhận được khoản đã có số tiền lớn hơn 0 và chưa hoàn */
export const canSettle = (r: Pick<RefundView, 'status' | 'refundAmount'>) =>
  (r.status === 'APPROVED' || r.status === 'PENDING_APPROVAL') && r.refundAmount !== null && r.refundAmount > 0

export type SettleDraft = { reference: string; refundedAt: string; hasFile: boolean }

export function settleErrors(draft: SettleDraft, createdAt: string, now: Date = new Date()) {
  const errors: Partial<Record<keyof SettleDraft, string>> = {}
  if (!draft.reference.trim()) errors.reference = 'Nhập mã giao dịch hoặc số phiếu chi.'
  const at = new Date(draft.refundedAt).getTime()
  if (Number.isNaN(at)) errors.refundedAt = 'Chọn ngày giờ đã hoàn tiền.'
  else if (at > now.getTime()) errors.refundedAt = 'Thời điểm hoàn tiền không được ở tương lai.'
  else if (at < new Date(createdAt).getTime()) errors.refundedAt = 'Thời điểm hoàn tiền phải sau lúc lập khoản hoàn.'
  if (!draft.hasFile) errors.hasFile = 'Chọn ảnh hoặc PDF chứng từ.'
  return errors
}

/** Số tiền xét hoàn: số nguyên VND từ 0 tới số khách đã trả */
export function reviewAmountError(amount: number | null, paid: number | null) {
  if (amount === null) return 'Nhập số tiền hoàn. Nhập 0 nếu không hoàn.'
  if (!Number.isInteger(amount) || amount < 0) return 'Số tiền phải là số nguyên từ 0.'
  if (paid !== null && amount > paid) return 'Số tiền hoàn không được lớn hơn số khách đã trả.'
  return null
}
