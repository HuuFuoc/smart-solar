import { useState } from 'react'
import { toast } from 'sonner'
import { Button, IconButton } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { QuotationPresentation } from '@/features/after-sales/QuotationPresentation'
import { componentKindLabel, formatVnd } from '@/features/after-sales/serviceDisplay'
import {
  CUSTOM_COMPONENT_KINDS,
  REPAIR_QUOTE_CUSTOM_NAME_MAX,
  REPAIR_QUOTE_NOTE_MAX,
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
import { remediesText } from '@/features/warranty/warrantyDisplay'
import { useIssueRepairQuotationMutation } from '@/hooks/useTechnicianAfterSales'
import { errorMessage } from '@/services/api/errors'
import type { ServiceQuotationView } from '@/types/res/customerAfterSalesRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Kỹ thuật viên lập báo giá sửa chữa / bảo trì lẻ đã kiểm tra: mỗi hạng mục khách phải trả chỉ gồm hạng mục tự nhập (tên, loại,
// số lượng, đơn giá; backend 5c63168), không chọn sản phẩm danh mục và không có ô mô tả cho khách. Sửa bản cũ có dòng danh mục thì
// dòng đó chuyển thành hạng mục tự nhập với tên, loại, số lượng, đơn giá của bản chụp. Gửi xong thì hộp
// chuyển sang trình bày báo giá backend vừa tính cho khách xem và ghi khách đồng ý / không đồng ý. Sửa báo giá là gửi bản mới
// (`initial` điền sẵn từ bản đang chờ khách): backend thay bản đang mở, trừ khi khách đang quét QR hoặc phiếu thu đang chờ duyệt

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

type Draft = RepairQuoteLine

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
  const items = quotableItems(visit.items)
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    items.map((i) => {
      const line = initial?.lines.find((l) => l.itemId === i.itemId)
      const snapshots = line?.components ?? []
      const custom = snapshots.map((c) => ({
        key: nextCustomKey(),
        name: c.name,
        kind: CUSTOM_COMPONENT_KINDS.find((k) => k === c.kind) ?? 'PARTS',
        quantity: String(c.quantity),
        unitPrice: String(c.unitPrice),
      }))
      return {
        itemId: i.itemId,
        description: '',
        components: [],
        customComponents: custom.length > 0 ? custom : [emptyCustom()],
      }
    }),
  )
  const [note, setNote] = useState(initial?.note ?? '')
  // Đã có bản gửi khách (sửa từ bản đang chờ, hoặc quay lại từ màn trình bày): gửi lần nữa là bản mới thay bản cũ
  const [editing, setEditing] = useState(initial !== null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  // Báo giá vừa gửi, đang trình bày cho khách
  const [presenting, setPresenting] = useState<ServiceQuotationView | null>(null)
  const busy = issue.isPending

  const update = (itemId: string, patch: Partial<Draft>) =>
    setDrafts((ds) => ds.map((d) => (d.itemId === itemId ? { ...d, ...patch } : d)))

  const setCustom = (d: Draft, key: string, patch: Partial<CustomComponentDraft>) =>
    update(d.itemId, {
      customComponents: (d.customComponents ?? []).map((c) => (c.key === key ? { ...c, ...patch } : c)),
    })

  // Chỉ để xem: số lượng × đơn giá của dòng tự nhập; backend tính lại khi gửi
  const estimate = drafts.reduce(
    (sum, d) => sum + (d.customComponents ?? []).reduce((s, c) => s + (customComponentEstimate(c) ?? 0), 0),
    0,
  )

  async function submit() {
    setError(null)
    const ready = drafts
    const next = repairQuoteErrors(ready, note)
    // Hạng mục bảo hành một phần: không tính phần bảo hành đã chịu
    ready.forEach((d, index) => {
      const covered = coveredCharges(
        items[index]!,
        (d.customComponents ?? []).map((c) => c.kind),
      )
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
        Yêu cầu {visit.requestNumber}. Nhập vật tư, nhân công, vận chuyển cho từng hạng mục khách phải trả.
        {editing ? ' Gửi lại thành bản mới thay bản khách đang xem.' : ''}
      </p>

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
          Ước tính theo đơn giá tự nhập:{' '}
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
