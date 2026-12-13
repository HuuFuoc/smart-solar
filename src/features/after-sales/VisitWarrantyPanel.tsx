import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { BlockTitle } from '@/components/common/ui/block-title'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, fieldMessageId, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { FaultFields } from '@/features/after-sales/FaultFields'
import { assetName } from '@/features/after-sales/serviceDisplay'
import {
  entitlementOutcomeMeta,
  FACTS,
  missingInformationText,
  technicianFacts,
  type PendingFact,
} from '@/features/after-sales/structuredRules'
import { TechFactDialog } from '@/features/after-sales/TechFactDialog'
import {
  correctionBody,
  faultErrors,
  ITEM_DIAGNOSIS_MAX,
  type FaultDraft,
} from '@/features/after-sales/technicianVisitRules'
import { WarrantyEvaluation } from '@/features/after-sales/WarrantyEvaluation'
import { WarrantySchedule } from '@/features/contract-review/WarrantySchedule'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import { FormError } from '@/features/warranty/FormError'
import { diagnosisStateMeta, repairMethodLabel, warrantyTypeLabel } from '@/features/warranty/warrantyDisplay'
import {
  useCorrectDiagnosisMutation,
  useReevaluateVisitEntitlementMutation,
  useWarrantyContextQuery,
} from '@/hooks/useStructuredAfterSales'
import { errorMessage } from '@/services/api/errors'
import type { ServiceItemDiagnosisView, VisitWarrantyContextView } from '@/types/res/structuredAfterSalesRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Bảo hành theo hợp đồng của công trình để kỹ thuật viên chẩn đoán, và chẩn đoán có mã lỗi đã gửi. Hạng mục chưa có mã hoặc quản lý trả
// lại thì sửa tại đây, miễn là hạng mục chưa có kết quả xét bảo hành. Từ 9b9a1c5 kỹ thuật viên ghi luôn các thông tin kiểm tra theo
// điều khoản (điều kiện, loại trừ, bằng chứng; đổi mới miễn phí) để hệ thống tự xét, không còn quản lý duyệt

