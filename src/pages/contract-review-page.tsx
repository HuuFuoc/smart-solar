import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { Skeleton } from '@/components/common/ui/states'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ContractConfirmDialog } from '@/features/contracts/ContractConfirmDialog'
import { CompanySignDialog } from '@/features/contract-review/CompanySignDialog'
import { ContractContent, contentOfReview, contentOfSigning } from '@/features/contract-review/ContractContent'
import { FinalDocumentPanel, SignaturesPanel } from '@/features/contract-review/SigningStatus'
import { SupplementForm } from '@/features/contract-review/SupplementForm'
import {
  IDENTITY_NUMBER_LABEL,
  REJECT_REASON_MAX,
  blockerText,
  canCompanySign,
  hasIdentityNumber,
  identityFailureText,
  openBlockers,
  reviewStatusMeta,
  signingStateMeta,
} from '@/features/contract-review/reviewDisplay'
import { goToBlock } from '@/features/contracts/goToBlock'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import {
  useRejectSigningMutation,
  useSigningPackageQuery,
  useSubmitReviewMutation,
  useTechnicalReviewQuery,
  type Reviewer,
} from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { ApiError, errorMessage } from '@/services/api/errors'
import type { ContractTechnicalReviewView, SigningPackageView } from '@/types/res/contractSigningRes'

// Chuẩn bị và ký xác nhận một hợp đồng 30/70 (Business V4). Kỹ thuật viên bổ sung thông tin rồi hoàn tất để ký; khách ký trên ứng
// dụng; quản lý đọc nội dung khách đã ký rồi ký xác nhận hoặc từ chối kèm lý do. Không còn bước quản lý duyệt riêng. Nút hiện theo
// quyền backend trả (`allowedActions` của người đang đọc) và gói ký của nhân viên

function missingPolicies(c: ContractTechnicalReviewView) {
  return c.warrantySchedule.items.filter((i) => i.status === 'POLICY_MISSING')
}

/** Lỗi hoàn tất: thiếu định danh thì nói rõ cần làm gì (đọc `details` hoặc `fieldErrors`), lỗi khác như thường */
function submitErrorText(e: unknown) {
  if (e instanceof ApiError && e.code === 'CONTRACT_CUSTOMER_IDENTITY_VALIDATION_FAILED') {
    const details = e.details && typeof e.details === 'object' ? (e.details as Record<string, unknown>) : {}
    return identityFailureText({ ...e.fieldErrors, ...details })
  }
  return errorMessage(e)
}

