import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Textarea, fieldMessageId } from '@/components/common/ui/field'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { formatVnd } from '@/features/after-sales/serviceDisplay'
import { pickupResolution } from '@/features/after-sales/structuredRules'
import { REFUND_LIMITS, reviewAmountError } from '@/features/refunds/refundRules'
import { FormError } from '@/features/warranty/FormError'
import { useReviewRefundMutation } from '@/hooks/useStructuredAfterSales'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { PickupItemView } from '@/types/res/equipmentPickupRes'
import { readGroupedNumber } from '@/utils/number'

// Sửa đã trả tiền mà không thành công, backend không tự tính được phần phải hoàn (vd. có gói thiên tai hỗ trợ): kinh doanh hoặc
// quản trị quyết số tiền. Có số tiền thì thành khoản hoàn chờ chuyển; 0 là không hoàn

function ReviewDialog({
  request,
  item,
  onClose,
}: {
  request: ServiceRequestView
  item: PickupItemView
  onClose: () => void
}) {
  const review = useReviewRefundMutation(request.requestId)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const quotationId = request.items.find((i) => i.itemId === item.serviceItemId)?.quotationId
  // Số khách đã trả cho báo giá là mức trần trước khi trừ khoản đã hoàn; backend kiểm lại phần đã hoàn
  const paid = request.quotations.find((q) => q.quotationId === quotationId)?.customerAmount ?? null
  const value = amount.trim() ? readGroupedNumber(amount) : null
  const amountError = checked ? reviewAmountError(value, paid) : null
  const reasonError = checked && !reason.trim() ? 'Ghi lý do.' : null

  async function submit() {
    setChecked(true)
    if (review.isPending || value === null || reviewAmountError(value, paid) || !reason.trim()) return
    try {
      await review.mutateAsync({ pickupItemId: item.pickupItemId, refundAmount: value, reason: reason.trim() })
      toast.success(value > 0 ? 'Đã lập khoản hoàn tiền' : 'Đã ghi không hoàn tiền')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(next) => !next && !review.isPending && onClose()}
      dismissible={!review.isPending}
      aria-label="Xét hoàn tiền"
    >
      <DialogTitle>Xét hoàn tiền, thiết bị {item.originalSerialNumber}</DialogTitle>
      <div className="mt-4 space-y-4">
        <Field
          label="Số tiền hoàn (VND)"
          htmlFor="review-amount"
          required
          error={amountError ?? undefined}
          hint={paid === null ? 'Nhập 0 nếu không hoàn.' : `Khách đã trả ${formatVnd(paid)}. Nhập 0 nếu không hoàn.`}
        >
          <Input
            id="review-amount"
            inputMode="numeric"
            className="tnum"
            aria-required
            aria-invalid={Boolean(amountError) || undefined}
            aria-describedby={fieldMessageId('review-amount')}
            value={amount}
            disabled={review.isPending}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Lý do" htmlFor="review-reason" required error={reasonError ?? undefined}>
          <Textarea
            id="review-reason"
            rows={3}
            maxLength={REFUND_LIMITS.reason}
            aria-required
            value={reason}
            disabled={review.isPending}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <FormError error={review.error} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={review.isPending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="gavel" variant="primary" disabled={review.isPending} onClick={() => void submit()}>
          {review.isPending ? 'Đang gửi…' : 'Chốt số tiền'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

export function FinancialReviewPanel({ request }: { request: ServiceRequestView }) {
  const [picked, setPicked] = useState<PickupItemView | null>(null)
  const waiting = (request.equipmentPickups ?? []).flatMap((r) =>
    r.items.filter((i) => pickupResolution(request.history, r, i).financial === 'REVIEW'),
  )
  if (waiting.length === 0) return null
  return (
    <Panel id="financial-review" className="scroll-mt-6">
      <PanelHeader title="Xét hoàn tiền" description="Khách đã trả tiền nhưng sửa không thành công." />
      <PanelBody>
        <ul className="divide-y divide-line">
          {waiting.map((i) => (
            <li
              key={i.pickupItemId}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <p className="text-body text-fg">
                {i.manufacturer} {i.model}, serial <span className="tnum">{i.originalSerialNumber}</span>
              </p>
              <Button size="sm" variant="primary" icon="gavel" onClick={() => setPicked(i)}>
                Xét hoàn tiền
              </Button>
            </li>
          ))}
        </ul>
      </PanelBody>
      {picked && <ReviewDialog request={request} item={picked} onClose={() => setPicked(null)} />}
    </Panel>
  )
}
