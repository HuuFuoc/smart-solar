import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Segmented } from '@/components/common/ui/segmented'
import { AssetEntryRow } from '@/features/installations/AssetEntryRow'
import {
  ASSET_LIMITS,
  assetCount,
  assetFieldId,
  contractLinesFrom,
  filterProductsForAssetType,
  hasErrors,
  newAssetRow,
  serverRowErrors,
  toAssetRequests,
  validateAssetRows,
  type AssetField,
  type AssetRow,
  type AssetRowErrors,
} from '@/features/installations/assetForm'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { keyForAttempt } from '@/features/installations/materialRules'
import { SerialEntry, type SerialEntryMode } from '@/features/installations/SerialEntry'
import { quantityExceededText, serialCoverage, type SerialMode } from '@/features/installations/serialRules'
import { useProductsQuery } from '@/hooks/useProducts'
import { useContractedEquipmentQuery, useRegisterAssetsMutation } from '@/hooks/useTechnicianInstallations'
import { errorMessage, isApiError } from '@/services/api/errors'
import { PRODUCT_PAGE_SIZE_MAX } from '@/services/productService'
import type { ProductResponse } from '@/types/res/adminProductsRes'
import type { AssetView, EquipmentComparisonView, EquipmentDifference } from '@/types/res/customerInstallationsRes'
import { cx } from '@/utils/cx'

const COLUMNS = 'xl:grid-cols-[2rem_9rem_minmax(0,1.6fr)_6.5rem_7.5rem_2.5rem]'
const HEADERS = ['', 'Loại', 'Sản phẩm có sẵn', 'Số lượng', 'Bảo hành (tháng)', '']

const productTypeText = (type: string) =>
  type === 'INVERTER' ? 'Inverter' : type === 'BATTERY' ? 'Pin lưu trữ' : type === 'METER' ? 'Đồng hồ điện' : 'Tấm pin'

const METHODS: { value: SerialMode; label: string }[] = [
  { value: 'single', label: 'Một serial' },
  { value: 'list', label: 'Danh sách' },
  { value: 'range', label: 'Dãy liên tiếp' },
  { value: 'lot', label: 'Lô tạm' },
]

// Ghi thiết bị đã lắp. Tấm pin, inverter ghi bằng serial thật (một serial, danh sách hoặc dãy liên tiếp); "Lô tạm" đếm theo số
// lượng, chỉ là chỗ giữ tạm với tấm pin / inverter (báo hoàn thành cần đủ serial) và là cách ghi bình thường của thiết bị khác.
// Ghi nhầm thì sửa / xoá ở bảng thiết bị đã lắp
export function AssetEntry({
  projectId,
  equipment,
  assets,
  onClose,
}: {
  projectId: string
  equipment?: EquipmentComparisonView | null
  assets: readonly AssetView[]
  onClose: () => void
}) {
  const [method, setMethod] = useState<SerialMode>('list')
  const catalog = useProductsQuery({ PageSize: PRODUCT_PAGE_SIZE_MAX, SortBy: 'name', SortDirection: 'asc' })
  const contracted = useContractedEquipmentQuery(projectId)
  const products = useMemo(() => catalog.data?.items ?? [], [catalog.data])
  // Hợp đồng có thiết bị danh mục (9b9a1c5): chỉ ghi được đúng sản phẩm đã ký, theo số còn lại của từng sản phẩm. Hợp đồng cũ
  // không có thiết bị danh mục thì giữ cách cũ (gợi ý theo chênh lệch, không chặn)
  const contractLines = useMemo(() => contractLinesFrom(contracted.data?.items ?? []), [contracted.data])
  const onlyContracted = contractLines.length > 0
  const differences = useMemo(
    () => (onlyContracted ? contractLines : (equipment?.differences ?? [])),
    [onlyContracted, contractLines, equipment],
  )
  const coverage = useMemo(() => serialCoverage(contracted.data?.items ?? [], assets), [contracted.data, assets])

  return (
    <div className="space-y-4">
      <Segmented label="Cách ghi thiết bị" options={METHODS} value={method} onChange={setMethod} />
      {catalog.isError && (
        <Notice tone="warn">
          <span className="flex flex-wrap items-center gap-2">
            <span>Không tải được danh mục sản phẩm ({catalog.error?.message}).</span>
            <button type="button" className="ui-link font-medium" onClick={() => void catalog.refetch()}>
              Thử lại
            </button>
          </span>
        </Notice>
      )}
      {method === 'lot' ? (
        <LotEntry
          projectId={projectId}
          products={products}
          differences={differences}
          onlyContracted={onlyContracted}
          catalogPending={catalog.isPending || contracted.isPending}
          catalogMissing={!catalog.isPending && !catalog.isError && !contracted.isPending}
          onClose={onClose}
        />
      ) : (
        <SerialEntry
          key={method}
          projectId={projectId}
          mode={method as SerialEntryMode}
          products={products}
          catalogPending={catalog.isPending || contracted.isPending}
          differences={differences}
          onlyContracted={onlyContracted}
          coverage={coverage}
          coveragePending={contracted.isPending}
          assets={assets}
          onClose={onClose}
        />
      )}
    </div>
  )
}

