import { useState } from 'react'
import { PURCHASE_METHODS } from '@/common/afterSales'
import { BusyOverlay } from '@/components/common/ui/busy-overlay'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Select } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Segmented } from '@/components/common/ui/segmented'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import { DisclosureBlock } from '@/features/after-sales/OffSiteDisclosure'
import {
  isFullContractKind,
  isRenewable,
  kindCapacity,
  perPanelPackagesOfKind,
  renewalBody,
} from '@/features/after-sales/panelCoverageRules'
import {
  bundledKindLabel,
  coveredPanelLabel,
  formatUnitPrice,
  panelLabel,
  panelPurchaseErrorMessage,
} from '@/features/after-sales/servicePackageDisplay'
import { useDisclosureGate } from '@/features/after-sales/useDisclosureGate'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { usePanelCoverageQuery, usePurchaseMutation } from '@/hooks/useCustomerAfterSales'
import type { PanelEligibilityView, PaymentAttemptView, SubscriptionView } from '@/types/res/customerAfterSalesRes'
import { formatMoney } from '@/utils/format'

// Gia hạn một kỳ gói theo tấm pin (`renewsSubscriptionId`), kỳ mới bắt đầu đúng lúc kỳ cũ hết (liền kỳ, không chờ lại). Backend
// 97b8329: gia hạn bảo vệ thiên tai phủ toàn bộ tấm đủ điều kiện hiện tại của hợp đồng (kể cả tấm thay mới kỳ cũ chưa có); gia hạn bảo
// hành mở rộng cho đúng một tấm của kỳ cũ. Trả sau lúc kỳ cũ hết thì backend tính kỳ mới từ lúc trả (ngày thật xem ở Gói của bạn). Gia hạn được hay không theo `renewableSubscriptionIds` của backend, không tự suy theo ngày. Trả 100%
// trước bằng một link riêng; số tiền là số của link backend trả về. Kỳ có tấm đang mang đi sửa (backend eaea35b) thì khách đọc công bố và
// tự tick đồng ý trước khi gia hạn, như khi mua mới

type Method = (typeof PURCHASE_METHODS)[number]['value']