/** Phần của kỹ thuật viên: hoàn tất (hoặc hoàn tất lại) để mời khách ký */
function TechnicianState({ c }: { c: ContractTechnicalReviewView }) {
  const meta = reviewStatusMeta(c.review.status)
  const submit = useSubmitReviewMutation(c.contractId)
  const [open, setOpen] = useState(false)
  const missing = missingPolicies(c)
  // Backend bắt buộc số định danh 12 chữ số trước khi hoàn tất hợp đồng 30/70; nút chờ tới khi đã lưu số hợp lệ
  const noIdentity = c.allowedActions.canSubmit && !hasIdentityNumber(c.supplement)

  return (
    <Panel>
      <PanelHeader title="Tình trạng hợp đồng" action={<Badge tone={meta.tone}>{meta.label}</Badge>} />
      <div className="space-y-4">
        {c.review.status === 'RETURNED' && c.review.reason && (
          <Notice tone="danger" title="Quản lý đã từ chối">
            {c.review.reason}. Sửa rồi hoàn tất lại; khách và quản lý ký lại bản mới.
          </Notice>
        )}
        {missing.length > 0 && (
          <Notice tone="warn" title="Còn hạng mục chưa có chính sách bảo hành">
            {missing.map((i) => i.name).join(', ')}. Quản trị lập chính sách, quản lý kích hoạt, rồi bạn hoàn tất lại để
            bảng bảo hành lấy chính sách mới.
          </Notice>
        )}
        {noIdentity && (
          <Notice tone="warn" title={`Chưa có ${IDENTITY_NUMBER_LABEL} của khách`}>
            Nhập đúng 12 chữ số trên căn cước của khách ở mục Thông tin bổ sung bên dưới rồi bấm Lưu thông tin. Sau đó
            bấm Hoàn tất để ký.
          </Notice>
        )}
        <Facts
          items={[
            { k: 'Lần hoàn tất', v: c.review.round === 0 ? 'Chưa hoàn tất' : `Lần ${c.review.round}` },
            { k: 'Hoàn tất lúc', v: c.review.submittedAt ? formatMoment(c.review.submittedAt) : '—' },
            { k: 'Quản lý quyết định lúc', v: c.review.reviewedAt ? formatMoment(c.review.reviewedAt) : '—' },
          ]}
        />
        {c.allowedActions.canSubmit && (
          <div className="flex flex-wrap gap-3">
            {noIdentity && c.allowedActions.canSupplement && (
              <Button icon="badge" variant="primary" onClick={() => goToBlock('contract-supplement')}>
                Nhập số định danh
              </Button>
            )}
            <Button
              icon="send"
              variant={noIdentity ? 'secondary' : 'primary'}
              disabled={noIdentity}
              onClick={() => setOpen(true)}
            >
              {c.review.round > 0 ? 'Hoàn tất lại để ký' : 'Hoàn tất để ký'}
            </Button>
          </div>
        )}
      </div>

      {open && (
        <ContractConfirmDialog
          title="Hoàn tất để ký?"
          confirmLabel="Hoàn tất"
          icon="send"
          successText="Đã hoàn tất. Khách được mời ký trên ứng dụng."
          run={() => submit.mutateAsync(c.revision)}
          formatError={submitErrorText}
          onClose={() => setOpen(false)}
        >
          <p>
            Bảng bảo hành được chụp lại theo chính sách đang áp dụng lúc hoàn tất. Khách ký đúng bản này. Sửa trước khi
            khách ký thì phải hoàn tất lại; khách đã ký thì chỉ quản lý từ chối mới mở lại được.
          </p>
        </ContractConfirmDialog>
      )}
    </Panel>
  )
}

