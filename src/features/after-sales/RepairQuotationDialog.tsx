import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button, IconButton } from '@/components/common/ui/button'
import { Combobox } from '@/components/common/ui/combobox'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Select, Textarea, fieldMessageId } from '@/components/common/ui/field'
import { QuotationPresentation } from '@/features/after-sales/QuotationPresentation'
import { componentKindLabel, formatVnd } from '@/features/after-sales/serviceDisplay'
import {
  CUSTOM_COMPONENT_KINDS,
  REPAIR_QUOTE_CUSTOM_NAME_MAX,
  REPAIR_QUOTE_DESCRIPTION_MAX,
  REPAIR_QUOTE_NOTE_MAX,
  addComponent as addToLine,
  customComponentEstimate,
  coveredCharges,
  type CustomComponentDraft,
  type CustomComponentKind,
  latestIssuedQuotation,
  quotableItems,
  repairQuoteBody,
  repairQuoteErrors,
  type RepairQuoteLine,
} from '@/features/after-sales/technicianVisitRules'
import { ErrorLine } from '@/features/installation-projects/formParts'
import { isServiceProductType } from '@/features/installations/assetForm'
import { isProductActive } from '@/features/products/productDisplay'
import { formatQuantity, lineTypeLabel, readQuantity } from '@/features/quotations/quotationDisplay'
import { remediesText } from '@/features/warranty/warrantyDisplay'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import { useIssueRepairQuotationMutation } from '@/hooks/useTechnicianAfterSales'
import { detailOf, errorMessage } from '@/services/api/errors'
import type { ProductResponse } from '@/types/res/adminProductsRes'
import type { ServiceQuotationView } from '@/types/res/customerAfterSalesRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Kỹ thuật viên lập báo giá sửa chữa / bảo trì lẻ đã kiểm tra: mỗi hạng mục khách phải trả chọn sản phẩm danh mục (vật tư) và
// dịch vụ (nhân công, vận chuyển) cùng số lượng. Không có ô giá: backend lấy giá danh mục lúc gửi; số hiện ở đây chỉ để ước tính.
// Sản phẩm chưa có giá thì backend từ chối cả báo giá (SERVICE_QUOTATION_PRICE_MISSING) và tô đỏ đúng dòng. Ngoài danh mục,
// kỹ thuật viên thêm được hạng mục tự nhập (tên, loại, số lượng, đơn giá; backend 5c63168), không tạo sản phẩm danh mục. Gửi xong thì hộp
// chuyển sang trình bày báo giá backend vừa tính cho khách xem và ghi khách đồng ý / không đồng ý. Sửa báo giá là gửi bản mới
// (`initial` điền sẵn từ bản đang chờ khách): backend thay bản đang mở, trừ khi khách đang quét QR hoặc phiếu thu đang chờ duyệt

const productLabel = (p: ProductResponse) => (p.sku ? `${p.name} (${p.sku})` : (p.name ?? ''))

/** Loại tiền backend xếp cho sản phẩm danh mục: dịch vụ vận chuyển, dịch vụ khác là công, còn lại là vật tư */
const productKind = (type: string | null | undefined) =>
  type?.trim().toUpperCase() === 'TRANSPORT' ? 'TRANSPORT' : isServiceProductType(type) ? 'LABOR' : 'PARTS'

// Khoá vẽ của dòng tự nhập (không gửi đi)
let customKey = 0
const nextCustomKey = () => `custom-${++customKey}`
const emptyCustom = (): CustomComponentDraft => ({
  key: nextCustomKey(),
  name: '',
  kind: 'PARTS',
  quantity: '1',
  unitPrice: '',
})

type Draft = RepairQuoteLine & { pickText: string; pickQty: string }

