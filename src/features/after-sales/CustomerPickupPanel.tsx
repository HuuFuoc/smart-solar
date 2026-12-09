import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ACK_NOTE_MAX } from '@/features/after-sales/pickupRules'
import { useAcknowledgePickupMutation } from '@/hooks/useCustomerServiceRequests'
import type { PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Khách xem thiết bị kỹ thuật viên mang đi sửa và xác nhận đã giao theo phiếu nhận

export function CustomerPickupPanel({ receipts }: { receipts: PickupReceiptView[] }) {
  const acknowledge = useAcknowledgePickupMutation()
  const [confirming, setConfirming] = useState<PickupReceiptView | null>(null)
  if (receipts.length === 0) return null
  return (
    <Panel id="pickups" className="scroll-mt-6">
      <PanelHeader title="Thiết bị mang đi sửa" description={`${receipts.length} phiếu nhận`} />
      <PanelBody>
        <PickupReceiptList
          receipts={receipts}
          receiptActions={(r) =>
            r.status === 'PENDING_ACKNOWLEDGEMENT' && (
              <div className="flex flex-wrap items-center gap-3">
                <Button icon="task_alt" variant="primary" onClick={() => setConfirming(r)}>
                  Xác nhận đã giao thiết bị
                </Button>
                <span className="text-body text-fg-2">Kiểm đúng serial và tình trạng trước khi xác nhận.</span>
              </div>
            )
          }
        />
      </PanelBody>
      <ReasonDialog
        open={confirming !== null}
        title="Xác nhận đã giao thiết bị?"
        description={
          confirming &&
          `Bạn giao ${confirming.itemCount} thiết bị cho kỹ thuật viên mang đi theo phiếu ${confirming.receiptNumber}.`
        }
        label="Ghi chú"
        maxLength={ACK_NOTE_MAX}
        optional
        submitLabel="Xác nhận"
        icon="task_alt"
        onSubmit={async (note) => {
          await acknowledge.mutateAsync({ receiptId: confirming!.receiptId, note: note.trim() || null })
          toast.success('Đã xác nhận. Smart Solar sẽ báo khi thiết bị được lắp lại.')
        }}
        onClose={() => setConfirming(null)}
      />
    </Panel>
  )
}
