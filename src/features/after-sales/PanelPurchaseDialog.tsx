import { useState } from 'react'
import { PURCHASE_METHODS } from '@/common/afterSales'
import { BusyOverlay } from '@/components/common/ui/busy-overlay'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Radio, Select } from '@/components/common/ui/field'
import { KeyValueList, Notice } from '@/components/common/ui/lists'
import { Segmented } from '@/components/common/ui/segmented'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { DisclosureBlock, offSiteSummary } from '@/features/after-sales/OffSiteDisclosure'
import { PackageFacts } from '@/features/after-sales/PackageList'
import { excludedPanelReasonLabel, offSiteSelection } from '@/features/after-sales/packageDisclosureRules'
import { useDisclosureGate } from '@/features/after-sales/useDisclosureGate'
import {
  defaultPurchaseBody,
  defaultUnits,
  eligiblePanels,
  hasSelectionErrors,
  isFullContractKind,
  isSinglePanelKind,
  kindCapacity,
  panelAvailable,
  panelHeld,
  panelPurchaseBody,
  pickSinglePanel,
  purchaseBlock,
  selectionErrors,
  selectionUnits,
  singlePanelError,
  singlePanelOf,
  singlePanelRejection,
  type PanelSelection,
} from '@/features/after-sales/panelCoverageRules'
import {
  blockerText,
  bundledKindLabel,
  formatUnitPrice,
  panelLabel,
  panelPurchaseErrorMessage,
  purchaseBlockText,
} from '@/features/after-sales/servicePackageDisplay'
import { contractStatusLabel } from '@/features/contracts/contractDisplay'
import { usePanelCoverageQuery, usePurchaseMutation } from '@/hooks/useCustomerAfterSales'
import { useMyContractsQuery } from '@/hooks/useCustomerContracts'
import { isApiError } from '@/services/api/errors'
import type {
  PackageView,
  PanelAssetView,
  PanelEligibilityView,
  PaymentAttemptView,
} from '@/types/res/customerAfterSalesRes'
import { formatMoney } from '@/utils/format'

// Mua gói tính theo tấm pin sau bàn giao (backend 763cb0b): chọn hợp đồng, chọn tấm pin cần bảo vệ, chọn cách trả. Loại gói và gói đã
// chọn ở thẻ gói. Tấm còn mua được, lý do chưa mua được là số backend trả (GET …/panel-coverage); FE chỉ cộng số tấm đã chọn. Trả
// 100% trước bằng một link riêng, không gộp với hợp đồng; gói chỉ được ghi nhận khi backend báo đã nhận tiền. Backend 45e0452: mua
// theo số tấm mặc định (`defaultQuantity`, không gửi quantity / targetAssets) hoặc chọn từng tấm; `selectionRequired` thì bắt buộc
// chọn. Lô không serial mua nguyên lô. Số tiền thật là của lần thanh toán backend tạo. Backend eaea35b: tấm đang mang đi sửa vẫn mua được
// nhưng khách phải đọc bản công bố và tự tick đồng ý; đổi lựa chọn hay tình trạng tấm đổi thì phải đồng ý lại. Backend a82c8bb: gói
// gia hạn bảo hành mua cho đúng một tấm mỗi đơn (chọn một tấm, không có "tất cả tấm"); thời hạn do backend tính từ lúc bảo hành của
// hãng hết, không trước lúc trả tiền. Backend 97b8329: gói bảo vệ thiên tai luôn phủ mọi tấm đủ điều kiện của hợp đồng, không chọn tấm,
// không mua một phần: chỉ hiện danh sách tấm (chỉ đọc), số tấm, đơn giá, tổng; lý do chưa mua được là `blocker` của backend

type Method = (typeof PURCHASE_METHODS)[number]['value']
type Mode = 'DEFAULT' | 'PICK'

// Tấm pin vừa có người mua / không còn hợp lệ: danh sách tấm pin đã tải lại, bỏ lựa chọn cũ để khách chọn lại theo số mới
const RESELECT_ON = new Set(['SERVICE_SUBSCRIPTION_OVERLAP', 'SERVICE_PANEL_SELECTION_VALIDATION_FAILED'])

