import { useState } from 'react'
import { Badge, type Tone } from '@/components/common/ui/badge'
import { Field, SearchInput, Select } from '@/components/common/ui/field'
import { ListPager } from '@/components/common/ui/pagination'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { EmptyState, ErrorState, Skeleton, UnavailableState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import {
  EQUIPMENT_ASSET_TYPES,
  EQUIPMENT_LOOKUP_LIMITS,
  buildEquipmentParams,
  equipmentLookupErrorText,
  equipmentStatusLabel,
  type EquipmentScope,
} from '@/features/equipment-lookup/equipmentLookupRules'
import { assetTypeLabel, formatDateOnly, formatWarrantyMonths } from '@/features/installations/installationDisplay'
import { requiresSerial } from '@/features/installations/serialRules'
import { formatMoment, vnDate } from '@/features/scheduling/schedulingDisplay'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useStaffEquipmentQuery } from '@/hooks/useStaffEquipment'
import { errorMessage, isApiError, isFeatureUnavailable, pendingMigrationsOf } from '@/services/api/errors'
import type { EquipmentRecordView } from '@/types/res/staffEquipmentRes'
import { cx } from '@/utils/cx'

// Thiết bị đã ghi của một công trình / hợp đồng (GET /api/staff/equipment): tìm theo một phần serial, lọc loại, phân trang ở
// server. Chỉ xem, không có thao tác ghi: sửa thiết bị vẫn do kỹ thuật viên phụ trách làm ở trang lắp đặt. Hạn bảo hành lấy
// nguyên từ backend (bắt đầu khi khách nghiệm thu); chưa có thì "Chưa xác định", không tự tính

const STATUS_TONES: Record<string, Tone> = { ACTIVE: 'ok', PENDING_ACCEPTANCE: 'info', REPLACED: 'neutral' }
const PAGE_SIZE = EQUIPMENT_LOOKUP_LIMITS.pageSizeDefault
const ID = 'equipment-lookup'

const day = (iso: string) => formatDateOnly(vnDate(iso))

function Unknown({ children = 'Chưa xác định' }: { children?: string }) {
  return <span className="text-fg-3">{children}</span>
}

function Warranty({ e }: { e: EquipmentRecordView }) {
  return (
    <>
      {e.warrantyStartsAt && e.warrantyEndsAt ? (
        <span className="tnum">
          {day(e.warrantyStartsAt)} – {day(e.warrantyEndsAt)}
        </span>
      ) : (
        <Unknown />
      )}
      {e.warrantyMonths != null && (
        <span className="block text-meta text-fg-3">{formatWarrantyMonths(e.warrantyMonths)}</span>
      )}
    </>
  )
}

function SerialCell({ e }: { e: EquipmentRecordView }) {
  if (e.serialNumber) return <span className="tnum font-medium text-fg">{e.serialNumber}</span>
  return (
    <>
      <span className="tnum">Lô {e.quantity.toLocaleString('vi-VN')} thiết bị</span>
      {requiresSerial(e.assetType) && <span className="block text-meta font-medium text-warn">Chưa có serial</span>}
    </>
  )
}

