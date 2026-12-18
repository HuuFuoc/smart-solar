import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { FormActions } from '@/components/common/ui/form-actions'
import { Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import {
  disasterCoverageAllowed,
  paidAmount,
  paidCancellationBlocker,
} from '@/features/after-sales/managerAfterSalesRules'
import {
  disasterCoverageRejection,
  isWarrantyExtensionRejected,
  manufacturerWarrantyEnd,
  WARRANTY_EXTENSION_REJECTED,
  warrantyExtensionTerm,
} from '@/features/after-sales/pickupRules'
import {
  STRUCTURED_COVERAGES,
  coverageCheck,
  diagnosisBlocks,
  isStructured,
  legacyDecisionItems,
  suggestedCoverage,
} from '@/features/after-sales/structuredRules'
import { formatVnd } from '@/features/after-sales/serviceDisplay'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import { ContractConfirmDialog } from '@/features/contracts/ContractConfirmDialog'
import {
  useDecideCancellationMutation,
  useDecideCoverageMutation,
  useProjectWarrantyExtensionsQuery,
  useRequestEquipmentQuery,
  useReviewDisputeMutation,
} from '@/hooks/useManagerAfterSales'
import { useDiagnosisQuery } from '@/hooks/useStructuredAfterSales'
import { REPAIR_METHODS } from '@/features/warranty/warrantyDisplay'
import { errorMessage } from '@/services/api/errors'
import type { ServiceItemView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { ServiceItemDiagnosisView } from '@/types/res/structuredAfterSalesRes'

// Các quyết định của quản lý trên một yêu cầu: chi phí hạng mục của hợp đồng cũ (không có lịch bảo hành), khiếu nại nghiệm thu,
// yêu cầu huỷ. Hạng mục của hợp đồng có lịch bảo hành do hệ thống tự xét (9b9a1c5), quản lý không quyết

function ErrorNotice({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div role="alert">
      <Notice tone="danger">{message}</Notice>
    </div>
  )
}

const COVERAGE_LABELS: Record<string, string> = {
  INSTALLATION_WARRANTY: 'bảo hành lắp đặt',
  REPAIR_WARRANTY: 'bảo hành sửa chữa',
  MANUFACTURER_WARRANTY: 'bảo hành của hãng',
  WARRANTY_EXTENSION: 'gia hạn bảo hành',
  DISASTER_PROTECTION: 'gói bảo vệ thiên tai',
  CHARGEABLE: 'khách trả tiền',
}

type Choice = { coverage: string; reason: string; repairMethod: string }

/** Lựa chọn của hạng mục có mã lỗi: theo kết quả đánh giá, không theo hạn chung của công trình */
function StructuredOptions({
  request,
  diagnosis,
  repairMethod,
}: {
  request: ServiceRequestView
  diagnosis: ServiceItemDiagnosisView
  /** Cách sửa đang chọn: thay thiết bị thì không chọn được gói thiên tai (AFTER_SALES_DISASTER_REPLACEMENT_EXCLUDED, 9bff5a9) */
  repairMethod: string
}) {
  return (
    <>
      <option value="" disabled>
        Chưa chốt được
      </option>
      {STRUCTURED_COVERAGES.map((coverage) => {
        const blocked =
          coverage === 'DISASTER_PROTECTION' && repairMethod === 'REPLACEMENT'
            ? 'không hỗ trợ thay thiết bị mới'
            : coverageCheck(diagnosis.evaluation, coverage, request).blocked
        const label = COVERAGE_LABELS[coverage]!
        return (
          <option key={coverage} value={coverage} disabled={blocked !== null}>
            {label[0]!.toUpperCase() + label.slice(1)}
            {blocked && ` (${blocked})`}
          </option>
        )
      })}
    </>
  )
}

/**
 * Chỉ cho hợp đồng cũ không có lịch bảo hành (entitlementOutcome LEGACY_DECISION_REQUIRED, backend 9b9a1c5); hợp đồng mới thì backend
 * trả 409 AFTER_SALES_COVERAGE_DECIDED_AUTOMATICALLY.
 * Chọn bảo hành lắp đặt / bảo hành sửa chữa / bảo hành của hãng / gói thiên tai / khách trả tiền cho từng hạng mục. Bảo hành chỉ
 * chọn được khi còn hạn lúc khách báo lỗi; gói thiên tai chỉ khi hỗ trợ đã được duyệt (backend tính phần gói trả trên báo giá).
 * Hạng mục khách trả tiền hoặc gói thiên tai hỗ trợ sẽ sang kinh doanh báo giá. Hạng mục có mã lỗi theo đánh giá của backend và phải
 * chốt cách sửa; hạng mục chưa xác định được lỗi thì để lại, các hạng mục khác vẫn lưu được
 */
export function CoverageForm({ request }: { request: ServiceRequestView }) {
  const decide = useDecideCoverageMutation()
  const equipment = useRequestEquipmentQuery(request.requestId)
  const diagnosis = useDiagnosisQuery(request.requestId)
  const items = legacyDecisionItems(request.items)
  const structuredOf = (item: ServiceItemView) =>
    diagnosis.data?.find((d) => d.itemId === item.itemId && isStructured(d))
  const factoryUntil = (item: ServiceItemView) => manufacturerWarrantyEnd(item, equipment.data ?? [], request.createdAt)
  const extensions = useProjectWarrantyExtensionsQuery(request.projectId)
  const extensionUntil = (item: ServiceItemView) =>
    warrantyExtensionTerm(item, extensions.data ?? [], request.createdAt)?.endsAt ?? null
  // Thứ tự ưu tiên của backend: bảo hành lắp đặt (miễn phí), rồi gói thiên tai đã duyệt, còn lại khách trả tiền. Bảo hành của
  // hãng cũng miễn phí nên đứng trước gói thiên tai
  const firstChoice = (item: ServiceItemView) => {
    const structured = structuredOf(item)
    if (structured) return suggestedCoverage(structured.evaluation, request)
    return request.withinInstallationWarranty
      ? 'INSTALLATION_WARRANTY'
      : factoryUntil(item)
        ? 'MANUFACTURER_WARRANTY'
        : disasterCoverageAllowed(request)
          ? 'DISASTER_PROTECTION'
          : 'CHARGEABLE'
  }
  const [choices, setChoices] = useState<Record<string, Partial<Choice>>>({})
  const [confirming, setConfirming] = useState(false)
  const choiceOf = (item: ServiceItemView) => ({
    coverage: firstChoice(item),
    reason: '',
    repairMethod: structuredOf(item)?.repairMethod ?? '',
    ...choices[item.itemId],
  })
  const setChoice = (item: ServiceItemView, change: Partial<Choice>) =>
    setChoices((all) => ({ ...all, [item.itemId]: { ...all[item.itemId], ...change } }))

  const decidable = items.filter((item) => {
    const structured = structuredOf(item)
    return !structured || !diagnosisBlocks(structured)
  })
  /** Việc còn thiếu của hạng mục có mã lỗi trước khi lưu */
  const problemOf = (item: ServiceItemView) => {
    const structured = structuredOf(item)
    if (!structured) return null
    const choice = choiceOf(item)
    const check = choice.coverage ? coverageCheck(structured.evaluation, choice.coverage, request) : null
    if (!check || check.blocked) return 'Chưa chốt được chi phí: xác nhận các điều khoản còn thiếu trước.'
    if (!choice.repairMethod) return 'Chọn cách sửa.'
    if (choice.coverage === 'DISASTER_PROTECTION' && choice.repairMethod === 'REPLACEMENT')
      return 'Gói bảo vệ thiên tai không hỗ trợ mua thiết bị mới: chọn khách trả tiền hoặc đổi cách sửa.'
    if (check.reasonRequired && !choice.reason.trim())
      return 'Hợp đồng cũ không ghi điều khoản bảo hành: ghi căn cứ vào ô ghi chú.'
    return null
  }
  const [checked, setChecked] = useState(false)
  // Quyết định gắn với đúng bản yêu cầu đang đọc lúc bấm lưu
  const [revision, setRevision] = useState(request.revision)

  const submit = () =>
    decide.mutateAsync({
      requestId: request.requestId,
      body: {
        expectedRevision: revision,
        decisions: decidable.map((item) => ({
          itemId: item.itemId,
          coverage: choiceOf(item).coverage,
          reason: choiceOf(item).reason.trim() || null,
          repairMethod: structuredOf(item) ? choiceOf(item).repairMethod : undefined,
        })),
      },
    })

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.itemId} className="grid gap-3 py-4 first:pt-0 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="text-title font-semibold text-fg">{item.description}</p>
              <p className="text-body text-fg-2">Chẩn đoán: {item.diagnosis}</p>
              {item.requiredParts && <p className="text-body text-fg-2">Vật tư cần: {item.requiredParts}</p>}
            </div>
            {decidable.includes(item) ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Field label="Chi phí" htmlFor={`coverage-${item.itemId}`}>
                  <Select
                    id={`coverage-${item.itemId}`}
                    value={choiceOf(item).coverage}
                    onChange={(e) => setChoice(item, { coverage: e.target.value })}
                  >
                    {structuredOf(item) ? (
                      <StructuredOptions
                        request={request}
                        diagnosis={structuredOf(item)!}
                        repairMethod={choiceOf(item).repairMethod}
                      />
                    ) : (
                      <>
                        <option value="INSTALLATION_WARRANTY" disabled={!request.withinInstallationWarranty}>
                          Bảo hành lắp đặt{request.withinInstallationWarranty ? '' : ' (hết hạn)'}
                        </option>
                        <option value="REPAIR_WARRANTY" disabled={!request.withinRepairWarranty}>
                          Bảo hành sửa chữa{request.withinRepairWarranty ? '' : ' (không có)'}
                        </option>
                        <option value="MANUFACTURER_WARRANTY" disabled={!factoryUntil(item)}>
                          Bảo hành của hãng
                          {factoryUntil(item)
                            ? ` (tới ${formatDateVn(factoryUntil(item))})`
                            : equipment.isPending
                              ? ' (đang tải)'
                              : ' (không có)'}
                        </option>
                        <option value="WARRANTY_EXTENSION" disabled={!extensionUntil(item)}>
                          Gia hạn bảo hành
                          {extensionUntil(item)
                            ? ` (tới ${formatDateVn(extensionUntil(item))})`
                            : extensions.isPending
                              ? ' (đang tải)'
                              : extensions.isError
                                ? ' (không tải được)'
                                : ' (không có)'}
                        </option>
                        <option value="DISASTER_PROTECTION" disabled={!disasterCoverageAllowed(request)}>
                          Gói bảo vệ thiên tai
                          {disasterCoverageAllowed(request)
                            ? ''
                            : request.claim
                              ? ' (chưa đủ điều kiện hỗ trợ)'
                              : ' (không có)'}
                        </option>
                        <option value="CHARGEABLE">Khách trả tiền</option>
                      </>
                    )}
                  </Select>
                </Field>
                {structuredOf(item) && (
                  <Field label="Cách sửa" htmlFor={`method-${item.itemId}`}>
                    <Select
                      id={`method-${item.itemId}`}
                      value={choiceOf(item).repairMethod}
                      onChange={(e) => setChoice(item, { repairMethod: e.target.value })}
                    >
                      <option value="">Chọn cách sửa</option>
                      {REPAIR_METHODS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Field label="Ghi chú" htmlFor={`coverage-reason-${item.itemId}`}>
                  <Input
                    id={`coverage-reason-${item.itemId}`}
                    maxLength={1000}
                    value={choiceOf(item).reason}
                    onChange={(e) => setChoice(item, { reason: e.target.value })}
                  />
                </Field>
                {structuredOf(item) &&
                  choiceOf(item).coverage === 'CHARGEABLE' &&
                  choiceOf(item).repairMethod === 'REPLACEMENT' && (
                    <p className="text-meta text-fg-2 sm:col-span-2 lg:col-span-1 xl:col-span-2">
                      Thay thiết bị khách trả tiền không báo giá sửa chữa: kỹ thuật viên mời khách mua thiết bị thay thế
                      theo hợp đồng riêng.
                    </p>
                  )}
                {checked && problemOf(item) && (
                  <p role="alert" className="text-meta text-danger sm:col-span-2 lg:col-span-1 xl:col-span-2">
                    {problemOf(item)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-body text-fg-2">Chờ kỹ thuật viên xác định lỗi rồi mới chốt chi phí.</p>
            )}
          </li>
        ))}
      </ul>
      {diagnosis.isError && <ErrorNotice message={errorMessage(diagnosis.error)} />}
      <FormActions>
        <Button
          icon="save"
          variant="primary"
          disabled={
            decide.isPending ||
            equipment.isPending ||
            extensions.isPending ||
            !diagnosis.isSuccess ||
            decidable.length === 0
          }
          onClick={() => {
            setChecked(true)
            if (decidable.some(problemOf)) return
            setRevision(request.revision)
            setConfirming(true)
          }}
        >
          Lưu quyết định
        </Button>
      </FormActions>
      {confirming && (
        <ContractConfirmDialog
          title="Lưu quyết định chi phí cho hợp đồng cũ?"
          confirmLabel="Lưu quyết định"
          icon="save"
          successText="Đã lưu quyết định bảo hành."
          formatError={(e) =>
            isWarrantyExtensionRejected(e)
              ? WARRANTY_EXTENSION_REJECTED
              : (disasterCoverageRejection(e) ?? errorMessage(e))
          }
          run={submit}
          onClose={() => setConfirming(false)}
        >
          <ul className="list-disc space-y-1 pl-5">
            {decidable.map((item) => (
              <li key={item.itemId}>
                {item.description}: {COVERAGE_LABELS[choiceOf(item).coverage]}
              </li>
            ))}
          </ul>
        </ContractConfirmDialog>
      )}
    </div>
  )
}

/** Khách không đồng ý kết quả: bắt làm lại, hoặc giữ kết quả và nhờ khách nghiệm thu lại */
export function DisputeReviewForm({ request }: { request: ServiceRequestView }) {
  const review = useReviewDisputeMutation()
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(requireRework: boolean) {
    if (!note.trim()) return setError('Ghi lời giải thích cho khách.')
    setError(null)
    try {
      await review.mutateAsync({ requestId: request.requestId, body: { requireRework, note: note.trim() } })
      toast.success(requireRework ? 'Đã yêu cầu làm lại. Xếp lịch làm lại ở trên.' : 'Đã gửi khách nghiệm thu lại.')
      setNote('')
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="space-y-4">
      {request.customerDecisionReason && (
        <p className="max-w-[72ch] text-body whitespace-pre-line text-fg">
          Khách ghi: {request.customerDecisionReason}
        </p>
      )}
      <Field label="Giải thích cho khách" htmlFor="dispute-note" required>
        <Textarea id="dispute-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <ErrorNotice message={error} />
      <div className="flex flex-wrap gap-3">
        <Button icon="replay" variant="primary" disabled={review.isPending} onClick={() => void submit(true)}>
          Yêu cầu làm lại
        </Button>
        <Button icon="check_circle" variant="secondary" disabled={review.isPending} onClick={() => void submit(false)}>
          Giữ kết quả, nhờ khách xem lại
        </Button>
      </div>
    </div>
  )
}

/** Khách xin huỷ việc chưa bắt đầu. Việc đã thanh toán chỉ từ chối được: backend không huỷ khoản đã trả */
export function CancellationDecisionForm({ request }: { request: ServiceRequestView }) {
  const decide = useDecideCancellationMutation()
  const paid = paidAmount(request)
  const blocker = paidCancellationBlocker(request)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(approve: boolean) {
    setError(null)
    try {
      await decide.mutateAsync({
        requestId: request.requestId,
        body: { approve, note: note.trim() || null },
      })
      toast.success(approve ? 'Đã đồng ý huỷ.' : 'Đã từ chối yêu cầu huỷ.')
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-body text-fg">
        Khách đã trả {formatVnd(paid)}. Lý do huỷ: {request.cancellationReason ?? '—'}
      </p>
      {blocker && <Notice tone="warn">{blocker}</Notice>}
      <Field label="Ghi chú" htmlFor="cancel-note">
        <Input id="cancel-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <ErrorNotice message={error} />
      <div className="flex flex-wrap gap-3">
        {!blocker && (
          <Button icon="cancel" variant="danger" disabled={decide.isPending} onClick={() => void submit(true)}>
            Đồng ý huỷ
          </Button>
        )}
        <Button icon="block" variant="danger" disabled={decide.isPending} onClick={() => void submit(false)}>
          Không đồng ý
        </Button>
      </div>
    </div>
  )
}
