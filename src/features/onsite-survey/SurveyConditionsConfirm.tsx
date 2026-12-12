import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { contractSigningKeys } from '@/hooks/useContractSigning'
import { useConfirmSurveyConditionsMutation, useMyOnSiteSurveyQuery } from '@/hooks/useOnSiteSurvey'
import { useMyAppointmentsQuery } from '@/hooks/useTechnicianJobs'
import type { OnSiteSurveyView } from '@/types/res/technicianOnSiteSurveyRes'

// Kết luận khảo sát có điều kiện (lắp được có điều kiện, hoặc một đánh giá phù hợp có điều kiện): kỹ thuật viên khảo sát xác nhận điều
// kiện đã đáp ứng cho đúng bản biên bản hiện tại trước khi hoàn tất hợp đồng (backend 41c6517). Bổ sung biên bản tạo bản mới thì xác nhận
// lại. Xác nhận không sửa số liệu của biên bản

const NOTE_MAX = 1000

export function SurveyConditionsConfirm({
  appointmentId,
  survey,
}: {
  appointmentId: string
  survey: OnSiteSurveyView
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirmSurveyConditionsMutation(appointmentId)
  const [open, setOpen] = useState(false)
  const c = survey.conditions
  if (survey.status !== 'COMPLETED' || !c?.hasConditions) return null

  if (c.confirmed)
    return (
      <Notice tone="ok" title={`Đã xác nhận điều kiện của biên bản bản ${c.confirmedVersion ?? survey.version}`}>
        {[c.confirmedAt ? `Lúc ${formatMoment(c.confirmedAt)}.` : null, c.note].filter(Boolean).join(' ')}
      </Notice>
    )

  const notFeasible = survey.data.installationFeasibility === 'NOT_FEASIBLE'
  return (
    <>
      <Notice tone="warn" title={`Chưa xác nhận điều kiện của biên bản bản ${survey.version}`}>
        <p>
          {notFeasible
            ? 'Kết luận không lắp được thì không xác nhận được. Bổ sung biên bản nếu hiện trạng đã thay đổi.'
            : 'Xử lý xong các điều kiện đã ghi thì xác nhận. Hợp đồng chỉ hoàn tất được sau bước này.'}
        </p>
        {!notFeasible && (
          <Button icon="task_alt" variant="primary" size="sm" className="mt-3" onClick={() => setOpen(true)}>
            Xác nhận điều kiện đã đáp ứng
          </Button>
        )}
      </Notice>
      <ReasonDialog
        open={open}
        title="Xác nhận điều kiện đã đáp ứng?"
        description={`Áp dụng cho biên bản bản ${survey.version}. Ghi đã xử lý gì, ví dụ đã thay CB tổng, ảnh trong hồ sơ.`}
        label="Cách đã đáp ứng"
        maxLength={NOTE_MAX}
        submitLabel="Xác nhận"
        icon="task_alt"
        onSubmit={async (note) => {
          await confirm.mutateAsync({ revision: survey.revision, note })
          // Hoàn tất hợp đồng đọc lại kết luận khảo sát
          void queryClient.invalidateQueries({ queryKey: contractSigningKeys.all })
          toast.success('Đã xác nhận điều kiện của khảo sát.')
        }}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

/** Trên trang chuẩn bị hợp đồng: tìm lịch khảo sát của chính kỹ thuật viên theo yêu cầu khảo sát rồi xác nhận ngay tại đó */
export function ContractSurveyConditions({ surveyRequestId }: { surveyRequestId: string }) {
  const appointments = useMyAppointmentsQuery()
  const appointmentId =
    appointments.data?.find((a) => a.surveyRequestId === surveyRequestId && a.status === 'COMPLETED')?.appointmentId ??
    appointments.data?.find((a) => a.surveyRequestId === surveyRequestId)?.appointmentId
  const survey = useMyOnSiteSurveyQuery(appointmentId, { enabled: Boolean(appointmentId) })
  if (appointments.isPending || (appointmentId && survey.isPending)) return null
  if (!appointmentId || !survey.data)
    return (
      <Notice tone="warn" title="Điều kiện của khảo sát chưa được xác nhận">
        Kỹ thuật viên khảo sát xác nhận ở lịch khảo sát của công trình này trước khi hoàn tất hợp đồng.
      </Notice>
    )
  return <SurveyConditionsConfirm appointmentId={appointmentId} survey={survey.data} />
}
