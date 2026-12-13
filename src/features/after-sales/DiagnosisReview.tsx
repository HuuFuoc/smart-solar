import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Radio, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ServicePhotos } from '@/features/after-sales/ServicePhotos'
import { photoCaption } from '@/features/after-sales/serviceDisplay'
import { correctableFacts, FACTS, factError, type PendingFact } from '@/features/after-sales/structuredRules'
import { ReplacementEvaluation, WarrantyEvaluation } from '@/features/after-sales/WarrantyEvaluation'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { diagnosisStateMeta, repairMethodLabel, warrantyTypeLabel } from '@/features/warranty/warrantyDisplay'
import { FormError } from '@/features/warranty/FormError'
import { useDemandCorrectionMutation, useRecordPolicyFactMutation } from '@/hooks/useStructuredAfterSales'
import { getEvidenceUrl } from '@/services/managerAfterSalesService'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { ServiceItemDiagnosisView } from '@/types/res/structuredAfterSalesRes'

// Quản lý đọc chẩn đoán có mã lỗi. Hệ thống tự xét bảo hành, không chờ xác nhận nào (backend c8fd08f). Quản lý có thể (không bắt
// buộc) ghi một thông tin kiểm tra trước khi chốt, ví dụ có trường hợp loại trừ hay bằng chứng chưa đủ (bắt buộc ít nhất một ảnh,
// có ghi lịch sử, không cấp bảo hành), hoặc trả kỹ thuật viên sửa chẩn đoán

