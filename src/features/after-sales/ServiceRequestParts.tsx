import { Badge } from '@/components/common/ui/badge'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import {
  componentKey,
  componentKindLabel,
  componentUnit,
  coverageLabel,
  formatVnd,
  isCustomComponent,
  itemStatusMeta,
  quotationStatusMeta,
  visitPurposeLabel,
  visitStatusMeta,
} from '@/features/after-sales/serviceDisplay'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { remediesText } from '@/features/warranty/warrantyDisplay'
import { formatQuantity } from '@/features/quotations/quotationDisplay'
import { formatAppointment, formatMoment } from '@/features/scheduling/schedulingDisplay'
import type {
  InstalledAssetView,
  ServiceItemView,
  ServiceQuotationView,
  ServiceVisitView,
} from '@/types/res/customerAfterSalesRes'

// Các khối chỉ để xem của một yêu cầu bảo hành, sửa chữa, bảo trì; khách và nhân viên dùng chung

/** Hạng mục kỹ thuật viên chẩn đoán, ai chịu chi phí và kết quả làm */
type ItemAsset = Pick<
  InstalledAssetView,
  'assetId' | 'assetType' | 'manufacturer' | 'model' | 'serialNumber' | 'positionCode' | 'quantity'
> &
  // Chỉ thiết bị của buổi hẹn kỹ thuật viên có hai trường này: thiết bị mới ghi thiết bị cũ nó thay (backend 5c63168)
  Partial<Pick<InstalledAssetView, 'replacesAssetId' | 'status'>>

/** Trạng thái thiết bị thay thế: chờ khách nghiệm thu xong mới hoạt động */
const REPLACEMENT_STATUS: Record<string, string> = {
  PENDING_ACCEPTANCE: 'chờ khách nghiệm thu',
  ACTIVE: 'đang hoạt động',
  REPLACED: 'đã được thay tiếp',
}

/** Thiết bị gắn với hạng mục: loại, hãng, mẫu, serial (lô không serial thì số thiết bị), vị trí */
function itemAssetText(asset: ItemAsset) {
  const serial = asset.serialNumber ? `serial ${asset.serialNumber}` : `${asset.quantity} thiết bị, không ghi serial`
  const position = asset.positionCode ? `, vị trí ${asset.positionCode}` : ''
  return `${assetTypeLabel(asset.assetType)} ${asset.manufacturer} ${asset.model}, ${serial}${position}`
}

/** `assets`: thiết bị của công trình, để in thiết bị (serial) của từng hạng mục; không có thì bỏ dòng thiết bị */
export function ServiceItemList({ items, assets = [] }: { items: ServiceItemView[]; assets?: ItemAsset[] }) {
  const byId = new Map(assets.map((a) => [a.assetId, a]))
  // Thiết bị mới thay một thiết bị cũ, theo mã thiết bị cũ
  const replacedBy = (assetId: string) => assets.filter((a) => a.replacesAssetId === assetId)
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const status = itemStatusMeta(item.status)
        return (
          <li key={item.itemId} className="space-y-1 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-body font-medium text-fg">{item.description}</p>
              <Badge tone={status.tone}>{status.label}</Badge>
              {item.isSupplementary && <Badge tone="neutral">Phát sinh khi sửa</Badge>}
            </div>
            {item.assetId && byId.has(item.assetId) && (
              <p className="text-body text-fg-2">Thiết bị: {itemAssetText(byId.get(item.assetId)!)}</p>
            )}
            {item.assetId &&
              replacedBy(item.assetId).map((n) => (
                <p key={n.assetId} className="text-body text-fg">
                  Đã thay bằng: {itemAssetText(n)}
                  {n.status && REPLACEMENT_STATUS[n.status] ? ` (${REPLACEMENT_STATUS[n.status]})` : ''}
                </p>
              ))}
            <p className="text-body text-fg-2">Chẩn đoán: {item.diagnosis}</p>
            {item.requiredParts && <p className="text-body text-fg-2">Vật tư cần: {item.requiredParts}</p>}
            <p className="text-body text-fg-2">
              Chi phí: {coverageLabel(item.coverage)}
              {item.coverageReason && ` (${item.coverageReason})`}
            </p>
            {(item.payableRemedies?.length ?? 0) > 0 && (
              <p className="text-body text-fg-2">
                Bảo hành chịu: {remediesText(item.coveredRemedies)}. Khách trả: {remediesText(item.payableRemedies)}
              </p>
            )}
            {item.workResult && <p className="text-body text-fg">Kết quả: {item.workResult}</p>}
            {item.partsUsed && <p className="text-body text-fg-2">Vật tư đã dùng: {item.partsUsed}</p>}
          </li>
        )
      })}
    </ul>
  )
}

