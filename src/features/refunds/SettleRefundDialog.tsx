import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { DateField, Field, Input, Textarea, fieldMessageId } from '@/components/common/ui/field'
import { FileButton } from '@/components/common/ui/file-button'
import { acceptFor, fileProblem, fileTypesText, maxSizeText } from '@/features/files/fileDisplay'
import { formatVnd } from '@/features/payment-plan/paymentPlanDisplay'
import { REFUND_LIMITS, settleErrors } from '@/features/refunds/refundRules'
import { formatMoment, todayVn, vnDate, vnTimestamp } from '@/features/scheduling/schedulingDisplay'
import { FormError } from '@/features/warranty/FormError'
import { useFileUpload } from '@/hooks/useFiles'
import { useSettleRefundMutation } from '@/hooks/useStructuredAfterSales'
import { isApiError } from '@/services/api/errors'
import type { RefundView } from '@/types/res/structuredAfterSalesRes'

const PURPOSE = 'PAYMENT_EVIDENCE'

/**
 * Ghi nhận đã chuyển tiền hoàn cho khách, kèm mã giao dịch và chứng từ. Chỉ ghi sổ, không chuyển tiền. Chứng từ đã tải lên mà lệnh
 * ghi lỗi thì lần sau dùng lại đúng tệp đó
 */
export function SettleRefundDialog({ refund: r, onClose }: { refund: RefundView; onClose: () => void }) {
  const settle = useSettleRefundMutation()
  const { upload, uploading } = useFileUpload(PURPOSE)
  const [date, setDate] = useState(todayVn)
  const [time, setTime] = useState('')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileId, setFileId] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const busy = uploading || settle.isPending
  const refundedAt = date && time ? vnTimestamp(date, time) : ''
  const draft = { reference, refundedAt, hasFile: file !== null }
  const errors = checked ? settleErrors(draft, r.createdAt) : {}
  const fileError = (file && fileProblem(file, PURPOSE)) || errors.hasFile

  async function submit() {
    setChecked(true)
    if (busy || !file || fileProblem(file, PURPOSE) || Object.keys(settleErrors(draft, r.createdAt)).length > 0) return
    setError(null)
    try {
      const evidenceFileId = fileId ?? (await upload(file)).fileId
      setFileId(evidenceFileId)
      await settle.mutateAsync({
        refundId: r.refundId,
        body: {
          refundReference: reference.trim(),
          refundedAt,
          evidenceFileId,
          note: note.trim() || null,
          expectedRevision: r.revision,
        },
      })
      toast.success('Đã ghi nhận hoàn tiền')
      onClose()
    } catch (e) {
      // Tệp bị kho từ chối thì lần sau tải lại
      if (isApiError(e) && e.code?.startsWith('FILE_')) setFileId(null)
      setError(e)
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      dismissible={!busy}
      className="max-w-xl"
      aria-label="Ghi nhận đã hoàn tiền"
    >
      <DialogTitle>Ghi nhận đã hoàn tiền</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Khoản hoàn <span className="tnum font-medium text-fg">{formatVnd(r.refundAmount ?? 0)}</span>, lập{' '}
        {formatMoment(r.createdAt)}. Chỉ ghi nhận khi tiền đã tới khách; ghi xong không đổi lại được.
      </p>
      <div className="mt-4 space-y-4">
        <Field label="Mã giao dịch hoặc số phiếu chi" htmlFor="refund-reference" required error={errors.reference}>
          <Input
            id="refund-reference"
            maxLength={REFUND_LIMITS.reference}
            aria-required
            aria-invalid={Boolean(errors.reference) || undefined}
            aria-describedby={fieldMessageId('refund-reference')}
            value={reference}
            disabled={busy}
            onChange={(e) => setReference(e.target.value)}
          />
        </Field>
        <Field label="Đã hoàn lúc" htmlFor="refund-date" required error={errors.refundedAt}>
          <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
            <DateField
              id="refund-date"
              label="Ngày hoàn tiền"
              value={date}
              min={vnDate(r.createdAt)}
              max={todayVn()}
              disabled={busy}
              onChange={setDate}
            />
            <Input
              type="time"
              aria-label="Giờ hoàn tiền"
              className="tnum"
              value={time}
              disabled={busy}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
        </Field>
        <section className="space-y-2">
          <h3 className="text-body font-medium text-fg">Chứng từ hoàn tiền</h3>
          {file && <p className="text-body break-all text-fg-2">{file.name}</p>}
          <FileButton
            size="sm"
            icon="upload_file"
            accept={acceptFor(PURPOSE)}
            disabled={busy}
            onFiles={(files) => {
              setFile(files[0]!)
              setFileId(null)
            }}
          >
            {file ? 'Chọn tệp khác' : 'Chọn tệp'}
          </FileButton>
          {fileError ? (
            <p className="text-meta text-danger" role="alert">
              {fileError}
            </p>
          ) : (
            <p className="text-meta text-fg-3">
              {fileTypesText(PURPOSE)}, tối đa {maxSizeText(PURPOSE)}.
            </p>
          )}
        </section>
        <Field label="Ghi chú" htmlFor="refund-note" optional>
          <Textarea
            id="refund-note"
            rows={2}
            maxLength={REFUND_LIMITS.note}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <FormError error={error} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={busy} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="task_alt" variant="primary" disabled={busy} onClick={() => void submit()}>
          {uploading ? 'Đang tải chứng từ…' : settle.isPending ? 'Đang ghi…' : 'Ghi nhận đã hoàn'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
