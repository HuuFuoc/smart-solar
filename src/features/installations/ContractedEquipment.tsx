import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import {
  AssetCorrectionDialog,
  ExtraMaterialDialog,
  MaterialDialog,
  RemoveDialog,
  type MaterialTarget,
} from '@/features/installations/ContractedEquipmentDialogs'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { formatDifference, formatQuantity, modifyBlockedText } from '@/features/installations/materialRules'
import { useStaffContractedEquipmentQuery } from '@/hooks/useManagerInstallations'
import { useContractedEquipmentQuery } from '@/hooks/useTechnicianInstallations'
import type {
  AssetView,
  ContractedEquipmentItemView,
  ContractedEquipmentView,
} from '@/types/res/customerInstallationsRes'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'
import { cx } from '@/utils/cx'

// Hợp đồng đã ký so với thực tế: thiết bị đã lắp (tấm pin, inverter, pin lưu trữ, đồng hồ) và vật tư đã dùng (cáp, đầu nối...).
// Hợp đồng giá cố định: chênh lệch chỉ để theo dõi, không đổi tiền. Chỉ tấm pin / inverter lệch mới cần quản lý duyệt.
// Kỹ thuật viên phụ trách ghi, sửa, xoá khi backend cho (canModifyAssets); quản lý, quản trị chỉ xem

type Dialog =
  | { kind: 'material'; target: MaterialTarget }
  | { kind: 'extra' }
  | { kind: 'remove-material'; subject: string; materialUsageId: string; extra: boolean }
  | { kind: 'remove-asset'; subject: string; assetId: string }
  | { kind: 'asset'; asset: AssetView }

const qty = (value: number, unit: string) => `${formatQuantity(value)} ${unit}`.trim()

function Difference({ value, unit, flagged }: { value: number | null; unit: string; flagged: boolean }) {
  if (value === null) return null
  if (value === 0) return <span className="font-medium text-ok">Khớp</span>
  return (
    <span className={cx('tnum font-medium', flagged ? 'text-warn' : 'text-fg')}>
      {formatDifference(value)} {unit}
    </span>
  )
}

function ProductName({ name, sub }: { name: string; sub?: ReactNode }) {
  return (
    <>
      <span className="font-medium text-fg">{name}</span>
      {sub && <span className="block text-meta text-fg-3">{sub}</span>}
    </>
  )
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2">{children}</div>
}

const lotText = (a: AssetView, unit: string) =>
  [
    a.serialNumber ? `Serial ${a.serialNumber}` : `Lô ${qty(a.quantity, unit)}`,
    a.positionCode && `vị trí ${a.positionCode}`,
  ]
    .filter(Boolean)
    .join(', ')

function LotRows({
  lots,
  unit,
  editable,
  colSpan,
  open,
}: {
  lots: AssetView[]
  unit: string
  editable: boolean
  colSpan: number
  open: (d: Dialog) => void
}) {
  return lots.map((a) => (
    <Tr key={a.assetId}>
      <Td colSpan={colSpan} className="pl-6! text-meta text-fg-2 lg:pl-9!">
        {lotText(a, unit)}
      </Td>
      {editable && (
        <Td className="w-px">
          <Actions>
            <Button size="sm" variant="info" icon="edit" onClick={() => open({ kind: 'asset', asset: a })}>
              Sửa
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon="delete"
              onClick={() =>
                open({
                  kind: 'remove-asset',
                  subject: `${lotText(a, unit).toLowerCase()} ${a.model}`,
                  assetId: a.assetId,
                })
              }
            >
              Xoá
            </Button>
          </Actions>
        </Td>
      )}
    </Tr>
  ))
}

