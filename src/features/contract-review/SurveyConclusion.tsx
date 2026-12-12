import { Badge } from '@/components/common/ui/badge'
import {
  feasibilityLabel,
  feasibilityTone,
  requiredPermitsText,
  roofConditionLabel,
  suitabilityLabel,
} from '@/features/onsite-survey/onSiteSurveyDisplay'
import { Facts } from '@/features/pre-surveys/Facts'
import { directionLabel } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { SurveyConclusionView } from '@/types/res/contractSigningRes'

const num = (value: number | null, unit: string) => (value === null ? '—' : `${value.toLocaleString('vi-VN')} ${unit}`)

/** Kết luận khảo sát dùng để duyệt hợp đồng và điều kiện thi công */
export function SurveyConclusion({ survey: s }: { survey: SurveyConclusionView | null }) {
  if (!s) return <p className="text-body text-fg-2">Chưa có biên bản khảo sát đã hoàn thành.</p>
  const notes = [
    { k: 'Lý do kết luận', v: s.feasibilityReasons },
    { k: 'Nhận xét kết cấu', v: s.structuralAssessmentNotes },
    { k: 'Yêu cầu an toàn', v: s.safetyRequirements },
    { k: 'Đấu nối điện', v: s.electricalConnectionNotes },
    { k: 'Vị trí đặt inverter', v: s.proposedInverterLocation },
    { k: 'Bố trí tấm pin', v: s.proposedPanelLayoutNotes },
    { k: 'Ghi chú', v: s.notes },
  ].flatMap((x) => (x.v ? [{ k: x.k, v: x.v }] : []))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {s.feasibility && <Badge tone={feasibilityTone(s.feasibility)}>{feasibilityLabel(s.feasibility)}</Badge>}
        <span className="tnum text-meta text-fg-2">
          Biên bản {s.version}
          {s.completedAt && `, hoàn thành ${formatMoment(s.completedAt)}`}
        </span>
      </div>
      <Facts
        items={[
          {
            k: 'Kết cấu mái',
            v: s.structuralSuitability ? suitabilityLabel(s.structuralSuitability) : 'Chưa đánh giá',
          },
          {
            k: 'Hệ thống điện',
            v: s.electricalSuitability ? suitabilityLabel(s.electricalSuitability) : 'Chưa đánh giá',
          },
          {
            k: 'An toàn PCCC',
            v: s.fireSafetySuitability ? suitabilityLabel(s.fireSafetySuitability) : 'Chưa đánh giá',
          },
          { k: 'Giấy tờ pháp lý', v: requiredPermitsText(s.permits) },
          ...(s.hasConditions
            ? [{ k: 'Điều kiện', v: s.conditionsConfirmed ? 'Đã xác nhận đáp ứng' : 'Chưa xác nhận' }]
            : []),
          { k: 'Mái', v: [s.roofType, s.roofMaterial].filter(Boolean).join(', ') || '—' },
          { k: 'Tình trạng mái', v: roofConditionLabel(s.roofCondition) },
          { k: 'Diện tích lắp được', v: num(s.usableAreaM2, 'm²') },
          { k: 'Độ dốc', v: num(s.tiltDegree, 'độ') },
          { k: 'Hướng mái', v: s.azimuthDegree === null ? '—' : directionLabel(s.azimuthDegree) },
        ]}
      />
      {notes.length > 0 && <Facts column items={notes} className="[&_dd]:whitespace-pre-line" />}
    </div>
  )
}
