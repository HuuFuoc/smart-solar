import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button, IconButton } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { QuotationPresentation } from '@/features/after-sales/QuotationPresentation'
import { catalogGroups, catalogProducts, productOptionLabel } from '@/features/after-sales/quotationCatalog'
import { componentKindLabel, formatVnd } from '@/features/after-sales/serviceDisplay'
import {
  CUSTOM_COMPONENT_KINDS,
  catalogComponentKind,
  REPAIR_QUOTE_CUSTOM_NAME_MAX,
  REPAIR_QUOTE_NOTE_MAX,
  customComponentEstimate,
  coveredCharges,
  type CustomComponentDraft,
  type CustomComponentKind,
  isHistoricalOnlyComponent,
  latestIssuedQuotation,
  quotableItems,
  readCustomQuantity,
  repairCatalogProducts,
  repairMethodsOf,
  repairQuoteBody,
  repairQuoteErrors,
  repairQuoteServerError,
  type RepairQuoteLine,
  replacementSaleItems,
} from '@/features/after-sales/technicianVisitRules'
import { ErrorLine } from '@/features/installation-projects/formParts'
import { remediesText } from '@/features/warranty/warrantyDisplay'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import { useWarrantyContextQuery } from '@/hooks/useStructuredAfterSales'
import { useIssueRepairQuotationMutation } from '@/hooks/useTechnicianAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import { goToBlock } from '@/features/contracts/goToBlock'
import type { ServiceQuotationComponent, ServiceQuotationView } from '@/types/res/customerAfterSalesRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Kỹ thuật viên lập báo giá sửa chữa / bảo trì lẻ đã kiểm tra (backend 9bff5a9): vật tư chọn từ danh mục (backend phân loại theo
// loại sản phẩm; thiết bị nguyên chiếc tấm pin, inverter, pin lưu trữ, đồng hồ không có trong danh sách), dòng tự nhập chỉ là nhân
// công hoặc vận chuyển. Hạng mục thay thiết bị mới khách tự trả không báo giá ở đây (kỹ thuật viên mời khách mua thiết bị thay thế).
// Sửa bản cũ: dòng danh mục và dòng tự nhập nhân công, vận chuyển điền lại; vật tư tự nhập và thiết bị nguyên chiếc của bản cũ chỉ để
// xem, không gửi lại. Gửi xong thì hộp chuyển sang trình bày báo giá backend vừa tính cho khách xem. Sửa báo giá là gửi bản mới
// (`initial` điền sẵn từ bản đang chờ khách): backend thay bản đang mở, trừ khi khách đang quét QR hoặc phiếu thu đang chờ duyệt

// Khoá vẽ của dòng (không gửi đi)
let rowKey = 0
const nextKey = () => `row-${++rowKey}`
const emptyCustom = (): CustomComponentDraft => ({
  key: nextKey(),
  name: '',
  kind: 'LABOR',
  quantity: '1',
  unitPrice: '',
})

/** Dòng vật tư chọn từ danh mục; `name` là tên trong bản chụp của báo giá cũ, để hiện khi sản phẩm không còn trong danh sách */
type CatalogDraft = { key: string; productId: string; quantity: string; name: string | null }
const emptyCatalog = (): CatalogDraft => ({ key: nextKey(), productId: '', quantity: '1', name: null })

type Draft = RepairQuoteLine & { catalog: CatalogDraft[]; historical: ServiceQuotationComponent[] }

