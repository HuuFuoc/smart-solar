import type { CashReceiptQuery } from '@/types/req/paymentPlanReq'
import type {
  AttachedFileUrlView,
  PagedResult,
  StaffCashReceiptDetail,
  StaffCashReceiptView,
} from '@/types/res/paymentPlanRes'
import { get } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import type { InstallmentTarget } from '@/services/installmentService'

// Phiếu thu tiền mặt gửi trước Business V4 (backend 0b95388): chỉ còn đọc. Từ V4 kỹ thuật viên được giao xác nhận tiền mặt trên
// ứng dụng khi nhận tiền; gửi, xác nhận, yêu cầu bổ sung phiếu thu đều trả 410 ENDPOINT_RETIRED nên web không gọi nữa. Link ảnh là
// link ký sẵn sống vài phút, backend gửi kèm no-store: chỉ xin khi xem, không lưu, không ghi log

const installments = ENDPOINTS.installments
const desk = ENDPOINTS.managerPayments

export type EvidenceDisposition = 'inline' | 'attachment'

/** Ảnh một phiếu thu đã gửi của khoản, kỹ thuật viên đã khảo sát xem */
export function getTechnicianReceiptEvidenceUrl(
  { contractId, sequence }: InstallmentTarget,
  receiptId: string,
  disposition: EvidenceDisposition,
) {
  return get<AttachedFileUrlView>(installments.technicianCashReceiptEvidenceUrl(contractId, sequence, receiptId), {
    params: { disposition },
  })
}

/** Lịch sử phiếu thu cho kinh doanh, quản lý, quản trị, mới nhất trước */
export function listCashReceipts({ status, kind, page, pageSize }: CashReceiptQuery) {
  return get<PagedResult<StaffCashReceiptView>>(desk.cashReceipts, {
    params: { status: status || undefined, kind: kind || undefined, page, pageSize },
  })
}

export function getCashReceipt(receiptId: string) {
  return get<StaffCashReceiptDetail>(desk.cashReceipt(receiptId))
}

export function getCashReceiptEvidenceUrl(receiptId: string, disposition: EvidenceDisposition) {
  return get<AttachedFileUrlView>(desk.cashReceiptEvidenceUrl(receiptId), { params: { disposition } })
}
