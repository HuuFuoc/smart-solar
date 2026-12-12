import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ContractConfirmDialog } from '@/features/contracts/ContractConfirmDialog'
import { ContractContent, contentOfReview, contentOfSigning } from '@/features/contract-review/ContractContent'
import { CustomerSignDialog } from '@/features/contract-review/CustomerSignDialog'
import { FinalDocumentPanel, SignaturesPanel, SigningStatusPanel } from '@/features/contract-review/SigningStatus'
import { canCustomerSign, signedByCustomerOnly } from '@/features/contract-review/reviewDisplay'
import {
  useAnswerResetMutation,
  useSigningPackageQuery,
  useWithdrawSignatureMutation,
} from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Khách ký hợp đồng trong ứng dụng (Business V4, web và điện thoại cùng lệnh): đọc nội dung, bảng bảo hành, ký tay, tải PDF cuối, rút
// chữ ký, trả lời đề nghị ký lại. Khách ký trước, quản lý Smart Solar ký xác nhận sau; đủ hai chữ ký thì khoản 30% mở ở trang hợp đồng

function CustomerSigning({ p }: { p: SigningPackageView }) {
  const withdraw = useWithdrawSignatureMutation(p.contractId)
  const answer = useAnswerResetMutation(p.contractId)
  const [open, setOpen] = useState<'sign' | 'withdraw' | 'confirm' | 'decline' | null>(null)
  const pending = p.pendingResetRequest
  const withdrawable = signedByCustomerOnly(p) && pending === null
  const signable = canCustomerSign(p)

  return (
    <div className="space-y-6">
      <SigningStatusPanel
        p={p}
        actions={
          <>
            {p.state === 'AWAITING_CUSTOMER_SIGNATURE' && signable && (
              <>
                <Notice tone="info">
                  Đọc toàn bộ hợp đồng bên dưới rồi ký. Ký ở đây hay trên ứng dụng điện thoại đều được.
                </Notice>
                <div>
                  <Button icon="draw" variant="primary" onClick={() => setOpen('sign')}>
                    Ký hợp đồng
                  </Button>
                </div>
              </>
            )}
            {p.state === 'AWAITING_COMPANY_SIGNATURE' && (
              <Notice tone="info">Bạn đã ký. Chờ quản lý Smart Solar ký xác nhận, sau đó bạn trả khoản 30%.</Notice>
            )}
            {p.state === 'SIGNED_IN_APP' && (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-body text-fg-2">Hai bên đã ký. Khoản 30% trả ở trang hợp đồng.</p>
                <ButtonLink
                  size="sm"
                  icon="payments"
                  variant="info"
                  to={`${withId(ROUTES.customer.contract, p.contractId)}#installments`}
                >
                  Mở trang hợp đồng
                </ButtonLink>
              </div>
            )}
            {pending && (
              <div className="flex flex-wrap gap-3">
                <Button icon="check" variant="primary" onClick={() => setOpen('confirm')}>
                  Đồng ý ký lại
                </Button>
                <Button icon="close" onClick={() => setOpen('decline')}>
                  Giữ chữ ký hiện tại
                </Button>
              </div>
            )}
            {withdrawable && (
              <Button icon="undo" variant="warn" onClick={() => setOpen('withdraw')}>
                Rút chữ ký
              </Button>
            )}
          </>
        }
      />
      <FinalDocumentPanel p={p} viewer="customer" />
      <SignaturesPanel p={p} viewer="customer" />
      <ContractContent content={p.signingContent ? contentOfSigning(p.signingContent) : contentOfReview(p.contract)} />

      {open === 'sign' && signable && <CustomerSignDialog p={p} onClose={() => setOpen(null)} />}
      <ReasonDialog
        open={open === 'withdraw'}
        title="Rút chữ ký?"
        description="Chỉ rút được khi quản lý Smart Solar chưa ký xác nhận. Sau khi rút, bạn cần ký lại thì quản lý mới ký xác nhận được."
        maxLength={500}
        submitLabel="Rút chữ ký"
        icon="undo"
        variant="warn"
        onSubmit={async (reason) => {
          await withdraw.mutateAsync({ reason, signingSession: p.signingSession })
          toast.success('Đã rút chữ ký')
        }}
        onClose={() => setOpen(null)}
      />
      {(open === 'confirm' || open === 'decline') && pending && (
        <ContractConfirmDialog
          title={open === 'confirm' ? 'Đồng ý ký lại?' : 'Giữ chữ ký hiện tại?'}
          confirmLabel={open === 'confirm' ? 'Đồng ý' : 'Giữ chữ ký'}
          icon="send"
          successText={open === 'confirm' ? 'Đã đồng ý ký lại' : 'Đã giữ chữ ký hiện tại'}
          run={() =>
            answer.mutateAsync({
              confirm: open === 'confirm',
              signingSession: pending.signingSession,
              resetRequestId: pending.requestId,
            })
          }
          formatError={errorMessage}
          onClose={() => setOpen(null)}
        >
          <p>Lý do công ty ghi: {pending.reason}</p>
          <p>
            {open === 'confirm'
              ? 'Chữ ký hiện tại hết hiệu lực. Bạn cần ký lại bản hiện tại.'
              : 'Công ty sẽ ký tiếp trên bản bạn đã ký.'}
          </p>
        </ContractConfirmDialog>
      )}
    </div>
  )
}

export function CustomerContractSigningPage() {
  const { id = '' } = useParams()
  const query = useSigningPackageQuery('customer', id)
  usePageCrumb(query.data?.contractNumber)
  return (
    <>
      <PageHeader
        back={{ to: withId(ROUTES.customer.contract, id), label: 'Trang hợp đồng' }}
        title={query.data ? `Ký và bảo hành, hợp đồng ${query.data.contractNumber}` : 'Ký và bảo hành'}
      />
      <QueryBoundary query={query}>{(p) => <CustomerSigning key={p.contractId} p={p} />}</QueryBoundary>
    </>
  )
}
