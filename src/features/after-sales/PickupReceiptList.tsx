import type { ReactNode } from 'react'
import { Badge } from '@/components/common/ui/badge'
import { KeyValueList, type KV } from '@/components/common/ui/lists'
import { ReplacementPurchaseFacts } from '@/features/after-sales/ReplacementPurchaseFacts'
import { destinationLabel, pickupItemState, receiptStatusMeta } from '@/features/after-sales/pickupRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Phiếu nhận thiết bị mang đi sửa, chỉ để xem; mỗi vai trò gắn nút của mình vào phiếu và từng thiết bị

function receiptFacts(r: PickupReceiptView): KV[] {
  const facts: KV[] = [
    { k: 'Nơi sửa', v: `${destinationLabel(r.destinationType)}: ${r.destinationName}` },
    { k: 'Ngày mang đi', v: formatMoment(r.pickedUpAt) },
  ]
  if (r.technicianName) facts.push({ k: 'Kỹ thuật viên', v: r.technicianName })
  if (r.expectedReturnAt) facts.push({ k: 'Dự kiến trả', v: formatMoment(r.expectedReturnAt) })
  if (r.manufacturerReference) facts.push({ k: 'Số theo dõi của hãng', v: r.manufacturerReference })
  if (r.customerAcknowledgedAt) facts.push({ k: 'Khách xác nhận lúc', v: formatMoment(r.customerAcknowledgedAt) })
  if (r.customerAcknowledgementNote) facts.push({ k: 'Ghi chú của khách', v: r.customerAcknowledgementNote })
  if (r.notes) facts.push({ k: 'Ghi chú', v: r.notes })
  if (r.cancellationReason) facts.push({ k: 'Lý do rút phiếu', v: r.cancellationReason })
  return facts
}

function ItemDetail({ item }: { item: PickupItemView }) {
  return (
    <>
      <p className="text-body text-fg-2">Tình trạng bên ngoài: {item.physicalCondition}</p>
      <p className="text-body text-fg-2">Lỗi: {item.reportedFault}</p>
      {item.progressNote && <p className="text-body text-fg-2">Ghi chú của quản lý: {item.progressNote}</p>}
      {item.originalDisposition && <p className="text-body text-fg-2">Thiết bị cũ: {item.originalDisposition}</p>}
      {item.replacement && (
        <p className="text-body text-fg">
          Thiết bị thay thế: {item.replacement.manufacturer} {item.replacement.model}, serial{' '}
          <span className="tnum">{item.replacement.serialNumber}</span>
        </p>
      )}
      {item.reinstalledAt && (
        <p className="tnum text-body text-fg-2">
          {item.repairOutcome === 'NOT_REPAIRED' ? 'Trả lại' : 'Lắp lại'} lúc {formatMoment(item.reinstalledAt)}, serial{' '}
          {item.returnedSerialNumber}
        </p>
      )}
    </>
  )
}

export function PickupReceiptList({
  receipts,
  receiptActions,
  itemActions,
  viewer = 'staff',
  contractHref,
}: {
  receipts: PickupReceiptView[]
  receiptActions?: (receipt: PickupReceiptView) => ReactNode
  itemActions?: (receipt: PickupReceiptView, item: PickupItemView) => ReactNode
  /** Ai đang xem: nhãn trạng thái của khối mua thiết bị thay thế theo người xem */
  viewer?: 'staff' | 'customer'
  /** Link chi tiết hợp đồng mua thiết bị thay thế mà vai trò này được mở */
  contractHref?: (contractId: string) => string
}) {
  return (
    <ul className="divide-y divide-line">
      {[...receipts].reverse().map((r) => {
        const status = receiptStatusMeta(r.status)
        const actions = receiptActions?.(r)
        return (
          <li key={r.receiptId} className="space-y-3 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="tnum text-body font-semibold text-fg">Phiếu {r.receiptNumber}</p>
              <Badge tone={status.tone}>{status.label}</Badge>
              <span className="text-meta text-fg-2">{r.itemCount} thiết bị</span>
            </div>
            <KeyValueList items={receiptFacts(r)} columns={2} />
            <ul className="space-y-3">
              {r.items.map((item) => {
                const state = pickupItemState(item, r)
                return (
                  <li key={item.pickupItemId} className="space-y-1 rounded-container border border-line p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-body font-medium text-fg">
                        {item.manufacturer} {item.model}, serial{' '}
                        <span className="tnum">{item.originalSerialNumber}</span>
                      </p>
                      <Badge tone={state.tone}>{state.label}</Badge>
                    </div>
                    <ItemDetail item={item} />
                    {itemActions?.(r, item)}
                    {item.replacementPurchase && (
                      <ReplacementPurchaseFacts
                        purchase={item.replacementPurchase}
                        viewer={viewer}
                        contractHref={contractHref}
                      />
                    )}
                  </li>
                )
              })}
            </ul>
            {actions}
          </li>
        )
      })}
    </ul>
  )
}
