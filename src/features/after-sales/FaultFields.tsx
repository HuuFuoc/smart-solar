import { Button } from '@/components/common/ui/button'
import { Checkbox, Field, fieldMessageId, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { assetName } from '@/features/after-sales/serviceDisplay'
import {
  applicableFaults,
  faultDraftForAssets,
  groupPreviews,
  mixedAssetTypes,
  OBSERVED_MAX,
  PREVIEW_ASSET_MAX,
  previewAssetIds,
  type FaultDraft,
  type FaultErrors,
} from '@/features/after-sales/technicianVisitRules'
import { WarrantyEvaluation } from '@/features/after-sales/WarrantyEvaluation'
import { FormError } from '@/features/warranty/FormError'
import { REPAIR_METHODS, assetNotActiveText, evaluationRemedyConflicts } from '@/features/warranty/warrantyDisplay'
import { useActiveFaultsQuery, useEvaluationPreviewsQuery } from '@/hooks/useStructuredAfterSales'
import type { InstalledAssetView } from '@/types/res/customerAfterSalesRes'
import type { DiagnosticFaultView } from '@/types/res/warrantyRes'

type Asset = InstalledAssetView

const typesOf = (assetIds: string[], assets: Asset[]) =>
  assets.filter((a) => assetIds.includes(a.assetId)).map((a) => a.assetType)

/**
 * Đổi thiết bị của hạng mục: mã lỗi không còn hợp với thiết bị mới thì bỏ chọn, kèm cách sửa đã chọn cho mã đó; bỏ hết thiết bị thì bỏ
 * cách sửa cần thiết bị (mang đi sửa, thay thiết bị). Chọn thiết bị không tự chọn cách sửa nào
 */
export function withAssets(
  draft: FaultDraft,
  assetIds: string[],
  assets: Asset[],
  faults: DiagnosticFaultView[] | undefined,
) {
  return { assetId: assetIds[0] ?? '', ...faultDraftForAssets(draft, typesOf(assetIds, assets), faults ?? []) }
}

/**
 * Mã lỗi, hiện trạng (chỉ khi lỗi chưa có mã), cách sửa đề xuất. Chọn mã lỗi thì tự xem thử bảo hành của từng thiết bị (backend không
 * lưu gì). Cách sửa là đề xuất của kỹ thuật viên và backend nhận mọi cách sửa ở bước chẩn đoán, nên web không khoá hay tự đổi cách sửa:
 * cách đang chọn vướng phạm vi của bảo hành đang áp (AFTER_SALES_PARTIAL_REMEDY_UNDETERMINED khi xét quyền) thì chỉ báo rõ để kỹ thuật
 * viên tự chọn. Thiết bị có kết luận bảo hành khác nhau hiện thành khối riêng
 */
export function FaultFields({
  idPrefix,
  visitId,
  draft,
  assetIds,
  assets,
  errors,
  disabled,
  hasParts = false,
  onChange,
}: {
  idPrefix: string
  visitId: string
  draft: FaultDraft
  assetIds: string[]
  assets: Asset[]
  errors: FaultErrors
  disabled?: boolean
  /** Hạng mục có ghi vật tư cần (cách sửa tại chỗ / mang đi cần thêm linh kiện) */
  hasParts?: boolean
  onChange: (change: Partial<FaultDraft>) => void
}) {
  const faults = useActiveFaultsQuery()
  const types = typesOf(assetIds, assets)
  const options = applicableFaults(faults.data ?? [], types)
  const fault = options.find((f) => f.code === draft.faultCode)
  const previewCode = !draft.unresolved && fault ? draft.faultCode : ''
  const previewIds = previewAssetIds(assetIds)
  const previews = useEvaluationPreviewsQuery(visitId, previewIds, previewCode)
  const groups = previewCode
    ? groupPreviews(previewIds.map((assetId, i) => ({ assetId, evaluation: previews[i]?.data })))
    : []
  const loading = Boolean(previewCode) && previews.some((p) => p.isPending)
  const failed = previews.filter((p) => p.isError)
  const retrying = failed.some((p) => p.isFetching)
  const assetOf = (assetId: string | null) => assets.find((a) => a.assetId === assetId)
  const groupName = (ids: (string | null)[]) => {
    if (ids.length === 1) {
      const asset = assetOf(ids[0]!)
      return asset ? assetName(asset) : 'Phần thi công'
    }
    const names = ids.map((id) => assetOf(id)).map((a) => (a ? assetName(a) : 'Phần thi công'))
    return `${ids.length} thiết bị: ${names.join(', ')}`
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
            (assetIds.length === 0
              ? 'Chưa chọn thiết bị nên chỉ có lỗi thi công.'
              : mixedAssetTypes(types)
                ? 'Thiết bị khác loại nên chỉ còn lỗi thi công. Lỗi của thiết bị thì tách mỗi loại thành một hạng mục.'
                : undefined)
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
      <Field
        label="Cách sửa đề xuất"
        htmlFor={`${idPrefix}-method`}
        hint={
          assetIds.length === 0
            ? 'Không gắn thiết bị thì chỉ sửa tại công trình. Hệ thống xét bảo hành theo cách sửa này.'
            : 'Hệ thống xét bảo hành theo cách sửa này.'
        }
      >
        <Select
          id={`${idPrefix}-method`}
          value={draft.repairMethod}
          disabled={disabled}
          aria-describedby={fieldMessageId(`${idPrefix}-method`)}
          onChange={(e) => onChange({ repairMethod: e.target.value })}
        >
          <option value="">Chưa đề xuất</option>
          {REPAIR_METHODS.map((m) => (
            <option key={m.value} value={m.value} disabled={assetIds.length === 0 && m.value !== 'ON_SITE'}>
              {m.label}
            </option>
          ))}
        </Select>
      </Field>
      {previewCode && (
        <div className="space-y-3 sm:col-span-2">
          {loading && <p className="text-meta text-fg-2">Đang xem thử bảo hành…</p>}
          {failed.length > 0 && (
            <div className="space-y-2">
              <FormError error={failed[0]!.error} />
              <Button
                size="sm"
                variant="soft"
                icon="verified_user"
                disabled={disabled || retrying}
                onClick={() => failed.forEach((p) => void p.refetch())}
              >
                {retrying ? 'Đang kiểm tra…' : 'Xem thử bảo hành'}
              </Button>
            </div>
          )}
          {groups.map((group) => {
            const conflicts = evaluationRemedyConflicts(group.evaluation, draft.repairMethod, hasParts)
            const notActive = group.evaluation.candidates.some((c) => c.reasonCodes.includes('ASSET_NOT_ACTIVE'))
              ? assetNotActiveText(assetOf(group.assetIds[0]!)?.status)
              : null
            return (
              <div key={group.assetIds.join('|')} className="rounded-container bg-surface-2 p-3">
                <p className="mb-2 text-meta text-fg-2">
                  {groupName(group.assetIds)}. Chỉ để xem thử, hệ thống xét lại khi gửi chẩn đoán.
                </p>
                <WarrantyEvaluation evaluation={group.evaluation} />
                {conflicts.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {conflicts.map((text) => (
                      <Notice key={text} tone="warn">
                        {text}
                      </Notice>
                    ))}
                  </div>
                )}
                {notActive && <p className="mt-3 border-t border-line pt-3 text-body text-fg">{notActive}</p>}
                {/* c8fd08f: không chờ xác nhận điều khoản; chỉ thiếu ảnh của buổi khi chính sách yêu cầu bằng chứng */}
                {group.evaluation.candidates.some((c) => c.reasonCodes.includes('REQUIRED_EVIDENCE_MISSING')) && (
                  <p className="mt-3 border-t border-line pt-3 text-body text-fg">
                    Buổi này chưa có ảnh của lỗi. Tải ảnh lên ở khối Ảnh trước khi gửi chẩn đoán để hệ thống xét được
                    bảo hành.
                  </p>
                )}
              </div>
            )
          })}
          {assetIds.length > PREVIEW_ASSET_MAX && (
            <p className="text-meta text-fg-2">
              Xem thử {PREVIEW_ASSET_MAX} trong {assetIds.length} thiết bị đã chọn. Hệ thống xét riêng từng thiết bị khi
              gửi chẩn đoán.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
