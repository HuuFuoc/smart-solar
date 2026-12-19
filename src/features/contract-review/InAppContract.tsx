import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/common/ui/badge'
import { Button, ButtonLink, buttonClass } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { Skeleton } from '@/components/common/ui/states'
import { ContractContent, contentOfReview, contentOfSigning } from '@/features/contract-review/ContractContent'
import { CustomerSignDialog } from '@/features/contract-review/CustomerSignDialog'
import {
  blockerText,
  canCustomerSign,
  finalDocumentMeta,
  inAppContractNote,
  type InAppViewer,
  openBlockers,
  signatoryTitleLabel,
  signingStateMeta,
} from '@/features/contract-review/reviewDisplay'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useFinalDocumentLinkQuery, useInAppSigning } from '@/hooks/useContractSigning'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import { getFinalDocumentUrl, type SigningViewer } from '@/services/contractSigningService'
import type { SigningPackageView } from '@/types/res/contractSigningRes'
import type { ContractServicePackageView } from '@/types/res/paymentPlanRes'

// Hợp đồng ký trên ứng dụng (Business V4) ngay trên trang hợp đồng, như ứng dụng di động: tình trạng ký, nút ký (khách) hoặc ký xác
// nhận (quản lý), bản PDF đủ chữ ký xem tại chỗ khi hai bên đã ký, rồi nội dung đã khoá để ký. Dùng chung khách, kỹ thuật viên, quản
// lý, kinh doanh, quản trị. Hợp đồng giấy / quy trình cũ thì trang giữ các khối cũ (SigningSwitch). Link tệp xin lúc cần, chỉ nằm
// trong bộ nhớ, không log

const apiViewer = (viewer: InAppViewer): SigningViewer => (viewer === 'customer' ? 'customer' : 'staff')

function download(url: string) {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener'
  document.body.append(a)
  a.click()
  a.remove()
}

