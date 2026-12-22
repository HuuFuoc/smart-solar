import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { SerialPhotosDialog } from '@/features/after-sales/SerialPhotosDialog'
import {
  CANCEL_REASON_MAX,
  canOfferPickupPurchase,
  canTryUnrepairedReturn,
  expectedReturnSerial,
  openPurchaseOf,
  pickupAwaitingCustomer,
  returnableItems,
} from '@/features/after-sales/pickupRules'
import {
  changesError,
  changesRequiredOf,
  damageWriteErrorText,
  emptyChanges,
  openedPurchaseNext,
  purchaseNext,
  surveyRequiredDetails,
  type ChangesDraft,
} from '@/features/after-sales/damagedDeviceRules'
import { ChangesField, PurchaseNextLink, SurveyRequiredNotice } from '@/features/after-sales/ReplacementPurchaseParts'
import { ErrorLine } from '@/features/installation-projects/formParts'
import {
  useCancelPickupMutation,
  useReturnPickupItemMutation,
  useStartPickupPurchaseMutation,
} from '@/hooks/useTechnicianAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Thiết bị mang đi sửa trong buổi sửa / làm lại. Kỹ thuật viên không lập phiếu nhận mới trên web nữa; khối chỉ hiện khi đã có
// phiếu nhận để rút phiếu khách chưa xác nhận và lắp lại thiết bị đã về. Thiết bị sửa không được thì khách có thể mua thiết bị mới
// thay thế theo hợp đồng mới (backend 75ce204, dc7dc5a): xác nhận rõ có cần thay đổi không, mở lần mua (cả ở buổi trả đã báo cáo), rồi
// sang thẳng báo giá bằng biên bản khảo sát gốc, không lịch khảo sát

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
          itemActions={(r, item) => (
            <>
              <PickupPurchaseAction visit={visit} receipt={r} item={item} />
              {canTryUnrepairedReturn(visit, r, item) ? (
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
              )}
            </>
          )}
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

/**
 * Khách đồng ý mua thiết bị mới thay thiết bị sửa không được. Hỏi lại một lần trước khi mở (không có lựa chọn mặc định). Lần mua đang mở
 * thì chỉ có nút mở lại màn khảo sát của lần đó, không mở thêm
 */
function PickupPurchaseAction({
  visit,
  receipt,
  item,
}: {
  visit: TechnicianVisitView
  receipt: PickupReceiptView
  item: PickupItemView
}) {
  const start = useStartPickupPurchaseMutation()
  const sending = useRef(false)
  const [confirming, setConfirming] = useState(false)
  const [changes, setChanges] = useState<ChangesDraft>(emptyChanges)
  const [error, setError] = useState<string | null>(null)
  const [surveyRequired, setSurveyRequired] = useState<{ reasons: string[]; missing: string[] } | null>(null)
  const open = openPurchaseOf(item)

  if (open)
    return purchaseNext(open) ? (
      <div className="pt-2">
        <PurchaseNextLink next={purchaseNext(open)} visitId={visit.visitId} />
      </div>
    ) : null
  if (!canOfferPickupPurchase(visit, receipt, item)) return null

  async function agree() {
    const problem = changesError(changes)
    if (problem) return setError(problem)
    if (sending.current) return
    sending.current = true
    setError(null)
    setSurveyRequired(null)
    try {
      // Gửi lại khi mạng lỗi là an toàn: backend trả lần mua đang mở (created false), không mở thêm
      const done = await start.mutateAsync({
        visitId: visit.visitId,
        pickupItemId: item.pickupItemId,
        body: { changesRequired: changesRequiredOf(changes) },
      })
      setConfirming(false)
      const next = openedPurchaseNext(done)
      toast.success(done.created ? 'Đã mở mua thiết bị thay thế.' : 'Thiết bị đã có lần mua đang mở, không mở thêm.', {
        description:
          next?.kind === 'legacy-survey'
            ? 'Lần mua cũ còn chờ lịch khảo sát: mở lịch đó để dùng biên bản khảo sát gốc.'
            : 'Dùng biên bản khảo sát gốc, không khảo sát lại. Lập báo giá thiết bị thay thế.',
      })
    } catch (e) {
      if (isApiError(e) && e.code === 'AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED') {
        setConfirming(false)
        setSurveyRequired(surveyRequiredDetails(e.details))
      } else setError((isApiError(e) ? damageWriteErrorText(e.code) : null) ?? errorMessage(e))
    } finally {
      sending.current = false
    }
  }

  return (
    <div className="space-y-2 pt-2">
      {confirming ? (
        <Notice tone="warn" title="Khách đồng ý mua thiết bị mới?">
          Thiết bị mới thuộc hợp đồng mới, khách trả đủ giá; bảo hành và gói của hợp đồng cũ không chuyển sang. Thiết bị
          cũ {item.originalSerialNumber} chỉ thành Đã thay khi khách nghiệm thu thiết bị mới.
          <span className="mt-3 block">
            <ChangesField
              name={`pickup-changes-${item.pickupItemId}`}
              value={changes}
              disabled={start.isPending}
              onChange={(next) => {
                setChanges(next)
                setError(null)
              }}
            />
          </span>
          <span className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={start.isPending} onClick={() => setConfirming(false)}>
              Thôi
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon="check_circle"
              disabled={start.isPending}
              onClick={() => void agree()}
            >
              {start.isPending ? 'Đang mở…' : 'Khách đồng ý, mở mua'}
            </Button>
          </span>
        </Notice>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button icon="shopping_cart" size="sm" variant="soft" onClick={() => setConfirming(true)}>
            Khách mua thiết bị mới
          </Button>
          <span className="text-meta text-fg-2">
            Không sửa được: khách có thể mua thiết bị thay thế theo hợp đồng mới.
          </span>
        </div>
      )}
      {surveyRequired && !confirming && <SurveyRequiredNotice {...surveyRequired} />}
      <ErrorLine message={error} />
    </div>
  )
}
