import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { FormActions } from '@/components/common/ui/form-actions'
import { Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { formatVnd, quotableItems } from '@/features/after-sales/serviceDisplay'
import { payableKinds } from '@/features/after-sales/technicianVisitRules'
import { remediesText } from '@/features/warranty/warrantyDisplay'
import { formatWarrantyMonths } from '@/features/installations/installationDisplay'
import {
  catalogGroups,
  catalogProducts,
  OTHER_PRODUCT,
  productOptionLabel,
} from '@/features/after-sales/quotationCatalog'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import { useIssueQuotationMutation, useRepairWarrantyOptionsQuery } from '@/hooks/useSalesAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'

// Kinh doanh lập báo giá. Báo lỗi: mỗi hạng mục khách trả tiền đúng một dòng (backend bắt đủ, không thừa);
// bảo trì lẻ: các dòng tự ghi. Tiền là số nguyên VND, mỗi dòng phải có tiền công hoặc vận chuyển.
// Backend 9bff5a9: báo giá của kinh doanh chỉ tính nhân công và vận chuyển (gửi vật tư 0). Vật tư do kỹ thuật viên chọn từ danh mục;
// hạng mục thay thiết bị mới khách tự trả mua qua Flow 2 (backend từ chối với AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE). Nội dung
// vẫn chọn được từ danh mục để lấy tên (không điền giá), dòng không phải sản phẩm thì chọn Khác để tự ghi. Form chỉ lập bản mới
// (yêu cầu chờ báo giá), không sửa bản đang chờ khách nên không có trường hợp giữ tiền vật tư của bản cũ

/** productId: '' chưa chọn, OTHER_PRODUCT tự ghi, còn lại là mã sản phẩm danh mục. itemLabel: tên hạng mục kỹ thuật viên ghi */
type LineDraft = {
  itemId: string | null
  itemLabel: string | null
  productId: string
  description: string
  labor: string
  transport: string
  /** Loại tiền được tính khi bảo hành chịu một phần; null là tính được mọi loại */
  payable: string[] | null
  coveredText: string | null
}

const noAmounts = { labor: '', transport: '', payable: null, coveredText: null }

const toAmount = (text: string) => (text.trim() === '' ? 0 : Number(text))
const charges = (l: LineDraft, kind: string) => l.payable === null || l.payable.includes(kind)
const isAmount = (text: string) => Number.isInteger(toAmount(text)) && toAmount(text) >= 0

function firstLines(request: ServiceRequestView): LineDraft[] {
  if (request.kind === 'FAULT')
    return quotableItems(request).map((i) => ({
      itemId: i.itemId,
      itemLabel: i.description,
      productId: '',
      description: '',
      labor: '',
      transport: '',
      payable: payableKinds(i),
      coveredText: i.payableRemedies?.length ? remediesText(i.coveredRemedies) : null,
    }))
  return [
    {
      itemId: null,
      itemLabel: null,
      productId: OTHER_PRODUCT,
      description: 'Bảo trì: vệ sinh tấm pin, kiểm tra đấu nối và inverter',
      ...noAmounts,
    },
  ]
}

/** Mã hạng mục (UUID) backend nêu trong câu lỗi AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE, nếu là một dòng đang có */
function replacementItemOf(code: string | null, serverMessage: string | null, lines: LineDraft[]) {
  if (code !== 'AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE' || !serverMessage) return null
  const ids = serverMessage.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []
  return lines.find((l) => l.itemId && ids.some((id) => id.toLowerCase() === l.itemId!.toLowerCase()))?.itemId ?? null
}

export function QuotationForm({ request }: { request: ServiceRequestView }) {
  const fault = request.kind === 'FAULT'
  const issue = useIssueQuotationMutation()
  const options = useRepairWarrantyOptionsQuery({ enabled: fault })
  const catalog = useCatalogPickerQuery()
  const products = useMemo(() => catalogProducts(catalog.data?.items ?? []), [catalog.data])
  const groups = useMemo(() => catalogGroups(products), [products])
  const [lines, setLines] = useState<LineDraft[]>(() => firstLines(request))
  const [months, setMonths] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  // Hạng mục backend báo là thay thiết bị mới khách tự trả (409 AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE nêu mã hạng mục): kinh
  // doanh không đọc được cách sửa nên chỉ biết sau khi gửi; dòng này được bỏ khỏi báo giá
  const [purchaseItems, setPurchaseItems] = useState<string[]>([])
  const total = lines.reduce(
    (sum, l) => sum + [l.labor, l.transport].reduce((s, t) => s + (isAmount(t) ? toAmount(t) : 0), 0),
    0,
  )
  const defaultOption = options.data?.find((o) => o.isDefault)

  const setLine = (index: number, change: Partial<LineDraft>) =>
    setLines((all) => all.map((line, i) => (i === index ? { ...line, ...change } : line)))

  /** Chọn sản phẩm: chỉ điền tên (giá vật tư không vào báo giá của kinh doanh); chuyển sang tự ghi thì xoá tên sản phẩm cũ */
  function pick(index: number, productId: string) {
    const line = lines[index]!
    const product = products.find((p) => p.id === productId)
    if (product) return setLine(index, { productId, description: product.name ?? '' })
    const fromProduct = line.productId !== '' && line.productId !== OTHER_PRODUCT
    setLine(index, { productId, description: fromProduct ? '' : line.description })
  }

  async function submit() {
    if (lines.length === 0) return setError('Thêm ít nhất một dòng.')
    if (lines.some((l) => !l.productId)) return setError('Chọn sản phẩm cho mỗi dòng, hoặc chọn Khác để tự ghi.')
    if (lines.some((l) => !l.description.trim())) return setError('Ghi nội dung của mỗi dòng.')
    if (lines.some((l) => ![l.labor, l.transport].every(isAmount))) return setError('Tiền là số nguyên VND, không âm.')
    if (lines.some((l) => toAmount(l.labor) + toAmount(l.transport) <= 0))
      return setError(
        'Mỗi dòng phải có tiền công hoặc vận chuyển. Hạng mục chỉ có tiền vật tư hoặc thiết bị thì để kỹ thuật viên báo giá từ danh mục.',
      )
    setError(null)
    try {
      await issue.mutateAsync({
        requestId: request.requestId,
        body: {
          lines: lines.map((l) => ({
            itemId: l.itemId,
            description: l.description.trim(),
            partsAmount: 0,
            laborAmount: toAmount(l.labor),
            transportAmount: toAmount(l.transport),
          })),
          repairWarrantyMonths: fault && months ? Number(months) : null,
          note: note.trim() || null,
        },
      })
      toast.success('Đã gửi báo giá cho khách.')
    } catch (e) {
      const itemId = isApiError(e) ? replacementItemOf(e.code, e.serverMessage, lines) : null
      if (itemId) setPurchaseItems((ids) => (ids.includes(itemId) ? ids : [...ids, itemId]))
      setError(errorMessage(e))
    }
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line">
        {lines.map((line, index) => (
          <li
            key={line.itemId ?? index}
            className="grid gap-3 py-4 first:pt-0 sm:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))_auto]"
          >
            <Field
              label="Nội dung"
              htmlFor={`line-product-${index}`}
              hint={
                line.itemLabel
                  ? `Hạng mục: ${line.itemLabel}${line.coveredText ? `. Bảo hành chịu: ${line.coveredText}` : ''}`
                  : undefined
              }
            >
              <Select id={`line-product-${index}`} value={line.productId} onChange={(e) => pick(index, e.target.value)}>
                <option value="">{catalog.isPending ? 'Đang tải danh mục…' : 'Chọn sản phẩm'}</option>
                {groups.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.products.map((p) => (
                      <option key={p.id} value={p.id!}>
                        {productOptionLabel(p)}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value={OTHER_PRODUCT}>Khác, tự ghi nội dung</option>
              </Select>
              {line.productId === OTHER_PRODUCT && (
                <Input
                  aria-label="Nội dung tự ghi"
                  maxLength={300}
                  value={line.description}
                  onChange={(e) => setLine(index, { description: e.target.value })}
                />
              )}
            </Field>
            <Field label="Công (VND)" htmlFor={`line-labor-${index}`}>
              <Input
                id={`line-labor-${index}`}
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                value={line.labor}
                disabled={!charges(line, 'LABOR')}
                onChange={(e) => setLine(index, { labor: e.target.value })}
              />
            </Field>
            <Field label="Vận chuyển (VND)" htmlFor={`line-transport-${index}`}>
              <Input
                id={`line-transport-${index}`}
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                value={line.transport}
                disabled={!charges(line, 'TRANSPORT')}
                onChange={(e) => setLine(index, { transport: e.target.value })}
              />
            </Field>
            {/* Báo lỗi: số dòng đúng bằng số hạng mục nên không thêm, bỏ dòng; trừ hạng mục backend báo phải mua thiết bị thay thế */}
            {line.itemId && purchaseItems.includes(line.itemId) && (
              <p className="text-meta text-warn sm:col-span-4">
                Hạng mục này là thay thiết bị mới khách tự trả, không báo giá ở đây. Bỏ dòng rồi gửi lại.
              </p>
            )}
            {((!fault && lines.length > 1) || (line.itemId && purchaseItems.includes(line.itemId))) && (
              <Button
                size="sm"
                variant="danger"
                icon="delete"
                className="self-end"
                onClick={() => setLines((all) => all.filter((_, i) => i !== index))}
              >
                Bỏ
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!fault && (
        <Button
          variant="soft"
          size="sm"
          icon="add"
          onClick={() =>
            setLines((all) => [...all, { itemId: null, itemLabel: null, productId: '', description: '', ...noAmounts }])
          }
        >
          Thêm dòng
        </Button>
      )}
      <p className="text-meta text-fg-2">
        Báo giá này chỉ tính tiền công và vận chuyển. Vật tư do kỹ thuật viên chọn từ danh mục; thiết bị mới khách tự
        trả thì kỹ thuật viên mời khách mua thiết bị thay thế.
      </p>
      {catalog.isError && <Notice tone="warn">Không tải được danh mục sản phẩm. Chọn Khác để tự ghi nội dung.</Notice>}
      <p className="tnum text-body text-fg">
        Tổng cộng: <span className="font-semibold">{formatVnd(total)}</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {fault && (options.data?.length ?? 0) > 0 && (
          <Field
            label="Bảo hành phần sửa"
            htmlFor="quotation-warranty"
            hint="Yêu cầu có mã lỗi: để Mặc định, thời hạn lấy theo chính sách bảo hành sửa chữa đang áp dụng."
          >
            <Select id="quotation-warranty" value={months} onChange={(e) => setMonths(e.target.value)}>
              <option value="">
                Mặc định{defaultOption ? ` (${formatWarrantyMonths(defaultOption.months)})` : ''}
              </option>
              {options.data?.map((o) => (
                <option key={o.optionId} value={o.months}>
                  {formatWarrantyMonths(o.months)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Ghi chú cho khách" htmlFor="quotation-note" className={fault ? undefined : 'sm:col-span-2'}>
          <Textarea
            id="quotation-note"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
      {error && (
        <div role="alert">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <FormActions>
        <Button icon="send" variant="primary" disabled={issue.isPending} onClick={() => void submit()}>
          {issue.isPending ? 'Đang gửi…' : 'Gửi báo giá'}
        </Button>
      </FormActions>
    </div>
  )
}
