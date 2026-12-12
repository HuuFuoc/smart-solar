import { Badge } from '@/components/common/ui/badge'
import {
  eligibilityMeta,
  reasonLabel,
  remediesText,
  replacementEligibilityMeta,
  replacementReasonLabel,
  warrantyTypeLabel,
} from '@/features/warranty/warrantyDisplay'
import { missingConditionText } from '@/features/after-sales/structuredRules'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import type { ReplacementEvaluationView, WarrantyEvaluationView } from '@/types/res/structuredAfterSalesRes'

/** Kết quả backend đánh giá từng loại bảo hành cho một lỗi. Chỉ để đọc; quản lý vẫn là người quyết định */
export function WarrantyEvaluation({ evaluation: e }: { evaluation: WarrantyEvaluationView }) {
  return (
    <ul className="divide-y divide-line">
      {e.candidates.map((c) => {
        const meta = eligibilityMeta(c.result)
        return (
          <li key={c.warrantyType} className="space-y-1 py-2 first:pt-0 last:pb-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-body font-medium text-fg">{warrantyTypeLabel(c.warrantyType)}</span>
              <Badge tone={meta.tone}>{meta.label}</Badge>
            </p>
            <p className="text-meta text-fg-2">
              {c.reasonCodes.map(reasonLabel).join('. ')}
              {c.warrantyEndsAt && `. Hạn tới ${formatDateVn(c.warrantyEndsAt)}`}
              {c.result !== 'NOT_ELIGIBLE' && c.remedyScope.length > 0 && `. Gồm: ${remediesText(c.remedyScope)}`}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Đánh giá đổi mới miễn phí. Lý do có nhãn thì hiện nhãn; có mã chưa có nhãn thì hiện câu giải thích của backend. Điều còn thiếu
 * là câu gốc của backend, không tự tính quyền đổi mới ở giao diện
 */
export function ReplacementEvaluation({ evaluation: r }: { evaluation: ReplacementEvaluationView }) {
  const meta = replacementEligibilityMeta(r.result)
  const labels = r.reasonCodes.map(replacementReasonLabel)
  const known = labels.filter((l): l is string => l !== null)
  return (
    <div className="space-y-1">
      <p className="flex flex-wrap items-center gap-2">
        <span className="text-body font-medium text-fg">Đổi mới miễn phí</span>
        <Badge tone={meta.tone}>{meta.label}</Badge>
        {r.basis === 'LEGACY_REMEDY_SCOPE' && <span className="text-meta text-fg-2">Theo điều khoản cũ</span>}
      </p>
      <p className="text-meta text-fg-2">
        {known.join('. ')}
        {known.length < labels.length && `${known.length > 0 ? '. ' : ''}${r.explanation}`}
        {r.replacementEndsAt &&
          `. Hạn đổi mới ${r.replacementStartsAt ? `${formatDateVn(r.replacementStartsAt)} - ` : 'tới '}${formatDateVn(r.replacementEndsAt)}`}
      </p>
      {r.missingConditions.length > 0 && (
        <ul className="list-disc pl-5 text-meta text-fg-2">
          {r.missingConditions.map((m) => (
            <li key={m}>{missingConditionText(m)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
