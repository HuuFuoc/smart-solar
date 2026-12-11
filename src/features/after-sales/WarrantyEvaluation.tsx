import { Badge } from '@/components/common/ui/badge'
import { eligibilityMeta, reasonLabel, remediesText, warrantyTypeLabel } from '@/features/warranty/warrantyDisplay'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import type { WarrantyEvaluationView } from '@/types/res/structuredAfterSalesRes'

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
