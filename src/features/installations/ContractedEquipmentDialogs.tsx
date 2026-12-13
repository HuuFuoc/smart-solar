import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Select, Textarea, WithUnit } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { quantityExceededText } from '@/features/installations/serialRules'
import {
  assetCorrectionBody,
  formatQuantity,
  isMaterialProductType,
  lotQuantityError,
  MATERIAL_TEXT_MAX,
  parseQuantity,
  quantityInputValue,
} from '@/features/installations/materialRules'
import { useProductsQuery } from '@/hooks/useProducts'
import {
  useCorrectAssetMutation,
  useMaterialMutation,
  useRemoveAssetMutation,
} from '@/hooks/useTechnicianInstallations'
import { detailOf, errorMessage, isApiError } from '@/services/api/errors'
import { PRODUCT_PAGE_SIZE_MAX } from '@/services/productService'
import type { AssetView } from '@/types/res/customerInstallationsRes'

// Hộp thoại của khối "Hợp đồng và thực tế": ghi / sửa / bỏ số vật tư đã dùng, thêm vật tư ngoài hợp đồng, sửa / xoá một
// dòng thiết bị ghi nhầm. Lệnh sửa và xoá bắt buộc lý do (backend ghi vào nhật ký dự án)

const LOT_MAX = 10_000

export type MaterialTarget = {
  productId: string
  name: string
  unit: string
  contractedQuantity: number | null
  materialUsageId: string | null
  actualQuantity: number | null
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <div role="alert" className="mt-4">
      <Notice tone="danger">{text}</Notice>
    </div>
  )
}

