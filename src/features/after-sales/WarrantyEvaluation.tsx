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
import type {
  ReplacementEvaluationView,
  WarrantyCandidateView,
  WarrantyEvaluationView,
} from '@/types/res/structuredAfterSalesRes'

/** Lý do có nhãn, hạn và phần được làm miễn phí trong một câu; mã chưa có nhãn bỏ qua, không in mã hay câu tiếng Anh */
function candidateText(c: WarrantyCandidateView) {
  const parts = c.reasonCodes.map(reasonLabel).filter((l): l is string => l !== null)
  if (c.warrantyEndsAt) parts.push(`Hạn tới ${formatDateVn(c.warrantyEndsAt)}`)
  if (c.result !== 'NOT_ELIGIBLE' && c.remedyScope.length > 0) parts.push(`Gồm: ${remediesText(c.remedyScope)}`)
  return parts.length > 0 ? `${parts.join('. ')}.` : null
}

/** Kết quả backend đánh giá từng loại bảo hành cho một lỗi. Chỉ để đọc; backend tự quyết (9b9a1c5) */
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
            <p className="text-meta text-fg-2">{candidateText(c)}</p>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Đánh giá đổi mới miễn phí. Chỉ hiện lý do có nhãn tiếng Việt; mã chưa có nhãn bỏ qua (không in câu tiếng Anh của backend). Không tự
 * tính quyền đổi mới ở giao diện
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
        {[
          ...known,
          ...(r.replacementEndsAt
            ? [
                `Hạn đổi mới ${r.replacementStartsAt ? `${formatDateVn(r.replacementStartsAt)} - ` : 'tới '}${formatDateVn(r.replacementEndsAt)}`,
              ]
            : []),
        ].join('. ')}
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