function FactDialog({
  request,
  itemId,
  fact: f,
  onClose,
}: {
  request: ServiceRequestView
  itemId: string
  fact: PendingFact
  onClose: () => void
}) {
  const save = useRecordPolicyFactMutation(request.requestId)
  // Kết luận gắn với đúng bản yêu cầu lúc mở hộp thoại
  const [revision] = useState(request.revision)
  const [outcome, setOutcome] = useState('')
  const [evidence, setEvidence] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const meta = FACTS[f.fact]
  const getUrl = useCallback((id: string) => getEvidenceUrl(request.requestId, id), [request.requestId])

  async function submit() {
    const found = factError(outcome, evidence, reason, true)
    setProblem(found)
    if (found || save.isPending) return
    try {
      await save.mutateAsync({
        itemId,
        body: {
          warrantyType: f.warrantyType,
          fact: f.fact,
          outcome,
          evidenceIds: evidence,
          reason: reason.trim(),
          expectedRevision: revision,
        },
      })
      toast.success('Đã ghi thông tin. Hệ thống đã xét lại hạng mục này.')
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
        Ghi {meta.title.toLowerCase()}, {warrantyTypeLabel(f.warrantyType).toLowerCase()}
      </DialogTitle>
      <div className="mt-4 space-y-4">
        <p className="text-body text-fg-2">
          Không bắt buộc. Cần ít nhất một ảnh làm bằng chứng; thay đổi được ghi lịch sử, hệ thống tự xét lại và quản lý
          không cấp bảo hành.
        </p>
        <p className="rounded-container bg-surface-2 p-3 text-body whitespace-pre-line text-fg">{f.text}</p>
        <fieldset className="space-y-3">
          <legend className="mb-2 text-body font-medium text-fg">Kết luận</legend>
          {[meta.yes, meta.no].map(([value, label]) => (
            <Radio
              key={value}
              name="fact-outcome"
              label={label}
              checked={outcome === value}
              onChange={() => setOutcome(value)}
            />
          ))}
        </fieldset>
        {request.evidence.length === 0 && (
          <Notice tone="warn">Yêu cầu chưa có ảnh nào nên chưa ghi thông tin được.</Notice>
        )}
        {request.evidence.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-body font-medium text-fg">Ảnh làm bằng chứng</legend>
            {request.evidence.map((e) => (
              <Checkbox
                key={e.evidenceId}
                label={`${photoCaption(e.caption) ?? 'Ảnh'}, ${formatMoment(e.addedAt)}`}
                checked={evidence.includes(e.evidenceId)}
                onChange={(event) =>
                  setEvidence((all) =>
                    event.target.checked ? [...all, e.evidenceId] : all.filter((id) => id !== e.evidenceId),
                  )
                }
              />
            ))}
            <details>
              <summary className="tap w-fit cursor-pointer text-body ui-link">Xem ảnh</summary>
              <div className="mt-2">
                <ServicePhotos photos={request.evidence} getUrl={getUrl} emptyText="Chưa có ảnh nào." />
              </div>
            </details>
          </fieldset>
        )}
        <Field label="Căn cứ" htmlFor="fact-reason" required>
          <Textarea
            id="fact-reason"
            rows={3}
            maxLength={1000}
            aria-required
            value={reason}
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
          {save.isPending ? 'Đang ghi…' : 'Ghi kết luận'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

export function DiagnosisReview({
  request,
  diagnosis: d,
  canAct = true,
}: {
  request: ServiceRequestView
  diagnosis: ServiceItemDiagnosisView
  /** Chỉ quản lý sửa thông tin và yêu cầu sửa chẩn đoán; quản trị chỉ xem */
  canAct?: boolean
}) {
  const demand = useDemandCorrectionMutation(request.requestId)
  const [fact, setFact] = useState<PendingFact | null>(null)
  const [correcting, setCorrecting] = useState(false)
  const state = diagnosisStateMeta(d.diagnosisState)
  const facts = canAct ? correctableFacts(d) : []
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {state && <Badge tone={state.tone}>{state.label}</Badge>}
        {d.faultCode && (
          <span className="text-body font-medium text-fg">
            {d.evaluation ? `${d.evaluation.faultName} (${d.faultCode})` : d.faultCode}
          </span>
        )}
      </div>
      {d.diagnosisReviewNote && <Notice tone="warn">Đã yêu cầu sửa chẩn đoán: {d.diagnosisReviewNote}</Notice>}
      <Facts
        items={[
          ...(d.observedCondition ? [{ k: 'Tình trạng quan sát', v: d.observedCondition }] : []),
          ...(d.diagnosedCause ? [{ k: 'Nguyên nhân', v: d.diagnosedCause }] : []),
          { k: 'Cách sửa đề xuất', v: repairMethodLabel(d.repairMethod) },
        ]}
      />
      {d.diagnosisState === 'CLASSIFIED' && d.evaluation && (
        <div className="rounded-container border border-line p-3">
          <WarrantyEvaluation evaluation={d.evaluation} />
        </div>
      )}
      {d.replacementEvaluation && (
        <div className="rounded-container border border-line p-3">
          <ReplacementEvaluation evaluation={d.replacementEvaluation} />
        </div>
      )}
      {facts.length > 0 && (
        <details>
          <summary className="tap w-fit cursor-pointer text-body ui-link">
            Ghi thông tin kiểm tra (không bắt buộc)
          </summary>
          <p className="mt-2 text-meta text-fg-2">
            Hệ thống đã tự xét bảo hành. Chỉ ghi khi kiểm tra cho thấy có trường hợp loại trừ, không đạt điều kiện hoặc
            bằng chứng chưa đủ.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {facts.map((f) => (
              <Button
                key={`${f.warrantyType}-${f.fact}`}
                size="sm"
                variant="info"
                icon="fact_check"
                onClick={() => setFact(f)}
              >
                Ghi {FACTS[f.fact].title.toLowerCase()} ({warrantyTypeLabel(f.warrantyType).toLowerCase()})
              </Button>
            ))}
          </div>
        </details>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {canAct && d.diagnosisState !== 'CORRECTION_REQUIRED' && (
          <Button size="sm" variant="warn" icon="undo" onClick={() => setCorrecting(true)}>
            Yêu cầu sửa chẩn đoán
          </Button>
        )}
      </div>
      {fact && <FactDialog request={request} itemId={d.itemId} fact={fact} onClose={() => setFact(null)} />}
      <ReasonDialog
        open={correcting}
        title="Yêu cầu sửa chẩn đoán?"
        description="Kỹ thuật viên chọn lại mã lỗi. Trong lúc chờ, hạng mục này chưa chốt chi phí được."
        submitLabel="Gửi yêu cầu"
        variant="warn"
        onSubmit={async (reason) => {
          await demand.mutateAsync({ itemId: d.itemId, reason })
          toast.success('Đã yêu cầu kỹ thuật viên sửa chẩn đoán')
        }}
        onClose={() => setCorrecting(false)}
      />
    </div>
  )
}
