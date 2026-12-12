import { useCallback } from 'react'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { OnSiteSurveyAmendments } from '@/features/onsite-survey/OnSiteSurveyAmendments'
import { OnSiteSurveyFiles } from '@/features/onsite-survey/OnSiteSurveyFiles'
import { OnSiteSurveySummary } from '@/features/onsite-survey/OnSiteSurveySummary'
import { onSiteSurveyStatusMeta } from '@/features/onsite-survey/onSiteSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useStaffOnSiteSurveyQuery } from '@/hooks/useOnSiteSurvey'
import { getStaffOnSiteSurveyAttachmentUrl } from '@/services/onSiteSurveyService'
import { errorMessage } from '@/services/api/errors'

// Biên bản khảo sát tại công trình, chỉ đọc, mở từ mục giấy tờ pháp lý trước khi thi công để quản lý / quản trị dựa vào đó
// kết luận từng mục (mái, đấu nối điện, an toàn). GET /api/survey-requests/{id}/onsite-survey cho phép quản lý, quản trị
function SurveyBody({ surveyRequestId }: { surveyRequestId: string }) {
  const query = useStaffOnSiteSurveyQuery(surveyRequestId)
  const getUrl = useCallback(
    (attachmentId: string) => getStaffOnSiteSurveyAttachmentUrl(surveyRequestId, attachmentId),
    [surveyRequestId],
  )
  if (query.isPending)
    return (
      <div className="space-y-3" aria-busy>
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    )
  if (query.isError)
    return (
      <ErrorState
        title="Không tải được biên bản khảo sát."
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  const survey = query.data
  if (!survey) return <p className="text-body text-fg-2">Công trình này chưa có biên bản khảo sát tại công trình.</p>
  const status = onSiteSurveyStatusMeta(survey.status)
  if (survey.status !== 'COMPLETED')
    return (
      <div className="space-y-2">
        <Badge tone={status.tone}>{status.label}</Badge>
        <p className="tnum text-body text-fg-2">
          {survey.startedAt
            ? `Kỹ thuật viên bắt đầu khảo sát lúc ${formatMoment(survey.startedAt)} nhưng chưa hoàn thành biên bản.`
            : 'Kỹ thuật viên đã mở biên bản nhưng chưa bắt đầu khảo sát.'}
        </p>
      </div>
    )
  return (
    <div className="space-y-6">
      <OnSiteSurveySummary survey={survey} />
      <section aria-labelledby="survey-detail-files">
        <h3 id="survey-detail-files" className="mb-3 text-body font-semibold text-fg">
          Ảnh và tài liệu
        </h3>
        <OnSiteSurveyFiles attachments={survey.attachments} getUrl={getUrl} emptyText="Không có tệp nào." />
      </section>
      <OnSiteSurveyAmendments survey={survey} />
    </div>
  )
}

export function SurveyDetailDialog({ surveyRequestId, onClose }: { surveyRequestId: string; onClose: () => void }) {
  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && onClose()}
      className="max-w-3xl"
      aria-label="Kết quả khảo sát tại công trình"
    >
      <DialogTitle>Kết quả khảo sát tại công trình</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Dựa vào biên bản của kỹ thuật viên để ghi nhận giấy tờ pháp lý trước khi thi công.
      </p>
      <div className="mt-4">
        <SurveyBody surveyRequestId={surveyRequestId} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
