import { PAYMENT_METHODS } from '@/common/contract'
import type { Tone } from '@/components/common/ui/badge'
import { paymentStatusMeta } from '@/features/after-sales/afterSalesDisplay'
import type { StaffSubscriptionView } from '@/types/res/managerAfterSalesRes'

// Chữ của trang "Gói khách đã mua" (backend 26cf594). Đã thanh toán hay chưa lấy đúng `paymentVerified` của backend; gói đi kèm
// hợp đồng không có dòng thanh toán riêng (payment null) nên không phải "chưa trả"

/** Một dòng tóm tắt tiền của gói: gói đi kèm theo hợp đồng, gói mua riêng theo lần thanh toán của chính nó */
export function subscriptionPaymentSummary(
  s: Pick<StaffSubscriptionView, 'paymentSource' | 'paymentVerified' | 'payment'>,
): {
  label: string
  tone: Tone
  method: string | null
} {
  if (s.paymentSource === 'CONTRACT_BUNDLE')
    return s.paymentVerified
      ? { label: 'Trong hợp đồng, đã trả đủ', tone: 'ok', method: null }
      : { label: 'Trong hợp đồng, chưa trả đủ', tone: 'warn', method: null }
  if (!s.payment) return { label: 'Chưa có lần thanh toán', tone: 'neutral', method: null }
  const method = PAYMENT_METHODS[s.payment.paymentMethod] ?? s.payment.paymentMethod
  if (s.paymentVerified) return { label: 'Đã thanh toán', tone: 'ok', method }
  const meta = paymentStatusMeta(s.payment.paymentStatus, s.payment.paymentMethod)
  return { label: meta.label, tone: meta.tone, method }
}

/** Phạm vi bảo vệ: số tấm pin (kèm serial khi chỉ một tấm) hoặc cả công trình với gói cũ */
export function subscriptionScopeText(
  s: Pick<StaffSubscriptionView, 'coverageScope' | 'coveredUnits' | 'coveredPanels'>,
) {
  if (s.coverageScope !== 'PANEL') return 'Toàn bộ công trình'
  const units = s.coveredUnits ?? s.coveredPanels.reduce((sum, p) => sum + p.unitCount, 0)
  const only = s.coveredPanels.length === 1 ? (s.coveredPanels[0]?.serialNumber ?? null) : null
  return only ? `${units} tấm, ${only}` : `${units} tấm`
}

/** Thiết bị không còn trong sổ thì backend trả assetStatus UNKNOWN, không có serial */
export const panelMissing = (assetStatus: string) => assetStatus === 'UNKNOWN'
