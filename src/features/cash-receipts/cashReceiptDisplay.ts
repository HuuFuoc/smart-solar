import { receiptStatusMeta } from '@/features/cash-receipts/cashReceiptRules'
import { paymentPlanErrorMessage } from '@/features/payment-plan/paymentPlanDisplay'
import { isApiError } from '@/services/api/errors'

// Câu của phiếu thu tiền mặt gửi trước Business V4 (chỉ còn đọc, xem cashReceiptRules)

export { receiptStatusMeta }

const UNAVAILABLE = 'Hệ thống đang cập nhật nên tạm thời chưa xem được phiếu thu. Thử lại sau ít phút.'

/** Câu khi không tải được danh sách / chi tiết / ảnh */
export function readErrorText(error: unknown) {
  if (isApiError(error)) {
    if (error.code === 'SCHEMA_NOT_READY' || error.code === 'FEATURE_PENDING_MIGRATION') return UNAVAILABLE
    if (error.status === 403) return 'Chỉ kinh doanh, quản lý hoặc quản trị xem được phiếu thu tiền mặt.'
    if (error.status === 404 && !error.code) return 'Hệ thống chưa có chức năng phiếu thu tiền mặt.'
  }
  return paymentPlanErrorMessage(error)
}
