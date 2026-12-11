import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ACK_NOTE_MAX } from '@/features/after-sales/pickupRules'
import { useAcknowledgePickupMutation } from '@/hooks/useCustomerServiceRequests'
import { useAcknowledgeReturnMutation } from '@/hooks/useStructuredAfterSales'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Khách xem thiết bị kỹ thuật viên mang đi sửa, xác nhận đã giao theo phiếu nhận và đã nhận lại.
// shortcut: phiếu nhận không cho biết khách đã xác nhận nhận lại chưa nên mở lại trang nút vẫn còn (gửi lại không đổi gì), bỏ khi
// PickupItemView trả returnAcknowledgedAt

export function CustomerPickupPanel({ requestId, receipts }: { requestId: string; receipts: PickupReceiptView[] }) {
  const received = useAcknowledgeReturnMutation(requestId)
  const [returned, setReturned] = useState<PickupItemView | null>(null)
  const [done, setDone] = useState<string[]>([])
  const acknowledge = useAcknowledgePickupMutation()
  const [confirming, setConfirming] = useState<PickupReceiptView | null>(null)
  if (receipts.length === 0) return null
  return (
    <Panel id="pickups" className="scroll-mt-6">
      <PanelHeader title="Thiết bị mang đi sửa" description={`${receipts.length} phiếu nhận`} />
      <PanelBody>
        <PickupReceiptList
          receipts={receipts}
          itemActions={(_, item) =>
            (item.status === 'RETURNED' || item.status === 'REPLACED') &&
            (done.includes(item.pickupItemId) ? (
              <p className="text-body text-ok">Bạn đã xác nhận nhận lại thiết bị.</p>
            ) : (
              <div className="pt-2">
                <Button icon="task_alt" size="sm" variant="soft" onClick={() => setReturned(item)}>
                  Xác nhận đã nhận lại thiết bị
                </Button>
              </div>
            ))
          }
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
      <ReasonDialog
        open={returned !== null}
        title="Xác nhận đã nhận lại thiết bị?"
        description={
          returned &&
          (returned.repairOutcome === 'NOT_REPAIRED'
            ? `Thiết bị ${returned.returnedSerialNumber ?? returned.originalSerialNumber} được trả lại, chưa sửa được.`
            : `Thiết bị ${returned.returnedSerialNumber ?? returned.originalSerialNumber} đã về công trình.`)
        }
        label="Ghi chú"
        maxLength={ACK_NOTE_MAX}
        optional
        submitLabel="Xác nhận"
        icon="task_alt"
        onSubmit={async (note) => {
          await received.mutateAsync({ pickupItemId: returned!.pickupItemId, note: note.trim() })
          setDone((ids) => [...ids, returned!.pickupItemId])
          toast.success('Đã xác nhận nhận lại thiết bị.')
        }}
        onClose={() => setReturned(null)}
      />
    </Panel>
  )
}
