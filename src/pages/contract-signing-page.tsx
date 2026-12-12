import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { PageHeader } from '@/components/common/ui/page-header'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { CompanySignDialog } from '@/features/contract-review/CompanySignDialog'
import { ContractContent, contentOfReview, contentOfSigning } from '@/features/contract-review/ContractContent'
import { FinalDocumentPanel, SignaturesPanel, SigningStatusPanel } from '@/features/contract-review/SigningStatus'
import { canCompanySign, canRequestReset } from '@/features/contract-review/reviewDisplay'
import {
  useRequestResetMutation,
  useRetryFinalDocumentMutation,
  useSigningPackageQuery,
} from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Ký hợp đồng trên ứng dụng, phía nhân viên. Kinh doanh và kỹ thuật viên chỉ xem; quản lý có uỷ quyền ký xác nhận sau khi khách ký
// (Business V4: quản trị không ký); quản lý / quản trị đề nghị khách ký lại, tạo lại PDF. Từ chối làm ở trang ký xác nhận. Không ai
// ký thay khách. Bản giấy vẫn làm ở trang hợp đồng

type Role = 'sales' | 'technician' | 'manager' | 'admin'
const PORTAL = { sales: ROUTES.ops, technician: ROUTES.tech, manager: ROUTES.manage, admin: ROUTES.admin } as const
const REASON_MAX = 500

function StaffSigning({ p, role }: { p: SigningPackageView; role: Role }) {
  const reset = useRequestResetMutation(p.contractId)
  const retry = useRetryFinalDocumentMutation(p.contractId)
  const [open, setOpen] = useState<'sign' | 'reset' | null>(null)
  const signable = canCompanySign(p, role)
  const resettable = canRequestReset(p, role)
  const canRetry = role === 'manager' || role === 'admin'

  async function retryPdf() {
    if (retry.isPending) return
    try {
      await retry.mutateAsync()
      toast.success('Đã yêu cầu tạo lại PDF')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <div className="space-y-6">
      <SigningStatusPanel
        p={p}
        actions={
          (signable || resettable) && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-3">
                {signable && (
                  <Button icon="draw" variant="primary" onClick={() => setOpen('sign')}>
                    Ký xác nhận
                  </Button>
                )}
                {resettable && (
                  <Button icon="restart_alt" variant="warn" onClick={() => setOpen('reset')}>
                    Đề nghị khách ký lại
                  </Button>
                )}
              </div>
              <p className="text-meta text-fg-2">
                Chỉ quản lý được quản trị uỷ quyền mới ký được. Đọc hết hợp đồng bên dưới trước khi ký. Muốn từ chối thì
                mở trang ký xác nhận.
              </p>
            </div>
          )
        }
      />
      <SignaturesPanel p={p} viewer="staff" />
      <FinalDocumentPanel
        p={p}
        viewer="staff"
        retry={
          canRetry && ['FAILED', 'PENDING'].includes(p.finalDocument?.status ?? '') ? (
            <Button icon="refresh" variant="soft" disabled={retry.isPending} onClick={() => void retryPdf()}>
              {retry.isPending ? 'Đang gửi…' : 'Tạo lại PDF'}
            </Button>
          ) : undefined
        }
      />
      <ContractContent content={p.signingContent ? contentOfSigning(p.signingContent) : contentOfReview(p.contract)} />

      {open === 'sign' && <CompanySignDialog p={p} onClose={() => setOpen(null)} />}
      <ReasonDialog
        open={open === 'reset'}
        title="Đề nghị khách ký lại?"
        description="Khách trả lời trên ứng dụng. Khách đồng ý thì chữ ký hiện tại hết hiệu lực và hợp đồng mở lần ký mới; trong lúc chờ công ty chưa ký được."
        maxLength={REASON_MAX}
        submitLabel="Gửi đề nghị"
        onSubmit={async (reason) => {
          await reset.mutateAsync({ reason, signingSession: p.signingSession })
          toast.success('Đã gửi đề nghị ký lại')
        }}
        onClose={() => setOpen(null)}
      />
    </div>
  )
}

function ContractSigningPage({ role }: { role: Role }) {
  const { id = '' } = useParams()
  const query = useSigningPackageQuery('staff', id)
  usePageCrumb(query.data?.contractNumber)
  return (
    <>
      <PageHeader
        back={{ to: withId(PORTAL[role].contract, id), label: 'Trang hợp đồng' }}
        title={query.data ? `Ký hợp đồng ${query.data.contractNumber}` : 'Ký hợp đồng trên ứng dụng'}
        actions={
          role === 'technician' ? (
            <ButtonLink to={withId(ROUTES.tech.contractReview, id)} icon="fact_check">
              Chuẩn bị hợp đồng
            </ButtonLink>
          ) : role === 'manager' ? (
            <ButtonLink to={withId(ROUTES.manage.contractReview, id)} icon="fact_check">
              Ký xác nhận, từ chối
            </ButtonLink>
          ) : undefined
        }
      />
      <QueryBoundary query={query}>{(p) => <StaffSigning key={p.contractId} p={p} role={role} />}</QueryBoundary>
    </>
  )
}

export const OpsContractSigningPage = () => <ContractSigningPage role="sales" />
export const TechContractSigningPage = () => <ContractSigningPage role="technician" />
export const ManageContractSigningPage = () => <ContractSigningPage role="manager" />
export const AdminContractSigningPage = () => <ContractSigningPage role="admin" />
