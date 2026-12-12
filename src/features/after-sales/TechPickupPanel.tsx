import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { SerialPhotosDialog } from '@/features/after-sales/SerialPhotosDialog'
import {
  CANCEL_REASON_MAX,
  canTryUnrepairedReturn,
  expectedReturnSerial,
  pickupAwaitingCustomer,
  returnableItems,
} from '@/features/after-sales/pickupRules'
import { useCancelPickupMutation, useReturnPickupItemMutation } from '@/hooks/useTechnicianAfterSales'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Thiết bị mang đi sửa trong buổi sửa / làm lại. Kỹ thuật viên không lập phiếu nhận mới trên web nữa; khối chỉ hiện khi đã có
// phiếu nhận để rút phiếu khách chưa xác nhận và lắp lại thiết bị đã về

export function TechPickupPanel({ visit, receipts }: { visit: TechnicianVisitView; receipts: PickupReceiptView[] }) {
  const cancel = useCancelPickupMutation()
  const giveBack = useReturnPickupItemMutation()
  const [cancelling, setCancelling] = useState<PickupReceiptView | null>(null)
  const [returning, setReturning] = useState<PickupItemView | null>(null)

  const unrepaired = returning?.repairOutcome === 'NOT_REPAIRED'
  const returnable = returnableItems(visit, receipts)
  const returnableIds = new Set(returnable.map((x) => x.item.pickupItemId))
  const waiting = pickupAwaitingCustomer(receipts, visit.visitId)
  if (receipts.length === 0) return null

  return (
    <Panel id="visit-pickups" className="scroll-mt-6">
      <PanelHeader title="Thiết bị mang đi sửa" description={`${receipts.length} phiếu nhận`} />
      <PanelBody className="space-y-4">
        {waiting && (
          <Notice tone="warn">
            Khách cần xác nhận phiếu nhận trên điện thoại hoặc web của họ. Xác nhận xong bạn mới gửi được báo cáo; không
            mang đi nữa thì rút phiếu.
          </Notice>
        )}
        {returnable.length > 0 && (
          <Notice tone="danger">
            Có {returnable.length} thiết bị đã về chờ lắp lại. Gõ đúng serial trên tem khi lắp.
          </Notice>
        )}
        <PickupReceiptList
          receipts={receipts}
          receiptActions={(r) =>
            r.visitId === visit.visitId &&
            r.status === 'PENDING_ACKNOWLEDGEMENT' && (
              <Button icon="undo" size="sm" variant="warn" onClick={() => setCancelling(r)}>
                Rút phiếu
              </Button>
            )
          }
          itemActions={(r, item) =>
            canTryUnrepairedReturn(visit, r, item) ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button icon="undo" size="sm" variant="warn" onClick={() => setReturning(item)}>
                  Trả lại nguyên trạng
                </Button>
                <span className="text-meta text-fg-2">Giao lại cho khách, không lắp lại. Gõ đúng serial gốc.</span>
              </div>
            ) : (
              returnableIds.has(item.pickupItemId) && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button icon="build" size="sm" variant="primary" onClick={() => setReturning(item)}>
                    Lắp lại thiết bị
                  </Button>
                  <span className="text-meta text-fg-2">Serial cần thấy: {expectedReturnSerial(item)}</span>
                </div>
              )
            )
          }
        />
      </PanelBody>

      <ReasonDialog
        open={cancelling !== null}
        title="Rút phiếu nhận?"
        description="Thiết bị ở lại công trình. Khách không cần xác nhận nữa."
        maxLength={CANCEL_REASON_MAX}
        submitLabel="Rút phiếu"
        icon="undo"
        variant="warn"
        onSubmit={async (reason) => {
          await cancel.mutateAsync({ visitId: visit.visitId, receiptId: cancelling!.receiptId, reason })
          toast.success('Đã rút phiếu nhận.')
        }}
        onClose={() => setCancelling(null)}
      />
      {returning && (
        <SerialPhotosDialog
          title={unrepaired ? 'Trả lại thiết bị nguyên trạng' : 'Lắp lại thiết bị'}
          intro={
            returning.repairOutcome === 'REPLACED_BY_MANUFACTURER'
              ? `Lắp thiết bị thay thế ${returning.replacement?.manufacturer ?? ''} ${returning.replacement?.model ?? ''}, serial ${expectedReturnSerial(returning)}.`
              : unrepaired
                ? `Thiết bị chưa sửa được, trả cho khách, serial ${returning.originalSerialNumber}.`
                : `Lắp lại thiết bị cũ, serial ${returning.originalSerialNumber}.`
          }
          submitLabel={unrepaired ? 'Xác nhận đã trả' : 'Xác nhận đã lắp'}
          icon="build"
          withNote
          onSubmit={async (draft) => {
            await giveBack.mutateAsync({ visitId: visit.visitId, pickupItemId: returning.pickupItemId, draft })
            toast.success(
              unrepaired
                ? 'Đã ghi trả lại thiết bị. Hạng mục này đóng, không báo kết quả.'
                : 'Đã ghi lắp lại thiết bị. Báo kết quả hạng mục này trong báo cáo công việc.',
            )
          }}
          onClose={() => setReturning(null)}
        />
      )}
    </Panel>
  )
}
