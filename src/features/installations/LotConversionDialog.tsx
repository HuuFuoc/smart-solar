import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Segmented } from '@/components/common/ui/segmented'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { assetCorrectionBody, keyForAttempt, MATERIAL_TEXT_MAX } from '@/features/installations/materialRules'
import {
  SERIAL_LIMITS,
  checkSerialInput,
  duplicateSerialFrom,
  emptyRange,
  lotConversionPlan,
  outcomeUnknown,
  quantityExceededText,
  serialBatchBody,
  type SerialRangeInput,
  type TypeCoverage,
} from '@/features/installations/serialRules'
import {
  useCorrectAssetMutation,
  useRegisterAssetsMutation,
  useRegisterSerialBatchMutation,
  useRemoveAssetMutation,
} from '@/hooks/useTechnicianInstallations'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { AssetView } from '@/types/res/customerInstallationsRes'

type Phase =
  /** Chưa đổi gì */
  | 'input'
  /** Bước 1 xong (lô đã xoá / đã giảm), bước 2 ghi serial lỗi: serial đã nhập còn nguyên để ghi lại */
  | 'partial'
  /** Đã khôi phục lô như cũ sau khi ghi serial lỗi */
  | 'restored'

const METHODS = [
  { value: 'list' as const, label: 'Danh sách' },
  { value: 'range' as const, label: 'Dãy liên tiếp' },
]

function failureText(e: unknown) {
  if (!isApiError(e)) return errorMessage(e)
  if (e.code === 'INSTALLATION_ASSET_QUANTITY_EXCEEDED')
    return quantityExceededText(e.details, assetTypeLabel) ?? errorMessage(e)
  const duplicate = e.code === 'INSTALLATION_DUPLICATE_SERIAL' ? duplicateSerialFrom(e.serverMessage) : null
  if (duplicate) return `Serial ${duplicate} đã được ghi trên hệ thống. Không serial nào của lần này được lưu.`
  return errorMessage(e)
}

/** Bước 2 lỗi mà không biết serial đã lưu chưa: không khuyên khôi phục lô (có thể thành ghi thừa) */
const UNKNOWN_TEXT =
  'Không rõ serial đã được lưu chưa. Danh sách thiết bị đã được tải lại: nếu serial đã có ở bảng thì đóng hộp này; nếu chưa thì bấm Ghi lại serial (gửi lại cùng nội dung không bị ghi trùng).'

