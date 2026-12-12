import { CashReceiptHistory } from '@/features/cash-receipts/CashReceiptHistory'
import { CashReceiptStatusBadge } from '@/features/cash-receipts/CashReceiptStatusBadge'
import { currentReceipt, receiptHistory } from '@/features/cash-receipts/cashReceiptRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import * as service from '@/services/cashReceiptService'
import type { InstallmentActor } from '@/services/installmentService'
import type { InstallmentPaymentView } from '@/types/res/paymentPlanRes'

// Phiếu thu gửi trước Business V4 trên khối thanh toán một khoản, chỉ đọc. Từ V4 không còn gửi hay xét duyệt phiếu thu: kỹ thuật
// viên được giao xác nhận đã nhận tiền mặt trên ứng dụng, một phiếu cũ còn mở thì tự đóng (WITHDRAWN) lúc đó. Kỹ thuật viên xem ảnh
// qua đường của khoản, nhân viên qua đường của bàn thu tiền. Khách không thấy gì (backend trả null, web cũng không vẽ)

export function InstallmentCashReceipt({ actor, view }: { actor: InstallmentActor; view: InstallmentPaymentView }) {
  if (actor === 'customer') return null
  const receipt = currentReceipt(view)
  const history = receiptHistory(view)
  if (!receipt && history.length === 0) return null
  const target = { contractId: view.contractId, sequence: view.sequence }
  const evidence = (receiptId: string, disposition: service.EvidenceDisposition) =>
    actor === 'technician'
      ? service.getTechnicianReceiptEvidenceUrl(target, receiptId, disposition)
      : service.getCashReceiptEvidenceUrl(receiptId, disposition)

  return (
    <div className="space-y-2">
      {receipt && (
        <>
          <p className="flex flex-wrap items-center gap-2 text-body text-fg">
            Phiếu thu {receipt.receiptNumber}
            <CashReceiptStatusBadge status={receipt.status} />
          </p>
          <p className="tnum text-meta text-fg-2">
            Gửi trước khi đổi quy trình: thu tiền lúc {formatMoment(receipt.collectedAt)}, gửi lúc{' '}
            {formatMoment(receipt.submittedAt)}.
          </p>
          {receipt.status === 'SUBMITTED' && (
            <p className="text-body text-fg-2">
              Phiếu này không còn được xét duyệt. Kỹ thuật viên xác nhận đã nhận tiền trên ứng dụng thì phiếu tự đóng.
            </p>
          )}
        </>
      )}
      {history.length > 0 && (
        <details className="rounded-control border border-line px-3 py-2">
          <summary className="cursor-pointer text-body font-medium text-fg">
            Phiếu thu đã gửi ({history.length})
          </summary>
          <div className="mt-2">
            <CashReceiptHistory receipts={history} evidence={evidence} />
          </div>
        </details>
      )}
    </div>
  )
}
