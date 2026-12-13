import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Radio, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { ServicePhotos } from '@/features/after-sales/ServicePhotos'
import { photoCaption } from '@/features/after-sales/serviceDisplay'
import { FACTS, factError, type PendingFact } from '@/features/after-sales/structuredRules'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { FormError } from '@/features/warranty/FormError'
import { warrantyTypeLabel } from '@/features/warranty/warrantyDisplay'
import { useRecordTechnicianFactMutation } from '@/hooks/useStructuredAfterSales'
import { getEvidenceUrl } from '@/services/technicianAfterSalesService'
import type { ServiceEvidenceView } from '@/types/res/customerAfterSalesRes'

// Kỹ thuật viên ghi một thông tin kiểm tra theo điều khoản bảo hành của hợp đồng (backend 9b9a1c5): đạt / không đạt, kèm căn cứ và
// ảnh của yêu cầu. Đủ bằng chứng hoặc lỗi do sản phẩm thì phải chọn ít nhất một ảnh. Ghi xong backend tự xét lại bảo hành, không cần
// quản lý duyệt. Ghi lại cùng điều khoản thì thay bản trước

export function TechFactDialog({
  visitId,
  itemId,
  itemName,
  revision,
  evidence,
  fact: f,
  onClose,
}: {
  visitId: string
  itemId: string
  itemName: string
  /** Bản của yêu cầu lúc mở hộp thoại (requestRevision của bối cảnh bảo hành) */
  revision: number
  evidence: ServiceEvidenceView[]
  fact: PendingFact
  onClose: () => void
}) {
  const save = useRecordTechnicianFactMutation(visitId)
  const [outcome, setOutcome] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const meta = FACTS[f.fact]
  const getUrl = useCallback((id: string) => getEvidenceUrl(visitId, id), [visitId])

  async function submit() {
    const found = factError(outcome, picked, reason)
    setProblem(found)
    if (found || save.isPending) return
    try {
      await save.mutateAsync({
        itemId,
        body: {
          warrantyType: f.warrantyType,
          fact: f.fact,
          outcome,
          evidenceIds: picked,
          reason: reason.trim(),
          expectedRevision: revision,
        },
      })
      toast.success('Đã ghi. Hệ thống đã xét lại bảo hành của hạng mục.')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại, giữ nội dung đã nhập
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(next) => !next && !save.isPending && onClose()}
      dismissible={!save.isPending}
      className="max-h-[calc(100dvh-2rem)] max-w-xl overflow-y-auto"
      aria-label={meta.title}
    >
      <DialogTitle>
        {meta.title}, {warrantyTypeLabel(f.warrantyType).toLowerCase()}
      </DialogTitle>
      <div className="mt-4 space-y-4">
        <p className="text-body text-fg-2">{itemName}</p>
        <p className="rounded-container bg-surface-2 p-3 text-body whitespace-pre-line text-fg">{f.text}</p>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-body font-medium text-fg">Kết quả kiểm tra</legend>
          {[meta.yes, meta.no].map(([value, label]) => (
            <Radio
              key={value}
              name="tech-fact-outcome"
              label={label}
              checked={outcome === value}
              disabled={save.isPending}
              onChange={() => setOutcome(value)}
            />
          ))}
        </fieldset>
        {evidence.length === 0 ? (
          <Notice tone="info">Buổi này chưa có ảnh. Cần ảnh làm bằng chứng thì tải ảnh lên ở khối Ảnh trước.</Notice>
        ) : (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-body font-medium text-fg">Ảnh làm bằng chứng</legend>
            {evidence.map((e) => (
              <Checkbox
                key={e.evidenceId}
                label={`${photoCaption(e.caption) ?? 'Ảnh'}, ${formatMoment(e.addedAt)}`}
                checked={picked.includes(e.evidenceId)}
                disabled={save.isPending}
                onChange={(event) =>
                  setPicked((all) =>
                    event.target.checked ? [...all, e.evidenceId] : all.filter((id) => id !== e.evidenceId),
                  )
                }
              />
            ))}
            <details>
              <summary className="tap w-fit cursor-pointer text-body ui-link">Xem ảnh</summary>
              <div className="mt-2">
                <ServicePhotos photos={evidence} getUrl={getUrl} emptyText="Chưa có ảnh nào." />
              </div>
            </details>
          </fieldset>
        )}
        <Field label="Căn cứ" htmlFor="tech-fact-reason" required hint="Ghi điều đã thấy khi kiểm tra.">
          <Textarea
            id="tech-fact-reason"
            rows={3}
            maxLength={1000}
            aria-required
            value={reason}
            disabled={save.isPending}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        {problem && (
          <div role="alert">
            <Notice tone="danger">{problem}</Notice>
          </div>
        )}
        <FormError error={save.error} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={save.isPending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="check" variant="primary" disabled={save.isPending} onClick={() => void submit()}>
          {save.isPending ? 'Đang ghi…' : 'Ghi kết quả'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
