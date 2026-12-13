import {
  DISASTER_TYPES,
  PACKAGE_SALE_STATUSES,
  SERVICE_PACKAGE_KIND_LABELS,
  SERVICE_PACKAGE_KINDS,
  PAYABLE_ATTEMPT_STATUSES,
  CASH_ATTEMPT_STATUSES,
  PAYMENT_ATTEMPT_STATUSES,
  SUBSCRIPTION_CANCEL_MODES,
  SUBSCRIPTION_STATUSES,
} from '@/common/afterSales'
import type { Tone } from '@/components/common/ui/badge'
import { packagePurchaseMode } from '@/features/payment-plan/paymentPlanRules'
import type { ContractView } from '@/types/res/customerContractsRes'
import type { InstallationCustomerView } from '@/types/res/customerInstallationsRes'

// Nhãn và điều kiện của gói dịch vụ phía khách. Điều kiện bám ServicePackageHandlers của backend; backend vẫn kiểm tra lại

/** Nhãn + màu trạng thái gói đã mua. Mã lạ in nguyên mã, màu xám */
export function subscriptionStatusMeta(status: string): { label: string; tone: Tone } {
  return SUBSCRIPTION_STATUSES[status] ?? { label: status, tone: 'neutral' }
}

const ENTITLEMENT_STATES: Record<string, { label: string; tone: Tone }> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', tone: 'danger' },
  NOT_YET_EFFECTIVE: { label: 'Đã mua, chưa hiệu lực', tone: 'info' },
  WAITING_PERIOD: { label: 'Trong thời gian chờ', tone: 'info' },
  ACTIVE: { label: 'Đang hiệu lực', tone: 'ok' },
  EXPIRED: { label: 'Hết hạn', tone: 'neutral' },
  INACTIVE: { label: 'Không hiệu lực', tone: 'neutral' },
}

/**
 * Gói đã mua có đang bảo vệ hay không (`entitlementState`, backend 9b9a1c5): chỉ ACTIVE là đang hiệu lực. Đang chờ duyệt huỷ thì
 * giữ nhãn trạng thái; máy chủ cũ không có ô này thì theo `status` như trước. `formatDate` in ngày hết thời gian chờ
 */
export function packageStateMeta(
  s: { status: string; entitlementState?: string | null; waitingPeriodEndsAt?: string | null },
  formatDate: (iso: string) => string,
): { label: string; tone: Tone } {
  if (s.status === 'CANCELLATION_REQUESTED' || !s.entitlementState) return subscriptionStatusMeta(s.status)
  const meta = ENTITLEMENT_STATES[s.entitlementState] ?? { label: s.entitlementState, tone: 'neutral' as Tone }
  return s.entitlementState === 'WAITING_PERIOD' && s.waitingPeriodEndsAt
    ? { ...meta, label: `Trong thời gian chờ đến ${formatDate(s.waitingPeriodEndsAt)}` }
    : meta
}

export function paymentStatusMeta(status: string, method?: string | null): { label: string; tone: Tone } {
  if (method === 'CASH' && CASH_ATTEMPT_STATUSES[status]) return CASH_ATTEMPT_STATUSES[status]
  return PAYMENT_ATTEMPT_STATUSES[status] ?? { label: status, tone: 'neutral' }
}

/**
 * Nhãn trạng thái đơn mua gói trả tiền mặt theo `paymentState` của backend. Business V4: kỹ thuật viên phụ trách xác nhận đã nhận
 * tiền trên ứng dụng di động, không còn phiếu thu (backend a82c8bb). Chỉ PAID mới là đã thanh toán
 */
export function packagePaymentMeta(paymentState: string): { label: string; tone: Tone } {
  if (paymentState === 'PAID') return { label: 'Đã thanh toán', tone: 'ok' }
  if (paymentState === 'AWAITING_CASH_CONFIRMATION')
    return { label: 'Chờ kỹ thuật viên xác nhận đã nhận tiền mặt', tone: 'warn' }
  return paymentStatusMeta(paymentState, 'CASH')
}

/** Gói khách đã đặt mua nhưng chưa trả tiền */
export const awaitsPayment = (s: { status: string }) => s.status === 'AWAITING_PAYMENT'

