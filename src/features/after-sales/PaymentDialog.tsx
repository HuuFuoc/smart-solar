import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button, buttonClass } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { KeyValueList, Notice } from '@/components/common/ui/lists'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import {
  isPayableAttempt,
  packagePaymentMeta,
  paymentStatusMeta,
  subscriptionStatusMeta,
} from '@/features/after-sales/afterSalesDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { PaymentQr } from '@/features/payments/PaymentQr'
import { isCheckoutUrl, rememberCheckout } from '@/features/payments/payosReturn'
import {
  isPackageCashAttempt,
  usePackagePaymentQuery,
  usePaymentQuery,
  useSubscriptionsQuery,
} from '@/hooks/useCustomerAfterSales'
import { useMyContractsQuery } from '@/hooks/useCustomerContracts'
import type { PackagePaymentView, PaymentAttemptView } from '@/types/res/customerAfterSalesRes'
import { formatMoney } from '@/utils/format'

// Câu theo trạng thái link do backend trả. Không suy ra "đã thanh toán" từ việc tạo link hay từ trang PayOS chuyển về
function Outcome({ attempt }: { attempt: PaymentAttemptView }) {
  const cash = attempt.method === 'CASH'
  switch (attempt.status) {
    case 'PAID':
      return (
        <Notice tone="ok">
          {cash ? 'Smart Solar đã xác nhận thu tiền mặt.' : 'PayOS đã xác nhận nhận tiền.'} Gói của bạn đã cập nhật.
        </Notice>
      )
    case 'FAILED':
      return (
        <Notice tone="danger">
          Không tạo được link thanh toán cho đơn này. Huỷ đơn ở mục Gói của bạn rồi mua lại.
        </Notice>
      )
    case 'CANCELLED':
    case 'EXPIRED':
      return (
        <Notice>
          {cash ? 'Lần trả tiền mặt này đã huỷ.' : 'Link này không còn dùng được.'} Nếu vẫn cần gói, mua lại ở mục Gói
          đang bán.
        </Notice>
      )
    case 'REVIEW_REQUIRED':
    case 'REFUND_REQUIRED':
      return (
        <Notice tone="warn">
          SmartSolar đã nhận khoản tiền, đang được đối soát. Gói chưa có hiệu lực cho tới khi đối soát xong.
        </Notice>
      )
    default:
      return null
  }
}

/** Link PayOS còn trả được: mã QR quét bằng app ngân hàng, link dự phòng. Trạng thái tự kiểm tra 5 giây một lần tới khi xong */
function Payable({
  attempt,
  checking,
  onCheck,
  returnPath,
}: {
  attempt: PaymentAttemptView
  checking: boolean
  onCheck: () => void
  returnPath?: string
}) {
  const expiresAt = attempt.expiresAt ? new Date(attempt.expiresAt).getTime() : null
  const [now, setNow] = useState(() => Date.now())
  // Vẽ lại đúng lúc link hết hạn: tới đó thôi tự kiểm tra (usePaymentQuery) nên không có lần tải nào làm hộp thoại đổi
  useEffect(() => {
    if (expiresAt === null || expiresAt <= now) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(expiresAt - now + 500, 2_147_000_000))
    return () => window.clearTimeout(timer)
  }, [expiresAt, now])
  const expired = expiresAt !== null && expiresAt <= now
  if (expired)
    return (
      <div className="mt-4 space-y-4">
        <Notice>Mã QR đã hết hạn. Nếu vẫn cần gói, mua lại ở mục Gói đang bán.</Notice>
        <Button variant="secondary" icon="refresh" disabled={checking} onClick={onCheck}>
          {checking ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
        </Button>
      </div>
    )
  const link = isCheckoutUrl(attempt.checkoutUrl) ? attempt.checkoutUrl : null
  return (
    <div className="mt-4 space-y-4">
      {attempt.qrCode ? (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] sm:items-center">
          <PaymentQr
            value={attempt.qrCode}
            label={`Mã QR thanh toán ${formatMoney(attempt.amount, attempt.currency)}`}
            className="w-full max-w-48 justify-self-center rounded-control border border-line"
          />
          <p className="text-body text-fg-2">
            Quét mã bằng app ngân hàng để trả. Trạng thái tự cập nhật khi PayOS xác nhận, bạn không cần bấm gì thêm.
          </p>
        </div>
      ) : link ? (
        <p className="text-body text-fg-2">
          Trả tiền trên trang PayOS. Trạng thái tự cập nhật khi PayOS xác nhận đã nhận tiền.
        </p>
      ) : (
        <Notice tone="info">Đang chờ PayOS tạo mã thanh toán. Trạng thái tự cập nhật.</Notice>
      )}
      <div className="flex flex-wrap gap-3">
        {link && (
          <a
            href={link}
            className={buttonClass(attempt.qrCode ? 'secondary' : 'primary')}
            onClick={() => returnPath && rememberCheckout(attempt.orderCode, returnPath)}
          >
            Mở trang thanh toán PayOS
          </a>
        )}
        <Button variant="secondary" icon="refresh" disabled={checking} onClick={onCheck}>
          {checking ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
        </Button>
      </div>
    </div>
  )
}

