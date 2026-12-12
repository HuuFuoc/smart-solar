import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { DateField, Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { PhotoPick } from '@/features/after-sales/PhotoPick'
import { PickupReceiptList } from '@/features/after-sales/PickupReceiptList'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { failedPickupActions, pickupResolution, replacementEntitled } from '@/features/after-sales/structuredRules'
import {
  canApproveReplacement,
  canRecordOutcome,
  canTrack,
  DISPOSITION_MAX,
  failedError,
  isWarrantyCoverage,
  OUTCOME_NOTE_MAX,
  receivedBackError,
  REPLACEMENT_NAME_MAX,
  REPLACEMENT_REASON_MAX,
  REPLACEMENT_SPEC_MAX,
  replacementErrors,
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
  useRecordNotRepairedMutation,
  useRecordRepairedMutation,
  useUpdatePickupTrackingMutation,
} from '@/hooks/useManagerAfterSales'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import {
  useChargeableReplacementMutation,
  useDiagnosisQuery,
  useUnrepairedReturnMutation,
} from '@/hooks/useStructuredAfterSales'
import { errorMessage } from '@/services/api/errors'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'

// Thiết bị mang đi sửa. Quản trị ghi số theo dõi của hãng; quản lý ghi đã sửa xong, không sửa được, duyệt thiết bị thay thế. Sửa không
// được mà bảo hành không gồm đổi thiết bị thì quản lý đề xuất thay có tính tiền, hoặc cho trả lại nguyên trạng khi khách không thay.
// Kỹ thuật viên lắp lại ở buổi sửa xếp sau khi thiết bị về

type Dialog =
  | { kind: 'tracking'; receipt: PickupReceiptView }
  | {
      kind: 'repaired' | 'failed' | 'replacement' | 'purchased' | 'propose' | 'return'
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
      // Chỉ hạng mục bảo hành mới chờ thiết bị thay thế
      isWarrantyCoverage(item.coverage)
        ? 'Đã ghi không sửa được. Duyệt thiết bị thay thế khi có.'
        : 'Đã ghi không sửa được.',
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
    manufacturer: item.manufacturer,
    model: item.model,
    serialNumber: '',
    specifications: '',
    reason: '',
    evidence: null,
  })
  const [errors, setErrors] = useState<ReplacementErrors>({})
  const set = (change: Partial<ReplacementDraft>) => setDraft((d) => ({ ...d, ...change }))
  const submit = () => {
    const found = replacementErrors(draft, item)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    void run(
      () => save.mutateAsync({ pickupItemId: item.pickupItemId, draft }),
      'Đã duyệt thiết bị thay thế. Xếp buổi sửa để kỹ thuật viên lắp.',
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
      title={`Thiết bị thay cho ${item.originalSerialNumber}`}
      pending={save.isPending}
      error={error}
      submitLabel="Duyệt thiết bị thay thế"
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
      {text('manufacturer', 'Hãng', REPLACEMENT_NAME_MAX)}
      {text('model', 'Model', REPLACEMENT_NAME_MAX)}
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
      <Field label="Lý do" htmlFor="replacement-reason" required error={errors.reason} className="sm:col-span-2">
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
    </FormDialog>
  )
}

export function ManagerPickupPanel({ request, role }: { request: ServiceRequestView; role: 'manager' | 'admin' }) {
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const diagnosis = useDiagnosisQuery(request.requestId)
  const propose = useChargeableReplacementMutation(request.requestId)
  const giveBack = useUnrepairedReturnMutation(request.requestId)
  const manager = role === 'manager'
  const factsOf = (r: PickupReceiptView, item: PickupItemView) => {
    const resolution = pickupResolution(request.history, r, item)
    const entitled = replacementEntitled(
      item.coverage,
      diagnosis.data?.find((d) => d.itemId === item.serviceItemId),
    )
    return { resolution, entitled, actions: failedPickupActions(r, item, resolution, entitled, request.items) }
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
            const covered = entitled && canApproveReplacement(r, item)
            return (
              <>
                {manager && (canRecordOutcome(r, item) || covered || Object.values(actions).some(Boolean)) && (
                  <div className="flex flex-wrap gap-3 pt-2">
                    {canRecordOutcome(r, item) && (
                      <>
                        <Button
                          icon="check"
                          size="sm"
                          variant="primary"
                          onClick={() => setDialog({ kind: 'repaired', receipt: r, item })}
                        >
                          Đã sửa xong
                        </Button>
                        <Button
                          icon="report"
                          size="sm"
                          variant="danger"
                          onClick={() => setDialog({ kind: 'failed', receipt: r, item })}
                        >
                          Không sửa được
                        </Button>
                      </>
                    )}
                    {(covered || actions.purchasedReplacement) && (
                      <Button
                        icon="published_with_changes"
                        size="sm"
                        variant="info"
                        onClick={() => setDialog({ kind: covered ? 'replacement' : 'purchased', receipt: r, item })}
                      >
                        Duyệt thiết bị thay thế
                      </Button>
                    )}
                    {actions.propose && (
                      <Button
                        icon="request_quote"
                        size="sm"
                        variant="primary"
                        onClick={() => setDialog({ kind: 'propose', receipt: r, item })}
                      >
                        Đề xuất thay có tính tiền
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
                {item.status === 'UNDER_REPAIR' && resolution.returnAuthorized && (
                  <Notice tone="info">Đã cho trả lại nguyên trạng. Xếp buổi sửa để kỹ thuật viên trả thiết bị.</Notice>
                )}
                {item.status === 'UNDER_REPAIR' &&
                  resolution.replacementItemId &&
                  !resolution.returnAuthorized &&
                  !item.replacement &&
                  !actions.purchasedReplacement && (
                    <Notice tone="info">
                      Đã đề xuất thay có tính tiền. Khách đồng ý và trả tiền xong mới ghi được thiết bị thay thế.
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
                    Ghi nhận cũ:{' '}
                    {resolution.financial === 'REVIEW'
                      ? 'chuyển xét tài chính'
                      : resolution.financial === 'REFUND_DUE'
                        ? 'đã lập khoản hoàn cho khách'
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
        open={dialog?.kind === 'propose'}
        title="Đề xuất thay thiết bị có tính tiền?"
        description="Thêm một hạng mục thay thiết bị vào yêu cầu. Khách nhận báo giá, đồng ý và trả tiền xong mới thay."
        submitLabel="Đề xuất"
        icon="request_quote"
        onSubmit={async (reason) => {
          if (dialog?.kind !== 'propose') return
          await propose.mutateAsync({ pickupItemId: dialog.item.pickupItemId, reason })
          toast.success('Đã đề xuất thay thiết bị. Chốt chi phí của hạng mục mới ở khối Xét bảo hành.')
        }}
        onClose={close}
      />
      <ReasonDialog
        open={dialog?.kind === 'return'}
        title="Cho trả lại nguyên trạng?"
        description="Dùng khi khách không đồng ý thay. Thiết bị về công trình mà chưa sửa được; đề xuất thay đang chờ khách cũng đóng."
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
