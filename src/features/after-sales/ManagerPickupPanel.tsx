import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, DateField, Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PhotoPick } from '@/features/after-sales/PhotoPick'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { failedPickupActions, pickupResolution, replacementEntitled } from '@/features/after-sales/structuredRules'
import {
  canApproveReplacement,
  canMarkReadyForReturn,
  canRecordNotRepaired,
  canRecordOutcome,
  canTrack,
  DISPOSITION_MAX,
  failedError,
  OUTCOME_NOTE_MAX,
  receivedBackError,
  REPLACEMENT_NAME_MAX,
  REPLACEMENT_REASON_MAX,
  REPLACEMENT_SPEC_MAX,
  replacementErrors,
  returnStateText,
  SERIAL_MAX,
  TRACKING_REF_MAX,
  trackingError,
  type FailedDraft,
  type ReplacementDraft,
  type ReplacementErrors,
} from '@/features/after-sales/pickupRules'
import { todayVn, vnDate, vnTimestamp } from '@/features/scheduling/schedulingDisplay'
import {
  useApproveReplacementMutation,
  useMarkReadyForReturnMutation,
  useRecordNotRepairedMutation,
  useRecordRepairedMutation,
  useUpdatePickupTrackingMutation,
} from '@/hooks/useManagerAfterSales'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import { useDiagnosisQuery, useUnrepairedReturnMutation } from '@/hooks/useStructuredAfterSales'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Thiết bị mang đi sửa. Quản trị ghi số theo dõi của hãng; quản lý ghi đã sửa xong, không sửa được và đăng ký thiết bị thay thế (chỉ
// quản lý thiết bị, không duyệt: backend 9b9a1c5 tự chốt quyền đổi mới miễn phí theo ngày báo lỗi khi ghi không sửa được). Được đổi thì
// thiết bị thay là đúng sản phẩm của thiết bị gốc; không được đổi thì cho trả lại nguyên trạng. Đề xuất thay
// có tính tiền đã bỏ (backend eaea35b, 410): khách muốn mua thiết bị mới thì kỹ thuật viên lập hợp đồng mua ở buổi trả, web chỉ theo dõi
// (khối Thông tin mua thiết bị thay thế). Đề xuất cũ đã trả tiền vẫn ghi được thiết bị thay. Thiết bị về công ty thì khách hẹn ngày trả,
// quản trị xếp buổi hẹn, kỹ thuật viên trả / lắp

type Dialog =
  | { kind: 'tracking'; receipt: PickupReceiptView }
  | {
      kind: 'repaired' | 'failed' | 'replacement' | 'purchased' | 'return'
      receipt: PickupReceiptView
      item: PickupItemView
    }

function FormDialog({
  title,
  pending,
  error,
  submitLabel,
  icon,
  onSubmit,
  onClose,
  children,
}: {
  title: string
  pending: boolean
  error: string | null
  submitLabel: string
  icon: string
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <ModalDialog open onOpenChange={(next) => !next && !pending && onClose()} dismissible={!pending} aria-label={title}>
      <DialogTitle>{title}</DialogTitle>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={pending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon={icon} variant="primary" disabled={pending} onClick={onSubmit}>
          {pending ? 'Đang gửi…' : submitLabel}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

/** Lệnh ghi: lỗi thì giữ hộp thoại và hiện lỗi, xong thì báo và đóng */
function useRun(onClose: () => void) {
  const [error, setError] = useState<string | null>(null)
  const run = async (action: () => Promise<unknown>, done: string) => {
    setError(null)
    try {
      await action()
      toast.success(done)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  return { error, setError, run }
}

function TrackingDialog({ receipt, onClose }: { receipt: PickupReceiptView; onClose: () => void }) {
  const save = useUpdatePickupTrackingMutation()
  const { error, setError, run } = useRun(onClose)
  const [reference, setReference] = useState(receipt.manufacturerReference ?? '')
  const [date, setDate] = useState(receipt.expectedReturnAt ? vnDate(receipt.expectedReturnAt) : '')
  const submit = () => {
    const expectedReturnAt = date ? vnTimestamp(date, '17:00') : null
    const problem = trackingError(reference, expectedReturnAt, receipt.pickedUpAt)
    if (problem) return setError(problem)
    void run(
      () => save.mutateAsync({ receiptId: receipt.receiptId, reference, expectedReturnAt, revision: receipt.revision }),
      'Đã lưu thông tin theo dõi.',
    )
  }
  return (
    <FormDialog
      title={`Theo dõi phiếu ${receipt.receiptNumber}`}
      pending={save.isPending}
      error={error}
      submitLabel="Lưu"
      icon="save"
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="Số theo dõi của hãng" htmlFor="tracking-ref" optional hint="Vd: số phiếu RMA">
        <Input
          id="tracking-ref"
          maxLength={TRACKING_REF_MAX}
          value={reference}
          onChange={(e) => setReference(e.target.value)}
        />
      </Field>
      <Field label="Dự kiến trả" htmlFor="tracking-date" optional>
        <DateField id="tracking-date" value={date} min={vnDate(receipt.pickedUpAt)} onChange={setDate} />
      </Field>
    </FormDialog>
  )
}

function RepairedDialog({
  item,
  receipt,
  onClose,
}: {
  item: PickupItemView
  receipt: PickupReceiptView
  onClose: () => void
}) {
  const save = useRecordRepairedMutation()
  const { error, setError, run } = useRun(onClose)
  const [date, setDate] = useState(todayVn())
  const [note, setNote] = useState('')
  const submit = () => {
    // Hôm nay thì để backend lấy giờ hiện tại
    const receivedBackAt = date && date !== todayVn() ? vnTimestamp(date, '17:00') : null
    const problem = !date ? 'Chọn ngày nhận về.' : receivedBackError(receivedBackAt, receipt.pickedUpAt)
    if (problem) return setError(problem)
    void run(
      () => save.mutateAsync({ pickupItemId: item.pickupItemId, receivedBackAt, note }),
      'Đã ghi sửa xong. Xếp buổi sửa để kỹ thuật viên lắp lại.',
    )
  }
  return (
    <FormDialog
      title={`Đã sửa xong thiết bị ${item.originalSerialNumber}`}
      pending={save.isPending}
      error={error}
      submitLabel="Ghi đã sửa xong"
      icon="check"
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="Ngày nhận về công ty" htmlFor="repaired-date" required>
        <DateField
          id="repaired-date"
          value={date}
          min={vnDate(receipt.pickedUpAt)}
          max={todayVn()}
          onChange={setDate}
        />
      </Field>
      <Field label="Ghi chú" htmlFor="repaired-note" optional>
        <Input id="repaired-note" maxLength={OUTCOME_NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormDialog>
  )
}

function FailedDialog({ item, onClose }: { item: PickupItemView; onClose: () => void }) {
  const save = useRecordNotRepairedMutation()
  const { error, setError, run } = useRun(onClose)
  const [draft, setDraft] = useState<FailedDraft>({ note: '', disposition: '', evidence: null })
  const set = (change: Partial<FailedDraft>) => setDraft((d) => ({ ...d, ...change }))
  const submit = () => {
    const problem = failedError(draft)
    if (problem) return setError(problem)
    void run(
      () => save.mutateAsync({ pickupItemId: item.pickupItemId, draft }),
      // Không sửa được không tự thành đổi mới: đổi miễn phí khi được bảo hành, không thì trả nguyên trạng
      'Đã ghi không sửa được. Hệ thống tự xét đổi mới miễn phí theo thông tin lúc báo lỗi.',
    )
  }
  return (
    <FormDialog
      title={`Không sửa được thiết bị ${item.originalSerialNumber}`}
      pending={save.isPending}
      error={error}
      submitLabel="Ghi không sửa được"
      icon="report"
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="sm:col-span-2">
        <PhotoPick
          label="Ảnh giấy của hãng hoặc xưởng"
          file={draft.evidence}
          onChange={(file) => set({ evidence: file })}
        />
      </div>
      <Field label="Thiết bị cũ đang ở đâu" htmlFor="failed-disposition" required className="sm:col-span-2">
        <Input
          id="failed-disposition"
          maxLength={DISPOSITION_MAX}
          placeholder="Vd: hãng giữ theo phiếu RMA-881"
          value={draft.disposition}
          onChange={(e) => set({ disposition: e.target.value })}
        />
      </Field>
      <Field label="Ghi chú" htmlFor="failed-note" optional className="sm:col-span-2">
        <Textarea
          id="failed-note"
          rows={2}
          maxLength={OUTCOME_NOTE_MAX}
          value={draft.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </Field>
    </FormDialog>
  )
}

function ReplacementDialog({
  item,
  purchased = false,
  onClose,
}: {
  item: PickupItemView
  /** Khách đã trả tiền thay thiết bị */
  purchased?: boolean
  onClose: () => void
}) {
  const catalog = useCatalogPickerQuery()
  const save = useApproveReplacementMutation()
  const { error, run } = useRun(onClose)
  const [draft, setDraft] = useState<ReplacementDraft>({
    free: !purchased,
    manufacturer: item.manufacturer,
    model: item.model,
    serialNumber: '',
    specifications: '',
    reason: '',
    evidence: null,
    readyForReturn: true,
  })
  const [errors, setErrors] = useState<ReplacementErrors>({})
  const set = (change: Partial<ReplacementDraft>) => setDraft((d) => ({ ...d, ...change }))
  const submit = () => {
    const found = replacementErrors(draft, item)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    void run(
      () => save.mutateAsync({ pickupItemId: item.pickupItemId, draft }),
      draft.readyForReturn
        ? 'Đã đăng ký thiết bị thay thế. Khách được báo để hẹn ngày lắp.'
        : 'Đã đăng ký thiết bị thay thế. Thiết bị về công ty thì bấm "Đã về, sẵn sàng trả".',
    )
  }
  const text = (key: 'manufacturer' | 'model' | 'serialNumber', label: string, max: number) => (
    <Field label={label} htmlFor={`replacement-${key}`} required error={errors[key]}>
      <Input
        id={`replacement-${key}`}
        maxLength={max}
        value={draft[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  )
  return (
    <FormDialog
      title={`Đăng ký thiết bị thay thế cho ${item.originalSerialNumber}`}
      pending={save.isPending}
      error={error}
      submitLabel="Đăng ký thiết bị thay thế"
      icon="published_with_changes"
      onSubmit={submit}
      onClose={onClose}
    >
      {purchased && (
        <Field
          label="Sản phẩm đã bán"
          htmlFor="replacement-product"
          optional
          hint="Không chọn thì thiết bị mới không có bảo hành của hãng."
          className="sm:col-span-2"
        >
          <Select
            id="replacement-product"
            value={draft.productId ?? ''}
            onChange={(e) => {
              const product = catalog.data?.items?.find((p) => p.id === e.target.value)
              set({
                productId: e.target.value,
                ...(product?.brand ? { manufacturer: product.brand } : {}),
                ...(product?.model ? { model: product.model } : {}),
              })
            }}
          >
            <option value="">{catalog.isPending ? 'Đang tải danh mục…' : 'Không chọn'}</option>
            {(catalog.data?.items ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.sku ? ` (${p.sku})` : ''}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {purchased ? (
        <>
          {text('manufacturer', 'Hãng', REPLACEMENT_NAME_MAX)}
          {text('model', 'Model', REPLACEMENT_NAME_MAX)}
        </>
      ) : (
        <Field label="Sản phẩm thay thế" className="sm:col-span-2">
          <p className="text-body text-fg">
            {item.manufacturer} {item.model}
          </p>
          <p className="text-meta text-fg-2">
            Đổi mới miễn phí là đúng sản phẩm danh mục của thiết bị gốc; hãng và model lấy theo danh mục.
          </p>
        </Field>
      )}
      {text('serialNumber', 'Serial', SERIAL_MAX)}
      <Field label="Thông số" htmlFor="replacement-spec" required error={errors.specifications}>
        <Input
          id="replacement-spec"
          maxLength={REPLACEMENT_SPEC_MAX}
          placeholder="Vd: 550 W mono"
          value={draft.specifications}
          onChange={(e) => set({ specifications: e.target.value })}
        />
      </Field>
      <Field label="Lý do" htmlFor="replacement-reason" optional error={errors.reason} className="sm:col-span-2">
        <Input
          id="replacement-reason"
          maxLength={REPLACEMENT_REASON_MAX}
          value={draft.reason}
          onChange={(e) => set({ reason: e.target.value })}
        />
      </Field>
      <div className="sm:col-span-2">
        <PhotoPick
          label="Ảnh giấy thay thế của hãng"
          file={draft.evidence}
          onChange={(file) => set({ evidence: file })}
        />
        {errors.evidence && (
          <p role="alert" className="mt-1 text-meta text-danger">
            {errors.evidence}
          </p>
        )}
      </div>
      <div className="sm:col-span-2">
        <Checkbox
          label="Thiết bị thay đã về công ty, sẵn sàng lắp"
          checked={draft.readyForReturn ?? true}
          onChange={(e) => set({ readyForReturn: e.target.checked })}
        />
      </div>
    </FormDialog>
  )
}

export function ManagerPickupPanel({ request, role }: { request: ServiceRequestView; role: 'manager' | 'admin' }) {
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const diagnosis = useDiagnosisQuery(request.requestId)
  const giveBack = useUnrepairedReturnMutation(request.requestId)
  const ready = useMarkReadyForReturnMutation()
  const manager = role === 'manager'
  const factsOf = (r: PickupReceiptView, item: PickupItemView) => {
    const history = pickupResolution(request.history, r, item)
    const resolution = {
      ...history,
      returnAuthorized: Boolean(item.unrepairedReturnAuthorizedAt) || history.returnAuthorized,
    }
    // Backend tự chốt quyền đổi mới miễn phí (9b9a1c5: replacementFunding WARRANTY khi được đổi); máy chủ cũ không có ô này thì
    // đoán theo phạm vi miễn phí như trước
    const entitled =
      item.replacementFunding === 'WARRANTY' || item.replacementBlocker === 'AWAITING_REPLACEMENT_DEVICE'
        ? true
        : 'replacementEligibilityResult' in item
          ? item.replacementEligibilityResult === 'ELIGIBLE'
          : replacementEntitled(
              item.coverage,
              diagnosis.data?.find((d) => d.itemId === item.serviceItemId),
            )
    return { resolution, entitled, actions: failedPickupActions(r, item, resolution, entitled, request.items) }
  }
  const markReady = async (item: PickupItemView) => {
    try {
      await ready.mutateAsync(item.pickupItemId)
      toast.success('Đã ghi thiết bị về công ty. Khách được báo để hẹn ngày trả.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  const receipts = request.equipmentPickups ?? []
  if (receipts.length === 0) return null
  const close = () => setDialog(null)
  return (
    <Panel id="pickups" className="scroll-mt-6">
      <PanelHeader title="Thiết bị mang đi sửa" description={`${receipts.length} phiếu nhận`} />
      <PanelBody>
        <PickupReceiptList
          receipts={receipts}
          contractHref={(id) => withId(manager ? ROUTES.manage.contract : ROUTES.admin.contract, id)}
          receiptActions={(r) =>
            !manager &&
            canTrack(r) && (
              <Button
                icon="edit_note"
                size="sm"
                variant="soft"
                onClick={() => setDialog({ kind: 'tracking', receipt: r })}
              >
                Cập nhật theo dõi
              </Button>
            )
          }
          itemActions={(r, item) => {
            const { resolution, entitled, actions } = factsOf(r, item)
            // Chỉ đăng ký được sau khi đã ghi không sửa được (backend chốt quyền đổi lúc đó)
            const covered = entitled && canApproveReplacement(r, item) && item.repairOutcome === 'NOT_REPAIRED'
            const returnState = returnStateText(item)
            const canReady = canMarkReadyForReturn(r, item)
            return (
              <>
                {returnState && <p className="text-body text-fg-2">{returnState}</p>}
                {item.unrepairedReturnReason && (
                  <p className="text-meta text-fg-2">Lý do trả nguyên trạng: {item.unrepairedReturnReason}</p>
                )}
                {item.replacement && item.replacementFunding && (
                  <p className="text-meta text-fg-2">
                    {item.replacementFunding === 'WARRANTY' ? 'Đổi mới miễn phí theo bảo hành' : 'Thay có tính tiền'}
                  </p>
                )}
                {manager &&
                  (canRecordNotRepaired(r, item) || canReady || covered || Object.values(actions).some(Boolean)) && (
                    <div className="flex flex-wrap gap-3 pt-2">
                      {canRecordOutcome(r, item) && (
                        <Button
                          icon="check"
                          size="sm"
                          variant="primary"
                          onClick={() => setDialog({ kind: 'repaired', receipt: r, item })}
                        >
                          Đã sửa xong
                        </Button>
                      )}
                      {canRecordNotRepaired(r, item) && (
                        <Button
                          icon="report"
                          size="sm"
                          variant="danger"
                          onClick={() => setDialog({ kind: 'failed', receipt: r, item })}
                        >
                          Không sửa được
                        </Button>
                      )}
                      {canReady && (
                        <Button
                          icon="inventory"
                          size="sm"
                          variant="info"
                          disabled={ready.isPending}
                          onClick={() => void markReady(item)}
                        >
                          Đã về, sẵn sàng trả
                        </Button>
                      )}
                      {(covered || actions.purchasedReplacement) && (
                        <Button
                          icon="published_with_changes"
                          size="sm"
                          variant="info"
                          onClick={() => setDialog({ kind: covered ? 'replacement' : 'purchased', receipt: r, item })}
                        >
                          {covered ? 'Đăng ký thiết bị thay thế' : 'Đăng ký thiết bị thay (khách đã trả)'}
                        </Button>
                      )}
                      {actions.returnUnrepaired && (
                        <Button
                          icon="undo"
                          size="sm"
                          variant="warn"
                          onClick={() => setDialog({ kind: 'return', receipt: r, item })}
                        >
                          Cho trả lại nguyên trạng
                        </Button>
                      )}
                    </div>
                  )}
                {item.status === 'UNDER_REPAIR' &&
                  resolution.replacementItemId &&
                  !resolution.returnAuthorized &&
                  !item.replacement &&
                  !actions.purchasedReplacement && (
                    <Notice tone="info">
                      Có đề xuất thay có tính tiền từ trước. Khách đồng ý và trả tiền xong mới ghi được thiết bị thay
                      thế.
                    </Notice>
                  )}
                {resolution.financial === 'UNRESOLVED' && (
                  <Notice tone="warn">
                    Khách đã trả tiền sửa nhưng không sửa được. Thoả thuận tài chính với khách làm ngoài hệ thống.
                  </Notice>
                )}
                {/* Quy trình hoàn tiền cũ đã bỏ (backend 41c6517): chỉ còn đọc lại kết quả đã ghi */}
                {resolution.financial && resolution.financial !== 'UNRESOLVED' && (
                  <p className="text-body text-fg-2">
                    Ghi nhận tài chính cũ:{' '}
                    {resolution.financial === 'REVIEW'
                      ? 'cần xem xét tài chính'
                      : resolution.financial === 'REFUND_DUE'
                        ? 'có khoản phải hoàn'
                        : 'không phải hoàn'}
                  </p>
                )}
              </>
            )
          }}
        />
      </PanelBody>
      {dialog?.kind === 'tracking' && <TrackingDialog receipt={dialog.receipt} onClose={close} />}
      {dialog?.kind === 'repaired' && <RepairedDialog item={dialog.item} receipt={dialog.receipt} onClose={close} />}
      {dialog?.kind === 'failed' && <FailedDialog item={dialog.item} onClose={close} />}
      {(dialog?.kind === 'replacement' || dialog?.kind === 'purchased') && (
        <ReplacementDialog item={dialog.item} purchased={dialog.kind === 'purchased'} onClose={close} />
      )}
      <ReasonDialog
        open={dialog?.kind === 'return'}
        title="Cho trả lại nguyên trạng?"
        description="Thiết bị được ghi sẵn sàng trả và khách hẹn ngày nhận lại; đề xuất thay cũ đang chờ khách cũng đóng. Khách muốn mua thiết bị mới thì kỹ thuật viên lập hợp đồng mua ở buổi trả."
        submitLabel="Cho trả lại"
        icon="undo"
        variant="warn"
        onSubmit={async (reason) => {
          if (dialog?.kind !== 'return') return
          await giveBack.mutateAsync({ pickupItemId: dialog.item.pickupItemId, reason })
          toast.success('Đã cho trả lại thiết bị nguyên trạng')
        }}
        onClose={close}
      />
    </Panel>
  )
}