function EquipmentTable({
  data,
  items,
  assets,
  editable,
  open,
}: {
  data: ContractedEquipmentView
  items: ContractedEquipmentItemView[]
  assets: AssetView[] | null
  editable: boolean
  open: (d: Dialog) => void
}) {
  const lotsOf = (ids: (a: AssetView) => boolean) => (assets ?? []).filter(ids)
  return (
    <section aria-labelledby="contracted-equipment" className="space-y-2">
      <h3 id="contracted-equipment" className="text-body font-semibold text-fg">
        Thiết bị
      </h3>
      <Table>
        <thead>
          <tr>
            <Th>Sản phẩm</Th>
            <Th className="text-right">Hợp đồng</Th>
            <Th className="text-right">Đã lắp</Th>
            <Th className="text-right">Chênh lệch</Th>
            {editable && (
              <Th>
                <span className="sr-only">Thao tác</span>
              </Th>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <Fragment key={i.productId}>
              <Tr>
                <Td>
                  <ProductName name={i.name} sub={[i.brand, i.model].filter(Boolean).join(' ')} />
                </Td>
                <Td className="tnum text-right whitespace-nowrap">{qty(i.contractedQuantity, i.unit)}</Td>
                <Td className="tnum text-right whitespace-nowrap">
                  {qty(i.actualQuantity ?? i.installedQuantity, i.unit)}
                </Td>
                <Td className="text-right whitespace-nowrap">
                  <Difference value={i.quantityDifference} unit={i.unit} flagged={i.approvalRelevant} />
                </Td>
                {editable && <Td />}
              </Tr>
              <LotRows
                lots={lotsOf((a) => a.productId === i.productId)}
                unit={i.unit}
                editable={editable}
                colSpan={4}
                open={open}
              />
            </Fragment>
          ))}
          {data.uncontracted.map((u) => (
            <Fragment key={`${u.productId}-${u.assetType}`}>
              <Tr>
                <Td>
                  <ProductName
                    name={`${u.manufacturer} ${u.model}`}
                    sub={`${assetTypeLabel(u.assetType)}, ngoài hợp đồng`}
                  />
                </Td>
                <Td className="tnum text-right whitespace-nowrap text-fg-3">0</Td>
                <Td className="tnum text-right whitespace-nowrap">{formatQuantity(u.installedQuantity)}</Td>
                <Td className="text-right whitespace-nowrap">
                  <Difference
                    value={u.installedQuantity}
                    unit=""
                    flagged={u.assetType === 'PANEL' || u.assetType === 'INVERTER'}
                  />
                </Td>
                {editable && <Td />}
              </Tr>
              <LotRows
                lots={lotsOf((a) => u.assetIds.includes(a.assetId))}
                unit=""
                editable={editable}
                colSpan={4}
                open={open}
              />
            </Fragment>
          ))}
        </tbody>
      </Table>
    </section>
  )
}