// Đổi một lô tấm pin / inverter (đếm theo số lượng, chưa có serial) sang serial thật. Backend không có lệnh đổi một bước nên
// làm hai lệnh: (1) xoá lô, hoặc sửa giảm lô khi chỉ có serial cho một phần; (2) ghi danh sách / dãy serial. Ghi serial trước thì
// vượt số hợp đồng nên phải bớt lô trước. Kiểm hết serial và số được phép trước bước 1; bước 2 lỗi thì giữ serial đã nhập để ghi
// lại, hoặc khôi phục lô như cũ. Hai bước không nguyên tử: giữa chừng mất mạng thì tải lại trang để xem trạng thái thật
export function LotConversionDialog({
  projectId,
  revision,
  lot,
  coverage,
  onClose,
}: {
  projectId: string
  /** Revision mới nhất của công trình (đổi sau bước 1, view được tải lại) */
  revision: number
  lot: AssetView
  coverage: readonly TypeCoverage[]
  onClose: () => void
}) {
  const remove = useRemoveAssetMutation()
  const correct = useCorrectAssetMutation()
  const batch = useRegisterSerialBatchMutation()
  const restoreLot = useRegisterAssetsMutation()
  const pending = remove.isPending || correct.isPending || batch.isPending || restoreLot.isPending

  const [method, setMethod] = useState<'list' | 'range'>('list')
  const [listText, setListText] = useState('')
  const [range, setRange] = useState<SerialRangeInput>(emptyRange)
  const [position, setPosition] = useState(lot.positionCode ?? '')
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const [phase, setPhase] = useState<Phase>('input')
  // Bước 1 đã làm theo cách nào (để khôi phục đúng cách)
  const [done, setDone] = useState<{ step: 'remove' | 'reduce'; keep: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Lần ghi serial vừa lỗi không cho biết đã lưu hay chưa (mất kết nối, 5xx)
  const [uncertain, setUncertain] = useState(false)
  const attempt = useRef<{ key: string; body: string } | null>(null)

  const label = assetTypeLabel(lot.assetType)
  const name = label.toLowerCase()
  const input = checkSerialInput(method, { list: listText, range })
  const plan = lotConversionPlan(lot, input.count, coverage, label)
  const reasonError =
    checked && phase === 'input' && !reason.trim() ? 'Ghi lý do, ví dụ: đã đọc đủ serial trên nhãn.' : undefined
  const serialError = checked ? (input.errors.serials ?? input.errors.range) : undefined
  const locked = phase === 'restored'

  async function registerSerials() {
    if (!input.serials || !lot.productId) return
    const body = serialBatchBody(
      { assetType: lot.assetType, productId: lot.productId, manufacturer: lot.manufacturer, model: lot.model },
      method === 'range' ? { kind: 'range', range } : { kind: 'list', serials: input.serials },
      position,
    )
    attempt.current = keyForAttempt(attempt.current, JSON.stringify(body), () => crypto.randomUUID())
    try {
      await batch.mutateAsync({ id: projectId, body, key: attempt.current.key })
      toast.success(`Đã đổi lô sang ${input.count.toLocaleString('vi-VN')} ${name} có serial.`)
      onClose()
    } catch (e) {
      if (isApiError(e) && e.code === 'INSTALLATION_IDEMPOTENCY_KEY_REUSED') attempt.current = null
      const unknown = isApiError(e) && outcomeUnknown(e.status)
      setUncertain(unknown)
      setPhase('partial')
      setError(unknown ? `${errorMessage(e)} ${UNKNOWN_TEXT}` : failureText(e))
    }
  }

  async function submit() {
    if (pending) return
    setChecked(true)
    setError(null)
    if (phase === 'partial') return registerSerials()
    if (!input.serials || !reason.trim()) return
    if (plan.error) return setError(plan.error)
    if (!lot.productId)
      return setError('Lô này không gắn sản phẩm danh mục nên không đổi được ở đây. Xoá lô rồi ghi serial mới.')
    try {
      if (plan.step === 'remove')
        await remove.mutateAsync({ id: projectId, assetId: lot.assetId, revision, reason: reason.trim() })
      else
        await correct.mutateAsync({
          id: projectId,
          assetId: lot.assetId,
          body: assetCorrectionBody(
            lot,
            { quantity: plan.keep, positionCode: lot.positionCode ?? '' },
            revision,
            reason,
          ),
        })
    } catch (e) {
      // Bước 1 lỗi: chưa đổi gì
      return setError(failureText(e))
    }
    setDone({ step: plan.step, keep: plan.keep })
    await registerSerials()
  }

  /** Ghi lại lô như trước khi đổi: lô đã xoá thì ghi lô mới cùng số lượng, lô đã giảm thì sửa về số cũ */
  async function restore() {
    if (pending || !done) return
    setError(null)
    try {
      if (done.step === 'remove')
        await restoreLot.mutateAsync({
          id: projectId,
          key: crypto.randomUUID(),
          assets: [
            {
              assetType: lot.assetType,
              productId: lot.productId,
              manufacturer: lot.manufacturer,
              model: lot.model,
              serialNumber: null,
              positionCode: lot.positionCode,
              warrantyMonths: null,
              quantity: lot.quantity,
            },
          ],
        })
      else
        await correct.mutateAsync({
          id: projectId,
          assetId: lot.assetId,
          body: assetCorrectionBody(
            { ...lot, quantity: done.keep },
            { quantity: lot.quantity, positionCode: lot.positionCode ?? '' },
            revision,
            'Khôi phục lô sau khi ghi serial không thành công',
          ),
        })
      setPhase('restored')
      toast.info(`Đã khôi phục lô ${lot.quantity} ${name}. Lô vẫn chờ serial.`)
    } catch (e) {
      setError(`Chưa khôi phục được lô: ${failureText(e)} Tải lại trang để xem số thiết bị hiện tại.`)
    }
  }

  return (
    <ModalDialog open onOpenChange={(open) => !open && onClose()} dismissible={!pending && phase !== 'partial'}>
      <DialogTitle>
        Đổi lô {lot.quantity} {name} sang serial
      </DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        {lot.manufacturer} {lot.model}. Nhập serial thật của các thiết bị trong lô. Hệ thống bớt lô trước rồi mới ghi
        serial; hai bước không gộp được thành một.
      </p>

      {phase === 'partial' && (
        <Notice
          tone="danger"
          title={`${done?.step === 'remove' ? 'Đã xoá lô' : 'Đã giảm lô'}, ${uncertain ? 'chưa rõ serial đã lưu chưa' : 'chưa ghi được serial'}`}
        >
          {uncertain
            ? 'Serial bạn nhập vẫn còn ở dưới. Kiểm tra bảng thiết bị trước khi ghi lại hay khôi phục lô.'
            : 'Serial bạn nhập vẫn còn ở dưới. Sửa nếu cần rồi bấm Ghi lại serial, hoặc khôi phục lô như cũ.'}
        </Notice>
      )}
      {phase === 'restored' && <Notice tone="info">Đã khôi phục lô như cũ. Đóng hộp này rồi đổi lại sau.</Notice>}

      <div className="mt-4 space-y-4">
        <Segmented
          label="Cách nhập serial"
          options={METHODS}
          value={method}
          onChange={(m) => {
            setMethod(m)
            setError(null)
          }}
        />
        {method === 'list' ? (
          <Field
            label="Danh sách serial"
            htmlFor="lot-serials"
            required
            hint={`Mỗi dòng một serial. Lô có ${lot.quantity} thiết bị; tối đa ${SERIAL_LIMITS.perRequest} serial một lần.`}
            error={serialError}
          >
            <Textarea
              id="lot-serials"
              rows={6}
              value={listText}
              spellCheck={false}
              className="tnum uppercase"
              disabled={pending || locked}
              aria-invalid={serialError ? true : undefined}
              onChange={(e) => {
                setListText(e.target.value)
                setError(null)
              }}
            />
          </Field>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['prefix', 'Tiền tố'],
                ['start', 'Số đầu'],
                ['end', 'Số cuối'],
                ['suffix', 'Hậu tố'],
              ] as const
            ).map(([field, text]) => (
              <Field
                key={field}
                label={text}
                htmlFor={`lot-range-${field}`}
                required={field === 'start' || field === 'end'}
                error={checked ? input.errors[field] : undefined}
              >
                <Input
                  id={`lot-range-${field}`}
                  value={range[field]}
                  inputMode={field === 'start' || field === 'end' ? 'numeric' : undefined}
                  maxLength={
                    field === 'start' || field === 'end' ? SERIAL_LIMITS.rangeDigits : SERIAL_LIMITS.affixLength
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="tnum uppercase"
                  disabled={pending || locked}
                  aria-invalid={checked && input.errors[field] ? true : undefined}
                  onChange={(e) => {
                    setRange((r) => ({ ...r, [field]: e.target.value }))
                    setError(null)
                  }}
                />
              </Field>
            ))}
            {checked && input.errors.range && (
              <p className="col-span-full text-meta text-danger" role="alert">
                {input.errors.range}
              </p>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vị trí lắp" htmlFor="lot-position" optional>
            <Input
              id="lot-position"
              value={position}
              maxLength={SERIAL_LIMITS.position}
              disabled={pending || locked}
              onChange={(e) => setPosition(e.target.value)}
            />
          </Field>
          <Field label="Lý do" htmlFor="lot-reason" required error={reasonError}>
            <Textarea
              id="lot-reason"
              rows={2}
              maxLength={MATERIAL_TEXT_MAX}
              value={reason}
              disabled={pending || phase !== 'input'}
              aria-invalid={reasonError ? true : undefined}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        </div>
        <div aria-live="polite" className="space-y-1">
          {input.preview && <p className="tnum text-body font-medium text-fg">{input.preview}</p>}
          {phase === 'input' && input.count > 0 && (plan.error || plan.note) && (
            <p className={plan.error ? 'text-meta font-medium text-danger' : 'text-meta text-fg-2'}>
              {plan.error ?? plan.note}
            </p>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}

      <DialogFooter>
        {phase === 'partial' && (
          <Button icon="undo" variant="secondary" disabled={pending} onClick={() => void restore()}>
            {restoreLot.isPending || correct.isPending ? 'Đang khôi phục…' : 'Khôi phục lô'}
          </Button>
        )}
        <Button icon="close" variant="secondary" disabled={pending} onClick={onClose}>
          {phase === 'input' ? 'Huỷ' : 'Đóng'}
        </Button>
        {!locked && (
          <Button icon="save" variant="primary" disabled={pending} onClick={() => void submit()}>
            {pending && !restoreLot.isPending
              ? 'Đang đổi…'
              : phase === 'partial'
                ? 'Ghi lại serial'
                : input.count > 0
                  ? `Đổi sang ${input.count.toLocaleString('vi-VN')} serial`
                  : 'Đổi sang serial'}
          </Button>
        )}
      </DialogFooter>
    </ModalDialog>
  )
}
