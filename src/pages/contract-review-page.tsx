import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ContractConfirmDialog } from '@/features/contracts/ContractConfirmDialog'
import { ContractContent, contentOfReview } from '@/features/contract-review/ContractContent'
import { SupplementForm } from '@/features/contract-review/SupplementForm'
import { reviewStatusMeta } from '@/features/contract-review/reviewDisplay'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import {
  useApproveReviewMutation,
  useReturnReviewMutation,
  useSubmitReviewMutation,
  useTechnicalReviewQuery,
  type Reviewer,
} from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { ContractTechnicalReviewView } from '@/types/res/contractSigningRes'

// Duyệt kỹ thuật một hợp đồng. Kỹ thuật viên đã khảo sát bổ sung thông tin và gửi; quản lý duyệt hoặc trả lại đúng bản đang xem. Nút
// hiện theo quyền backend trả (`allowedActions`)

function ReviewState({ c, reviewer }: { c: ContractTechnicalReviewView; reviewer: Reviewer }) {
  const meta = reviewStatusMeta(c.review.status)
  const submit = useSubmitReviewMutation(c.contractId)
  const approve = useApproveReviewMutation(c.contractId)
  const sendBack = useReturnReviewMutation(c.contractId)
  const [open, setOpen] = useState<'submit' | 'approve' | 'return' | null>(null)
  const { canSubmit, canApprove, canReturn } = c.allowedActions
  const missing = c.warrantySchedule.items.filter((i) => i.status === 'POLICY_MISSING')

  return (
    <Panel>
      <PanelHeader title="Tình trạng duyệt" action={<Badge tone={meta.tone}>{meta.label}</Badge>} />
      <div className="space-y-4">
        {c.review.status === 'RETURNED' && c.review.reason && (
          <Notice tone="danger" title="Quản lý trả lại">
            {c.review.reason}
          </Notice>
        )}
        {c.review.status === 'APPROVED' && !c.review.approvalCurrent && (
          <Notice tone="warn">Nội dung hợp đồng đã đổi sau khi duyệt. Cần gửi duyệt lại.</Notice>
        )}
        {reviewer === 'manager' && canApprove && missing.length > 0 && (
          <Notice tone="warn" title="Chưa duyệt được vì thiếu chính sách bảo hành">
            {missing.map((i) => i.name).join(', ')}. Kích hoạt chính sách rồi trả lại để kỹ thuật viên gửi lại.
          </Notice>
        )}
        <Facts
          items={[
            { k: 'Lần gửi', v: c.review.round === 0 ? 'Chưa gửi' : `Lần ${c.review.round}` },
            { k: 'Gửi lúc', v: c.review.submittedAt ? formatMoment(c.review.submittedAt) : '—' },
            { k: 'Quyết định lúc', v: c.review.reviewedAt ? formatMoment(c.review.reviewedAt) : '—' },
            ...(c.review.status === 'APPROVED' && c.review.reason ? [{ k: 'Ghi chú duyệt', v: c.review.reason }] : []),
          ]}
        />
        <div className="flex flex-wrap gap-3">
          {canSubmit && (
            <Button icon="send" variant="primary" onClick={() => setOpen('submit')}>
              Gửi quản lý duyệt
            </Button>
          )}
          {canApprove && (
            <Button icon="verified" variant="primary" disabled={missing.length > 0} onClick={() => setOpen('approve')}>
              Duyệt
            </Button>
          )}
          {canReturn && (
            <Button icon="undo" variant="warn" onClick={() => setOpen('return')}>
              Trả lại
            </Button>
          )}
        </div>
      </div>

      {open === 'submit' && (
        <ContractConfirmDialog
          title="Gửi quản lý duyệt?"
          confirmLabel="Gửi duyệt"
          icon="send"
          successText="Đã gửi quản lý duyệt"
          run={() => submit.mutateAsync(c.revision)}
          formatError={errorMessage}
          onClose={() => setOpen(null)}
        >
          <p>
            Bảng bảo hành được chụp lại theo chính sách đang áp dụng lúc gửi. Trong lúc chờ duyệt bạn không sửa được hợp
            đồng.
          </p>
        </ContractConfirmDialog>
      )}
      <ReasonDialog
        open={open === 'approve'}
        title="Duyệt kỹ thuật?"
        description="Khách sẽ trả 30% và ký đúng bản này. Duyệt không thay cho chữ ký của công ty."
        label="Ghi chú"
        optional
        submitLabel="Duyệt"
        icon="verified"
        onSubmit={async (reason) => {
          await approve.mutateAsync({ expectedRevision: c.revision, reason: reason || null })
          toast.success('Đã duyệt kỹ thuật')
        }}
        onClose={() => setOpen(null)}
      />
      <ReasonDialog
        open={open === 'return'}
        title="Trả lại kỹ thuật viên?"
        description="Ghi rõ phần cần sửa. Kỹ thuật viên sửa rồi gửi lại."
        submitLabel="Trả lại"
        icon="undo"
        variant="warn"
        onSubmit={async (reason) => {
          await sendBack.mutateAsync({ expectedRevision: c.revision, reason })
          toast.success('Đã trả lại kỹ thuật viên')
        }}
        onClose={() => setOpen(null)}
      />
    </Panel>
  )
}

function ContractReviewPage({ reviewer }: { reviewer: Reviewer }) {
  const { id = '' } = useParams()
  const query = useTechnicalReviewQuery(reviewer, id)
  const portal = reviewer === 'manager' ? ROUTES.manage : ROUTES.tech
  usePageCrumb(query.data?.contractNumber)
  return (
    <>
      <PageHeader
        back={
          reviewer === 'manager'
            ? { to: ROUTES.manage.contractReviews, label: 'Duyệt kỹ thuật hợp đồng' }
            : { to: withId(ROUTES.tech.contract, id), label: 'Trang hợp đồng' }
        }
        title={query.data ? `Duyệt kỹ thuật ${query.data.contractNumber}` : 'Duyệt kỹ thuật hợp đồng'}
        actions={
          <>
            <ButtonLink to={withId(portal.contract, id)} icon="description">
              Trang hợp đồng
            </ButtonLink>
            <ButtonLink to={withId(portal.contractSigning, id)} icon="draw">
              Ký trên ứng dụng
            </ButtonLink>
          </>
        }
      />
      <QueryBoundary query={query}>
        {(c) => (
          <div className="space-y-6">
            <ReviewState c={c} reviewer={reviewer} />
            {c.allowedActions.canSupplement && <SupplementForm key={c.contractId} review={c} />}
            <ContractContent content={contentOfReview(c)} />
          </div>
        )}
      </QueryBoundary>
    </>
  )
}

export const ManageContractReviewPage = () => <ContractReviewPage reviewer="manager" />
export const TechContractReviewPage = () => <ContractReviewPage reviewer="technician" />