function PanelRow({
  panel,
  kind,
  units,
  error,
  disabled,
  single = false,
  onChange,
}: {
  panel: PanelAssetView
  kind: string
  units: number
  error: string | undefined
  disabled: boolean
  /** Gói một tấm mỗi đơn: chọn bằng radio, chọn tấm khác là bỏ tấm cũ */
  single?: boolean
  onChange: (units: number) => void
}) {
  const available = panelAvailable(panel, kind)
  const held = panelHeld(panel, kind)
  const status =
    available === 0
      ? held > 0
        ? 'Đã có gói loại này'
        : 'Không mua thêm được'
      : panel.isLot
        ? `Còn ${available}/${panel.quantity} tấm mua được${held > 0 ? `, ${held} tấm đã có gói` : ''}`
        : 'Chưa có gói loại này'
  const description = [
    single && panel.isLot
      ? 'Lô chưa ghi serial từng tấm: cần định danh từng tấm trước khi gia hạn bảo hành.'
      : panel.isLot && available > 0
        ? `${status}. Lô không serial chỉ mua nguyên lô.`
        : status,
    panel.offSite && `Đang mang đi sửa: ${offSiteSummary(panel.offSite).toLocaleLowerCase('vi')}.`,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <li className="py-3">
      {single ? (
        <Radio
          name="panel-purchase-single"
          checked={units > 0}
          // Lô chưa định danh từng tấm không chọn riêng một tấm được (backend bắt định danh thiết bị trước)
          disabled={disabled || available === 0 || panel.isLot}
          onChange={(e) => e.target.checked && onChange(1)}
          label={panelLabel(panel)}
          description={description}
        />
      ) : (
        <Checkbox
          checked={units > 0}
          disabled={disabled || available === 0}
          onChange={(e) => onChange(e.target.checked ? (panel.isLot ? panel.quantity : 1) : 0)}
          label={panelLabel(panel)}
          description={description}
        />
      )}
      {error && (
        <p className="mt-1 text-meta text-danger" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

export function PanelPurchaseDialog({
  pkg,
  onClose,
  onPurchased,
}: {
  /** Gói PER_PANEL; null: hộp thoại đóng */
  pkg: PackageView | null
  onClose: () => void
  onPurchased: (checkout: PaymentAttemptView) => void
}) {
  const contracts = useMyContractsQuery({ enabled: pkg !== null })
  const purchase = usePurchaseMutation()
  const [picked, setPicked] = useState('')
  const [selection, setSelection] = useState<PanelSelection>({})
  const [pickedMode, setPickedMode] = useState<Mode>('DEFAULT')
  const [method, setMethod] = useState<Method>('ONLINE')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Số tấm lúc bấm mua, giữ tới khi có kết quả: đơn vừa tạo giữ chỗ chính các tấm này nên số tải lại giữa chừng báo hết tấm
  const [submitted, setSubmitted] = useState<PanelEligibilityView | null>(null)
  // Bản cũ đã bị thay (phụ lục) không mua gói được
  const options = (contracts.data ?? []).filter((c) => c.status !== 'SUPERSEDED')
  const contractId = picked || (options.length === 1 ? options[0]!.contractId : '')
  const coverage = usePanelCoverageQuery(contractId || null, { enabled: pkg !== null })
  const live = coverage.data && coverage.data.contractId === contractId ? coverage.data : undefined
  const view = submitted ?? live
  const kind = pkg?.kind ?? ''
  const block = view ? purchaseBlock(view, kind) : null
  const fallback = view ? defaultUnits(view, kind) : 0
  const capacity = view ? kindCapacity(view, kind) : null
  // Gói một tấm (gia hạn bảo hành) luôn chọn tấm; không có số mặc định (backend yêu cầu chọn tấm) thì cũng chỉ còn cách chọn tấm.
  // Gói thiên tai luôn là mọi tấm đủ điều kiện (không gửi tấm, không gửi số lượng)
  const single = isSinglePanelKind(kind)
  const full = isFullContractKind(kind)
  const mode: Mode = full ? 'DEFAULT' : !single && fallback > 0 ? pickedMode : 'PICK'
  const errors = !view
    ? { rows: {}, total: null }
    : single
      ? { rows: {}, total: singlePanelError(selection) }
      : selectionErrors(view, kind, selection)
  const singleAsset = single ? singlePanelOf(selection) : null
  const singlePanel = singleAsset ? view?.panels.find((p) => p.assetId === singleAsset) : undefined
  const units = full ? (capacity?.availableUnits ?? 0) : mode === 'DEFAULT' ? fallback : selectionUnits(selection)
  const covered = full && view ? eligiblePanels(view.panels, kind) : []
  const offSiteIds = view && !block ? offSiteSelection(view.panels, kind, mode, selection) : []
  const gate = useDisclosureGate(contractId, offSiteIds, pkg !== null)
  const busy = purchase.isPending || gate.acknowledging
  const resetDisclosure = gate.reset

  function reset() {
    setPicked('')
    setSelection({})
    setPickedMode('DEFAULT')
    setMethod('ONLINE')
    setChecked(false)
    setError(null)
    resetDisclosure()
  }

  function close() {
    if (busy) return
    reset()
    onClose()
  }

  async function confirm() {
    if (!pkg || !view || busy || block) return
    setChecked(true)
    setError(null)
    if (mode === 'PICK' && hasSelectionErrors(errors)) return
    if (gate.blocking) {
      if (!gate.loading && !gate.failed)
        setError('Đọc thông tin tấm pin đang mang đi sửa và tick ô đồng ý trước khi mua.')
      return
    }
    setSubmitted(view)
    try {
      // Ghi nhận đồng ý của chính khách cho đúng bản đang hiện; lệnh mua sau đó dùng lần đồng ý này (cùng token, cùng các tấm)
      const token = await gate.acknowledge()
      const body =
        mode === 'DEFAULT'
          ? defaultPurchaseBody({ contractId, kind, packageId: pkg.packageId, paymentMethod: method })
          : panelPurchaseBody({ contractId, kind, packageId: pkg.packageId, selection, paymentMethod: method })
      const result = await purchase.mutateAsync(token ? { ...body, offSiteDisclosureToken: token } : body)
      reset()
      onPurchased(result.checkout)
    } catch (e) {
      // Tấm pin, gói và hợp đồng được tải lại sau mọi lần mua (usePurchaseMutation); không tự thử lại với số lượng khác
      setError(
        single && isApiError(e) && e.code === 'SERVICE_PANEL_SELECTION_VALIDATION_FAILED'
          ? singlePanelRejection(e.details)
          : panelPurchaseErrorMessage(e),
      )
      if (gate.take(e)) return
      if (isApiError(e) && e.code && RESELECT_ON.has(e.code)) {
        setSelection({})
        resetDisclosure()
      }
    } finally {
      setSubmitted(null)
    }
  }

  return (
    <ModalDialog
      open={pkg !== null}
      onOpenChange={(open) => !open && close()}
      dismissible={!busy}
      aria-label={pkg ? `Mua ${pkg.name}` : undefined}
      className="max-w-2xl"
    >
      {pkg && (
        <>
          <DialogTitle>Mua {pkg.name}</DialogTitle>
          <p className="mt-2 text-body text-fg-2">
            {bundledKindLabel(kind)} tính theo tấm pin: {formatUnitPrice(pkg.price, 'PER_PANEL')}. Trả trước toàn bộ,
            không gộp với hợp đồng lắp đặt.
          </p>
          {/* Điều khoản của gói đúng nguyên văn máy chủ trả (gói thiên tai có câu không hỗ trợ mua thiết bị mới, 9bff5a9) */}
          {pkg.description && (
            <p className="mt-2 max-w-[72ch] text-meta whitespace-pre-line text-fg-2">{pkg.description}</p>
          )}
          <PackageFacts pkg={pkg} className="mt-4" />

          <div className="mt-4 space-y-4">
            {contracts.isPending ? (
              <Skeleton className="h-16" />
            ) : contracts.data === undefined ? (
              <ErrorState
                title="Không tải được hợp đồng của bạn."
                message={contracts.error?.message}
                onRetry={() => void contracts.refetch()}
              />
            ) : options.length === 0 ? (
              <Notice tone="warn" title="Chưa có hợp đồng lắp đặt">
                Gói theo tấm pin mua cho công trình đã lắp đặt và bàn giao.
              </Notice>
            ) : (
              <Field label="Hợp đồng" htmlFor="panel-purchase-contract" required>
                <Select
                  id="panel-purchase-contract"
                  aria-required
                  value={contractId}
                  disabled={busy}
                  onChange={(e) => {
                    setPicked(e.target.value)
                    setSelection({})
                    setPickedMode('DEFAULT')
                    setChecked(false)
                    setError(null)
                    resetDisclosure()
                  }}
                >
                  {!contractId && <option value="">Chọn hợp đồng</option>}
                  {options.map((c) => (
                    <option key={c.contractId} value={c.contractId}>
                      Hợp đồng {c.contractNumber} ({contractStatusLabel(c.status).toLowerCase()})
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            {contractId &&
              (coverage.isPending || (coverage.isFetching && !view) ? (
                <Skeleton className="h-32" />
              ) : !view ? (
                <ErrorState
                  title="Không tải được tấm pin của công trình."
                  message={panelPurchaseErrorMessage(coverage.error)}
                  onRetry={() => void coverage.refetch()}
                />
              ) : block ? (
                <Notice tone="warn" title="Chưa mua được gói này cho công trình">
                  {block === 'kind-blocked' ? blockerText(capacity?.blocker, kind) : purchaseBlockText(block, kind)}
                </Notice>
              ) : (
                <div className="space-y-3">
                  <KeyValueList
                    items={
                      full
                        ? [
                            {
                              k: 'Số tấm theo hợp đồng',
                              v: <span className="tnum">{view.contractedPanelUnits ?? '—'}</span>,
                            },
                            {
                              k: 'Tấm đủ điều kiện được bảo vệ',
                              v: <span className="tnum font-semibold">{units}</span>,
                            },
                            { k: 'Đơn giá', v: formatUnitPrice(pkg.price, 'PER_PANEL') },
                            {
                              k: 'Tổng tiền dự kiến',
                              v: <span className="tnum font-semibold">{formatMoney(pkg.price * units, 'VND')}</span>,
                            },
                          ]
                        : [
                            {
                              k: 'Số tấm theo hợp đồng',
                              v: <span className="tnum">{view.contractedPanelUnits ?? '—'}</span>,
                            },
                            {
                              k: 'Tấm đủ điều kiện',
                              v: <span className="tnum">{capacity?.activePanelUnits ?? 0}</span>,
                            },
                            { k: 'Đã có gói loại này', v: <span className="tnum">{capacity?.heldUnits ?? 0}</span> },
                            { k: 'Còn mua được', v: <span className="tnum">{capacity?.availableUnits ?? 0}</span> },
                            { k: 'Đã chọn', v: <span className="tnum font-semibold">{units}</span> },
                            ...(single
                              ? [{ k: 'Tấm được gia hạn', v: singlePanel ? panelLabel(singlePanel) : 'Chưa chọn' }]
                              : []),
                            {
                              k: 'Chi phí dự kiến',
                              v: <span className="tnum font-semibold">{formatMoney(pkg.price * units, 'VND')}</span>,
                            },
                          ]
                    }
                  />
                  {full ? (
                    <div>
                      <p className="text-body text-fg-2">
                        Gói bảo vệ toàn bộ tấm pin đủ điều kiện của hợp đồng, không chọn riêng từng tấm.
                      </p>
                      <ul className="mt-2 divide-y divide-line border-y border-line">
                        {covered.map((panel) => (
                          <li key={panel.assetId} className="py-2 text-body">
                            <span className="text-fg">{panelLabel(panel)}</span>
                            {panel.offSite && (
                              <p className="text-meta text-fg-2">
                                Đang mang đi sửa: {offSiteSummary(panel.offSite).toLocaleLowerCase('vi')}.
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : single ? (
                    <Notice tone="info">
                      Mỗi đơn gia hạn bảo hành cho đúng một tấm pin. Muốn gia hạn nhiều tấm thì tạo từng đơn cho mỗi
                      tấm. Thời hạn bắt đầu khi bảo hành của hãng cho tấm đó hết và không trước lúc bạn trả tiền.
                    </Notice>
                  ) : fallback > 0 ? (
                    <Field label="Tấm pin cần bảo vệ">
                      <Segmented
                        label="Tấm pin cần bảo vệ"
                        options={[
                          { value: 'DEFAULT' as const, label: `Tất cả ${fallback} tấm còn mua được` },
                          { value: 'PICK' as const, label: 'Chọn từng tấm' },
                        ]}
                        value={mode}
                        onChange={(next) => {
                          setPickedMode(next)
                          setChecked(false)
                          resetDisclosure()
                        }}
                        className="w-fit"
                      />
                    </Field>
                  ) : (
                    capacity?.selectionRequired && (
                      <Notice tone="info">
                        Công trình có nhiều tấm đủ điều kiện hơn số tấm của hợp đồng. Chọn đúng các tấm cần bảo vệ.
                      </Notice>
                    )
                  )}
                  {mode === 'PICK' && (
                    <fieldset>
                      <legend className="text-body font-medium text-fg">
                        {single ? 'Chọn một tấm pin' : 'Chọn tấm pin'}
                      </legend>
                      <ul className="mt-2 divide-y divide-line border-y border-line">
                        {view.panels.map((panel) => (
                          <PanelRow
                            key={panel.assetId}
                            panel={panel}
                            kind={kind}
                            units={selection[panel.assetId] ?? 0}
                            error={checked ? errors.rows[panel.assetId] : undefined}
                            disabled={busy}
                            single={single}
                            onChange={(next) => {
                              setSelection((s) =>
                                single ? pickSinglePanel(panel.assetId) : { ...s, [panel.assetId]: next },
                              )
                              resetDisclosure()
                            }}
                          />
                        ))}
                      </ul>
                      {checked && errors.total && (
                        <p className="mt-2 text-meta text-danger" role="alert">
                          {errors.total}
                        </p>
                      )}
                    </fieldset>
                  )}
                  {(view.excludedPanels?.length ?? 0) > 0 && (
                    <div>
                      <p className="text-body font-medium text-fg">Tấm pin không mua gói được</p>
                      <ul className="mt-1 space-y-1 text-meta text-fg-2">
                        {view.excludedPanels!.map((p) => (
                          <li key={p.assetId}>
                            {p.serialNumber ? `S/N ${p.serialNumber}` : `Lô ${p.quantity} tấm, không ghi serial`}:{' '}
                            {excludedPanelReasonLabel(p.reason)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <DisclosureBlock gate={gate} disabled={busy} onChange={() => setError(null)} />
                  <p className="text-meta text-fg-2">
                    Số tiền phải trả là số trên đơn thanh toán Smart Solar tạo sau khi bạn xác nhận.
                  </p>
                </div>
              ))}

            {view && !block && (
              <Field label="Cách trả">
                <Segmented
                  label="Cách trả"
                  options={[...PURCHASE_METHODS]}
                  value={method}
                  onChange={setMethod}
                  className="w-fit"
                />
              </Field>
            )}
            {view && !block && method === 'CASH' && (
              <p className="text-body text-fg-2">
                Bạn trả tiền mặt cho kỹ thuật viên Smart Solar. Gói chỉ được ghi nhận khi kỹ thuật viên xác nhận đã nhận
                tiền.
              </p>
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
              icon="payments"
              variant="primary"
              disabled={!view || Boolean(block) || busy || gate.blocking || (single && !singleAsset)}
              onClick={() => void confirm()}
            >
              {gate.acknowledging
                ? 'Đang ghi nhận đồng ý…'
                : busy
                  ? 'Đang gửi…'
                  : method === 'CASH'
                    ? `Mua ${units} tấm, trả tiền mặt`
                    : `Mua ${units} tấm và thanh toán`}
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