/** Lần trả tiền mặt chưa xác nhận: không có link hay mã QR, chỉ chờ nhân viên ghi nhận đã thu */
function CashPending({ checking, onCheck }: { checking: boolean; onCheck: () => void }) {
  return (
    <div className="mt-4 space-y-4">
      <p className="text-body text-fg-2">
        Trả tiền mặt cho kỹ thuật viên Smart Solar phụ trách. Trạng thái tự cập nhật khi kỹ thuật viên xác nhận đã nhận
        tiền trên ứng dụng.
      </p>
      <Button variant="secondary" icon="refresh" disabled={checking} onClick={onCheck}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
      </Button>
    </div>
  )
}

/**
 * Đơn mua gói riêng trả tiền mặt: kỹ thuật viên phụ trách nhận tiền và xác nhận trên ứng dụng (backend a82c8bb bỏ phiếu thu và bước
 * duyệt). Khách thấy gói trong đơn, số tiền và trạng thái do backend trả
 */
function PackageCashOrder({
  order,
  checking,
  onCheck,
}: {
  order: PackagePaymentView
  checking: boolean
  onCheck: () => void
}) {
  const contracts = useMyContractsQuery()
  const subscriptions = useSubscriptionsQuery()
  const contractNumber = contracts.data?.find((c) => c.contractId === order.contractId)?.contractNumber
  const statusOf = new Map((subscriptions.data ?? []).map((s) => [s.subscriptionId, s.status]))
  const meta = packagePaymentMeta(order.paymentState)
  const awaiting = order.paymentState === 'AWAITING_CASH_CONFIRMATION'
  return (
    <>
      <KeyValueList
        className="mt-4"
        items={[
          { k: 'Số tiền', v: <span className="tnum">{formatMoney(order.amount, order.payment.currency)}</span> },
          { k: 'Cách trả', v: 'Tiền mặt' },
          { k: 'Hợp đồng', v: <span className="tnum">{contractNumber ?? '—'}</span> },
          { k: 'Trạng thái', v: <Badge tone={meta.tone}>{meta.label}</Badge> },
        ]}
      />
      {order.packages.length > 0 && (
        <section aria-labelledby="package-cash-lines" className="mt-4">
          <h3 id="package-cash-lines" className="text-body font-medium text-fg">
            Gói trong đơn
          </h3>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {order.packages.map((line) => {
              const status = statusOf.get(line.subscriptionId)
              const statusMeta = status ? subscriptionStatusMeta(status) : null
              return (
                <li key={line.subscriptionId} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                  <div className="min-w-0">
                    <p className="text-body text-fg">{line.packageName}</p>
                    <p className="tnum text-meta text-fg-2">
                      {line.coveredUnits !== null
                        ? `${line.coveredUnits} tấm pin được bảo vệ`
                        : 'Áp dụng cả công trình'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <span className="tnum text-body text-fg">{formatMoney(line.price, order.payment.currency)}</span>
                    {statusMeta && <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <div className="mt-4 space-y-4">
        {awaiting ? (
          <>
            <p className="text-body text-fg-2">
              Trả tiền mặt cho kỹ thuật viên Smart Solar phụ trách. Đơn được tính là đã thanh toán khi kỹ thuật viên xác
              nhận đã nhận tiền trên ứng dụng.
            </p>
            <Button variant="secondary" icon="refresh" disabled={checking} onClick={onCheck}>
              {checking ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
            </Button>
          </>
        ) : order.paymentState === 'PAID' ? (
          <Notice tone="ok">
            Smart Solar đã xác nhận thu tiền. Ngày bắt đầu bảo vệ của từng gói xem ở mục Gói của bạn.
          </Notice>
        ) : (
          <Outcome attempt={order.payment} />
        )}
      </div>
    </>
  )
}

/** Trong hộp thoại, "Chờ thanh toán" là bước đang làm chứ không phải cảnh báo: không tô đỏ */
function StatusBadge({ attempt }: { attempt: PaymentAttemptView }) {
  const meta = paymentStatusMeta(attempt.status, attempt.method)
  const tone = isPayableAttempt(attempt.status) && meta.tone === 'danger' ? 'info' : meta.tone
  return <Badge tone={tone}>{meta.label}</Badge>
}

/** Báo một lần khi lần thanh toán đang mở chuyển sang đã trả (do tự kiểm tra), không báo khi mở lại đơn đã trả từ trước */
function usePaidToast(attempt: PaymentAttemptView | undefined) {
  const seen = useRef<{ id: string; payable: boolean } | null>(null)
  useEffect(() => {
    if (!attempt) return
    const payable = isPayableAttempt(attempt.status)
    const before = seen.current
    seen.current = { id: attempt.paymentAttemptId, payable }
    if (before?.id === attempt.paymentAttemptId && before.payable && attempt.status === 'PAID')
      toast.success('Thanh toán thành công. Gói của bạn đã cập nhật.')
  }, [attempt])
}

/** Một lần thanh toán của khách (PayOS hoặc tiền mặt): số tiền, hạn, trạng thái đọc từ backend */
export function PaymentDialog({
  attemptId,
  onClose,
  returnPath,
}: {
  attemptId: string | null
  onClose: () => void
  /** Trang PayOS chuyển khách về (mở lại hộp thoại này) */
  returnPath?: string
}) {
  const query = usePaymentQuery(attemptId)
  const attempt = query.data
  const cash = attempt?.method === 'CASH'
  // Đơn chỉ gồm gói, trả tiền mặt: đọc thêm trạng thái đơn. Máy chủ chưa có đường này thì giữ cách hiện cũ
  const packageCash = isPackageCashAttempt(attempt)
  const order = usePackagePaymentQuery(attemptId, { enabled: packageCash })
  const title = cash ? 'Trả tiền mặt' : 'Thanh toán qua PayOS'
  usePaidToast(attempt)

  return (
    <ModalDialog
      open={attemptId !== null}
      onOpenChange={(open) => !open && onClose()}
      aria-label={title}
      className="max-w-lg"
    >
      <DialogTitle>{title}</DialogTitle>
      {query.isPending || (packageCash && order.isPending) ? (
        <Skeleton className="mt-4 h-32" />
      ) : attempt === undefined ? (
        <div className="mt-4">
          <ErrorState
            title="Không tải được thông tin thanh toán."
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : packageCash && order.data ? (
        <PackageCashOrder
          order={order.data}
          checking={order.isFetching || query.isFetching}
          onCheck={() => {
            void order.refetch()
            void query.refetch()
          }}
        />
      ) : (
        <>
          <KeyValueList
            className="mt-4"
            items={[
              {
                k: 'Số tiền',
                v: (
                  <span className="tnum">
                    {formatMoney(attempt.amount, attempt.currency)}
                    {attempt.contractId && <span className="font-normal text-fg-2">, gồm cả tiền hợp đồng</span>}
                  </span>
                ),
              },
              ...(cash
                ? [{ k: 'Cách trả', v: 'Tiền mặt' }]
                : [
                    { k: 'Mã đơn PayOS', v: <span className="tnum">{attempt.orderCode}</span> },
                    { k: 'Hạn thanh toán', v: <span className="tnum">{formatMoment(attempt.expiresAt)}</span> },
                  ]),
              {
                k: 'Trạng thái',
                v: <StatusBadge attempt={attempt} />,
              },
            ]}
          />
          {isPayableAttempt(attempt.status) && cash ? (
            <CashPending checking={query.isFetching} onCheck={() => void query.refetch()} />
          ) : isPayableAttempt(attempt.status) ? (
            <Payable
              attempt={attempt}
              checking={query.isFetching}
              onCheck={() => void query.refetch()}
              returnPath={returnPath}
            />
          ) : (
            <div className="mt-4">
              <Outcome attempt={attempt} />
            </div>
          )}
        </>
      )}
      <DialogFooter>
        <Button icon="close" variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