/** Tải PDF đủ chữ ký về máy, link xin lúc bấm */
function useDownloadFinal(viewer: InAppViewer, contractId: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      download((await getFinalDocumentUrl(apiViewer(viewer), contractId, 'attachment')).url)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

/**
 * Hợp đồng 30/70: chọn khối theo cách ký. `inApp` khi ký trên ứng dụng, `paper` khi hợp đồng giấy / quy trình cũ hoặc không đọc được
 * gói ký, `loading` khi đang tải. Không có `contractId` (hợp đồng trả 100%) thì luôn là `paper`. Nhiều khối cùng hợp đồng dùng chung
 * một lần tải
 */
export function SigningSwitch({
  viewer,
  contractId,
  inApp,
  paper = null,
  loading = null,
}: {
  viewer: InAppViewer
  contractId: string | undefined
  inApp: (p: SigningPackageView) => ReactNode
  paper?: ReactNode
  loading?: ReactNode
}) {
  const { query, inApp: mode } = useInAppSigning(apiViewer(viewer), contractId)
  if (mode === null) return loading
  return mode && query.data ? inApp(query.data) : paper
}

/** PDF đủ chữ ký đặt ngay trong trang; đang tạo hoặc lỗi tạo thì nói rõ hợp đồng vẫn có hiệu lực */
function SignedPdf({ p, viewer }: { p: SigningPackageView; viewer: InAppViewer }) {
  const doc = p.finalDocument
  const generated = doc?.status === 'GENERATED'
  const link = useFinalDocumentLinkQuery(
    apiViewer(viewer),
    p.contractId,
    generated ? (doc.fileId ?? doc.generatedAt ?? doc.documentHash) : null,
  )
  const save = useDownloadFinal(viewer, p.contractId)
  if (!doc) return null
  const meta = finalDocumentMeta(doc.status)
  const name = `Hợp đồng ${p.contractNumber} đã ký`

  if (!generated)
    return (
      <Notice tone={doc.status === 'FAILED' ? 'warn' : 'info'} title={meta.label}>
        {doc.status === 'FAILED'
          ? viewer === 'manager' || viewer === 'admin'
            ? 'Hợp đồng đã ký và có hiệu lực. Bản PDF chưa tạo được, tạo lại ở trang ký.'
            : 'Hợp đồng đã ký và có hiệu lực. Bản PDF chưa tạo được, Smart Solar sẽ tạo lại.'
          : 'Hợp đồng đã ký. Bản PDF đang được tạo, trang tự cập nhật khi xong.'}
      </Notice>
    )

  const url = link.data
  return (
    <section aria-label={name} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="tnum text-meta text-fg-2">Bản PDF tạo lúc {formatMoment(doc.generatedAt)}</p>
        <span className="flex flex-wrap items-center gap-2">
          {url && (
            <a href={url.url} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary', 'sm')}>
              Mở tab mới
            </a>
          )}
          <Button size="sm" variant="secondary" icon="download" disabled={save.busy} onClick={() => void save.run()}>
            {save.busy ? 'Đang tải…' : 'Tải về'}
          </Button>
        </span>
      </div>
      {save.error && (
        <p role="alert" className="text-meta text-danger">
          {save.error}
        </p>
      )}
      {link.isPending ? (
        <Skeleton className="h-[70dvh]" />
      ) : link.isError ? (
        <div role="alert" className="space-y-3">
          <p className="text-body text-danger">{errorMessage(link.error)}</p>
          <Button size="sm" variant="secondary" icon="refresh" onClick={() => void link.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : url && url.contentType === 'application/pdf' ? (
        <iframe
          src={url.url}
          title={name}
          className="h-[80dvh] min-h-[480px] w-full rounded-control border border-line bg-panel"
        />
      ) : (
        <p className="text-body text-fg-2">Trình duyệt không hiện được tệp này. Tải về để mở.</p>
      )}
    </section>
  )
}

/** Nút tải PDF đủ chữ ký cho cột thông tin; chưa có PDF thì không hiện */
export function SignedPdfButton({
  p,
  viewer,
  className,
}: {
  p: SigningPackageView
  viewer: InAppViewer
  className?: string
}) {
  const save = useDownloadFinal(viewer, p.contractId)
  if (p.finalDocument?.status !== 'GENERATED') return null
  return (
    <div className="space-y-2">
      <Button
        variant="primary"
        icon="download"
        className={className}
        disabled={save.busy}
        onClick={() => void save.run()}
      >
        {save.busy ? 'Đang tải…' : 'Tải hợp đồng đã ký (PDF)'}
      </Button>
      {save.error && (
        <p role="alert" className="text-meta text-danger">
          {save.error}
        </p>
      )}
    </div>
  )
}

/** Khối hợp đồng ký trên ứng dụng: tình trạng, chữ ký hai bên, việc tiếp theo, PDF đủ chữ ký */
export function InAppContractPanel({
  p,
  viewer,
  signingPath,
}: {
  p: SigningPackageView
  viewer: InAppViewer
  signingPath: string
}) {
  const [signing, setSigning] = useState(false)
  const state = signingStateMeta(p.state)
  const blockers = viewer === 'customer' ? [] : openBlockers(p)
  const signable = viewer === 'customer' && canCustomerSign(p)
  const countersign = viewer === 'manager' && p.state === 'AWAITING_COMPANY_SIGNATURE' && !p.pendingResetRequest
  // Kỹ thuật viên chưa hoàn tất: dẫn thẳng tới trang chuẩn bị (số định danh của khách, hoàn tất để ký), không phải qua trang ký
  const finalize = viewer === 'technician' && blockers.includes('CONTRACT_NOT_FINALIZED')
  const valid = p.signatures.filter((s) => s.status === 'VALID')

  return (
    <Panel id="in-app-contract" className="scroll-mt-6">
      <PanelHeader title="Hợp đồng" action={<Badge tone={state.tone}>{state.label}</Badge>} />
      <div className="space-y-4">
        <p className="text-body text-fg-2">{inAppContractNote(p, viewer)}</p>
        {blockers.length > 0 && (
          <Notice tone="warn" title="Chưa ký được vì">
            <ul className="list-disc space-y-1 pl-5">
              {blockers.map((code) => (
                <li key={code}>{blockerText(code)}</li>
              ))}
            </ul>
          </Notice>
        )}
        {valid.length > 0 && (
          <Facts
            items={valid.map((s) => ({
              k:
                s.party === 'CUSTOMER'
                  ? 'Khách hàng ký'
                  : `Smart Solar ký${signatoryTitleLabel(s.signatoryTitle) ? `, ${signatoryTitleLabel(s.signatoryTitle)}` : ''}`,
              v: <span className="tnum">{formatMoment(s.signedAt)}</span>,
            }))}
          />
        )}
        <div className="flex flex-wrap gap-3">
          {signable && (
            <Button icon="draw" variant="primary" onClick={() => setSigning(true)}>
              Ký hợp đồng
            </Button>
          )}
          {countersign && (
            <ButtonLink to={withId(ROUTES.manage.contractReview, p.contractId)} icon="draw" variant="primary">
              Ký xác nhận, từ chối
            </ButtonLink>
          )}
          {finalize && (
            <ButtonLink to={withId(ROUTES.tech.contractReview, p.contractId)} icon="fact_check" variant="primary">
              Chuẩn bị và hoàn tất để ký
            </ButtonLink>
          )}
          <ButtonLink to={signingPath} icon="draw" variant={signable || countersign || finalize ? 'secondary' : 'soft'}>
            Chi tiết ký và bảo hành
          </ButtonLink>
        </div>
        <SignedPdf p={p} viewer={viewer} />
      </div>
      {signing && signable && <CustomerSignDialog p={p} onClose={() => setSigning(false)} />}
    </Panel>
  )
}

/**
 * Nội dung hợp đồng như hai bên ký: bản đã khoá để ký, chưa khoá thì bản đang hoàn tất. Không in `disclaimer` (câu về cách ký) như một
 * đoạn của hợp đồng: PDF backend 97b8329 đã bỏ đoạn này, lời đồng ý khi ký vẫn ở hộp ký
 */
export function InAppContractContent({
  p,
  packages,
  viewer,
}: {
  p: SigningPackageView
  packages?: ContractServicePackageView[] | null
  viewer?: 'staff' | 'customer'
}) {
  return (
    <ContractContent
      content={p.signingContent ? contentOfSigning(p.signingContent) : contentOfReview(p.contract)}
      packages={packages}
      viewer={viewer}
    />
  )
}