// Ghi theo lô: mỗi dòng một sản phẩm danh mục và số lượng, không ghi serial hay vị trí. Mỗi lần bấm Lưu có một Idempotency-Key;
// lỗi mạng mà bấm lại với cùng các dòng thì dùng lại khoá đó nên backend không ghi trùng lô
function LotEntry({
  projectId,
  products,
  differences,
  onlyContracted,
  catalogPending,
  catalogMissing,
  onClose,
}: {
  projectId: string
  products: ProductResponse[]
  differences: EquipmentDifference[]
  onlyContracted: boolean
  catalogPending: boolean
  /** Danh mục đã tải xong: mới báo "chưa có sản phẩm cho loại này" */
  catalogMissing: boolean
  onClose: () => void
}) {
  const register = useRegisterAssetsMutation()
  const diffByProduct = useMemo(() => new Map(differences.map((d) => [d.productId, d])), [differences])
  const contractedMissing = useMemo(
    () => differences.filter((d) => d.contractedQuantity > d.installedQuantity),
    [differences],
  )

  const [rows, setRows] = useState<AssetRow[]>(() => [newAssetRow()])
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Lỗi backend chỉ đúng với các dòng lúc gửi: sửa dòng nào là bỏ
  const [rejected, setRejected] = useState<AssetRowErrors[] | null>(null)
  const focusKey = useRef<number | null>(null)
  const attempt = useRef<{ key: string; body: string } | null>(null)
  const errors = rejected ?? (checked ? validateAssetRows(rows) : rows.map(() => ({})))
  const total = assetCount(rows)

  useEffect(() => {
    if (focusKey.current === null) return
    document.getElementById(assetFieldId({ key: focusKey.current }, 'assetType'))?.focus()
    focusKey.current = null
  }, [rows])

  const updateRow = (key: number, transform: (row: AssetRow) => AssetRow) => {
    setRows((current) => current.map((r) => (r.key === key ? transform(r) : r)))
    setError(null)
    setRejected(null)
  }

  const focusFirstError = (found: AssetRowErrors[]) => {
    const i = found.findIndex((e) => Object.keys(e).length > 0)
    if (i >= 0) document.getElementById(assetFieldId(rows[i]!, Object.keys(found[i]!)[0] as AssetField))?.focus()
  }

  const addRow = () => {
    const row = newAssetRow()
    focusKey.current = row.key
    setRows((current) => [...current, row])
  }

  async function submit() {
    if (register.isPending) return
    setChecked(true)
    const found = validateAssetRows(rows)
    if (hasErrors(found)) return focusFirstError(found)
    const assets = toAssetRequests(rows)
    attempt.current = keyForAttempt(attempt.current, JSON.stringify(assets), () => crypto.randomUUID())
    try {
      await register.mutateAsync({ id: projectId, assets, key: attempt.current.key })
      toast.success(`Đã lưu ${total.toLocaleString('vi-VN')} thiết bị.`)
      onClose()
    } catch (e) {
      if (isApiError(e) && e.code === 'INSTALLATION_IDEMPOTENCY_KEY_REUSED') attempt.current = null
      const byRow = isApiError(e) ? serverRowErrors(e.fieldErrors, rows) : null
      if (byRow) {
        setRejected(byRow)
        focusFirstError(byRow)
      }
      setError(
        isApiError(e) && e.code === 'INSTALLATION_ASSET_QUANTITY_EXCEEDED'
          ? (quantityExceededText(e.details, assetTypeLabel) ?? errorMessage(e))
          : errorMessage(e),
      )
    }
  }

  const missingCatalog =
    catalogMissing &&
    rows.some((r) => filterProductsForAssetType(products, r.assetType, differences, onlyContracted).length === 0)
  const temporary = rows.some((r) => r.assetType === 'PANEL' || r.assetType === 'INVERTER')

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <Notice tone={temporary ? 'warn' : 'info'}>
        {temporary
          ? 'Tấm pin, inverter ghi theo lô chỉ là tạm: trước khi báo hoàn thành phải đổi lô sang serial thật. Pin lưu trữ, đồng hồ, thiết bị khác ghi theo lô được.'
          : 'Mỗi dòng chọn đúng sản phẩm trong danh mục và số lượng đã lắp. Ghi nhầm thì sửa hoặc xoá ở bảng thiết bị đã lắp.'}
      </Notice>
      {contractedMissing.length > 0 && (
        <Notice tone="info">
          Thiết bị theo hợp đồng cần ghi:{' '}
          {contractedMissing
            .map(
              (d) =>
                `${d.name?.trim() || productTypeText(d.productType)} (${d.installedQuantity}/${d.contractedQuantity})`,
            )
            .join(', ')}
          .
        </Notice>
      )}
      {missingCatalog && (
        <Notice tone="warn">
          {onlyContracted
            ? 'Hợp đồng đã ký không có sản phẩm nào của loại thiết bị đã chọn. Chỉ ghi được đúng thiết bị đã ký.'
            : 'Danh mục chưa có sản phẩm đang bán cho loại thiết bị đã chọn. Liên hệ quản trị để bổ sung trước khi ghi thiết bị.'}
        </Notice>
      )}
      <div aria-hidden className={cx('hidden gap-x-3 border-b border-line pb-2 text-meta text-fg-2 xl:grid', COLUMNS)}>
        {HEADERS.map((h, i) => (
          <span key={i}>{h}</span>
        ))}
      </div>
      <ol className="space-y-4 xl:space-y-3">
        {rows.map((row, i) => (
          <AssetEntryRow
            key={row.key}
            row={row}
            index={i}
            canRemove={rows.length > 1}
            className={COLUMNS}
            errors={errors[i]!}
            products={products}
            differences={differences}
            onlyContracted={onlyContracted}
            diffByProduct={diffByProduct}
            catalogPending={catalogPending}
            onChangeRow={(fn) => updateRow(row.key, fn)}
            onRemove={() => {
              setRows((current) => current.filter((r) => r.key !== row.key))
              setRejected(null)
            }}
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="soft" size="sm" icon="add" disabled={rows.length >= ASSET_LIMITS.perRequest} onClick={addRow}>
          Thêm dòng
        </Button>
        <span className="ml-auto flex flex-wrap items-center gap-3">
          <Button icon="close" size="sm" variant="secondary" disabled={register.isPending} onClick={onClose}>
            Huỷ
          </Button>
          <Button icon="save" type="submit" size="sm" variant="soft" disabled={register.isPending}>
            {register.isPending
              ? 'Đang lưu…'
              : total > 0
                ? `Lưu ${total.toLocaleString('vi-VN')} thiết bị`
                : 'Lưu thiết bị'}
          </Button>
        </span>
      </div>
      {error && (
        <p className="flex items-center gap-1.5 text-body font-medium text-danger" role="alert">
          <Icon name="error" className="shrink-0 text-[20px]" />
          {error}
        </p>
      )}
    </form>
  )
}