export function RepairQuotationDialog({
  visit,
  initial = null,
  onClose,
}: {
  visit: TechnicianVisitView
  /** Bản báo giá đang chờ khách để sửa: điền sẵn sản phẩm, số lượng, mô tả, ghi chú */
  initial?: ServiceQuotationView | null
  onClose: () => void
}) {
  const issue = useIssueRepairQuotationMutation()
  const catalog = useCatalogPickerQuery()
  const items = quotableItems(visit.items)
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    items.map((i) => {
      const line = initial?.lines.find((l) => l.itemId === i.itemId)
      const snapshots = line?.components ?? []
      return {
        itemId: i.itemId,
        description: line?.description ?? '',
        components: snapshots.flatMap((c) =>
          c.source !== 'CUSTOM' && c.productId ? [{ productId: c.productId, quantity: c.quantity }] : [],
        ),
        customComponents: snapshots
          .filter((c) => c.source === 'CUSTOM')
          .map((c) => ({
            key: nextCustomKey(),
            name: c.name,
            kind: CUSTOM_COMPONENT_KINDS.find((k) => k === c.kind) ?? 'PARTS',
            quantity: String(c.quantity),
            unitPrice: String(c.unitPrice),
          })),
        pickText: '',
        pickQty: '1',
      }
    }),
  )
  const [note, setNote] = useState(initial?.note ?? '')
  // Đã có bản gửi khách (sửa từ bản đang chờ, hoặc quay lại từ màn trình bày): gửi lần nữa là bản mới thay bản cũ
  const [editing, setEditing] = useState(initial !== null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [missing, setMissing] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)
  // Báo giá vừa gửi, đang trình bày cho khách
  const [presenting, setPresenting] = useState<ServiceQuotationView | null>(null)
  const busy = issue.isPending

  const products = useMemo(() => {
    const map = new Map<string, ProductResponse>()
    for (const p of catalog.data?.items ?? [])
      if (p.id && p.name && isProductActive(p.status) && (p.currency ?? 'VND').toUpperCase() === 'VND')
        map.set(productLabel(p), p)
    return map
  }, [catalog.data])
  const byId = useMemo(() => new Map([...products.values()].map((p) => [p.id!, p])), [products])

  const update = (itemId: string, patch: Partial<Draft>) =>
    setDrafts((ds) => ds.map((d) => (d.itemId === itemId ? { ...d, ...patch } : d)))

  /** Đưa sản phẩm đang chọn ở ô tìm vào dòng; cùng sản phẩm thì cộng số lượng (backend không nhận hai dòng một sản phẩm) */
  function withPick(d: Draft): Draft | null {
    const product = products.get(d.pickText.trim())
    const qty = readQuantity(d.pickQty)
    if (!product?.id || !(qty > 0)) return null
    const components = addToLine(d.components, product.id, qty)
    return { ...d, components, pickText: '', pickQty: '1' }
  }

  function addComponent(d: Draft) {
    if (!products.get(d.pickText.trim())?.id)
      return setErrors((e) => ({ ...e, [d.itemId]: 'Chọn sản phẩm trong danh sách.' }))
    const next = withPick(d)
    if (!next) return setErrors((e) => ({ ...e, [d.itemId]: 'Ghi số lượng lớn hơn 0.' }))
    update(d.itemId, next)
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => key !== d.itemId)))
  }

  const setCustom = (d: Draft, key: string, patch: Partial<CustomComponentDraft>) =>
    update(d.itemId, {
      customComponents: (d.customComponents ?? []).map((c) => (c.key === key ? { ...c, ...patch } : c)),
    })

  // Chỉ để xem: giá danh mục hiện tại và số lượng × đơn giá của dòng tự nhập; backend tính lại khi gửi
  const estimate = drafts.reduce(
    (sum, d) =>
      sum +
      d.components.reduce((s, c) => s + c.quantity * (byId.get(c.productId)?.unitPrice ?? 0), 0) +
      (d.customComponents ?? []).reduce((s, c) => s + (customComponentEstimate(c) ?? 0), 0),
    0,
  )

  async function submit() {
    setError(null)
    // Đã chọn sản phẩm mà chưa bấm "Thêm" thì vẫn tính vào báo giá
    const ready = drafts.map((d) => (d.pickText.trim() ? (withPick(d) ?? d) : d))
    setDrafts(ready)
    const next = repairQuoteErrors(ready, note)
    for (const d of ready)
      if (d.pickText.trim() && !next[d.itemId]) next[d.itemId] = 'Chọn sản phẩm trong danh sách hoặc xoá chữ đã gõ.'
    // Hạng mục bảo hành một phần: không tính phần bảo hành đã chịu
    ready.forEach((d, index) => {
      const covered = coveredCharges(items[index]!, [
        ...d.components.map((c) => productKind(byId.get(c.productId)?.productType)),
        ...(d.customComponents ?? []).map((c) => c.kind),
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
      const rows = detailOf(e, 'items')
      if (Array.isArray(rows))
        setMissing(new Set(rows.map((r) => (r as { productId?: string }).productId).filter((x): x is string => !!x)))
      setError(errorMessage(e))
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
        Yêu cầu {visit.requestNumber}. Chọn vật tư và dịch vụ cho từng hạng mục khách phải trả; giá lấy theo danh mục
        lúc gửi.{editing ? ' Gửi lại thành bản mới thay bản khách đang xem.' : ''}
      </p>

      <div className="mt-4 space-y-6">
        {drafts.map((d, index) => {
          const item = items[index]!
          return (
            <section key={d.itemId} className="space-y-3 border-t border-line pt-4 first:border-t-0 first:pt-0">
              <div>
                <h3 className="text-body font-medium text-fg">{item.description}</h3>
                {item.diagnosis && <p className="text-meta text-fg-2">{item.diagnosis}</p>}
                {item.requiredParts && <p className="text-meta text-fg-2">Vật tư cần: {item.requiredParts}</p>}
                {(item.payableRemedies?.length ?? 0) > 0 && (
                  <p className="text-meta text-fg-2">
                    Bảo hành chịu {remediesText(item.coveredRemedies).toLowerCase()}. Chỉ tính tiền:{' '}
                    {remediesText(item.payableRemedies).toLowerCase()}.
                  </p>
                )}
              </div>
              {d.components.length > 0 && (
                <ul className="divide-y divide-line border-y border-line">
                  {d.components.map((c) => {
                    const p = byId.get(c.productId)
                    return (
                      <li key={c.productId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                        <span className={missing.has(c.productId) ? 'text-danger' : 'text-fg'}>
                          {p?.name ?? 'Sản phẩm'}
                          {p && (
                            <span className="text-meta text-fg-2">
                              {' '}
                              ({lineTypeLabel({ description: p.productType ?? null })})
                            </span>
                          )}
                        </span>
                        <span className="tnum text-meta text-fg-2">
                          {formatQuantity(c.quantity)} {p?.unit}
                          {p?.unitPrice ? ` × ${formatVnd(p.unitPrice)}` : ', chưa có giá'}
                        </span>
                        <IconButton
                          icon="delete"
                          label={`Bỏ ${p?.name ?? 'sản phẩm'}`}
                          variant="danger-quiet"
                          size="sm"
                          className="ml-auto"
                          disabled={busy}
                          onClick={() =>
                            update(d.itemId, { components: d.components.filter((x) => x.productId !== c.productId) })
                          }
                        />
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_auto] sm:items-end">
                <Field label="Sản phẩm, dịch vụ" htmlFor={`rq-product-${d.itemId}`} error={errors[d.itemId]}>
                  <Combobox
                    id={`rq-product-${d.itemId}`}
                    value={d.pickText}
                    onChange={(pickText) => update(d.itemId, { pickText })}
                    options={[...products.keys()]}
                    listLabel="Sản phẩm"
                    placeholder={catalog.isPending ? 'Đang tải danh mục…' : 'Gõ tên hoặc mã'}
                    emptyText="Không có sản phẩm đang bán nào khớp."
                    invalid={Boolean(errors[d.itemId])}
                    describedBy={fieldMessageId(`rq-product-${d.itemId}`)}
                    disabled={busy || catalog.isPending}
                  />
                </Field>
                <Field label="Số lượng" htmlFor={`rq-qty-${d.itemId}`}>
                  <Input
                    id={`rq-qty-${d.itemId}`}
                    inputMode="decimal"
                    className="tnum"
                    value={d.pickQty}
                    disabled={busy}
                    onChange={(e) => update(d.itemId, { pickQty: e.target.value })}
                  />
                </Field>
                <Button icon="add" variant="soft" disabled={busy} onClick={() => addComponent(d)}>
                  Thêm
                </Button>
              </div>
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
              <Button
                icon="add"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => update(d.itemId, { customComponents: [...(d.customComponents ?? []), emptyCustom()] })}
              >
                Thêm hạng mục tự nhập
              </Button>
              <Field label="Mô tả cho khách" htmlFor={`rq-desc-${d.itemId}`} optional>
                <Input
                  id={`rq-desc-${d.itemId}`}
                  maxLength={REPAIR_QUOTE_DESCRIPTION_MAX}
                  value={d.description}
                  disabled={busy}
                  placeholder={item.description}
                  onChange={(e) => update(d.itemId, { description: e.target.value })}
                />
              </Field>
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
          Ước tính theo giá danh mục hiện tại và đơn giá tự nhập:{' '}
          <span className="font-semibold text-fg">{formatVnd(Math.round(estimate))}</span>. Thuế, hỗ trợ thiên tai và số
          khách trả do hệ thống tính khi gửi.
        </p>
      </div>

      <DialogFooter className="items-center">
        <ErrorLine message={error} />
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
