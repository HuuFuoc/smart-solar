import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Checkbox } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { PreferredTimeDialog } from '@/features/after-sales/PreferredTimeDialog'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ACK_NOTE_MAX } from '@/features/after-sales/pickupRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useAcknowledgePickupMutation, useBookEquipmentReturnMutation } from '@/hooks/useCustomerServiceRequests'
import { useAcknowledgeReturnMutation } from '@/hooks/useStructuredAfterSales'
import { ROUTES, withId } from '@/routes/paths'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Khách xem thiết bị kỹ thuật viên mang đi sửa, xác nhận đã giao theo phiếu nhận, hẹn một lần trả cho các thiết bị đã sẵn sàng
// (backend chỉ cho hẹn thiết bị có canBookReturn) và xác nhận đã nhận lại. Thiết bị không sửa được thì phải xác nhận đã nhận lại
// trước khi yêu cầu khép lại; thiết bị đã sửa / thay thì nghiệm thu ở khối hoàn thành của yêu cầu

const RETURN_KIND: Record<string, string> = {
  REPAIRED_ORIGINAL: 'thiết bị đã sửa',
  REPLACEMENT: 'thiết bị thay thế',
  UNREPAIRED_ORIGINAL: 'thiết bị chưa sửa được',
}

function ReturnState({ item }: { item: PickupItemView }) {
  const kind = (item.returnKind && RETURN_KIND[item.returnKind]) ?? 'thiết bị'
  if (item.handedBackAt && item.returnKind === 'UNREPAIRED_ORIGINAL')
    return (
      <p className="tnum text-body text-fg-2">
        Đã giao lại {kind} lúc {formatMoment(item.handedBackAt)}.
      </p>
    )
  if (item.reinstalledAt || item.status !== 'UNDER_REPAIR') return null
  if (item.returnBookedAt)
    return (
      <p className="tnum text-body text-fg-2">
        Bạn đã hẹn nhận {kind}
        {item.returnPreferredStartsAt ? ` lúc ${formatMoment(item.returnPreferredStartsAt)}` : ''}. Smart Solar đang xếp
        lịch.
      </p>
    )
  if (item.returnReadyAt) return <p className="text-body text-fg-2">{`Đã có ${kind}, chờ bạn hẹn ngày nhận.`}</p>
  return null
}

export function CustomerPickupPanel({ requestId, receipts }: { requestId: string; receipts: PickupReceiptView[] }) {
  const received = useAcknowledgeReturnMutation(requestId)
  const [returned, setReturned] = useState<PickupItemView | null>(null)
  const [done, setDone] = useState<string[]>([])
  const acknowledge = useAcknowledgePickupMutation()
  const [confirming, setConfirming] = useState<PickupReceiptView | null>(null)
  const book = useBookEquipmentReturnMutation(requestId)
  const [booking, setBooking] = useState(false)
  const bookable = receipts.flatMap((r) => r.items.filter((i) => i.canBookReturn))
  const [picked, setPicked] = useState<string[]>([])
  if (receipts.length === 0) return null
  const openBooking = () => {
    setPicked(bookable.map((i) => i.pickupItemId))
    setBooking(true)
  }
  return (
    <Panel id="pickups" className="scroll-mt-6">
      <PanelHeader title="Thiết bị mang đi sửa" description={`${receipts.length} phiếu nhận`} />
      <PanelBody>
        {bookable.length > 0 && (
          <Notice tone="info" className="mb-4">
            {bookable.length} thiết bị đã sẵn sàng trả.{' '}
            <Button icon="event" size="sm" variant="primary" className="ml-2" onClick={openBooking}>
              Hẹn ngày nhận thiết bị
            </Button>
          </Notice>
        )}
        <PickupReceiptList
          receipts={receipts}
          viewer="customer"
          contractHref={(id) => withId(ROUTES.customer.contract, id)}
          itemActions={(_, item) => (
            <>
              <ReturnState item={item} />
              {(item.status === 'RETURNED' || item.status === 'REPLACED' || item.handedBackAt) &&
                (item.returnAcknowledgedAt || done.includes(item.pickupItemId) ? (
                  <p className="text-body text-ok">Bạn đã xác nhận nhận lại thiết bị.</p>
                ) : (
                  <div className="pt-2">
                    {item.returnReceiptConfirmationRequired && (
                      <p className="mb-2 text-body text-danger">Cần bạn xác nhận đã nhận lại thiết bị chưa sửa được.</p>
                    )}
                    <Button
                      icon="task_alt"
                      size="sm"
                      variant={item.returnReceiptConfirmationRequired ? 'primary' : 'soft'}
                      onClick={() => setReturned(item)}
                    >
                      Xác nhận đã nhận lại thiết bị
                    </Button>
                  </div>
                ))}
            </>
          )}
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
      <PreferredTimeDialog
        open={booking}
        title="Hẹn ngày nhận thiết bị"
        icon="event"
        submitLabel="Gửi giờ hẹn"
        withNote
        limits={{ leadDays: 0, periodStartsAt: null, latestAt: null }}
        onClose={() => setBooking(false)}
        onSubmit={async (preferredStartsAt, note) => {
          if (picked.length === 0) throw new Error('Chọn ít nhất một thiết bị.')
          // Chọn hết thì gửi danh sách trống: backend lấy mọi thiết bị sẵn sàng chưa hẹn
          const all = picked.length === bookable.length
          await book.mutateAsync({ pickupItemIds: all ? [] : picked, preferredStartsAt, note })
          toast.success('Đã gửi giờ hẹn. Smart Solar sẽ xếp lịch và báo lại.')
          setBooking(false)
        }}
      >
        <p>
          Một buổi hẹn cho các thiết bị đã chọn. Giờ thật do Smart Solar xếp, khác giờ bạn chọn thì bạn xác nhận lại.
        </p>
        {bookable.length > 1 && (
          <fieldset className="mt-3 space-y-2">
            <legend className="mb-1 text-body font-medium text-fg">Thiết bị</legend>
            {bookable.map((i) => (
              <Checkbox
                key={i.pickupItemId}
                label={`${i.manufacturer} ${i.model}, serial ${i.replacement?.serialNumber ?? i.originalSerialNumber}`}
                checked={picked.includes(i.pickupItemId)}
                onChange={(e) =>
                  setPicked((ids) =>
                    e.target.checked ? [...ids, i.pickupItemId] : ids.filter((id) => id !== i.pickupItemId),
                  )
                }
              />
            ))}
          </fieldset>
        )}
      </PreferredTimeDialog>
    </Panel>
  )
}
