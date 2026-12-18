import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Textarea, fieldMessageId } from '@/components/common/ui/field'
import { KeyValueList, Notice } from '@/components/common/ui/lists'
import {
  componentKey,
  componentKindLabel,
  componentUnit,
  formatVnd,
  isCustomComponent,
} from '@/features/after-sales/serviceDisplay'
import { ON_SITE_NOTE_MAX, onSiteNoteError } from '@/features/after-sales/technicianVisitRules'
import { formatQuantity } from '@/features/quotations/quotationDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useServiceQuotationDecisionMutation } from '@/hooks/useTechnicianAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { ServiceQuotationView } from '@/types/res/customerAfterSalesRes'

// Kỹ thuật viên đưa máy cho khách xem báo giá vừa lập (dòng, số tiền, hỗ trợ thiên tai, số khách trả đều do backend tính) rồi
// ghi ngay khách đồng ý hay không. Khách không vào ứng dụng. Đồng ý xong thì mở thanh toán ở khối Báo giá tại công trình

function decisionError(error: unknown) {
  if (isApiError(error) && error.code === 'AFTER_SALES_INVALID_STATE')
    return 'Báo giá vừa đổi trạng thái (khách có thể đã tự quyết định, hoặc báo giá đã đóng). Trang đã tải lại.'
  return errorMessage(error)
}

/**
 * Nội dung trình bày một báo giá: dùng trong hộp lập báo giá (ngay sau khi gửi) và trong hộp riêng ở khối báo giá tại công trình.
 * `onDone`: đã ghi quyết định; `onClose`: đóng mà chưa ghi (báo giá vẫn chờ, ghi sau ở khối báo giá)
 */
export function QuotationPresentation({
  quotation: q,
  onDone,
  onClose,
  onEdit,
}: {
  quotation: ServiceQuotationView
  onDone: () => void
  onClose: () => void
  /** Có thì hiện "Sửa báo giá": mở lại form, gửi bản mới thay bản này */
  onEdit?: () => void
}) {
  const decide = useServiceQuotationDecisionMutation()
  const [declining, setDeclining] = useState(false)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = decide.isPending
  const nothingToPay = q.customerAmount <= 0

  async function agree() {
    setError(null)
    try {
      await decide.mutateAsync({ quotationId: q.quotationId, decision: 'AGREED', note: null })
      toast.success(
        nothingToPay
          ? 'Đã ghi khách đồng ý. Không phải trả tiền, làm được ngay.'
          : 'Đã ghi khách đồng ý. Mở thanh toán cho khách ở khối báo giá.',
      )
      onDone()
    } catch (e) {
      setError(decisionError(e))
    }
  }

  async function decline() {
    setError(null)
    const problem = onSiteNoteError(note, true)
    setNoteError(problem)
    if (problem) return
    try {
      await decide.mutateAsync({ quotationId: q.quotationId, decision: 'DECLINED', note: note.trim() })
      toast.success('Đã ghi khách không đồng ý. Các hạng mục trong báo giá không làm.')
      onDone()
    } catch (e) {
      setError(decisionError(e))
    }
  }

  return (
    <>
      <DialogTitle>Báo giá bản {q.version}</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Đưa máy cho khách xem báo giá rồi ghi khách đồng ý hay không. Hiệu lực tới{' '}
        <span className="tnum">{formatMoment(q.expiresAt)}</span>.
      </p>

      <ul className="mt-4 divide-y divide-line border-y border-line">
        {q.lines.map((line, index) => (
          <li key={line.itemId ?? index} className="space-y-1 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="text-title font-semibold text-fg">{line.description}</p>
              <span className="tnum text-body text-fg">
                {formatVnd(line.partsAmount + line.laborAmount + (line.transportAmount ?? 0))}
              </span>
            </div>
            {(line.components ?? []).map((c, i) => (
              <div key={componentKey(c, i)} className="flex flex-wrap items-baseline justify-between gap-x-3 text-meta">
                <span className="text-fg-2">
                  {c.name}
                  {isCustomComponent(c) && ` (tự nhập, ${componentKindLabel(c.kind).toLowerCase()})`},{' '}
                  {formatQuantity(c.quantity)}
                  {componentUnit(c)} × {formatVnd(c.unitPrice)}
                </span>
                <span className="tnum text-fg-2">{formatVnd(c.amount)}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>

      <KeyValueList
        className="mt-4"
        items={[
          { k: 'Vật tư', v: <span className="tnum">{formatVnd(q.partsAmount)}</span> },
          { k: 'Nhân công, dịch vụ', v: <span className="tnum">{formatVnd(q.laborAmount)}</span> },
          ...((q.transportAmount ?? 0) > 0
            ? [{ k: 'Vận chuyển', v: <span className="tnum">{formatVnd(q.transportAmount ?? 0)}</span> }]
            : []),
          { k: 'Tổng cộng', v: <span className="tnum">{formatVnd(q.totalAmount)}</span> },
          ...(q.disasterSupportAmount > 0
            ? [
                {
                  k: 'Gói bảo vệ thiên tai hỗ trợ',
                  v: <span className="tnum">-{formatVnd(q.disasterSupportAmount)}</span>,
                },
              ]
            : []),
          {
            k: 'Khách trả',
            v: <span className="tnum text-title font-semibold text-fg">{formatVnd(q.customerAmount)}</span>,
          },
          ...(q.repairWarrantyMonths ? [{ k: 'Bảo hành sửa chữa', v: `${q.repairWarrantyMonths} tháng` }] : []),
          ...(q.note ? [{ k: 'Ghi chú', v: q.note }] : []),
        ]}
      />

      {declining && (
        <div className="mt-4">
          <Field label="Khách nói gì" htmlFor="present-decline-note" required error={noteError ?? undefined}>
            <Textarea
              id="present-decline-note"
              rows={3}
              maxLength={ON_SITE_NOTE_MAX}
              value={note}
              disabled={busy}
              aria-invalid={Boolean(noteError) || undefined}
              aria-describedby={fieldMessageId('present-decline-note')}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>
      )}
      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}

      <DialogFooter>
        {declining ? (
          <>
            <Button icon="arrow_back" variant="secondary" disabled={busy} onClick={() => setDeclining(false)}>
              Quay lại
            </Button>
            <Button icon="block" variant="danger" disabled={busy} onClick={() => void decline()}>
              {busy ? 'Đang ghi…' : 'Ghi không đồng ý'}
            </Button>
          </>
        ) : (
          <>
            <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
              Để sau
            </Button>
            {onEdit && (
              <Button icon="edit" variant="soft" disabled={busy} onClick={onEdit}>
                Sửa báo giá
              </Button>
            )}
            <Button icon="block" variant="danger" disabled={busy} onClick={() => setDeclining(true)}>
              Khách không đồng ý
            </Button>
            <Button icon="check_circle" variant="primary" disabled={busy} onClick={() => void agree()}>
              {busy ? 'Đang ghi…' : 'Khách đồng ý'}
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  )
}

/** Hộp trình bày báo giá mở từ khối báo giá tại công trình */
export function QuotationPresentationDialog({
  quotation,
  onClose,
  onEdit,
}: {
  quotation: ServiceQuotationView
  onClose: () => void
  onEdit?: () => void
}) {
  return (
    <ModalDialog
      open
      onOpenChange={(o) => !o && onClose()}
      className="max-w-2xl"
      aria-label={`Trình bày báo giá bản ${quotation.version} cho khách`}
    >
      <QuotationPresentation quotation={quotation} onDone={onClose} onClose={onClose} onEdit={onEdit} />
    </ModalDialog>
  )
}
