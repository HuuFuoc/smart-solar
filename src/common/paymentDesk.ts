import type { Tone } from '@/components/common/ui/badge'

// Bàn thu tiền và sổ tiền chưa áp (Modules.Payments: PaymentItemTypes, PaymentItemStatuses)

/** Khoản của một dòng thanh toán */
export const PAYMENT_ITEM_TYPES: Record<string, string> = {
  CONTRACT: 'Hợp đồng lắp đặt',
  MAINTENANCE_PACKAGE: 'Gói bảo trì',
  DISASTER_PACKAGE: 'Gói bảo vệ thiên tai',
  WARRANTY_EXTENSION_PACKAGE: 'Gói gia hạn bảo hành',
  REPAIR_QUOTATION: 'Báo giá sửa chữa',
  MAINTENANCE_QUOTATION: 'Báo giá bảo trì lẻ',
  // Báo giá lắp đặt khách đồng ý tại công trình, trả trước khi có hợp đồng; áp xong thì hợp đồng tự lập
  INSTALLATION_QUOTATION: 'Báo giá lắp đặt (tại công trình)',
  // Một khoản của hợp đồng 30/70; dòng không mang mã hợp đồng, chỉ mã khoản
  CONTRACT_INSTALLMENT: 'Một khoản của hợp đồng 30/70',
}

export const PAYMENT_ITEM_STATUSES: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chưa trả', tone: 'neutral' },
  SETTLED: { label: 'Đã áp', tone: 'ok' },
  REVIEW_REQUIRED: { label: 'Đã nhận, chưa áp', tone: 'warn' },
}

/** Bộ lọc cách trả; giá trị rỗng là mọi cách */
export const PAYMENT_DESK_METHODS = [
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'ONLINE', label: 'PayOS' },
  { value: '', label: 'Mọi cách trả' },
] as const

/** Bộ lọc trạng thái lần thanh toán; giá trị rỗng là mọi trạng thái */
export const PAYMENT_DESK_STATUSES = [
  { value: 'PENDING', label: 'Chờ thu' },
  { value: 'PAID', label: 'Đã trả' },
  { value: 'CANCELLED', label: 'Đã huỷ' },
  // Trả trùng cũng ghi REVIEW_REQUIRED; REFUND_REQUIRED chỉ còn ở dòng cũ, cùng nghĩa đã nhận, chưa áp dụng
  { value: 'REVIEW_REQUIRED', label: 'Đã nhận, chưa áp dụng' },
  { value: 'REFUND_REQUIRED', label: 'Đã nhận, chưa áp dụng (dòng cũ)' },
  { value: '', label: 'Mọi trạng thái' },
] as const
