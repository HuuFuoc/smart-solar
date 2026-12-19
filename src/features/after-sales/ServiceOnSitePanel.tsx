import { useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Badge } from '@/components/common/ui/badge'
import { Button, buttonClass } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Textarea, fieldMessageId } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { paymentStatusMeta } from '@/features/after-sales/afterSalesDisplay'
import { QuotationPresentationDialog } from '@/features/after-sales/QuotationPresentation'
import { RepairQuotationDialog } from '@/features/after-sales/RepairQuotationDialog'
import { formatVnd, quotationStatusMeta } from '@/features/after-sales/serviceDisplay'
import {
  ON_SITE_NOTE_MAX,
  canQuoteRepair,
  onSiteNoteError,
  serviceQuoteStage,
  visitQuotationIds,
} from '@/features/after-sales/technicianVisitRules'
import { PaymentQr } from '@/features/payments/PaymentQr'
import { TechnicianCashConfirmDialog } from '@/features/payments/TechnicianCashConfirmDialog'
import { isCheckoutUrl } from '@/features/payments/payosReturn'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import {
  useCancelServicePaymentMutation,
  useConfirmServiceCashMutation,
  useKnownQuotation,
  useServiceQuotationDecisionMutation,
  useServiceQuotationPaymentQuery,
  useStartServicePaymentMutation,
} from '@/hooks/useTechnicianAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { ServiceQuotationView } from '@/types/res/customerAfterSalesRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Hậu mãi tại công trình: kỹ thuật viên trình bày báo giá sửa chữa / bảo trì mình lập, ghi khách đồng ý / không (khách không vào
// ứng dụng), mở QR PayOS hoặc tiền mặt (Business V4: kỹ thuật viên xác nhận đã nhận tiền, trên web hoặc ứng dụng di động). Việc có phí chỉ làm sau khi tiền được xác minh; báo giá được bảo hiểm
// hết thì đồng ý là làm được ngay. Làm xong, khách kiểm tra cùng thì kỹ thuật viên ghi khách đã xác nhận hoàn thành

function serviceError(error: unknown) {
  if (isApiError(error)) {
    if (error.code === 'AFTER_SALES_INVALID_STATE')
      return 'Trạng thái vừa đổi (khách có thể đã tự xác nhận, hoặc báo giá đã đóng). Trang đã tải lại.'
    // 409: đang chọn tiền mặt (muốn quét QR thì bỏ chọn trước), hoặc lần chọn tiền mặt vừa đổi ở nơi khác khi bỏ chọn
    if (error.code === 'PAYMENT_CASH_SELECTED')
      return 'Cách trả tiền mặt vừa thay đổi hoặc đang được chọn. Trạng thái đã tải lại; bỏ chọn tiền mặt trước nếu khách muốn quét QR.'
    if (error.code === 'PAYMENT_CHECKOUT_IN_PROGRESS')
      return 'Đang có mã QR chờ khách quét. Huỷ mã QR trước nếu khách trả tiền mặt.'
  }
  return errorMessage(error)
}

/** Nhãn bước tiền mặt: đỏ là việc của kỹ thuật viên (xác nhận đã nhận tiền, Business V4) */
const CASH_STEP_BADGE = { label: 'Chờ xác nhận đã nhận tiền mặt', tone: 'danger' } as const

function DeclineDialog({ quotationId, onClose }: { quotationId: string; onClose: () => void }) {
  const decide = useServiceQuotationDecisionMutation()
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    setError(null)
    const problem = onSiteNoteError(note, true)
    setNoteError(problem)
    if (problem) return
    try {
      await decide.mutateAsync({ quotationId, decision: 'DECLINED', note: note.trim() })
      toast.success('Đã ghi khách không đồng ý. Các hạng mục trong báo giá không làm.')
      onClose()
    } catch (e) {
      setError(serviceError(e))
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(o) => !o && !decide.isPending && onClose()}
      dismissible={!decide.isPending}
      aria-label="Khách không đồng ý báo giá?"
    >
      <DialogTitle>Khách không đồng ý báo giá?</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Không tính tiền phần này; hạng mục được bảo hành (nếu có) vẫn làm bình thường.
      </p>
      <div className="mt-4">
        <Field label="Khách nói gì" htmlFor="service-decline-note" required error={noteError ?? undefined}>
          <Textarea
            id="service-decline-note"
            rows={3}
            maxLength={ON_SITE_NOTE_MAX}
            value={note}
            disabled={decide.isPending}
            aria-invalid={Boolean(noteError) || undefined}
            aria-describedby={fieldMessageId('service-decline-note')}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={decide.isPending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="block" variant="danger" disabled={decide.isPending} onClick={() => void submit()}>
          {decide.isPending ? 'Đang ghi…' : 'Ghi không đồng ý'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

function QuotationBlock({
  quotationId,
  visit,
  onEdit,
}: {
  quotationId: string
  visit: TechnicianVisitView
  /** Mở hộp sửa (gửi bản mới) với bản này điền sẵn nếu đã biết chi tiết */
  onEdit: (known: ServiceQuotationView | null) => void
}) {
  const query = useServiceQuotationPaymentQuery(quotationId)
  const decide = useServiceQuotationDecisionMutation()
  const start = useStartServicePaymentMutation()
  const cancel = useCancelServicePaymentMutation()
  const confirmCash = useConfirmServiceCashMutation()
  // Lần chọn tiền mặt đang xác nhận đã nhận
  const [cashAttempt, setCashAttempt] = useState<string | null>(null)
  const [declining, setDeclining] = useState(false)
  const [presenting, setPresenting] = useState(false)
  // Chi tiết báo giá chỉ có trong phiên đã lập / ghi quyết định (kỹ thuật viên không đọc lại được báo giá)
  const known = useKnownQuotation(quotationId)
  const [error, setError] = useState<string | null>(null)
  const busy = decide.isPending || start.isPending || cancel.isPending
  const starting = start.isPending ? start.variables?.method : null
  const q = query.data
  const stage = serviceQuoteStage(q)

  async function run(action: () => Promise<unknown>, done: string) {
    setError(null)
    try {
      await action()
      toast.success(done)
    } catch (e) {
      setError(serviceError(e))
    }
  }

  if (query.isPending) return <Skeleton className="h-24" />
  if (!q)
    return (
      <ErrorState
        title="Không tải được báo giá."
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  const attempt = q.current
  const closed = stage === 'closed' ? quotationStatusMeta(q.quotationStatus) : null
  const cashBadge = stage === 'cash' ? CASH_STEP_BADGE : null

  return (
    <section
      aria-label={`Báo giá bản ${q.version}`}
      className="space-y-3 border-t border-line pt-4 first:border-t-0 first:pt-0"
    >
      <p className="flex flex-wrap items-center gap-2 text-body">
        <span className="font-semibold text-fg">Báo giá bản {q.version}</span>
        <span className="tnum text-fg-2">khách trả {formatVnd(q.customerAmount)}</span>
        {stage === 'authorized' && (
          <Badge tone="ok">{q.nothingToPay ? 'Không phải trả, làm được' : 'Đã thanh toán, làm được'}</Badge>
        )}
        {stage === 'pay' && <Badge tone="info">Khách đã đồng ý, chưa thanh toán</Badge>}
        {closed && <Badge tone={closed.tone}>{closed.label}</Badge>}
        {cashBadge && <Badge tone={cashBadge.tone}>{cashBadge.label}</Badge>}
        {stage === 'unapplied' && <Badge tone="warn">Đã ghi nhận tiền, chờ quản lý xử lý</Badge>}
        {stage === 'online' && attempt && (
          <Badge tone={paymentStatusMeta(attempt.status, attempt.method).tone}>
            {paymentStatusMeta(attempt.status, attempt.method).label}
          </Badge>
        )}
      </p>

      {stage === 'decide' && (
        <>
          <p className="text-body text-fg-2">
            Đưa báo giá cho khách xem trên máy này rồi ghi khách đồng ý hay không. Khách không cần vào ứng dụng.
          </p>
          <div className="flex flex-wrap gap-3">
            {known && (
              <Button icon="present_to_all" variant="info" disabled={busy} onClick={() => setPresenting(true)}>
                Trình bày cho khách
              </Button>
            )}
            {canQuoteRepair(visit) && (
              <Button icon="edit" variant="soft" disabled={busy} onClick={() => onEdit(known ?? null)}>
                Sửa báo giá
              </Button>
            )}
            <Button
              icon="check_circle"
              variant="primary"
              disabled={busy}
              onClick={() =>
                void run(
                  () => decide.mutateAsync({ quotationId, decision: 'AGREED', note: null }),
                  q.nothingToPay
                    ? 'Đã ghi khách đồng ý. Không phải trả tiền, làm được ngay.'
                    : 'Đã ghi khách đồng ý. Mở thanh toán cho khách.',
                )
              }
            >
              {decide.isPending ? 'Đang ghi…' : 'Khách đồng ý'}
            </Button>
            <Button icon="block" variant="danger" disabled={busy} onClick={() => setDeclining(true)}>
              Khách không đồng ý
            </Button>
          </div>
        </>
      )}

      {stage === 'pay' && (
        <div className="flex flex-wrap gap-3">
          <Button
            icon="qr_code_2"
            variant="primary"
            disabled={busy}
            onClick={() => void run(() => start.mutateAsync({ quotationId, method: 'ONLINE' }), 'Đã tạo mã QR.')}
          >
            {starting === 'ONLINE' ? 'Đang tạo…' : 'Hiện mã QR'}
          </Button>
          <Button
            icon="payments"
            variant="soft"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const opened = await start.mutateAsync({ quotationId, method: 'CASH' })
                // Đang đứng cùng khách: hỏi xác nhận đã nhận ngay
                if (opened.method === 'CASH') setCashAttempt(opened.paymentAttemptId)
              }, 'Đã ghi khách trả tiền mặt. Nhận đủ tiền thì xác nhận.')
            }
          >
            {starting === 'CASH' ? 'Đang ghi…' : 'Khách trả tiền mặt'}
          </Button>
          <Button icon="block" variant="danger" disabled={busy} onClick={() => setDeclining(true)}>
            Khách đổi ý
          </Button>
        </div>
      )}

      {stage === 'online' && attempt && (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-start">
          {attempt.qrCode ? (
            <PaymentQr
              value={attempt.qrCode}
              label={`Mã QR thanh toán ${formatVnd(attempt.amount)}`}
              className="w-full max-w-56 rounded-control border border-line"
            />
          ) : (
            <p className="text-body text-fg-2">PayOS chưa trả mã QR. Mở trang thanh toán bằng nút bên cạnh.</p>
          )}
          <div className="space-y-3 text-body text-fg-2">
            <p>
              Mã đơn <span className="tnum text-fg">{attempt.orderCode}</span>, hết hạn{' '}
              <span className="tnum text-fg">{formatMoment(attempt.expiresAt)}</span>. Tự cập nhật 5 giây một lần; việc
              có phí chỉ làm khi Smart Solar xác nhận đã nhận tiền.
            </p>
            <div className="flex flex-wrap gap-3">
              {isCheckoutUrl(attempt.checkoutUrl) && (
                <a href={attempt.checkoutUrl} target="_blank" rel="noopener noreferrer" className={buttonClass('info')}>
                  <Icon name="open_in_new" className="-ml-0.5 text-[20px]" />
                  Mở trang thanh toán
                  <span className="sr-only"> (mở tab mới)</span>
                </a>
              )}
              <Button
                icon="refresh"
                variant="secondary"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                {query.isFetching ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
              </Button>
              <Button
                icon="cancel"
                variant="danger"
                disabled={busy}
                onClick={() => void run(() => cancel.mutateAsync(quotationId), 'Đã huỷ mã QR.')}
              >
                {cancel.isPending ? 'Đang huỷ…' : 'Huỷ mã QR'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {stage === 'cash' && attempt && (
        <div className="space-y-4">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-body text-fg-2">Cần thu</span>
            <span className="tnum text-figure font-semibold text-fg">{formatVnd(attempt.amount)}</span>
          </p>
          <Notice tone="info" title="Khách trả tiền mặt">
            Nhận đủ tiền thì bấm Xác nhận đã nhận tiền mặt. Tiền được ghi nhận ngay, việc có phí làm được sau đó.
          </Notice>
          <div className="flex flex-wrap gap-3">
            <Button
              icon="check_circle"
              variant="primary"
              disabled={busy}
              onClick={() => setCashAttempt(attempt.paymentAttemptId)}
            >
              Xác nhận đã nhận tiền mặt
            </Button>
            <Button
              icon="undo"
              variant="warn"
              disabled={busy}
              onClick={() => void run(() => cancel.mutateAsync(quotationId), 'Đã bỏ chọn tiền mặt.')}
            >
              {cancel.isPending ? 'Đang bỏ chọn…' : 'Bỏ chọn tiền mặt'}
            </Button>
          </div>
        </div>
      )}

      {stage === 'unapplied' && (
        <p className="text-body text-fg-2">Tiền chưa áp vào báo giá này. Không thu thêm; quản lý sẽ xử lý.</p>
      )}

      {error && (
        <div role="alert">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {declining && <DeclineDialog quotationId={quotationId} onClose={() => setDeclining(false)} />}
      {cashAttempt && (
        <TechnicianCashConfirmDialog
          paymentAttemptId={cashAttempt}
          amount={q.customerAmount}
          facts={[{ k: 'Báo giá', v: `Bản ${q.version}` }]}
          confirm={(body) => confirmCash.mutateAsync({ quotationId, body })}
          reload={async () => serviceQuoteStage((await query.refetch()).data ?? q) === 'authorized'}
          onClose={() => setCashAttempt(null)}
        />
      )}
      {presenting && known && stage === 'decide' && (
        <QuotationPresentationDialog
          quotation={known}
          onClose={() => setPresenting(false)}
          onEdit={
            canQuoteRepair(visit)
              ? () => {
                  setPresenting(false)
                  onEdit(known)
                }
              : undefined
          }
        />
      )}
    </section>
  )
}

/** Các báo giá của buổi hẹn (theo mã báo giá trên hạng mục); báo giá đã đóng chỉ còn một dòng trạng thái */
export function ServiceQuotationsOnSite({ visit }: { visit: TechnicianVisitView }) {
  const ids = visitQuotationIds(visit)
  // Hộp sửa nằm ở đây: gửi bản mới thì khối của bản cũ biến mất, hộp vẫn mở để trình bày bản mới
  const [editing, setEditing] = useState<{ initial: ServiceQuotationView | null } | null>(null)
  if (ids.length === 0) return null
  return (
    <Panel id="service-quotation" className="scroll-mt-6">
      <PanelHeader title="Báo giá tại công trình" />
      <PanelBody className="space-y-4">
        {ids.map((id) => (
          <QuotationBlock key={id} quotationId={id} visit={visit} onEdit={(initial) => setEditing({ initial })} />
        ))}
      </PanelBody>
      {editing && <RepairQuotationDialog visit={visit} initial={editing.initial} onClose={() => setEditing(null)} />}
    </Panel>
  )
}
