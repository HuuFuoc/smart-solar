import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { Skeleton } from '@/components/common/ui/states'
import { FeasibilityRequirements } from '@/features/onsite-survey/FeasibilityRequirements'
import { feasibilityLabel, feasibilityTone } from '@/features/onsite-survey/onSiteSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useStaffOnSiteSurveyQuery } from '@/hooks/useOnSiteSurvey'

// Phương án lắp đặt kỹ thuật viên kết luận trong biên bản khảo sát, đặt ngay trên giấy tờ pháp lý để quản lý dựa vào đó
// kết luận từng mục. Chỉ đọc: biên bản là của kỹ thuật viên. Cùng query với hộp thoại xem chi tiết nên mở hộp thoại không tải lại

/** Câu cho người đọc biên bản; gợi ý trong form ("ghi ở phần ghi chú") là lời dặn kỹ thuật viên */
const OUTCOME: Record<string, string> = {
  FEASIBLE: 'Kỹ thuật viên xác nhận công trình đạt đủ ba yêu cầu, lắp theo phương án bình thường:',
  FEASIBLE_WITH_CONDITIONS:
    'Có yêu cầu (kết cấu mái, PCCC hay đấu nối điện) chưa đạt nhưng xử lý được trước khi lắp. Yêu cầu nào và việc cần làm nằm trong ghi chú của kỹ thuật viên.',
  NOT_FEASIBLE:
    'Có yêu cầu (kết cấu mái, PCCC hay đấu nối điện) không đạt và không xử lý được. Lý do nằm trong ghi chú của kỹ thuật viên.',
}

export function SurveyFeasibility({ surveyRequestId, onView }: { surveyRequestId: string; onView: () => void }) {
  const query = useStaffOnSiteSurveyQuery(surveyRequestId)
  const survey = query.data
  const completed = survey?.status === 'COMPLETED'
  const feasibility = completed ? survey.data.installationFeasibility : null
  const notes = completed ? survey.data.notes?.trim() : null

  let body
  if (query.isPending) body = <Skeleton className="mt-2 h-12" />
  else if (query.isError)
    body = (
      <p className="mt-1 text-body text-fg-2">
        Không tải được biên bản khảo sát.{' '}
        <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
          Tải lại
        </Button>
      </p>
    )
  else if (!survey) body = <p className="mt-1 text-body text-fg-2">Công trình này chưa có biên bản khảo sát.</p>
  else if (!completed)
    body = <p className="mt-1 text-body text-fg-2">Kỹ thuật viên chưa hoàn thành biên bản khảo sát.</p>
  else
    body = (
      <>
        <p className="tnum mt-1 text-meta text-fg-2">
          Theo khảo sát tại công trình{survey.completedAt ? `, hoàn thành ${formatMoment(survey.completedAt)}` : ''}
        </p>
        <dl className="mt-3">
          <dt className="text-meta text-fg-2">Khả năng lắp đặt</dt>
          <dd className="mt-1">
            {feasibility ? (
              <Badge tone={feasibilityTone(feasibility)}>{feasibilityLabel(feasibility)}</Badge>
            ) : (
              <span className="text-body text-fg-2">Biên bản không ghi.</span>
            )}
          </dd>
          {feasibility && OUTCOME[feasibility] && (
            <dd className="mt-1 text-body text-fg-2">
              {OUTCOME[feasibility]}
              {feasibility === 'FEASIBLE' && <FeasibilityRequirements className="block" />}
            </dd>
          )}
          {notes ? (
            <>
              <dt className="mt-3 text-meta text-fg-2">Ghi chú của kỹ thuật viên</dt>
              <dd className="mt-1 text-body whitespace-pre-line text-fg">{notes}</dd>
            </>
          ) : (
            feasibility &&
            feasibility !== 'FEASIBLE' && (
              <dd className="mt-3 text-body text-fg-2">
                Kỹ thuật viên không ghi chú, hỏi lại trước khi ghi nhận giấy tờ.
              </dd>
            )
          )}
        </dl>
        <Button variant="secondary" size="sm" icon="fact_check" className="mt-3" onClick={onView}>
          Xem khảo sát chi tiết
        </Button>
      </>
    )

  return (
    <section aria-labelledby="checklist-feasibility" className="mb-4 border-b border-line pb-4">
      <h3 id="checklist-feasibility" className="text-body font-semibold text-fg">
        Phương án lắp đặt
      </h3>
      {body}
    </section>
  )
}
