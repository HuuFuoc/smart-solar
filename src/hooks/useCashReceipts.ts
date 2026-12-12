import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  pollWithBackoff,
  RECEIPT_QUEUE_POLL_MS,
  retryDelayMs,
  retryReceiptRead,
} from '@/features/cash-receipts/cashReceiptRules'
import { cashReceiptKeys } from '@/hooks/cashReceiptKeys'
import type { ApiError } from '@/services/api/errors'
import * as service from '@/services/cashReceiptService'
import type { CashReceiptQuery } from '@/types/req/paymentPlanReq'
import type { PagedResult, StaffCashReceiptDetail, StaffCashReceiptView } from '@/types/res/paymentPlanRes'

// Lịch sử phiếu thu tiền mặt gửi trước Business V4, chỉ đọc (gửi / xác nhận / yêu cầu bổ sung đã bỏ, backend trả 410). Rời trang
// hoặc ẩn tab thì react-query tự dừng hỏi lại; hai lần hỏi cùng khoá không chồng nhau

export { cashReceiptKeys }

/** Danh sách phân trang ở backend; giữ trang cũ trong lúc tải trang mới để bảng không nháy */
export function useCashReceiptQueueQuery(query: CashReceiptQuery, { enabled = true, poll = true } = {}) {
  return useQuery<PagedResult<StaffCashReceiptView>, ApiError>({
    queryKey: cashReceiptKeys.queue(query),
    queryFn: () => service.listCashReceipts(query),
    placeholderData: keepPreviousData,
    enabled,
    refetchInterval: (q) => pollWithBackoff(poll ? RECEIPT_QUEUE_POLL_MS : false, q.state.error),
    retry: retryReceiptRead,
    retryDelay: retryDelayMs,
  })
}

/** Chi tiết một phiếu; phiếu còn mở thì hỏi lại để thấy lúc kỹ thuật viên xác nhận tiền mặt (phiếu thành WITHDRAWN) */
export function useCashReceiptDetailQuery(receiptId: string | undefined) {
  return useQuery<StaffCashReceiptDetail, ApiError>({
    queryKey: cashReceiptKeys.detail(receiptId ?? ''),
    queryFn: () => service.getCashReceipt(receiptId!),
    enabled: Boolean(receiptId),
    refetchInterval: (q) =>
      pollWithBackoff(
        q.state.data?.current.receipt.status === 'SUBMITTED' ? RECEIPT_QUEUE_POLL_MS : false,
        q.state.error,
      ),
    retry: retryReceiptRead,
    retryDelay: retryDelayMs,
  })
}