export function RenewalDialog({
  subscription: s,
  onClose,
  onPurchased,
}: {
  /** Kỳ PANEL cần gia hạn; null: hộp thoại đóng */
  subscription: SubscriptionView | null
  onClose: () => void
  onPurchased: (checkout: PaymentAttemptView) => void
}) {
  const coverage = usePanelCoverageQuery(s?.contractId ?? null, { enabled: s !== null })
  const purchase = usePurchaseMutation()
  const [packageId, setPackageId] = useState('')
  const [method, setMethod] = useState<Method>('ONLINE')
  const [error, setError] = useState<string | null>(null)
  // Số tấm lúc bấm gia hạn, giữ tới khi có kết quả: đơn vừa tạo chiếm lượt gia hạn nên số tải lại giữa chừng báo không gia hạn được
  const [submitted, setSubmitted] = useState<PanelEligibilityView | null>(null)
  const live = coverage.data && s && coverage.data.contractId === s.contractId ? coverage.data : undefined
  const view = submitted ?? live
  const packages = view && s ? perPanelPackagesOfKind(view, s.kind) : []
  // Mặc định là gói cùng tên với kỳ đang gia hạn nếu vẫn còn bán
  const chosen =
    packages.find((p) => p.packageId === packageId) ??
    packages.find((p) => p.name === s?.packageName) ??
    (packages.length === 1 ? packages[0] : undefined)
  const renewable = view && s ? isRenewable(view, s.kind, s.subscriptionId) : false
  const full = s ? isFullContractKind(s.kind) : false
  // Tấm kỳ mới bảo vệ: thiên tai là mọi tấm đủ điều kiện hiện tại của hợp đồng; gia hạn bảo hành là tấm của kỳ cũ
  const covered = new Set((s?.coveredPanels ?? []).map((a) => a.assetId))
  const targets = view ? (full ? view.panels : view.panels.filter((p) => covered.has(p.assetId))) : []
  const offSiteIds =
    view && renewable
      ? targets
          .filter((p) => p.offSite)
          .map((p) => p.assetId)
          .sort()
      : []
  const gate = useDisclosureGate(s?.contractId ?? '', offSiteIds, s !== null && renewable)
  const busy = purchase.isPending || gate.acknowledging

  function close() {
    if (busy) return
    setPackageId('')
    setMethod('ONLINE')
    setError(null)
    gate.reset()
    onClose()
  }

  async function confirm() {
    if (!s || !view || !chosen || !renewable || busy) return
    if (gate.blocking) {
      if (!gate.loading && !gate.failed)
        setError('Đọc thông tin tấm pin đang mang đi sửa và tick ô đồng ý trước khi gia hạn.')
      return
    }
    setError(null)
    setSubmitted(view)
    try {
      // Ghi nhận đồng ý của chính khách cho bản công bố đang hiện, rồi gia hạn kèm token đó
      const token = await gate.acknowledge()
      const result = await purchase.mutateAsync({
        ...renewalBody({
          contractId: s.contractId,
          kind: s.kind,
          packageId: chosen.packageId,
          renewsSubscriptionId: s.subscriptionId,
          paymentMethod: method,
        }),
        ...(token && { offSiteDisclosureToken: token }),
      })
      setPackageId('')
      setMethod('ONLINE')
      gate.reset()
      onPurchased(result.checkout)
    } catch (e) {
      // 409 kèm bản công bố mới: hiện bản đó và bỏ đồng ý cũ; lỗi vẫn báo để khách biết vì sao phải tick lại
      gate.take(e)
      setError(panelPurchaseErrorMessage(e))
    } finally {
      setSubmitted(null)
    }
  }

  // Gia hạn bảo hành: tấm còn hoạt động của kỳ cũ (một tấm). Thiên tai: số tấm đủ điều kiện backend đếm
  const panels = (s?.coveredPanels ?? []).filter((a) => a.assetStatus === 'ACTIVE')
  const units = full
    ? view && s
      ? (kindCapacity(view, s.kind)?.activePanelUnits ?? 0)
      : 0
    : panels.reduce((sum, a) => sum + a.unitCount, 0)

  return (
    <ModalDialog
      open={s !== null}
      onOpenChange={(open) => !open && close()}
      dismissible={!busy}
      aria-label={s ? `Gia hạn ${s.packageName}` : undefined}
      className="max-w-xl"
    >
      {s && (
        <>
          <DialogTitle>Gia hạn {s.packageName}</DialogTitle>
          <p className="mt-2 text-body text-fg-2">
            {full ? (
              <>
                {bundledKindLabel(s.kind)} cho toàn bộ <span className="tnum">{units}</span> tấm pin đủ điều kiện hiện
                tại của hợp đồng, kể cả tấm thay mới.
              </>
            ) : (
              'Gia hạn bảo hành mở rộng cho đúng tấm pin của kỳ hiện tại. Mỗi đơn gia hạn một tấm.'
            )}{' '}
            Kỳ mới {chosen ? `${formatDurationMonths(chosen.durationMonths)} ` : ''}bắt đầu khi kỳ này hết
            {s.endsAt ? ` (${formatMoment(s.endsAt)})` : ''}, không có thời gian chờ mới. Trả tiền sau lúc kỳ này hết
            thì không còn là gia hạn liền kỳ.
          </p>
          {full
            ? view &&
              view.panels.length > 0 && (
                <ul className="mt-3 space-y-1 text-meta text-fg">
                  {view.panels.map((p) => (
                    <li key={p.assetId}>{panelLabel(p)}</li>
                  ))}
                </ul>
              )
            : panels.length > 0 && (
                <ul className="mt-3 space-y-1 text-meta text-fg">
                  {panels.map((a) => (
                    <li key={a.allocationId}>{coveredPanelLabel(a)}</li>
                  ))}
                </ul>
              )}

          <div className="mt-4 space-y-4">
            {coverage.isPending ? (
              <Skeleton className="h-24" />
            ) : !view ? (
              <ErrorState
                title="Không tải được thông tin gia hạn."
                message={panelPurchaseErrorMessage(coverage.error)}
                onRetry={() => void coverage.refetch()}
              />
            ) : !renewable ? (
              <Notice tone="warn" title="Kỳ này chưa gia hạn được">
                Kỳ đã có kỳ gia hạn đang chờ, đã hết hiệu lực, hoặc loại gói này đang tạm dừng bán cho công trình.
              </Notice>
            ) : packages.length === 0 ? (
              <Notice tone="warn" title="Chưa có gói theo tấm pin đang bán">
                Smart Solar chưa bán gói {bundledKindLabel(s.kind).toLowerCase()} theo tấm pin nào để gia hạn.
              </Notice>
            ) : (
              <>
                <Field label="Gói gia hạn" htmlFor="renewal-package" required>
                  <Select
                    id="renewal-package"
                    aria-required
                    value={chosen?.packageId ?? ''}
                    disabled={busy}
                    onChange={(e) => setPackageId(e.target.value)}
                  >
                    {!chosen && <option value="">Chọn gói</option>}
                    {packages.map((p) => (
                      <option key={p.packageId} value={p.packageId}>
                        {p.name}, {formatUnitPrice(p.price, 'PER_PANEL')}, {formatDurationMonths(p.durationMonths)}
                      </option>
                    ))}
                  </Select>
                </Field>
                {chosen && (
                  <p className="text-body text-fg-2">
                    {formatUnitPrice(chosen.price, 'PER_PANEL')} × <span className="tnum">{units}</span> tấm, dự kiến{' '}
                    <span className="tnum font-semibold text-fg">{formatMoney(chosen.price * units, 'VND')}</span>. Số
                    tiền phải trả là số trên đơn thanh toán Smart Solar tạo.
                  </p>
                )}
                <Field label="Cách trả">
                  <Segmented
                    label="Cách trả"
                    options={[...PURCHASE_METHODS]}
                    value={method}
                    onChange={setMethod}
                    className="w-fit"
                  />
                </Field>
                <DisclosureBlock gate={gate} disabled={busy} onChange={() => setError(null)} />
              </>
            )}
          </div>

          {error && (
            <div role="alert" className="mt-4">
              <Notice tone="danger">{error}</Notice>
            </div>
          )}

          <DialogFooter>
            <Button icon="close" variant="secondary" disabled={busy} onClick={close}>
              Huỷ
            </Button>
            <Button
              icon="autorenew"
              variant="primary"
              disabled={!renewable || !chosen || busy || gate.blocking}
              onClick={() => void confirm()}
            >
              {gate.acknowledging
                ? 'Đang ghi nhận đồng ý…'
                : busy
                  ? 'Đang gửi…'
                  : method === 'CASH'
                    ? 'Gia hạn, trả tiền mặt'
                    : 'Gia hạn và thanh toán'}
            </Button>
          </DialogFooter>
          <BusyOverlay
            show={busy}
            label={method === 'CASH' ? 'Đang tạo đơn trả tiền mặt…' : 'Đang tạo mã QR thanh toán…'}
            detail="Chờ trong giây lát, không đóng trang."
          />
        </>
      )}
    </ModalDialog>
  )
}
