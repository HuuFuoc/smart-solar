import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Button } from '@/components/common/ui/button'
import { Field, fieldMessageId, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { ASSET_TYPES } from '@/common/installation'
import {
  changeAssetType,
  filterProductsForAssetType,
  formatProductOptionLabel,
  newAssetRow,
  selectAssetProduct,
  type AssetRow,
} from '@/features/installations/assetForm'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { keyForAttempt } from '@/features/installations/materialRules'
import {
  SERIAL_LIMITS,
  alreadyRegistered,
  assetFieldErrorsFrom,
  batchErrorField,
  checkSerialInput,
  duplicateSerialFrom,
  emptyRange,
  outcomeUnknown,
  quantityExceededText,
  quantityLimitText,
  remainingFor,
  serialBatchBody,
  singleSerialAsset,
  type RangeField,
  type SerialRangeInput,
  type TypeCoverage,
} from '@/features/installations/serialRules'
import { useRegisterAssetsMutation, useRegisterSerialBatchMutation } from '@/hooks/useTechnicianInstallations'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { AssetRequest, SerialBatchRequest } from '@/types/req/technicianInstallationsReq'
import type { ProductResponse } from '@/types/res/adminProductsRes'
import type { AssetView, EquipmentDifference } from '@/types/res/customerInstallationsRes'

export type SerialEntryMode = 'single' | 'list' | 'range'

type FieldKey = 'assetType' | 'productId' | 'manufacturer' | 'model' | 'serials' | 'position' | RangeField
type Errors = Partial<Record<FieldKey, string>>

const ID = (field: FieldKey) => `serial-entry-${field}`

const SERVER_FIELD_TEXT: Record<RangeField | 'serials', string> = {
  serials: 'Danh sách serial chưa hợp lệ (trống, lặp, quá dài hoặc quá 500).',
  prefix: 'Tiền tố chưa hợp lệ.',
  suffix: 'Hậu tố chưa hợp lệ.',
  start: 'Số đầu chưa hợp lệ.',
  end: 'Số cuối chưa hợp lệ (cùng số chữ số, không nhỏ hơn số đầu).',
  range: 'Dãy quá 500 serial.',
}

// Ghi thiết bị có serial thật: một serial, danh sách (dán / quét mã, mỗi dòng một serial) hoặc dãy liên tiếp (tiền tố + số đầu,
// số cuối giữ số 0 đứng đầu + hậu tố). Mỗi serial thành một thiết bị số lượng 1; tối đa 500 một lần, tất cả hoặc không.
// Tấm pin / inverter không ghi quá số của hợp đồng (tính theo loại, kể cả sản phẩm thay thế). Mỗi lần bấm Lưu một
// Idempotency-Key; lỗi mạng mà bấm lại với cùng nội dung thì dùng lại khoá nên backend không ghi trùng
export function SerialEntry({
  projectId,
  mode,
  products,
  catalogPending,
  differences,
  onlyContracted = false,
  coverage,
  coveragePending,
  assets,
  onClose,
}: {
  projectId: string
  mode: SerialEntryMode
  products: readonly ProductResponse[]
  catalogPending: boolean
  differences: readonly EquipmentDifference[]
  /** Chỉ sản phẩm của hợp đồng đã ký (9b9a1c5) */
  onlyContracted?: boolean
  coverage: readonly TypeCoverage[]
  coveragePending: boolean
  /** Thiết bị đã ghi (để nhận ra lần lưu trước đã thành công dù mất phản hồi) */
  assets: readonly AssetView[]
  onClose: () => void
}) {
  const single = useRegisterAssetsMutation()
  const batch = useRegisterSerialBatchMutation()
  const pending = single.isPending || batch.isPending
  // Dùng lại ô chọn sản phẩm của form lô: loại, sản phẩm, hãng, model
  const [product, setProduct] = useState<AssetRow>(() => newAssetRow())
  const [singleText, setSingleText] = useState('')
  const [listText, setListText] = useState('')
  const [range, setRange] = useState<SerialRangeInput>(emptyRange)
  const [position, setPosition] = useState('')
  const [checked, setChecked] = useState(false)
  const [server, setServer] = useState<Errors>({})
  const [error, setError] = useState<string | null>(null)
  const attempt = useRef<{ key: string; body: string } | null>(null)

  const options = useMemo(
    () => filterProductsForAssetType(products, product.assetType, differences, onlyContracted),
    [products, product.assetType, differences, onlyContracted],
  )
  const diffByProduct = useMemo(() => new Map(differences.map((d) => [d.productId, d])), [differences])
  const result = checkSerialInput(mode, { single: singleText, list: listText, range })
  const label = assetTypeLabel(product.assetType)
  // Hợp đồng có thiết bị danh mục: số còn lại theo đúng sản phẩm đã chọn (backend đếm theo sản phẩm từ 9b9a1c5)
  const line = onlyContracted && product.productId ? diffByProduct.get(product.productId) : undefined
  const remaining = line
    ? Math.max(line.contractedQuantity - line.installedQuantity, 0)
    : remainingFor(product.assetType, coverage)
  const limitText = result.count > 0 ? quantityLimitText(result.count, remaining, label) : null

  const localErrors: Errors = {
    ...(product.productId ? {} : { productId: `Chọn ${label.toLowerCase()} trong danh mục.` }),
    ...(product.productId && !product.manufacturer.trim() ? { manufacturer: 'Nhập hãng.' } : {}),
    ...(product.productId && !product.model.trim() ? { model: 'Nhập model.' } : {}),
    ...(position.trim().length > SERIAL_LIMITS.position ? { position: `Tối đa ${SERIAL_LIMITS.position} ký tự.` } : {}),
    ...result.errors,
  }
  const shown: Errors = { ...(checked ? localErrors : {}), ...server }

  const edit = () => {
    setServer({})
    setError(null)
  }

  async function submit() {
    if (pending) return
    setChecked(true)
    edit()
    const firstError = (Object.keys(localErrors) as FieldKey[])[0]
    if (firstError) return document.getElementById(ID(firstError === 'range' ? 'start' : firstError))?.focus()
    if (!result.serials || !product.productId) return
    if (alreadyRegistered(result.serials, product.productId, assets)) {
      toast.success(
        `${result.count.toLocaleString('vi-VN')} serial này đã có trên hệ thống: lần lưu trước đã thành công.`,
      )
      return onClose()
    }
    if (limitText) return setError(limitText)

    const target = {
      assetType: product.assetType,
      productId: product.productId,
      manufacturer: product.manufacturer,
      model: product.model,
    }
    const request: { kind: 'single'; assets: AssetRequest[] } | { kind: 'batch'; body: SerialBatchRequest } =
      mode === 'single'
        ? { kind: 'single', assets: [singleSerialAsset(target, result.serials[0]!, position)] }
        : {
            kind: 'batch',
            body: serialBatchBody(
              target,
              mode === 'range' ? { kind: 'range', range } : { kind: 'list', serials: result.serials },
              position,
            ),
          }
    attempt.current = keyForAttempt(attempt.current, JSON.stringify(request), () => crypto.randomUUID())
    try {
      if (request.kind === 'single')
        await single.mutateAsync({ id: projectId, assets: request.assets, key: attempt.current.key })
      else await batch.mutateAsync({ id: projectId, body: request.body, key: attempt.current.key })
      toast.success(`Đã ghi ${result.count.toLocaleString('vi-VN')} ${label.toLowerCase()} có serial.`)
      onClose()
    } catch (e) {
      if (!isApiError(e)) return setError(errorMessage(e))
      if (e.code === 'INSTALLATION_IDEMPOTENCY_KEY_REUSED') attempt.current = null
      if (
        e.code === 'INSTALLATION_EQUIPMENT_NOT_CONTRACTED' ||
        e.code === 'INSTALLATION_ASSET_PRODUCT_VALIDATION_FAILED'
      ) {
        const byField: Errors = {}
        for (const field of assetFieldErrorsFrom(e.details))
          byField[field] =
            field === 'productId'
              ? 'Chọn đúng sản phẩm của hợp đồng đã ký, cùng loại thiết bị.'
              : field === 'manufacturer'
                ? 'Hãng phải đúng hãng của sản phẩm trong danh mục.'
                : 'Model phải đúng model của sản phẩm trong danh mục.'
        setServer(byField)
      }
      if (e.code === 'INSTALLATION_SERIAL_BATCH_VALIDATION_FAILED') {
        const byField: Errors = {}
        for (const key of Object.keys(e.fieldErrors)) {
          const field = batchErrorField(key)
          if (field) byField[field] = SERVER_FIELD_TEXT[field]
        }
        setServer(byField)
      }
      const duplicate = e.code === 'INSTALLATION_DUPLICATE_SERIAL' ? duplicateSerialFrom(e.serverMessage) : null
      setError(
        e.code === 'INSTALLATION_ASSET_QUANTITY_EXCEEDED'
          ? (quantityExceededText(e.details, assetTypeLabel) ?? errorMessage(e))
          : duplicate
            ? `Serial ${duplicate} đã được ghi trên hệ thống. Không serial nào của lần này được lưu.`
            : outcomeUnknown(e.status)
              ? `${errorMessage(e)} Không rõ serial đã được lưu chưa. Danh sách thiết bị đã được tải lại: kiểm tra serial đã có chưa rồi mới bấm Lưu lại.`
              : errorMessage(e),
      )
    }
  }

  const describedBy = (field: FieldKey) =>
    shown[field] ? { 'aria-invalid': true as const, 'aria-describedby': fieldMessageId(ID(field)) } : {}

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <Field label="Loại thiết bị" htmlFor={ID('assetType')}>
          <Select
            id={ID('assetType')}
            value={product.assetType}
            disabled={pending}
            onChange={(e) => {
              edit()
              setProduct((r) => changeAssetType(r, e.target.value, products))
            }}
          >
            {Object.entries(ASSET_TYPES).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Sản phẩm" htmlFor={ID('productId')} required error={shown.productId}>
          <Select
            id={ID('productId')}
            value={product.productId ?? ''}
            disabled={catalogPending || pending}
            onChange={(e) => {
              edit()
              setProduct((r) => selectAssetProduct(r, e.target.value, products))
            }}
            {...describedBy('productId')}
          >
            <option value="">
              {catalogPending
                ? 'Đang tải danh sách sản phẩm…'
                : options.length > 0
                  ? 'Chọn sản phẩm có sẵn…'
                  : 'Danh mục chưa có sản phẩm cho loại này'}
            </option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {formatProductOptionLabel(p, diffByProduct.get(p.id))}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {product.productId &&
      (!product.manufacturer.trim() || !product.model.trim() || shown.manufacturer || shown.model) ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hãng" htmlFor={ID('manufacturer')} required error={shown.manufacturer}>
            <Input
              id={ID('manufacturer')}
              value={product.manufacturer}
              maxLength={100}
              autoComplete="off"
              disabled={pending}
              onChange={(e) => setProduct((r) => ({ ...r, manufacturer: e.target.value }))}
              {...describedBy('manufacturer')}
            />
          </Field>
          <Field label="Model" htmlFor={ID('model')} required error={shown.model}>
            <Input
              id={ID('model')}
              value={product.model}
              maxLength={100}
              autoComplete="off"
              disabled={pending}
              onChange={(e) => setProduct((r) => ({ ...r, model: e.target.value }))}
              {...describedBy('model')}
            />
          </Field>
        </div>
      ) : (
        product.productId && (
          <p className="text-meta text-fg-2">
            Hãng {product.manufacturer}, model {product.model}
          </p>
        )
      )}

      {mode === 'single' && (
        <Field label="Serial" htmlFor={ID('serials')} required error={shown.serials}>
          <Input
            id={ID('serials')}
            value={singleText}
            maxLength={SERIAL_LIMITS.serialLength + 20}
            autoComplete="off"
            spellCheck={false}
            className="tnum max-w-80 uppercase"
            disabled={pending}
            onChange={(e) => {
              edit()
              setSingleText(e.target.value)
            }}
            {...describedBy('serials')}
          />
        </Field>
      )}
      {mode === 'list' && (
        <Field
          label="Danh sách serial"
          htmlFor={ID('serials')}
          required
          hint={`Dán hoặc quét mã, mỗi dòng một serial (dấu phẩy, chấm phẩy cũng tách được). Tối đa ${SERIAL_LIMITS.perRequest} serial một lần.`}
          error={shown.serials}
        >
          <Textarea
            id={ID('serials')}
            rows={6}
            value={listText}
            spellCheck={false}
            className="tnum uppercase"
            disabled={pending}
            onChange={(e) => {
              edit()
              setListText(e.target.value)
            }}
            {...describedBy('serials')}
          />
        </Field>
      )}
      {mode === 'range' && (
        <fieldset className="space-y-2">
          <legend className="text-body font-medium text-fg">Dãy serial</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['prefix', 'Tiền tố', 'JK'],
                ['start', 'Số đầu', '000001'],
                ['end', 'Số cuối', '000012'],
                ['suffix', 'Hậu tố', ''],
              ] as const
            ).map(([field, text, example]) => (
              <Field
                key={field}
                label={text}
                htmlFor={ID(field)}
                required={field === 'start' || field === 'end'}
                error={shown[field]}
              >
                <Input
                  id={ID(field)}
                  value={range[field]}
                  placeholder={example ? `Ví dụ ${example}` : undefined}
                  inputMode={field === 'start' || field === 'end' ? 'numeric' : undefined}
                  maxLength={
                    field === 'start' || field === 'end' ? SERIAL_LIMITS.rangeDigits : SERIAL_LIMITS.affixLength
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="tnum uppercase"
                  disabled={pending}
                  onChange={(e) => {
                    edit()
                    setRange((r) => ({ ...r, [field]: e.target.value }))
                  }}
                  {...describedBy(field)}
                />
              </Field>
            ))}
          </div>
          {shown.range && (
            <p className="text-meta text-danger" role="alert">
              {shown.range}
            </p>
          )}
          <p className="text-meta text-fg-3">Chỉ dùng dãy cho thiết bị thật sự đã lắp. Giữ đủ số 0 đứng đầu.</p>
        </fieldset>
      )}

      <Field label="Vị trí lắp" htmlFor={ID('position')} optional error={shown.position}>
        <Input
          id={ID('position')}
          value={position}
          placeholder="Ví dụ Mái A"
          maxLength={SERIAL_LIMITS.position}
          autoComplete="off"
          className="max-w-80"
          disabled={pending}
          onChange={(e) => setPosition(e.target.value)}
        />
      </Field>

      <div aria-live="polite" className="space-y-1 text-body">
        {result.preview && <p className="tnum font-medium text-fg">{result.preview}</p>}
        {product.productId &&
          (coveragePending ? (
            <p className="text-meta text-fg-2">Đang tải số thiết bị của hợp đồng…</p>
          ) : remaining !== null ? (
            <p className={limitText ? 'text-meta font-medium text-danger' : 'text-meta text-fg-2'}>
              Hợp đồng còn được ghi {remaining.toLocaleString('vi-VN')} {label.toLowerCase()}.
            </p>
          ) : null)}
      </div>
      {limitText && checked && <Notice tone="warn">{limitText}</Notice>}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button icon="close" size="sm" variant="secondary" disabled={pending} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="save" type="submit" size="sm" variant="soft" disabled={pending}>
          {pending
            ? 'Đang lưu…'
            : result.count > 0 && !result.errors.range
              ? `Lưu ${result.count.toLocaleString('vi-VN')} serial`
              : 'Lưu serial'}
        </Button>
      </div>
      {error && (
        <p className="flex items-start gap-1.5 text-body font-medium text-danger" role="alert">
          <Icon name="error" className="mt-0.5 shrink-0 text-[20px]" />
          {error}
        </p>
      )}
    </form>
  )
}
