import { useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { usePageCrumb } from '@/components/layout/page-crumb'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { ContractConfirmDialog } from '@/features/contracts/ContractConfirmDialog'
import { ContractContent, contentOfReview, contentOfSigning } from '@/features/contract-review/ContractContent'
import { FinalDocumentPanel, SignaturesPanel, SigningStatusPanel } from '@/features/contract-review/SigningStatus'
import { signedByCustomerOnly } from '@/features/contract-review/reviewDisplay'
import {
  useAnswerResetMutation,
  useSigningPackageQuery,
  useWithdrawSignatureMutation,
} from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Khách theo dõi việc ký trên ứng dụng: đọc nội dung, bảng bảo hành, tải PDF cuối, rút chữ ký, trả lời đề nghị ký lại. Ký tay làm trên
// ứng dụng điện thoại, web không mở thêm chỗ ký

function CustomerSigning({ p }: { p: SigningPackageView }) {
  const withdraw = useWithdrawSignatureMutation(p.contractId)
  const answer = useAnswerResetMutation(p.contractId)
  const [open, setOpen] = useState<'withdraw' | 'confirm' | 'decline' | null>(null)
  const pending = p.pendingResetRequest
  const withdrawable = signedByCustomerOnly(p) && pending === null

  return (
    <div className="space-y-6">
      <SigningStatusPanel
        p={p}
        actions={
          <>
            {p.state === 'AWAITING_CUSTOMER_SIGNATURE' && (
              <Notice tone="info">Đọc hợp đồng bên dưới, rồi mở ứng dụng Smart Solar trên điện thoại để ký.</Notice>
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

      <ReasonDialog
        open={open === 'withdraw'}
        title="Rút chữ ký?"
        description="Chỉ rút được khi công ty chưa ký. Sau khi rút, bạn ký lại trên ứng dụng hoặc chuyển sang ký bản giấy."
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
              ? 'Chữ ký hiện tại hết hiệu lực. Bạn cần ký lại trên ứng dụng hoặc ký bản giấy.'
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