/** Ghi lần đầu (chưa có materialUsageId) hoặc sửa số đã ghi */
export function MaterialDialog({
  projectId,
  revision,
  target,
  onClose,
}: {
  projectId: string
  revision: number
  target: MaterialTarget
  onClose: () => void
}) {
  const save = useMaterialMutation()
  const [usageId, setUsageId] = useState(target.materialUsageId)
  const [quantity, setQuantity] = useState(() =>
    target.actualQuantity === null ? '' : quantityInputValue(target.actualQuantity),
  )
  const [text, setText] = useState('')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const correcting = usageId !== null
  const parsed = parseQuantity(quantity)
  const textError = correcting && checked && !text.trim() ? 'Ghi lý do sửa.' : undefined

  async function submit() {
    if (save.isPending) return
    setChecked(true)
    setError(null)
    if (parsed.value === null || (correcting && !text.trim())) return
    try {
      if (usageId)
        await save.mutateAsync({
          kind: 'correct',
          id: projectId,
          materialUsageId: usageId,
          body: { revision, quantity: parsed.value, reason: text.trim() },
        })
      else
        await save.mutateAsync({
          kind: 'record',
          id: projectId,
          body: { revision, productId: target.productId, quantity: parsed.value, note: text.trim() || null },
        })
      toast.success(`Đã ghi ${target.name}: ${formatQuantity(parsed.value)} ${target.unit}.`)
      onClose()
    } catch (e) {
      if (isApiError(e) && e.code === 'INSTALLATION_MATERIAL_UNCHANGED') {
        toast.info('Số lượng không đổi.')
        return onClose()
      }
      // Đã có người ghi trước: chuyển sang sửa bản ghi đó
      const existing = detailOf(e, 'materialUsageId')
      if (isApiError(e) && e.code === 'INSTALLATION_MATERIAL_ALREADY_RECORDED' && typeof existing === 'string')
        setUsageId(existing)
      setError(errorMessage(e))
    }
  }

  return (
    <ModalDialog open onOpenChange={(open) => !open && onClose()} dismissible={!save.isPending}>
      <DialogTitle>{correcting ? `Sửa số ${target.name} đã dùng` : `Ghi số ${target.name} đã dùng`}</DialogTitle>
      <div className="mt-4 space-y-4">
        <Field
          label="Số lượng thực tế"
          htmlFor="material-quantity"
          required
          hint={
            target.contractedQuantity === null
              ? 'Không dùng thì nhập 0.'
              : `Hợp đồng: ${formatQuantity(target.contractedQuantity)} ${target.unit}. Không dùng thì nhập 0.`
          }
          error={checked ? (parsed.error ?? undefined) : undefined}
        >
          <WithUnit unit={target.unit}>
            <Input
              id="material-quantity"
              inputMode="decimal"
              autoComplete="off"
              className="max-w-40"
              value={quantity}
              aria-required
              aria-invalid={checked && parsed.error ? true : undefined}
              disabled={save.isPending}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </WithUnit>
        </Field>
        <Field
          label={correcting ? 'Lý do sửa' : 'Ghi chú'}
          htmlFor="material-text"
          required={correcting}
          optional={!correcting}
          error={textError}
        >
          <Textarea
            id="material-text"
            rows={2}
            maxLength={MATERIAL_TEXT_MAX}
            value={text}
            aria-required={correcting || undefined}
            aria-invalid={textError ? true : undefined}
            disabled={save.isPending}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </div>
      <ErrorLine text={error} />
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={save.isPending} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="save" variant="primary" disabled={save.isPending} onClick={() => void submit()}>
          {save.isPending ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

/** Vật tư ngoài hợp đồng: chọn từ danh mục các loại vật tư đang bán, trừ vật tư đã có trong bảng */
export function ExtraMaterialDialog({
  projectId,
  revision,
  taken,
  onClose,
}: {
  projectId: string
  revision: number
  taken: ReadonlySet<string>
  onClose: () => void
}) {
  const save = useMaterialMutation()
  const catalog = useProductsQuery({ PageSize: PRODUCT_PAGE_SIZE_MAX, SortBy: 'name', SortDirection: 'asc' })
  const options = useMemo(
    () =>
      (catalog.data?.items ?? []).filter(
        (p) =>
          p.id &&
          !taken.has(p.id) &&
          (!p.status || p.status.trim().toUpperCase() === 'ACTIVE') &&
          isMaterialProductType(p.productType),
      ),
    [catalog.data, taken],
  )
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const product = options.find((p) => p.id === productId)
  const parsed = parseQuantity(quantity)

  async function submit() {
    if (save.isPending) return
    setChecked(true)
    setError(null)
    if (!product || parsed.value === null) return
    try {
      await save.mutateAsync({
        kind: 'record',
        id: projectId,
        body: { revision, productId: product.id, quantity: parsed.value, note: note.trim() || null },
      })
      toast.success(`Đã ghi ${product.name ?? 'vật tư'}: ${formatQuantity(parsed.value)} ${product.unit ?? ''}.`)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <ModalDialog open onOpenChange={(open) => !open && onClose()} dismissible={!save.isPending}>
      <DialogTitle>Thêm vật tư ngoài hợp đồng</DialogTitle>
      <div className="mt-4 space-y-4">
        {catalog.isError && <Notice tone="warn">Không tải được danh mục sản phẩm. Đóng rồi mở lại để thử lại.</Notice>}
        {!catalog.isPending && !catalog.isError && options.length === 0 && (
          <Notice tone="warn">Danh mục chưa có vật tư nào khác đang bán. Liên hệ quản trị để bổ sung.</Notice>
        )}
        <Field
          label="Vật tư"
          htmlFor="extra-material"
          required
          error={checked && !product ? 'Chọn vật tư trong danh mục.' : undefined}
        >
          <Select
            id="extra-material"
            value={productId}
            disabled={save.isPending || catalog.isPending}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">{catalog.isPending ? 'Đang tải danh mục…' : 'Chọn vật tư'}</option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {[p.name, p.sku].filter(Boolean).join(', ')}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Số lượng thực tế"
          htmlFor="extra-quantity"
          required
          error={checked ? (parsed.error ?? undefined) : undefined}
        >
          <WithUnit unit={product?.unit ?? ''}>
            <Input
              id="extra-quantity"
              inputMode="decimal"
              autoComplete="off"
              className="max-w-40"
              value={quantity}
              aria-required
              disabled={save.isPending}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </WithUnit>
        </Field>
        <Field label="Ghi chú" htmlFor="extra-note" optional>
          <Textarea
            id="extra-note"
            rows={2}
            maxLength={MATERIAL_TEXT_MAX}
            value={note}
            disabled={save.isPending}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
      <ErrorLine text={error} />
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={save.isPending} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="save" variant="primary" disabled={save.isPending} onClick={() => void submit()}>
          {save.isPending ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

/** Bỏ số vật tư đã ghi (về "chưa ghi") hoặc xoá một dòng thiết bị ghi nhầm; cả hai cần lý do */
export function RemoveDialog({
  projectId,
  revision,
  subject,
  target,
  onClose,
}: {
  projectId: string
  revision: number
  subject: string
  target: { kind: 'material'; materialUsageId: string; extra: boolean } | { kind: 'asset'; assetId: string }
  onClose: () => void
}) {
  const material = useMaterialMutation()
  const asset = useRemoveAssetMutation()
  const pending = material.isPending || asset.isPending
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isMaterial = target.kind === 'material'

  async function submit() {
    if (pending) return
    setChecked(true)
    setError(null)
    if (!reason.trim()) return
    try {
      if (target.kind === 'material')
        await material.mutateAsync({
          kind: 'remove',
          id: projectId,
          materialUsageId: target.materialUsageId,
          revision,
          reason: reason.trim(),
        })
      else await asset.mutateAsync({ id: projectId, assetId: target.assetId, revision, reason: reason.trim() })
      toast.success(isMaterial ? `Đã bỏ số ghi của ${subject}.` : `Đã xoá ${subject}.`)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <ModalDialog open onOpenChange={(open) => !open && onClose()} dismissible={!pending}>
      <DialogTitle>{isMaterial ? `Bỏ số đã ghi của ${subject}?` : `Xoá ${subject}?`}</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        {target.kind === 'asset'
          ? 'Dòng này bị xoá khỏi thiết bị đã lắp.'
          : target.extra
            ? 'Vật tư ngoài hợp đồng này bị xoá khỏi bảng.'
            : 'Vật tư sẽ về lại "Chưa ghi".'}
      </p>
      <Field
        label="Lý do"
        htmlFor="remove-reason"
        required
        error={checked && !reason.trim() ? 'Ghi lý do.' : undefined}
        className="mt-4"
      >
        <Textarea
          id="remove-reason"
          rows={2}
          maxLength={MATERIAL_TEXT_MAX}
          value={reason}
          aria-required
          disabled={pending}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <ErrorLine text={error} />
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={pending} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="delete" variant="danger-solid" disabled={pending} onClick={() => void submit()}>
          {pending ? 'Đang xoá…' : isMaterial ? 'Bỏ số đã ghi' : 'Xoá dòng'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

/** Sửa một dòng thiết bị ghi nhầm: số lượng của lô (dòng có serial luôn 1) và vị trí; sản phẩm sai thì xoá rồi ghi lại */
export function AssetCorrectionDialog({
  projectId,
  revision,
  asset,
  onClose,
}: {
  projectId: string
  revision: number
  asset: AssetView
  onClose: () => void
}) {
  const correct = useCorrectAssetMutation()
  const [quantity, setQuantity] = useState(String(asset.quantity))
  const [position, setPosition] = useState(asset.positionCode ?? '')
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const quantityError = asset.serialNumber ? null : lotQuantityError(quantity, LOT_MAX)
  const label = assetTypeLabel(asset.assetType).toLowerCase()

  async function submit() {
    if (correct.isPending) return
    setChecked(true)
    setError(null)
    if (quantityError || !reason.trim()) return
    try {
      await correct.mutateAsync({
        id: projectId,
        assetId: asset.assetId,
        body: assetCorrectionBody(
          asset,
          { quantity: Number(quantity.trim()), positionCode: position },
          revision,
          reason,
        ),
      })
      toast.success(`Đã sửa ${label} ${asset.model}.`)
      onClose()
    } catch (e) {
      if (isApiError(e) && e.code === 'INSTALLATION_ASSET_UNCHANGED') {
        toast.info('Thông tin không đổi.')
        return onClose()
      }
      setError(
        isApiError(e) && e.code === 'INSTALLATION_ASSET_QUANTITY_EXCEEDED'
          ? (quantityExceededText(e.details, assetTypeLabel) ?? errorMessage(e))
          : errorMessage(e),
      )
    }
  }

  return (
    <ModalDialog open onOpenChange={(open) => !open && onClose()} dismissible={!correct.isPending}>
      <DialogTitle>
        Sửa {label} {asset.model}
      </DialogTitle>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {asset.serialNumber ? (
          <Field label="Số serial">
            <p className="tnum text-body text-fg">{asset.serialNumber}</p>
          </Field>
        ) : (
          <Field
            label="Số lượng"
            htmlFor="asset-quantity"
            required
            error={checked ? (quantityError ?? undefined) : undefined}
          >
            <Input
              id="asset-quantity"
              inputMode="numeric"
              autoComplete="off"
              value={quantity}
              aria-required
              aria-invalid={checked && quantityError ? true : undefined}
              disabled={correct.isPending}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
        )}
        <Field label="Vị trí" htmlFor="asset-position" optional>
          <Input
            id="asset-position"
            maxLength={100}
            value={position}
            disabled={correct.isPending}
            onChange={(e) => setPosition(e.target.value)}
          />
        </Field>
        <Field
          label="Lý do sửa"
          htmlFor="asset-reason"
          required
          error={checked && !reason.trim() ? 'Ghi lý do sửa.' : undefined}
          className="sm:col-span-2"
        >
          <Textarea
            id="asset-reason"
            rows={2}
            maxLength={MATERIAL_TEXT_MAX}
            value={reason}
            aria-required
            disabled={correct.isPending}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </div>
      <ErrorLine text={error} />
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={correct.isPending} onClick={onClose}>
          Huỷ
        </Button>
        <Button icon="save" variant="primary" disabled={correct.isPending} onClick={() => void submit()}>
          {correct.isPending ? 'Đang lưu…' : 'Lưu'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
