import type { EntitlementView } from '@/types/res/customerAfterSalesRes'
// Viết tay vì swagger của tag ManagerAfterSales chỉ khai "200 OK"

import type { BundledPackageStatus } from '@/types/res/paymentPlanRes'

/**
 * GET /api/manager/after-sales/bundled-packages (backend 763cb0b, BundledPackageView; quản lý và quản trị): gói đi kèm hợp đồng
 * lắp đặt và kỳ gói nó đã thành. `statusReason` là câu tiếng Anh của backend
 */
export type BundledPackageView = {
  commitmentId: string
  contractId: string
  kind: string
  packageName: string
  unitPrice: number
  quantity: number
  totalAmount: number
  depositAllocation: number
  balanceAllocation: number
  status: BundledPackageStatus
  statusReason: string | null
  statusChangedAt: string | null
  subscriptionId: string | null
  /** Trạng thái của kỳ gói đã tạo (SubscriptionStatuses); null khi chưa tạo */
  subscriptionStatus: string | null
  startsAt: string | null
  endsAt: string | null
  coverageStartsAt: string | null
  revision: number
}

/** Tài khoản kinh doanh đang hoạt động để giao việc (GET /api/manager/after-sales/sales-assignees, quản lý và quản trị) */
export type SalesAssigneeView = {
  userId: string
  fullName: string
}

/**
 * GET /api/manager/after-sales/unapplied-money (backend 8f70cb2, UnappliedMoneyView): tiền đã nhận nhưng không áp vào khoản nào
 * (trả trùng, sai số tiền, trả sau hạn). Chỉ đọc: ứng dụng không duyệt hay hoàn tiền. `status`: PENDING_APPROVAL | APPROVED |
 * REJECTED | REFUNDED; `reason` là câu gốc của backend
 */
export type UnappliedMoneyView = {
  recordId: string
  status: string
  amount: number
  reason: string
  customerUserId: string
  paymentAttemptId: string | null
  subscriptionId: string | null
  quotationId: string | null
  requestId: string | null
  createdAt: string
  approvedAmount: number | null
  refundedAt: string | null
}

/**
 * Dòng thanh toán của một gói mua riêng. `itemAmount` / `amountPaid` là phần của riêng gói; `attemptAmount` là cả lần thanh toán (có
 * thể gồm khoản khác), không cộng hai số này
 */
export type StaffSubscriptionPaymentView = {
  paymentAttemptId: string
  paymentStatus: string
  paymentMethod: string
  itemStatus: string
  itemAmount: number
  attemptAmount: number
  amountPaid: number | null
  paidAt: string | null
  expiresAt: string
}

/** Tấm pin một gói theo tấm bảo vệ. Ngày bảo hành gốc là bảo hành của hãng, không phải kỳ gia hạn; thiếu thiết bị thì `assetStatus` UNKNOWN */
export type StaffCoveredPanelView = {
  allocationId: string
  assetId: string
  unitCount: number
  manufacturer: string | null
  model: string | null
  serialNumber: string | null
  isLot: boolean
  assetStatus: string
  originalWarrantyStartsAt: string | null
  originalWarrantyEndsAt: string | null
}

/**
 * GET /api/manager/after-sales/subscriptions (backend 26cf594, quản lý và quản trị): gói khách đã mua. `status` PAID là đã trả nhưng
 * chưa chắc đã bắt đầu; `paymentSource` CONTRACT_BUNDLE thì `payment` null theo thiết kế
 */
export type StaffSubscriptionView = {
  subscriptionId: string
  kind: string
  packageName: string
  status: string
  price: number
  durationMonths: number
  coverageScope: string
  unitPrice: number | null
  coveredUnits: number | null
  paidAt: string | null
  startsAt: string | null
  endsAt: string | null
  coverageStartsAt: string | null
  activatedAt: string | null
  checkoutExpiresAt: string | null
  cancellationRequestedAt: string | null
  cancelledAt: string | null
  createdAt: string
  currentPaymentAttemptId: string | null
  contractServicePackageId: string | null
  renewsSubscriptionId: string | null
  customerUserId: string
  customerName: string | null
  customerEmail: string | null
  contractId: string
  contractNumber: string | null
  projectId: string | null
  paymentSource: 'PACKAGE_CHECKOUT' | 'CONTRACT_BUNDLE'
  paymentVerified: boolean
  payment: StaffSubscriptionPaymentView | null
  visitMonths: number[]
  coveredDisasterTypes: string[]
  coveragePercent: number | null
  perIncidentLimit: number | null
  termLimit: number | null
  supportReserved: number
  supportConsumed: number
  supportAvailable: number | null
  coveredPanels: StaffCoveredPanelView[]
  entitlements: EntitlementView[] | null
}