function CorrectionDialog({
  visit,
  item,
  onClose,
}: {
  visit: TechnicianVisitView
  item: ServiceItemDiagnosisView
  onClose: () => void
}) {
  const correct = useCorrectDiagnosisMutation(visit.visitId)
  const [draft, setDraft] = useState<FaultDraft>({
    faultCode: item.faultCode ?? '',
    unresolved: false,
    observedCondition: item.observedCondition ?? '',
    cause: item.diagnosedCause ?? '',
    repairMethod: item.repairMethod ?? '',
  })
  const [diagnosis, setDiagnosis] = useState(visit.items.find((i) => i.itemId === item.itemId)?.diagnosis ?? '')
  const [checked, setChecked] = useState(false)
  const errors = checked ? faultErrors(draft) : {}
  const diagnosisError = checked && !diagnosis.trim() ? 'Ghi chẩn đoán.' : undefined

  async function submit() {
    setChecked(true)
    if (correct.isPending || !diagnosis.trim() || Object.keys(faultErrors(draft)).length > 0) return
    try {
      await correct.mutateAsync({ itemId: item.itemId, body: correctionBody(draft, diagnosis) })
      toast.success('Đã gửi lại chẩn đoán. Hệ thống đã xét lại bảo hành.')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(next) => !next && !correct.isPending && onClose()}
      dismissible={!correct.isPending}
      className="max-w-2xl"
      aria-label="Sửa chẩn đoán"
    >
      <DialogTitle>Sửa chẩn đoán: {item.description}</DialogTitle>
      <div className="mt-4 space-y-4">
        {item.diagnosisReviewNote && <Notice tone="warn">Quản lý yêu cầu: {item.diagnosisReviewNote}</Notice>}
        <FaultFields
          idPrefix="correction"
          visitId={visit.visitId}
          draft={draft}
          assetIds={item.assetId ? [item.assetId] : []}
          assets={visit.assets}
          errors={errors}
          disabled={correct.isPending}
          onChange={(change) => setDraft((d) => ({ ...d, ...change }))}
        />
        <Field label="Chẩn đoán" htmlFor="correction-diagnosis" required error={diagnosisError}>
          <Textarea
            id="correction-diagnosis"
            rows={3}
            maxLength={ITEM_DIAGNOSIS_MAX}
            value={diagnosis}
            disabled={correct.isPending}
            aria-invalid={diagnosisError ? true : undefined}
            aria-describedby={fieldMessageId('correction-diagnosis')}
            onChange={(e) => setDiagnosis(e.target.value)}
          />
        </Field>
        <FormError error={correct.error} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={correct.isPending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="send" variant="primary" disabled={correct.isPending} onClick={() => void submit()}>
          {correct.isPending ? 'Đang gửi…' : 'Gửi chẩn đoán'}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}

/** Dòng bảo hành của hợp đồng gắn với thiết bị đang xem và phần thi công, mỗi dòng một lần */
function contractTerms(c: VisitWarrantyContextView) {
  const lines = [c.installationWarranty, ...c.assets.map((a) => a.contractWarranty)].filter((x) => x !== null)
  return [...new Map(lines.map((l) => [l.warrantyItemId, l])).values()]
}

export function VisitWarrantyPanel({ visit }: { visit: TechnicianVisitView }) {
  const query = useWarrantyContextQuery(visit.visitId)
  const [correcting, setCorrecting] = useState<ServiceItemDiagnosisView | null>(null)
  const [recording, setRecording] = useState<{ item: ServiceItemDiagnosisView; fact: PendingFact } | null>(null)
  const reevaluate = useReevaluateVisitEntitlementMutation(visit.visitId)
  if (query.isError)
    return (
      <Panel>
        <PanelHeader title="Bảo hành theo hợp đồng" />
        <PanelBody className="space-y-3">
          <Notice tone="warn">{errorMessage(query.error)}</Notice>
          <Button size="sm" variant="secondary" icon="refresh" onClick={() => void query.refetch()}>
            Tải lại
          </Button>
        </PanelBody>
      </Panel>
    )
  const c = query.data
  if (!c) return null
  const structured = c.items.filter((i) => i.diagnosisState !== null)
  const extended = c.assets.filter((a) => a.warrantyExtensions.length > 0)
  const undecided = structured.some((i) => i.status === 'OPEN' && i.coverage === 'PENDING')

  async function runReevaluation() {
    try {
      const outcomes = await reevaluate.mutateAsync(undefined)
      const decided = outcomes.filter((o) => o.outcome === 'DECIDED').length
      toast.success(
        decided > 0
          ? `Đã xét lại: ${decided}/${outcomes.length} hạng mục đã có kết quả.`
          : 'Đã xét lại: các hạng mục vẫn còn thiếu thông tin.',
      )
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  return (
    <Panel id="visit-warranty" className="scroll-mt-6">
      <PanelHeader
        title={<BlockTitle icon="verified_user">Bảo hành theo hợp đồng</BlockTitle>}
        description={
          c.installationWarrantyEndsAt
            ? `Bảo hành thi công ${c.withinInstallationWarranty ? 'còn hạn' : 'hết hạn'} (tới ${formatDateVn(c.installationWarrantyEndsAt)})`
            : 'Không ghi hạn bảo hành thi công'
        }
        action={
          undecided && (
            <Button
              icon="refresh"
              size="sm"
              variant="soft"
              disabled={reevaluate.isPending}
              onClick={() => void runReevaluation()}
            >
              {reevaluate.isPending ? 'Đang xét lại…' : 'Xét lại'}
            </Button>
          )
        }
      />
      <PanelBody className="space-y-4">
        {structured.length > 0 && (
          <ul className="divide-y divide-line">
            {structured.map((i) => {
              const state = diagnosisStateMeta(i.diagnosisState)
              const pending = i.status === 'OPEN' && i.coverage === 'PENDING'
              const outcome = pending ? entitlementOutcomeMeta(i.entitlementOutcome) : null
              const facts = technicianFacts(i)
              return (
                <li key={i.itemId} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-body font-medium text-fg">{i.description}</span>
                    {state && <Badge tone={state.tone}>{state.label}</Badge>}
                  </p>
                  <p className="text-body text-fg-2">
                    {i.evaluation ? `${i.evaluation.faultCode}: ${i.evaluation.faultName}. ` : ''}
                    Cách sửa: {repairMethodLabel(i.repairMethod).toLowerCase()}
                    {i.repairMethodApproved && ' (đã chốt)'}
                  </p>
                  {i.diagnosisReviewNote && <Notice tone="warn">Quản lý yêu cầu: {i.diagnosisReviewNote}</Notice>}
                  {i.evaluation && <WarrantyEvaluation evaluation={i.evaluation} />}
                  {outcome && (
                    <Notice tone={i.entitlementOutcome === 'DECIDED' ? 'ok' : 'info'} title={outcome.label}>
                      {(i.missingInformation?.length ?? 0) > 0 ? (
                        <ul className="list-disc space-y-1 pl-5">
                          {i.missingInformation!.map((m) => (
                            <li key={m}>{missingInformationText(m)}</li>
                          ))}
                        </ul>
                      ) : (
                        outcome.who
                      )}
                    </Notice>
                  )}
                  {(facts.length > 0 || pending) && (
                    <div className="flex flex-wrap gap-2">
                      {facts.map((f) => (
                        <Button
                          key={`${f.warrantyType}-${f.fact}`}
                          size="sm"
                          variant="info"
                          icon="fact_check"
                          onClick={() => setRecording({ item: i, fact: f })}
                        >
                          Ghi {FACTS[f.fact].title.toLowerCase()} ({warrantyTypeLabel(f.warrantyType).toLowerCase()})
                        </Button>
                      ))}
                      {pending && (
                        <Button size="sm" variant="soft" icon="edit" onClick={() => setCorrecting(i)}>
                          Sửa chẩn đoán
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {extended.length > 0 && (
          <ul className="space-y-1 text-body text-fg-2">
            {extended.map((a) => (
              <li key={a.assetId}>
                {assetName(a)}: gia hạn bảo hành tới {formatDateVn(a.warrantyExtensions.at(-1)!.endsAt)}
              </li>
            ))}
          </ul>
        )}
        <details>
          <summary className="cursor-pointer text-body font-medium text-fg">Điều khoản bảo hành trong hợp đồng</summary>
          <div className="mt-3">
            <WarrantySchedule items={contractTerms(c)} state={c.warrantyScheduleState} />
          </div>
        </details>
      </PanelBody>
      {correcting && <CorrectionDialog visit={visit} item={correcting} onClose={() => setCorrecting(null)} />}
      {recording && (
        <TechFactDialog
          visitId={visit.visitId}
          itemId={recording.item.itemId}
          itemName={recording.item.description}
          revision={c.requestRevision ?? 0}
          evidence={visit.evidence}
          fact={recording.fact}
          onClose={() => setRecording(null)}
        />
      )}
    </Panel>
  )
}
