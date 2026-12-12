import type { ReactNode } from 'react'
import { Badge } from '@/components/common/ui/badge'
import { DocumentPreviewButtons } from '@/components/common/ui/document-preview'
import { Notice } from '@/components/common/ui/lists'
import { formatVnd } from '@/features/after-sales/serviceDisplay'
import { earlierReceipts, isUnderReview, receiptStatusMeta } from '@/features/payments/cashReceiptRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { getCashReceiptEvidenceUrl } from '@/services/technicianAfterSalesService'
import type { CashReceiptView } from '@/types/res/cashReceiptsRes'
import type { ServiceQuotationPaymentView } from '@/types/res/technicianAfterSalesRes'

// Khách trả tiền mặt báo giá hậu mãi (Business V4): kỹ thuật viên có lượt hẹn với yêu cầu xác nhận đã nhận tiền trên ứng dụng di
// động, tiền được ghi nhận ngay, không còn phiếu thu chờ kinh doanh duyệt. Web không gửi phiếu thu (backend trả 410) và không xác
// nhận tiền mặt thay kỹ thuật viên. Phiếu gửi trước V4 vẫn hiện để đọc: phiếu còn mở thì backend chặn bỏ chọn tiền mặt

function ReceiptPhoto({ quotationId, receipt }: { quotationId: string; receipt: CashReceiptView }) {
  return (
    <DocumentPreviewButtons
      name={`Phiếu thu ${receipt.receiptNumber}`}
      request={(disposition) => getCashReceiptEvidenceUrl(quotationId, receipt.cashReceiptId, disposition)}
    />
  )
}

/** Phiếu gửi trước V4: số phiếu, lúc thu, trạng thái, lý do, ảnh. Chỉ đọc */
function ReceiptHistory({ quotationId, receipts }: { quotationId: string; receipts: CashReceiptView[] }) {
  if (receipts.length === 0) return null
  return (
    <section aria-label="Phiếu thu gửi trước" className="space-y-2">
      <p className="text-body font-medium text-fg">Phiếu thu gửi trước</p>
      <ul className="divide-y divide-line">
        {receipts.map((r) => {
          const meta = receiptStatusMeta(r.status)
          return (
            <li key={r.cashReceiptId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
              <div className="min-w-0 text-body">
                <p className="flex flex-wrap items-center gap-x-2">
                  <span className="font-medium text-fg">{r.receiptNumber}</span>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </p>
                <p className="tnum text-meta text-fg-2">Thu lúc {formatMoment(r.collectedAt)}</p>
                {r.reviewReason && <p className="text-meta text-fg-2">{r.reviewReason}</p>}
              </div>
              <ReceiptPhoto quotationId={quotationId} receipt={r} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Bước tiền mặt của một báo giá: số cần thu và lời dặn xác nhận trên ứng dụng di động. `cancelAction`: nút bỏ chọn tiền mặt; ẩn khi
 * còn phiếu gửi trước V4 đang mở (backend 409 PAYMENT_CASH_RECEIPT_UNDER_REVIEW)
 */
export function ServiceCashReceipt({
  quotationId,
  view,
  cancelAction,
}: {
  quotationId: string
  view: ServiceQuotationPaymentView
  cancelAction: (busy: boolean) => ReactNode
}) {
  const attempt = view.current
  if (!attempt) return null
  const receipt = view.currentCashReceipt ?? null
  const open = isUnderReview(receipt)
  const earlier = earlierReceipts(view.cashReceipts, receipt)

  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-body text-fg-2">Cần thu</span>
        <span className="tnum text-figure font-semibold text-fg">{formatVnd(attempt.amount)}</span>
      </p>
      <Notice tone="info" title="Xác nhận tiền mặt trên ứng dụng di động">
        Nhận đủ tiền thì bấm Xác nhận đã nhận tiền mặt trên ứng dụng Smart Solar cho kỹ thuật viên. Tiền được ghi nhận
        ngay, việc có phí làm được sau đó. Web không xác nhận tiền mặt.
      </Notice>
      {receipt && (
        <div className="space-y-3">
          <p className="text-body text-fg-2">
            Phiếu thu gửi trước <span className="font-medium text-fg">{receipt.receiptNumber}</span>, thu{' '}
            <span className="tnum text-fg">{formatVnd(receipt.amount)}</span> lúc{' '}
            <span className="tnum text-fg">{formatMoment(receipt.collectedAt)}</span>.{' '}
            {open
              ? 'Phiếu này vẫn mở: xác nhận đã nhận tiền trên ứng dụng sẽ đóng phiếu, không thu lần hai.'
              : receiptStatusMeta(receipt.status).label}
          </p>
          <ReceiptPhoto quotationId={quotationId} receipt={receipt} />
        </div>
      )}
      {!open && <div className="flex flex-wrap gap-3">{cancelAction(false)}</div>}
      <ReceiptHistory quotationId={quotationId} receipts={earlier} />
    </div>
  )
}
