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
          Khoản tiền này cần nhân viên Smart Solar kiểm tra thủ công (số tiền không khớp hoặc trả sau hạn).
        </Notice>
      )
    default:
      return null
  }
}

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
  return (
    <div className="mt-4 space-y-4">
      {attempt.checkoutUrl ? (
        <p className="text-body text-fg-2">
          Trả tiền trên trang PayOS rồi quay lại đây; trạng thái tự cập nhật khi PayOS xác nhận đã nhận tiền.
        </p>
      ) : (
        <Notice tone="warn">PayOS chưa trả link cho đơn này. Bấm Kiểm tra lại sau ít phút.</Notice>
      )}
      <div className="flex flex-wrap gap-3">
        {isCheckoutUrl(attempt.checkoutUrl) && (
          <a
            href={attempt.checkoutUrl}
            className={buttonClass('primary')}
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
        Trả tiền mặt cho nhân viên Smart Solar và giữ phiếu thu. Trạng thái tự cập nhật khi Smart Solar xác nhận đã thu
        tiền.
      </p>
      <Button variant="secondary" icon="refresh" disabled={checking} onClick={onCheck}>
        {checking ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
      </Button>
    </div>
  )
}

/**
 * Đơn mua gói riêng trả tiền mặt (backend 1cc8805): kỹ thuật viên thu tiền và gửi phiếu thu, nhân viên kinh doanh xác nhận. Khách
 * thấy gói trong đơn, số tiền và trạng thái do backend trả; không thấy số phiếu, ảnh hay ghi chú xét duyệt. Phiếu thu bị trả lại thì
 * khách không phải trả tiền lần nữa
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
  const meta = packagePaymentMeta(order.paymentState, order.receiptStatus)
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
                      {line.coveredUnits !== null ? `${line.coveredUnits} tấm pin được bảo vệ` : 'Áp dụng cả công trình'}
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
            {order.receiptStatus === 'REJECTED' ? (
              <Notice tone="warn">
                Phiếu thu cần được kiểm tra lại. Bạn không phải trả tiền thêm lần nào; kỹ thuật viên sẽ gửi lại phiếu thu
                cho khoản đã thu.
              </Notice>
            ) : order.receiptStatus === 'SUBMITTED' ? (
              <p className="text-body text-fg-2">
                Kỹ thuật viên đã gửi phiếu thu. Đơn chỉ được tính là đã thanh toán khi nhân viên kinh doanh xác nhận.
              </p>
            ) : (
              <p className="text-body text-fg-2">
                Trả tiền mặt cho kỹ thuật viên Smart Solar và giữ phiếu thu giấy. Đơn chỉ được tính là đã thanh toán khi
                nhân viên kinh doanh xác nhận phiếu thu.
              </p>
            )}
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
  // Đơn chỉ gồm gói, trả tiền mặt: đọc thêm trạng thái phiếu thu. Máy chủ chưa có đường này thì giữ cách hiện cũ
  const packageCash = isPackageCashAttempt(attempt)
  const order = usePackagePaymentQuery(attemptId, { enabled: packageCash })
  const title = cash ? 'Trả tiền mặt' : 'Thanh toán qua PayOS'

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
                v: (
                  <Badge tone={paymentStatusMeta(attempt.status, attempt.method).tone}>
                    {paymentStatusMeta(attempt.status, attempt.method).label}
                  </Badge>
                ),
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