function Rows({ items, showContext }: { items: EquipmentRecordView[]; showContext: boolean }) {
  return (
    <Table stack>
      <thead>
        <tr>
          <Th>Thiết bị</Th>
          <Th>Serial</Th>
          <Th>Vị trí</Th>
          {showContext && <Th>Hợp đồng, khách</Th>}
          <Th>Ghi lúc</Th>
          <Th>Bảo hành</Th>
          <Th>Trạng thái</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((e) => (
          <Tr key={e.assetId}>
            <Td label="Thiết bị">
              <span className="font-medium text-fg">{assetTypeLabel(e.assetType)}</span>
              <span className="block text-meta text-fg-2">
                {e.manufacturer} {e.model}
              </span>
              {e.productName && <span className="block text-meta text-fg-3">{e.productName}</span>}
            </Td>
            <Td label="Serial">
              <SerialCell e={e} />
            </Td>
            <Td label="Vị trí">{e.positionCode ?? <Unknown>Chưa ghi</Unknown>}</Td>
            {showContext && (
              <Td label="Hợp đồng, khách">
                <span className="tnum">{e.contractNumber}</span>
                <span className="block text-meta text-fg-2">{e.customerName ?? 'Chưa xác định'}</span>
              </Td>
            )}
            <Td label="Ghi lúc" className="tnum">
              {formatMoment(e.registeredAt)}
            </Td>
            <Td label="Bảo hành">
              <Warranty e={e} />
            </Td>
            <Td label="Trạng thái">
              <Badge tone={STATUS_TONES[e.status] ?? 'neutral'}>{equipmentStatusLabel(e.status)}</Badge>
              {e.offSiteStatus && <span className="block text-meta text-fg-3">Đang mang đi sửa</span>}
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  )
}

export function EquipmentLookup({
  scope,
  title = 'Thiết bị đã lắp',
  emptyText = 'Kỹ thuật viên chưa ghi thiết bị nào.',
  hideWhenEmpty = false,
  showContext = false,
}: {
  /** Phạm vi đặt sẵn theo trang (công trình, hợp đồng...); ít nhất một tiêu chí */
  scope: EquipmentScope
  title?: string
  emptyText?: string
  /** Không có thiết bị nào (chưa lọc gì) thì ẩn cả khối, vd. hợp đồng chưa thi công */
  hideWhenEmpty?: boolean
  /** Hiện cột hợp đồng, khách khi phạm vi gồm nhiều hợp đồng */
  showContext?: boolean
}) {
  const [serial, setSerial] = useState('')
  const [assetType, setAssetType] = useState('')
  const [page, setPage] = useState(1)
  const typed = useDebouncedValue(serial, 400)
  const build = buildEquipmentParams({ scope, serial: typed, assetType, page, pageSize: PAGE_SIZE })
  const query = useStaffEquipmentQuery(build.params)
  const data = query.data
  const filtered = typed.trim() !== '' || assetType !== ''

  if (hideWhenEmpty && !filtered && (query.isPending || (data && data.totalItems === 0))) return null

  const serialError = build.error?.field === 'serial' && serial.trim() !== '' ? build.error.message : undefined
  const serverError =
    isApiError(query.error) && query.error.status === 400 ? equipmentLookupErrorText(query.error.fieldErrors) : null
  const from = data && data.items.length > 0 ? (data.page - 1) * data.pageSize + 1 : 0

  return (
    <Panel>
      <PanelHeader
        title={title}
        description={
          data && !filtered && data.totalItems > 0
            ? `${data.totalItems.toLocaleString('vi-VN')} dòng thiết bị, chỉ xem.`
            : 'Chỉ xem. Kỹ thuật viên phụ trách sửa thiết bị ở trang lắp đặt.'
        }
      />
      <PanelBody className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <Field label="Tìm serial" htmlFor={`${ID}-serial`} error={serialError}>
            <SearchInput
              id={`${ID}-serial`}
              value={serial}
              placeholder={`Ít nhất ${EQUIPMENT_LOOKUP_LIMITS.serialMin} ký tự`}
              maxLength={EQUIPMENT_LOOKUP_LIMITS.serialMax}
              autoComplete="off"
              spellCheck={false}
              className="w-full"
              onChange={(e) => {
                setSerial(e.target.value)
                setPage(1)
              }}
              onClear={() => {
                setSerial('')
                setPage(1)
              }}
            />
          </Field>
          <Field label="Loại thiết bị" htmlFor={`${ID}-type`}>
            <Select
              id={`${ID}-type`}
              value={assetType}
              active={assetType !== ''}
              onChange={(e) => {
                setAssetType(e.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả loại</option>
              {EQUIPMENT_ASSET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {assetTypeLabel(t)}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {build.error && build.error.field !== 'serial' ? (
          <p className="text-body text-fg-2">{build.error.message}</p>
        ) : query.isPending ? (
          build.params && <Skeleton className="h-40" />
        ) : !data ? (
          isFeatureUnavailable(query.error) ? (
            <UnavailableState
              title="Tra cứu thiết bị chưa sẵn sàng."
              pendingMigrations={pendingMigrationsOf(query.error)}
            />
          ) : (
            <ErrorState
              title="Không tải được danh sách thiết bị."
              message={serverError ?? errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          )
        ) : data.items.length === 0 ? (
          <EmptyState
            title={filtered ? 'Không có thiết bị khớp bộ lọc.' : emptyText}
            description={filtered ? 'Serial khớp một phần, không phân biệt chữ hoa, chữ thường.' : undefined}
          />
        ) : (
          <div className={cx(query.isPlaceholderData && 'opacity-60')} aria-busy={query.isFetching}>
            <Rows items={data.items} showContext={showContext} />
            <ListPager
              page={data.page}
              pages={data.totalPages}
              from={from}
              to={from + data.items.length - 1}
              total={data.totalItems}
              noun="dòng thiết bị"
              onChange={setPage}
              keepScroll
            />
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}
