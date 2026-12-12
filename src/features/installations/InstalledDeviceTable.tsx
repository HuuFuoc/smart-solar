import { useMemo, useState } from 'react'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { SearchInput, Select } from '@/components/common/ui/field'
import { PagedList } from '@/components/common/ui/pagination'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { AssetCorrectionDialog, RemoveDialog } from '@/features/installations/ContractedEquipmentDialogs'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { LotConversionDialog } from '@/features/installations/LotConversionDialog'
import { requiresSerial, type TypeCoverage } from '@/features/installations/serialRules'
import { formatDateTime } from '@/features/pre-surveys/preSurveyDisplay'
import type { AssetView } from '@/types/res/customerInstallationsRes'
import { cx } from '@/utils/cx'

type Dialog =
  { kind: 'edit'; asset: AssetView } | { kind: 'remove'; asset: AssetView } | { kind: 'convert'; asset: AssetView }

const PAGE_SIZE = 20

const deviceText = (a: AssetView) =>
  a.serialNumber ? a.serialNumber : `Lô ${a.quantity.toLocaleString('vi-VN')} thiết bị`

/** Thứ tự: lô tấm pin / inverter chưa có serial lên đầu (việc phải làm), rồi theo loại, model, serial */
function sortDevices(items: readonly AssetView[]) {
  const rank = (a: AssetView) => (requiresSerial(a.assetType) && !a.serialNumber ? 0 : 1)
  return [...items].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.assetType.localeCompare(b.assetType) ||
      a.model.localeCompare(b.model, 'vi') ||
      (a.serialNumber ?? '').localeCompare(b.serialNumber ?? '', 'en', { numeric: true }),
  )
}

// Thiết bị kỹ thuật viên đã ghi: mỗi serial một dòng, lô đếm theo số lượng một dòng. Tìm theo serial / model / vị trí, lọc theo
// loại, 20 dòng một trang. Lô tấm pin / inverter đánh dấu "Cần serial" (báo hoàn thành sẽ bị chặn) và có nút đổi sang serial.
// Sửa / xoá / đổi chỉ khi backend cho ghi (editable); quản lý, quản trị xem ở trang dự án
export function InstalledDeviceTable({
  projectId,
  assets,
  revision,
  editable,
  coverage,
  highlight,
}: {
  projectId: string
  assets: readonly AssetView[]
  revision: number
  editable: boolean
  coverage: readonly TypeCoverage[]
  /** Dòng backend báo thiếu serial (INSTALLATION_SERIALS_REQUIRED) */
  highlight?: ReadonlySet<string>
}) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const types = useMemo(() => [...new Set(assets.map((a) => a.assetType))], [assets])
  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase()
    return sortDevices(
      assets.filter(
        (a) =>
          (!type || a.assetType === type) &&
          (!q ||
            (a.serialNumber ?? '').toUpperCase().includes(q) ||
            `${a.manufacturer} ${a.model}`.toUpperCase().includes(q) ||
            (a.positionCode ?? '').toUpperCase().includes(q)),
      ),
    )
  }, [assets, query, type])
  const close = () => setDialog(null)

  if (assets.length === 0) return <p className="text-body text-fg-2">Chưa ghi thiết bị nào.</p>

  return (
    <section aria-labelledby="installed-devices-title" id="installed-devices" className="scroll-mt-6 space-y-3">
      <h3 id="installed-devices-title" className="sr-only">
        Danh sách thiết bị đã ghi
      </h3>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          aria-label="Tìm serial, model hoặc vị trí"
          placeholder="Tìm serial, model, vị trí"
          className="w-full sm:w-72"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
        />
        {types.length > 1 && (
          <Select
            aria-label="Lọc theo loại thiết bị"
            className="w-48"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">Mọi loại</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {assetTypeLabel(t)}
              </option>
            ))}
          </Select>
        )}
      </div>
      {filtered.length === 0 ? (
        <EmptyState title="Không có thiết bị khớp." description="Đổi từ khoá hoặc loại thiết bị." />
      ) : (
        <PagedList items={filtered} noun="dòng" pageSize={PAGE_SIZE} keepScroll>
          {(page) => (
            <Table stack>
              <thead>
                <tr>
                  <Th>Loại</Th>
                  <Th>Thiết bị</Th>
                  <Th>Serial</Th>
                  <Th className="hidden md:table-cell">Vị trí</Th>
                  <Th className="hidden lg:table-cell">Ghi lúc</Th>
                  {editable && (
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  )}
                </tr>
              </thead>
              <tbody>
                {page.map((a) => {
                  const needsSerial = requiresSerial(a.assetType) && !a.serialNumber
                  const flagged = needsSerial && (highlight?.has(a.assetId) ?? false)
                  return (
                    <Tr key={a.assetId} className={cx(flagged && 'bg-warn-soft')}>
                      <Td label="Loại">{assetTypeLabel(a.assetType)}</Td>
                      <Td label="Thiết bị">
                        <span className="font-medium text-fg">{a.model}</span>
                        <span className="block text-meta text-fg-3">{a.manufacturer}</span>
                      </Td>
                      <Td label="Serial">
                        <span className={cx('tnum', !a.serialNumber && 'text-fg-2')}>{deviceText(a)}</span>
                        {needsSerial && editable && (
                          <span className="ml-2 inline-block align-middle">
                            <Badge tone="warn">Cần serial</Badge>
                          </span>
                        )}
                      </Td>
                      <Td label="Vị trí" className="hidden md:table-cell">
                        {a.positionCode || <span className="text-fg-3">Chưa ghi</span>}
                      </Td>
                      <Td label="Ghi lúc" className="tnum hidden whitespace-nowrap lg:table-cell">
                        {a.registeredAt ? formatDateTime(a.registeredAt) : ''}
                      </Td>
                      {editable && (
                        <Td className="w-px">
                          <div className="flex flex-wrap justify-end gap-2">
                            {needsSerial && a.productId && (
                              <Button
                                size="sm"
                                variant="soft"
                                icon="qr_code_scanner"
                                onClick={() => setDialog({ kind: 'convert', asset: a })}
                              >
                                Đổi sang serial
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="info"
                              icon="edit"
                              onClick={() => setDialog({ kind: 'edit', asset: a })}
                            >
                              Sửa
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              icon="delete"
                              onClick={() => setDialog({ kind: 'remove', asset: a })}
                            >
                              Xoá
                            </Button>
                          </div>
                        </Td>
                      )}
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
          )}
        </PagedList>
      )}

      {dialog?.kind === 'edit' && (
        <AssetCorrectionDialog projectId={projectId} revision={revision} asset={dialog.asset} onClose={close} />
      )}
      {dialog?.kind === 'remove' && (
        <RemoveDialog
          projectId={projectId}
          revision={revision}
          subject={`${assetTypeLabel(dialog.asset.assetType).toLowerCase()} ${deviceText(dialog.asset).toLowerCase()} ${dialog.asset.model}`}
          target={{ kind: 'asset', assetId: dialog.asset.assetId }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'convert' && (
        <LotConversionDialog
          projectId={projectId}
          revision={revision}
          lot={dialog.asset}
          coverage={coverage}
          onClose={close}
        />
      )}
    </section>
  )
}