/** Các buổi hẹn, mới nhất lên đầu */
export function ServiceVisitList({ visits }: { visits: ServiceVisitView[] }) {
  return (
    <ul className="divide-y divide-line">
      {[...visits].reverse().map((visit) => {
        const status = visitStatusMeta(visit.status)
        const waitingTechnician = visit.status === 'SCHEDULED' && visit.assignmentStatus === 'PENDING'
        return (
          <li key={visit.visitId} className="space-y-1 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-body font-medium text-fg">{visitPurposeLabel(visit.purpose)}</p>
              <Badge tone={status.tone}>{waitingTechnician ? 'Chờ kỹ thuật viên nhận' : status.label}</Badge>
            </div>
            <p className="tnum text-body text-fg-2">
              {formatAppointment(visit.startsAt, visit.endsAt)}
              {visit.technicianName && `, kỹ thuật viên ${visit.technicianName}`}
            </p>
            {visit.companyRescheduleReason && (
              <p className="text-body text-fg-2">Lý do đổi lịch: {visit.companyRescheduleReason}</p>
            )}
            {visit.afterHoursReason && (
              <p className="text-body text-fg-2">Hẹn ngoài giờ làm: {visit.afterHoursReason}</p>
            )}
            {visit.report && (
              <div className="pt-1">
                <p className="tnum text-meta text-fg-3">Báo cáo lúc {formatMoment(visit.reportedAt)}</p>
                <p className="max-w-[72ch] text-body whitespace-pre-line text-fg">{visit.report}</p>
              </div>
            )}
            {visit.findingNote && <p className="text-body text-fg-2">Phát hiện thêm: {visit.findingNote}</p>}
          </li>
        )
      })}
    </ul>
  )
}

/** Các dòng của một báo giá và tổng tiền */
export function QuotationDetail({ quotation }: { quotation: ServiceQuotationView }) {
  const status = quotationStatusMeta(quotation.status)
  const transport = (quotation.transportAmount ?? 0) > 0
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-body font-medium text-fg">
          Báo giá lần {quotation.version}
          {quotation.issuedByRole === 'TECHNICIAN' && (
            <span className="font-normal text-fg-2">, kỹ thuật viên lập</span>
          )}
        </p>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
      <Table stack>
        <thead>
          <tr>
            <Th>Hạng mục</Th>
            <Th className="text-right">Vật tư</Th>
            <Th className="text-right">Công</Th>
            {transport && <Th className="text-right">Vận chuyển</Th>}
            <Th className="text-right">Cộng</Th>
          </tr>
        </thead>
        <tbody>
          {quotation.lines.map((line, index) => (
            <Tr key={line.itemId ?? index}>
              <Td label="Hạng mục" className="text-fg">
                {line.description}
                {line.components && line.components.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-meta text-fg-2">
                    {line.components.map((c, i) => (
                      <li key={componentKey(c, i)} className="tnum">
                        {c.name}
                        {isCustomComponent(c) && ` (tự nhập, ${componentKindLabel(c.kind).toLowerCase()})`}:{' '}
                        {formatQuantity(c.quantity)}
                        {componentUnit(c)} × {formatVnd(c.unitPrice)} = {formatVnd(c.amount)}
                      </li>
                    ))}
                  </ul>
                )}
              </Td>
              <Td label="Vật tư" className="tnum lg:text-right">
                {formatVnd(line.partsAmount)}
              </Td>
              <Td label="Công" className="tnum lg:text-right">
                {formatVnd(line.laborAmount)}
              </Td>
              {transport && (
                <Td label="Vận chuyển" className="tnum lg:text-right">
                  {formatVnd(line.transportAmount ?? 0)}
                </Td>
              )}
              <Td label="Cộng" className="tnum font-medium text-fg lg:text-right">
                {formatVnd(line.partsAmount + line.laborAmount + (line.transportAmount ?? 0))}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <p className="tnum text-body text-fg">
        Khách trả: <span className="font-semibold">{formatVnd(quotation.customerAmount)}</span>
        {quotation.disasterSupportAmount > 0 && ` (gói thiên tai hỗ trợ ${formatVnd(quotation.disasterSupportAmount)})`}
      </p>
      <p className="tnum text-meta text-fg-2">
        Gửi {formatMoment(quotation.issuedAt)}, hiệu lực tới {formatMoment(quotation.expiresAt)}
        {quotation.repairWarrantyMonths ? `. Bảo hành phần sửa ${quotation.repairWarrantyMonths} tháng` : ''}
        {quotation.paidAt && `. Đã thanh toán ${formatMoment(quotation.paidAt)}`}
      </p>
      {quotation.note && <p className="text-body whitespace-pre-line text-fg-2">Ghi chú: {quotation.note}</p>}
    </div>
  )
}