function MaterialTable({
  data,
  items,
  editable,
  open,
}: {
  data: ContractedEquipmentView
  items: ContractedEquipmentItemView[]
  editable: boolean
  open: (d: Dialog) => void
}) {
  const extra = data.uncontractedMaterials ?? []
  const recordedActions = (subject: string, target: MaterialTarget) => (
    <Actions>
      <Button size="sm" variant="info" icon="edit" onClick={() => open({ kind: 'material', target })}>
        Sửa
      </Button>
      <Button
        size="sm"
        variant="danger"
        icon="delete"
        onClick={() =>
          open({
            kind: 'remove-material',
            subject,
            materialUsageId: target.materialUsageId!,
            extra: target.contractedQuantity === null,
          })
        }
      >
        Bỏ ghi
      </Button>
    </Actions>
  )

  return (
    <section aria-labelledby="contracted-materials" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="contracted-materials" className="text-body font-semibold text-fg">
          Vật tư
        </h3>
        {editable && (
          <Button size="sm" variant="soft" icon="add" onClick={() => open({ kind: 'extra' })}>
            Thêm vật tư ngoài hợp đồng
          </Button>
        )}
      </div>
      {items.length === 0 && extra.length === 0 ? (
        <p className="text-body text-fg-2">Hợp đồng không có vật tư, chưa ghi vật tư nào.</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Vật tư</Th>
              <Th className="text-right">Hợp đồng</Th>
              <Th className="text-right">Đã dùng</Th>
              <Th className="text-right">Chênh lệch</Th>
              {editable && (
                <Th>
                  <span className="sr-only">Thao tác</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((i) => {
              const target: MaterialTarget = {
                productId: i.productId,
                name: i.name,
                unit: i.unit,
                contractedQuantity: i.contractedQuantity,
                materialUsageId: i.materialUsageId,
                actualQuantity: i.actualQuantity,
              }
              return (
                <Tr key={i.productId}>
                  <Td>
                    <ProductName name={i.name} sub={[i.brand, i.model].filter(Boolean).join(' ')} />
                  </Td>
                  <Td className="tnum text-right whitespace-nowrap">{qty(i.contractedQuantity, i.unit)}</Td>
                  <Td className="tnum text-right whitespace-nowrap">
                    {i.actualQuantity === null ? (
                      <span className="text-fg-3">Chưa ghi</span>
                    ) : (
                      qty(i.actualQuantity, i.unit)
                    )}
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    <Difference value={i.quantityDifference} unit={i.unit} flagged={false} />
                  </Td>
                  {editable && (
                    <Td className="w-px">
                      {i.materialUsageId ? (
                        recordedActions(i.name, target)
                      ) : (
                        <Actions>
                          <Button
                            size="sm"
                            variant="soft"
                            icon="edit_note"
                            onClick={() => open({ kind: 'material', target })}
                          >
                            Ghi số dùng
                          </Button>
                        </Actions>
                      )}
                    </Td>
                  )}
                </Tr>
              )
            })}
            {extra.map((m) => (
              <Tr key={m.materialUsageId}>
                <Td>
                  <ProductName name={m.name} sub="Ngoài hợp đồng" />
                </Td>
                <Td className="tnum text-right whitespace-nowrap text-fg-3">0</Td>
                <Td className="tnum text-right whitespace-nowrap">{qty(m.actualQuantity, m.unit)}</Td>
                <Td className="text-right whitespace-nowrap">
                  <Difference value={m.actualQuantity} unit={m.unit} flagged={false} />
                </Td>
                {editable && (
                  <Td className="w-px">
                    {recordedActions(m.name, {
                      productId: m.productId,
                      name: m.name,
                      unit: m.unit,
                      contractedQuantity: null,
                      materialUsageId: m.materialUsageId,
                      actualQuantity: m.actualQuantity,
                    })}
                  </Td>
                )}
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  )
}

function ContractedEquipmentBody({
  data,
  assets,
  revision,
  editable,
}: {
  data: ContractedEquipmentView
  /** Các dòng thiết bị đã ghi (kỹ thuật viên); null thì không hiện từng lô */
  assets: AssetView[] | null
  revision: number
  editable: boolean
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const equipment = data.items.filter((i) => i.trackingKind !== 'MATERIAL')
  const materials = data.items.filter((i) => i.trackingKind === 'MATERIAL')
  const taken = useMemo(
    () =>
      new Set([...data.items.map((i) => i.productId), ...(data.uncontractedMaterials ?? []).map((m) => m.productId)]),
    [data],
  )
  const blocked = assets ? modifyBlockedText(data.modifyBlockedReason) : null
  const close = () => setDialog(null)

  return (
    <div className="space-y-6">
      {blocked && <Notice tone="info">{blocked}</Notice>}
      {(equipment.length > 0 || data.uncontracted.length > 0) && (
        <EquipmentTable data={data} items={equipment} assets={assets} editable={editable} open={setDialog} />
      )}
      {(editable || materials.length > 0 || (data.uncontractedMaterials ?? []).length > 0) && (
        <MaterialTable data={data} items={materials} editable={editable} open={setDialog} />
      )}
      {data.excludedLines.length > 0 && (
        <p className="text-meta text-fg-2">
          Dịch vụ, không ghi:{' '}
          {data.excludedLines.map((l) => `${l.name} (${formatQuantity(l.quantity)} ${l.unit})`).join(', ')}
        </p>
      )}

      {dialog?.kind === 'material' && (
        <MaterialDialog projectId={data.projectId} revision={revision} target={dialog.target} onClose={close} />
      )}
      {dialog?.kind === 'extra' && (
        <ExtraMaterialDialog projectId={data.projectId} revision={revision} taken={taken} onClose={close} />
      )}
      {dialog?.kind === 'remove-material' && (
        <RemoveDialog
          projectId={data.projectId}
          revision={revision}
          subject={dialog.subject}
          target={{ kind: 'material', materialUsageId: dialog.materialUsageId, extra: dialog.extra }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'remove-asset' && (
        <RemoveDialog
          projectId={data.projectId}
          revision={revision}
          subject={dialog.subject}
          target={{ kind: 'asset', assetId: dialog.assetId }}
          onClose={close}
        />
      )}
      {dialog?.kind === 'asset' && (
        <AssetCorrectionDialog projectId={data.projectId} revision={revision} asset={dialog.asset} onClose={close} />
      )}
    </div>
  )
}

function Frame({ data, children }: { data?: ContractedEquipmentView; children: ReactNode }) {
  return (
    <Panel>
      <PanelHeader
        title="Hợp đồng và thực tế"
        description={
          data
            ? `Hợp đồng ${data.contractNumber}, báo giá ${data.quoteNumber} bản ${data.quotationVersion}. Giá hợp đồng không đổi theo số thực tế.`
            : undefined
        }
      />
      <PanelBody className="border-t border-line pt-4">{children}</PanelBody>
    </Panel>
  )
}

/** Kỹ thuật viên phụ trách: xem, ghi vật tư, sửa / xoá dòng thiết bị ghi nhầm */
export function TechContractedEquipment({ view }: { view: InstallationTechnicianView }) {
  const query = useContractedEquipmentQuery(view.projectId)
  const data = query.data
  return (
    <Frame data={data}>
      {query.isPending ? (
        <Skeleton className="h-40" />
      ) : !data ? (
        <ErrorState
          title="Không tải được hợp đồng và thực tế."
          message={query.error?.message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ContractedEquipmentBody
          data={data}
          assets={view.assets}
          revision={Math.max(view.revision, data.revision)}
          editable={data.canModifyAssets}
        />
      )}
    </Frame>
  )
}

/** Quản lý / quản trị: chỉ xem */
export function StaffContractedEquipment({ projectId }: { projectId: string }) {
  const query = useStaffContractedEquipmentQuery(projectId)
  const data = query.data
  return (
    <Frame data={data}>
      {query.isPending ? (
        <Skeleton className="h-40" />
      ) : !data ? (
        <ErrorState
          title="Không tải được hợp đồng và thực tế."
          message={query.error?.message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ContractedEquipmentBody data={data} assets={null} revision={data.revision} editable={false} />
      )}
    </Frame>
  )
}