/** Phần của quản lý: ký xác nhận sau khi khách đã ký, hoặc từ chối kèm lý do */
function ManagerState({ c, p }: { c: ContractTechnicalReviewView; p: SigningPackageView | undefined }) {
  const meta = reviewStatusMeta(c.review.status)
  const reject = useRejectSigningMutation(c.contractId)
  const [open, setOpen] = useState<'sign' | 'reject' | null>(null)
  const canReject = c.allowedActions.canReject === true
  // Nút ký cần cả quyền của backend lẫn gói ký đúng bước (mã băm, bản đã hoàn tất để gửi kèm)
  const canSign = c.allowedActions.canCountersign === true && p !== undefined && canCompanySign(p, 'manager')
  const blockers = p ? openBlockers(p) : []
  const state = p ? signingStateMeta(p.state) : null
  const missing = missingPolicies(c)

  return (
    <Panel>
      <PanelHeader title="Ký xác nhận" action={<Badge tone={meta.tone}>{meta.label}</Badge>} />
      <div className="space-y-4">
        {c.review.status === 'RETURNED' && c.review.reason && (
          <Notice tone="danger" title="Đã từ chối">
            {c.review.reason}. Chờ kỹ thuật viên sửa và hoàn tất lại.
          </Notice>
        )}
        {missing.length > 0 && (
          <Notice tone="warn" title="Còn hạng mục chưa có chính sách bảo hành">
            {missing.map((i) => i.name).join(', ')}. Kích hoạt chính sách ở mục Chính sách bảo hành, rồi kỹ thuật viên
            hoàn tất lại.
          </Notice>
        )}
        {p?.state === 'AWAITING_CUSTOMER_SIGNATURE' && (
          <Notice tone="info">Khách chưa ký. Bạn ký xác nhận được sau khi khách ký trên ứng dụng.</Notice>
        )}
        {blockers.length > 0 && (
          <Notice tone="warn" title="Chưa ký được vì">
            <ul className="list-disc space-y-1 pl-5">
              {blockers.map((code) => (
                <li key={code}>{blockerText(code)}</li>
              ))}
            </ul>
          </Notice>
        )}
        <Facts
          items={[
            { k: 'Tình trạng ký', v: state ? <Badge tone={state.tone}>{state.label}</Badge> : '—' },
            { k: 'Lần hoàn tất', v: c.review.round === 0 ? 'Chưa hoàn tất' : `Lần ${c.review.round}` },
            { k: 'Hoàn tất lúc', v: c.review.submittedAt ? formatMoment(c.review.submittedAt) : '—' },
            { k: 'Quyết định lúc', v: c.review.reviewedAt ? formatMoment(c.review.reviewedAt) : '—' },
          ]}
        />
        {(canSign || canReject) && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-3">
              {canSign && (
                <Button icon="draw" variant="primary" onClick={() => setOpen('sign')}>
                  Ký xác nhận hợp đồng
                </Button>
              )}
              {canReject && (
                <Button icon="block" variant="warn" onClick={() => setOpen('reject')}>
                  Từ chối hợp đồng
                </Button>
              )}
            </div>
            <p className="text-meta text-fg-2">
              Chỉ quản lý được quản trị uỷ quyền mới ký được. Đọc hết nội dung khách đã ký bên dưới trước khi quyết
              định. Ký xong thì khách trả được khoản 30%.
            </p>
          </div>
        )}
      </div>

      {open === 'sign' && p && <CompanySignDialog p={p} onClose={() => setOpen(null)} />}
      <ReasonDialog
        open={open === 'reject'}
        title="Từ chối hợp đồng?"
        description="Hợp đồng về lại kỹ thuật viên để sửa. Chữ ký của khách hết hiệu lực (vẫn lưu làm bằng chứng); hai bên ký lại bản mới."
        maxLength={REJECT_REASON_MAX}
        submitLabel="Từ chối"
        icon="block"
        variant="warn"
        onSubmit={async (reason) => {
          await reject.mutateAsync({ reason, expectedRevision: c.revision })
          toast.success('Đã từ chối. Hợp đồng về lại kỹ thuật viên.')
        }}
        onClose={() => setOpen(null)}
      />
    </Panel>
  )
}

function ManagerReview({ c }: { c: ContractTechnicalReviewView }) {
  const pkg = useSigningPackageQuery('staff', c.contractId)
  const p = pkg.data
  return (
    <div className="space-y-6">
      {pkg.isPending ? <Skeleton className="h-40" /> : <ManagerState c={c} p={p} />}
      {pkg.isError && <Notice tone="danger">{errorMessage(pkg.error)}</Notice>}
      {p && <SignaturesPanel p={p} viewer="staff" />}
      {p && <FinalDocumentPanel p={p} viewer="staff" />}
      {/* Khách đã ký thì hiện đúng nội dung đã khoá để ký (cùng mã băm), không phải bản đang sửa */}
      <ContractContent content={p?.signingContent ? contentOfSigning(p.signingContent) : contentOfReview(c)} />
    </div>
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
            ? { to: ROUTES.manage.contractReviews, label: 'Ký xác nhận hợp đồng' }
            : { to: withId(ROUTES.tech.contract, id), label: 'Trang hợp đồng' }
        }
        title={
          reviewer === 'manager'
            ? query.data
              ? `Ký xác nhận ${query.data.contractNumber}`
              : 'Ký xác nhận hợp đồng'
            : query.data
              ? `Chuẩn bị hợp đồng ${query.data.contractNumber}`
              : 'Chuẩn bị hợp đồng'
        }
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
        {(c) =>
          reviewer === 'manager' ? (
            <ManagerReview key={c.contractId} c={c} />
          ) : (
            <div className="space-y-6">
              <TechnicianState c={c} />
              {c.allowedActions.canSupplement && <SupplementForm key={c.contractId} review={c} />}
              <ContractContent content={contentOfReview(c)} />
            </div>
          )
        }
      </QueryBoundary>
    </>
  )
}

export const ManageContractReviewPage = () => <ContractReviewPage reviewer="manager" />
export const TechContractReviewPage = () => <ContractReviewPage reviewer="technician" />
