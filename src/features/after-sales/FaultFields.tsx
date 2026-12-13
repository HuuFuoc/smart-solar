import { useState } from 'react'
import { Button } from '@/components/common/ui/button'
import { Checkbox, Field, fieldMessageId, Select, Textarea } from '@/components/common/ui/field'
import { assetName } from '@/features/after-sales/serviceDisplay'
import {
  applicableFaults,
  OBSERVED_MAX,
  type FaultDraft,
  type FaultErrors,
} from '@/features/after-sales/technicianVisitRules'
import { WarrantyEvaluation } from '@/features/after-sales/WarrantyEvaluation'
import { FormError } from '@/features/warranty/FormError'
import { REPAIR_METHODS } from '@/features/warranty/warrantyDisplay'
import { useActiveFaultsQuery, usePreviewEvaluationMutation } from '@/hooks/useStructuredAfterSales'
import type { InstalledAssetView } from '@/types/res/customerAfterSalesRes'
import type { WarrantyEvaluationView } from '@/types/res/structuredAfterSalesRes'
import type { DiagnosticFaultView } from '@/types/res/warrantyRes'

type Asset = InstalledAssetView

const typesOf = (assetIds: string[], assets: Asset[]) =>
  assets.filter((a) => assetIds.includes(a.assetId)).map((a) => a.assetType)

/** Đổi thiết bị của hạng mục: mã lỗi đã chọn không còn hợp với thiết bị mới thì bỏ chọn */
export function withAssets(
  draft: FaultDraft,
  assetIds: string[],
  assets: Asset[],
  faults: DiagnosticFaultView[] | undefined,
) {
  const fits = applicableFaults(faults ?? [], typesOf(assetIds, assets)).some((f) => f.code === draft.faultCode)
  return { assetId: assetIds[0] ?? '', faultCode: fits ? draft.faultCode : '' }
}

/** Mã lỗi, hiện trạng (chỉ khi lỗi chưa có mã), cách sửa đề xuất; xem thử bảo hành trước khi gửi (không lưu gì) */
export function FaultFields({
  idPrefix,
  visitId,
  draft,
  assetIds,
  assets,
  errors,
  disabled,
  onChange,
}: {
  idPrefix: string
  visitId: string
  draft: FaultDraft
  assetIds: string[]
  assets: Asset[]
  errors: FaultErrors
  disabled?: boolean
  onChange: (change: Partial<FaultDraft>) => void
}) {
  const faults = useActiveFaultsQuery()
  const preview = usePreviewEvaluationMutation(visitId)
  const [result, setResult] = useState<{ key: string; evaluation: WarrantyEvaluationView } | null>(null)
  const options = applicableFaults(faults.data ?? [], typesOf(assetIds, assets))
  const fault = options.find((f) => f.code === draft.faultCode)
  // Nhiều thiết bị cùng lỗi: xem thử thiết bị đầu, hệ thống xét từng thiết bị khi gửi
  const asset = assets.find((a) => a.assetId === assetIds[0])
  const key = `${asset?.assetId ?? ''}|${draft.faultCode}`

  async function check() {
    try {
      const evaluation = await preview.mutateAsync({ assetId: asset?.assetId ?? null, faultCode: draft.faultCode })
      setResult({ key, evaluation })
    } catch {
      // Lỗi hiện dưới nút
    }
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {!draft.unresolved && (
        <Field
          label="Mã lỗi"
          htmlFor={`${idPrefix}-fault`}
          required
          className="sm:col-span-2"
          error={errors.faultCode ?? (faults.isError ? 'Không tải được danh mục mã lỗi. Tải lại trang.' : undefined)}
          hint={
            fault?.diagnosticConditions ??
            (assetIds.length === 0 ? 'Chưa chọn thiết bị nên chỉ có lỗi thi công.' : undefined)
          }
        >
          <Select
            id={`${idPrefix}-fault`}
            value={fault ? draft.faultCode : ''}
            disabled={disabled}
            aria-invalid={errors.faultCode ? true : undefined}
            aria-describedby={fieldMessageId(`${idPrefix}-fault`)}
            onChange={(e) => onChange({ faultCode: e.target.value })}
          >
            <option value="">{faults.isPending ? 'Đang tải mã lỗi…' : 'Chọn mã lỗi'}</option>
            {options.map((f) => (
              <option key={f.faultId} value={f.code}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="sm:col-span-2">
        <Checkbox
          label="Lỗi không có trong danh mục"
          description="Quản lý và quản trị bổ sung mã, rồi bạn sửa lại chẩn đoán."
          checked={draft.unresolved}
          disabled={disabled}
          onChange={(e) => onChange({ unresolved: e.target.checked, faultCode: '' })}
        />
      </div>
      {/* Chỉ hỏi hiện trạng khi lỗi chưa có mã (backend bắt buộc khi đó); bỏ ô nguyên nhân */}
      {draft.unresolved && (
        <Field
          label="Hiện trạng quan sát"
          htmlFor={`${idPrefix}-observed`}
          required
          className="sm:col-span-2"
          error={errors.observedCondition}
        >
          <Textarea
            id={`${idPrefix}-observed`}
            rows={2}
            maxLength={OBSERVED_MAX}
            value={draft.observedCondition}
            disabled={disabled}
            aria-invalid={errors.observedCondition ? true : undefined}
            aria-describedby={fieldMessageId(`${idPrefix}-observed`)}
            onChange={(e) => onChange({ observedCondition: e.target.value })}
          />
        </Field>
      )}
      <Field label="Cách sửa đề xuất" htmlFor={`${idPrefix}-method`} hint="Hệ thống xét bảo hành theo cách sửa này.">
        <Select
          id={`${idPrefix}-method`}
          value={draft.repairMethod}
          disabled={disabled}
          onChange={(e) => onChange({ repairMethod: e.target.value })}
        >
          <option value="">Chưa đề xuất</option>
          {REPAIR_METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </Select>
      </Field>
      {!draft.unresolved && fault && (
        <div className="space-y-3 sm:col-span-2">
          <Button
            size="sm"
            variant="soft"
            icon="verified_user"
            disabled={disabled || preview.isPending}
            onClick={() => void check()}
          >
            {preview.isPending ? 'Đang kiểm tra…' : 'Xem thử bảo hành'}
          </Button>
          <FormError error={preview.error} />
          {result?.key === key && (
            <div className="rounded-container bg-surface-2 p-3">
              <p className="mb-2 text-meta text-fg-2">
                {asset ? assetName(asset) : 'Phần thi công'}. Chỉ để xem thử, hệ thống xét lại khi gửi chẩn đoán.
              </p>
              <WarrantyEvaluation evaluation={result.evaluation} />
              {/* c8fd08f: không chờ xác nhận điều khoản; chỉ thiếu ảnh của buổi khi chính sách yêu cầu bằng chứng */}
              {result.evaluation.candidates.some((c) => c.reasonCodes.includes('REQUIRED_EVIDENCE_MISSING')) && (
                <p className="mt-3 border-t border-line pt-3 text-body text-fg">
                  Buổi này chưa có ảnh của lỗi. Tải ảnh lên ở khối Ảnh trước khi gửi chẩn đoán để hệ thống xét được bảo
                  hành.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