export function RepairQuotationDialog({
  visit,
  initial = null,
  onClose,
}: {
  visit: TechnicianVisitView
  /** Bản báo giá đang chờ khách để sửa: điền sẵn các dòng và ghi chú */
  initial?: ServiceQuotationView | null
  onClose: () => void
}) {
  const issue = useIssueRepairQuotationMutation()
  const context = useWarrantyContextQuery(visit.visitId)
  const methods = repairMethodsOf(context.data?.items)
  const items = quotableItems(visit.items, methods)
  const purchases = replacementSaleItems(visit.items, methods)
  const catalogQuery = useCatalogPickerQuery()
  const products = useMemo(
    () => repairCatalogProducts(catalogProducts(catalogQuery.data?.items ?? [])),
    [catalogQuery.data],
  )
  const groups = useMemo(() => catalogGroups(products), [products])
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    items.map((i) => {
      const snapshots = initial?.lines.find((l) => l.itemId === i.itemId)?.components ?? []
      const historical = snapshots.filter(isHistoricalOnlyComponent)
      const kept = snapshots.filter((c) => !isHistoricalOnlyComponent(c))
      const custom = kept
        .filter((c) => c.source === 'CUSTOM')
        .map((c) => ({
          key: nextKey(),
          name: c.name,
          kind: c.kind as CustomComponentKind,
          quantity: String(c.quantity),
          unitPrice: String(c.unitPrice),
        }))
      const catalog = kept
        .filter((c) => c.source !== 'CUSTOM' && c.productId)
        .map((c) => ({ key: nextKey(), productId: c.productId!, quantity: String(c.quantity), name: c.name }))
      return {
        itemId: i.itemId,
        description: '',
        components: [],
        catalog,
        historical,
        customComponents: custom.length > 0 || catalog.length > 0 ? custom : [emptyCustom()],
      }
    }),
  )
  const [note, setNote] = useState(initial?.note ?? '')
  // Đã có bản gửi khách (sửa từ bản đang chờ, hoặc quay lại từ màn trình bày): gửi lần nữa là bản mới thay bản cũ
  const [editing, setEditing] = useState(initial !== null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  // Backend báo có thiết bị mới khách tự trả: không báo giá ở đây, chuyển sang khối Thiết bị hư hỏng để mời khách mua
  const [toPurchase, setToPurchase] = useState(false)
  // Báo giá vừa gửi, đang trình bày cho khách
  const [presenting, setPresenting] = useState<ServiceQuotationView | null>(null)
  const busy = issue.isPending

  const update = (itemId: string, patch: Partial<Draft>) =>
    setDrafts((ds) => ds.map((d) => (d.itemId === itemId ? { ...d, ...patch } : d)))

  const setCustom = (d: Draft, key: string, patch: Partial<CustomComponentDraft>) =>
    update(d.itemId, {
      customComponents: (d.customComponents ?? []).map((c) => (c.key === key ? { ...c, ...patch } : c)),
    })

  const setCatalog = (d: Draft, key: string, patch: Partial<CatalogDraft>) =>
    update(d.itemId, { catalog: d.catalog.map((c) => (c.key === key ? { ...c, ...patch } : c)) })

  const productOf = (productId: string) => products.find((p) => p.id === productId)

  // Chỉ để xem: số lượng × đơn giá của dòng tự nhập và giá danh mục; backend tính lại khi gửi
  const estimate = drafts.reduce(
    (sum, d) =>
      sum +
      (d.customComponents ?? []).reduce((s, c) => s + (customComponentEstimate(c) ?? 0), 0) +
      d.catalog.reduce((s, c) => {
        const quantity = readCustomQuantity(c.quantity)
        const price = productOf(c.productId)?.unitPrice ?? 0
        return s + (quantity > 0 ? quantity * price : 0)
      }, 0),
    0,
  )

  async function submit() {
    setError(null)
    const next: Record<string, string> = {}
    const ready: RepairQuoteLine[] = drafts.map((d) => {
      if (d.catalog.some((c) => !c.productId)) next[d.itemId] = 'Chọn sản phẩm cho mỗi dòng vật tư, hoặc bỏ dòng.'
      return {
        itemId: d.itemId,
        description: d.description,
        components: d.catalog.map((c) => ({ productId: c.productId, quantity: readCustomQuantity(c.quantity) })),
        customComponents: d.customComponents,
      }
    })
    for (const [key, message] of Object.entries(repairQuoteErrors(ready, note))) next[key] ??= message
    // Hạng mục bảo hành một phần: không tính phần bảo hành đã chịu
    ready.forEach((d, index) => {
      const covered = coveredCharges(items[index]!, [
        ...(d.customComponents ?? []).map((c) => c.kind),
        ...d.components.map((c) => catalogComponentKind(productOf(c.productId)?.productType)),
      ])
      if (covered.length > 0 && !next[d.itemId])
        next[d.itemId] =
          `Bảo hành đã chịu ${covered.map(componentKindLabel).join(', ').toLowerCase()}, bỏ các dòng này.`
    })
    setErrors(next)
    if (Object.keys(next).length > 0) return
    try {
      const view = await issue.mutateAsync({ requestId: visit.requestId, body: repairQuoteBody(ready, note) })
      toast.success('Đã gửi báo giá cho khách.')
      const issued = latestIssuedQuotation(view)
      if (issued) setPresenting(issued)
      else onClose()
    } catch (e) {
      setError((isApiError(e) ? repairQuoteServerError(e) : null) ?? errorMessage(e))
      setToPurchase(isApiError(e) && e.code === 'AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE')
    }
  }

  if (presenting)
    return (
      <ModalDialog
        open
        onOpenChange={(o) => !o && onClose()}
        className="max-w-2xl"
        aria-label={`Trình bày báo giá bản ${presenting.version} cho khách`}
      >
        <QuotationPresentation
          quotation={presenting}
          onDone={onClose}
          onClose={onClose}
          onEdit={() => {
            setPresenting(null)
            setEditing(true)
          }}
        />
      </ModalDialog>
    )

  return (
    <ModalDialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      dismissible={!busy}
      className="max-w-3xl"
      aria-label={editing ? 'Sửa báo giá' : 'Lập báo giá cho khách'}
    >
      <DialogTitle>{editing ? 'Sửa báo giá' : 'Lập báo giá cho khách'}</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Yêu cầu {visit.requestNumber}. Vật tư chọn từ danh mục; nhân công, vận chuyển chọn từ danh mục hoặc tự nhập.
        {editing ? ' Gửi lại thành bản mới thay bản khách đang xem.' : ''}
      </p>
      {purchases.length > 0 && (
        <Notice tone="info" className="mt-3">
          {purchases.length} hạng mục thay thiết bị mới khách tự trả không báo giá ở đây. Mời khách mua thiết bị thay
          thế; khách đồng ý thì Smart Solar lập báo giá và hợp đồng mua thiết bị riêng.
        </Notice>
      )}
      {catalogQuery.isError && (
        <Notice tone="warn" className="mt-3">
          Không tải được danh mục sản phẩm nên chưa chọn được vật tư. Tải lại trang rồi thử lại.
        </Notice>
      )}

      <div className="mt-4 space-y-6">
        {drafts.map((d, index) => {
          const item = items[index]!
          return (
            <section key={d.itemId} className="space-y-3 border-t border-line pt-4 first:border-t-0 first:pt-0">
              <div>
                <h3 className="text-title font-semibold text-fg">{item.description}</h3>
                {item.diagnosis && <p className="text-meta text-fg-2">{item.diagnosis}</p>}
                {item.requiredParts && <p className="text-meta text-fg-2">Vật tư cần: {item.requiredParts}</p>}
                {(item.payableRemedies?.length ?? 0) > 0 && (
                  <p className="text-meta text-fg-2">
                    Bảo hành chịu {remediesText(item.coveredRemedies).toLowerCase()}. Chỉ tính tiền:{' '}
                    {remediesText(item.payableRemedies).toLowerCase()}.
                  </p>
                )}
              </div>
              {d.historical.length > 0 && (
                <div className="space-y-1 rounded-container border border-line p-3">
                  <p className="text-meta text-fg-2">
                    Dòng của bản trước không gửi lại được (vật tư phải chọn từ danh mục, thiết bị nguyên chiếc khách mua
                    riêng):
                  </p>
                  <ul className="space-y-1">
                    {d.historical.map((c, row) => (
                      <li key={`${c.name}-${row}`} className="tnum text-body text-fg-2">
                        {c.name}, {componentKindLabel(c.kind).toLowerCase()}, {c.quantity} × {formatVnd(c.unitPrice)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {d.catalog.length > 0 && (
                <ul className="space-y-3">
                  {d.catalog.map((c, row) => {
                    const id = `rq-catalog-${d.itemId}-${c.key}`
                    const known = productOf(c.productId)
                    return (
                      <li
                        key={c.key}
                        className="grid gap-3 rounded-container border border-line p-3 sm:grid-cols-[minmax(0,1fr)_6rem_auto] sm:items-end"
                      >
                        <Field label={`Sản phẩm danh mục ${row + 1}`} htmlFor={`${id}-product`}>
                          <Select
                            id={`${id}-product`}
                            value={c.productId}
                            disabled={busy}
                            onChange={(e) => setCatalog(d, c.key, { productId: e.target.value, name: null })}
                          >
                            <option value="">{catalogQuery.isPending ? 'Đang tải danh mục…' : 'Chọn sản phẩm'}</option>
                            {c.productId && !known && (
                              <option value={c.productId}>{c.name ?? 'Sản phẩm của bản trước'}</option>
                            )}
                            {groups.map((group) => (
                              <optgroup key={group.label} label={group.label}>
                                {group.products.map((p) => (
                                  <option key={p.id} value={p.id!}>
                                    {productOptionLabel(p)}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Số lượng" htmlFor={`${id}-qty`}>
                          <Input
                            id={`${id}-qty`}
                            inputMode="decimal"
                            className="tnum"
                            value={c.quantity}
                            disabled={busy}
                            onChange={(e) => setCatalog(d, c.key, { quantity: e.target.value })}
                          />
                        </Field>
                        <IconButton
                          icon="delete"
                          label={`Bỏ sản phẩm danh mục ${row + 1}`}
                          variant="danger-quiet"
                          size="sm"
                          disabled={busy}
                          onClick={() => update(d.itemId, { catalog: d.catalog.filter((x) => x.key !== c.key) })}
                        />
                      </li>
                    )
                  })}
                </ul>
              )}
              {(d.customComponents ?? []).length > 0 && (
                <ul className="space-y-3">
                  {(d.customComponents ?? []).map((c, row) => {
                    const amount = customComponentEstimate(c)
                    const id = `rq-custom-${d.itemId}-${c.key}`
                    return (
                      <li
                        key={c.key}
                        className="grid gap-3 rounded-container border border-line p-3 sm:grid-cols-[minmax(0,1fr)_10rem_6rem_9rem_auto] sm:items-end"
                      >
                        <Field label={`Tên hạng mục tự nhập ${row + 1}`} htmlFor={`${id}-name`}>
                          <Input
                            id={`${id}-name`}
                            maxLength={REPAIR_QUOTE_CUSTOM_NAME_MAX}
                            value={c.name}
                            disabled={busy}
                            onChange={(e) => setCustom(d, c.key, { name: e.target.value })}
                          />
                        </Field>
                        <Field label="Loại" htmlFor={`${id}-kind`}>
                          <Select
                            id={`${id}-kind`}
                            value={c.kind}
                            disabled={busy}
                            onChange={(e) => setCustom(d, c.key, { kind: e.target.value as CustomComponentKind })}
                          >
                            {CUSTOM_COMPONENT_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {componentKindLabel(k)}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Số lượng" htmlFor={`${id}-qty`}>
                          <Input
                            id={`${id}-qty`}
                            inputMode="decimal"
                            className="tnum"
                            value={c.quantity}
                            disabled={busy}
                            onChange={(e) => setCustom(d, c.key, { quantity: e.target.value })}
                          />
                        </Field>
                        <Field label="Đơn giá (VNĐ)" htmlFor={`${id}-price`}>
                          <Input
                            id={`${id}-price`}
                            inputMode="numeric"
                            className="tnum"
                            value={c.unitPrice}
                            disabled={busy}
                            onChange={(e) => setCustom(d, c.key, { unitPrice: e.target.value })}
                          />
                        </Field>
                        <IconButton
                          icon="delete"
                          label={`Bỏ hạng mục tự nhập ${row + 1}`}
                          variant="danger-quiet"
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            update(d.itemId, {
                              customComponents: (d.customComponents ?? []).filter((x) => x.key !== c.key),
                            })
                          }
                        />
                        <p className="tnum text-meta text-fg-2 sm:col-span-5">
                          Thành tiền: {amount !== null ? formatVnd(Math.round(amount)) : '—'}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  icon="add"
                  variant="secondary"
                  size="sm"
                  disabled={busy || catalogQuery.isError}
                  onClick={() => update(d.itemId, { catalog: [...d.catalog, emptyCatalog()] })}
                >
                  Thêm sản phẩm danh mục
                </Button>
                <Button
                  icon="add"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => update(d.itemId, { customComponents: [...(d.customComponents ?? []), emptyCustom()] })}
                >
                  Thêm nhân công, vận chuyển tự nhập
                </Button>
              </div>
              <ErrorLine message={errors[d.itemId] ?? null} />
            </section>
          )
        })}

        <Field label="Ghi chú" htmlFor="rq-note" optional error={errors.note}>
          <Textarea
            id="rq-note"
            rows={2}
            maxLength={REPAIR_QUOTE_NOTE_MAX}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <p className="tnum text-body text-fg-2">
          Ước tính theo giá danh mục và đơn giá tự nhập:{' '}
          <span className="font-semibold text-fg">{formatVnd(Math.round(estimate))}</span>. Thuế, hỗ trợ thiên tai và số
          khách trả do hệ thống tính khi gửi.
        </p>
      </div>

      <DialogFooter className="items-center">
        <ErrorLine message={error} />
        {toPurchase && (
          <Button
            icon="shopping_cart"
            variant="soft"
            disabled={busy}
            onClick={() => {
              onClose()
              window.setTimeout(() => goToBlock('visit-damaged-devices'), 0)
            }}
          >
            Tới Thiết bị hư hỏng
          </Button>
        )}
        <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="send" variant="primary" disabled={busy} onClick={() => void submit()}>
          {busy ? 'Đang gửi…' : editing ? 'Gửi bản mới và trình bày' : 'Gửi và trình bày cho khách'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