export function isPayableAttempt(status: string | null | undefined) {
  return status != null && PAYABLE_ATTEMPT_STATUSES.includes(status)
}

/** "Bão, Lũ lụt, Sét"; mã lạ in nguyên mã */
export function disasterTypesLabel(types: string[]) {
  return types.length > 0 ? types.map((t) => DISASTER_TYPES[t] ?? t).join(', ') : '—'
}

export const isMaintenance = (kind: string) => kind === SERVICE_PACKAGE_KINDS.maintenance
/** Gia hạn bảo hành: không có quyền lợi thiên tai; mỗi đơn mua cho đúng một tấm pin (backend a82c8bb) */
export const isWarrantyExtensionKind = (kind: string) => kind === SERVICE_PACKAGE_KINDS.warrantyExtension
/** Câu phạm vi của gói gia hạn bảo hành, dùng chung cho bảng quản trị và thẻ gói của khách */
export const WARRANTY_EXTENSION_SCOPE =
  'Một tấm pin mỗi đơn; bắt đầu khi bảo hành của hãng hết và không trước lúc trả tiền'

export function packageKindLabel(kind: string) {
  return SERVICE_PACKAGE_KIND_LABELS[kind] ?? kind
}

export function packageSaleMeta(isActive: boolean): { label: string; tone: Tone } {
  return isActive ? PACKAGE_SALE_STATUSES.active : PACKAGE_SALE_STATUSES.inactive
}

/** "tháng 6, 12" */
export function visitMonthsLabel(months: number[]) {
  return months.length > 0 ? `tháng ${[...months].sort((a, b) => a - b).join(', ')}` : '—'
}

/** "12 tháng", "2 năm" */
export function formatDurationMonths(months: number) {
  return months % 12 === 0 ? `${months / 12} năm` : `${months} tháng`
}

const percent = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

/** "70%", "72,5%" */
export function formatPercent(value: number | null | undefined) {
  return value == null ? '—' : `${percent.format(value)}%`
}

/** unpaid: huỷ ngay; paid: gửi yêu cầu huỷ cho quản lý; null: không huỷ được trên mạng (đang hiệu lực, đã xong) */
export function cancelMode(status: string) {
  return SUBSCRIPTION_CANCEL_MODES[status] ?? null
}

// Việc khách cần làm lên đầu, rồi gói đang có hiệu lực, đã xong xuống cuối
const RANK: Record<string, number> = {
  AWAITING_PAYMENT: 0,
  ACTIVE: 1,
  PAID: 2,
  CANCELLATION_REQUESTED: 3,
  CHECKOUT_EXPIRED: 4,
  EXPIRED: 5,
  CANCELLED: 6,
}

export function bySubscriptionRank<T extends { status: string }>(a: T, b: T) {
  return (RANK[a.status] ?? 7) - (RANK[b.status] ?? 7)
}

export type PurchasableContract = {
  contract: ContractView
  /** SIGNED (chưa thanh toán): link PayOS gồm cả tiền hợp đồng, backend bắt buộc includeContract = true */
  includeContract: boolean
}

/**
 * Hợp đồng mua gói được: PAID (mua riêng gói) hoặc hợp đồng cũ SIGNED (trả cùng hợp đồng), trừ hợp đồng có công trình đã huỷ. Hợp
 * đồng 30/70 chỉ mua được khi đã trả đủ: khoản 70% không gộp vào link mua gói (backend 7d27054 từ chối). `projects` có thể chưa
 * tải xong; khi đó không loại hợp đồng nào, backend sẽ từ chối nếu công trình đã huỷ
 */
export function purchasableContracts(
  contracts: ContractView[],
  projects: Pick<InstallationCustomerView, 'contractId' | 'status'>[] | undefined,
): PurchasableContract[] {
  const cancelled = new Set((projects ?? []).filter((p) => p.status === 'CANCELLED').map((p) => p.contractId))
  return contracts
    .filter((c) => packagePurchaseMode(c) !== null && !cancelled.has(c.contractId))
    .map((contract) => ({ contract, includeContract: packagePurchaseMode(contract) === 'with-contract' }))
}
