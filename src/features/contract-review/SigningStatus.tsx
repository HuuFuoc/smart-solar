import type { ReactNode } from 'react'
import { Badge } from '@/components/common/ui/badge'
import { DocumentPreviewButtons } from '@/components/common/ui/document-preview'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import {
  blockerText,
  finalDocumentMeta,
  openBlockers,
  signingStateMeta,
} from '@/features/contract-review/reviewDisplay'
import { Facts } from '@/features/pre-surveys/Facts'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { getFinalDocumentUrl, getSignatureUrl, type SigningViewer } from '@/services/contractSigningService'
import type { SigningPackageView } from '@/types/res/contractSigningRes'

// Trạng thái ký, các chữ ký và bản PDF cuối, dùng chung cho nhân viên và khách. Link tệp xin lúc bấm. Hợp đồng đã ký vẫn là đã ký khi
// PDF chưa tạo được

export function SigningStatusPanel({ p, actions }: { p: SigningPackageView; actions?: ReactNode }) {
  const state = signingStateMeta(p.state)
  const blockers = openBlockers(p)
  return (
    <Panel>
      <PanelHeader title="Tình trạng ký" action={<Badge tone={state.tone}>{state.label}</Badge>} />
      <div className="space-y-4">
        {blockers.length > 0 && (
          <Notice tone="warn" title="Chưa ký được vì">
            <ul className="list-disc space-y-1 pl-5">
              {blockers.map((code) => (
                <li key={code}>{blockerText(code)}</li>
              ))}
            </ul>
          </Notice>
        )}
        {p.pendingResetRequest && (
          <Notice tone="warn" title="Công ty đề nghị ký lại">
            Lý do: {p.pendingResetRequest.reason}. Gửi lúc {formatMoment(p.pendingResetRequest.requestedAt)}, chờ khách
            trả lời.
          </Notice>
        )}
        <Facts
          items={[
            { k: 'Lần ký', v: p.signingSession.toLocaleString('vi-VN') },
            { k: 'Bản hoàn tất', v: p.approvedRevision === null ? 'Chưa hoàn tất' : `Số ${p.approvedRevision}` },
            { k: 'Nội dung', v: p.signingContentFrozen ? 'Đã khoá để ký' : 'Chưa khoá' },
            ...(p.documentHash
              ? [{ k: 'Mã băm nội dung', v: <span className="text-meta break-all">{p.documentHash}</span> }]
              : []),
          ]}
        />
        {actions}
      </div>
    </Panel>
  )
}

export function SignaturesPanel({ p, viewer }: { p: SigningPackageView; viewer: SigningViewer }) {
  return (
    <Panel>
      <PanelHeader title="Chữ ký" />
      {p.signatures.length === 0 ? (
        <p className="text-body text-fg-2">Chưa có chữ ký nào trên ứng dụng.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {p.signatures.map((s) => {
            const party = s.party === 'CUSTOMER' ? 'Khách hàng' : 'Công ty'
            const valid = s.status === 'VALID'
            return (
              <li key={s.signatureId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-body">
                <div className="min-w-0">
                  <p className="text-fg">
                    {party}
                    {s.signatoryTitle && `, ${s.signatoryTitle}`}{' '}
                    <Badge tone={valid ? 'ok' : 'neutral'}>{valid ? 'Có hiệu lực' : 'Đã rút'}</Badge>
                  </p>
                  <p className="tnum text-meta text-fg-2">
                    Ký lúc {formatMoment(s.signedAt)}, lần ký {s.signingSession}
                  </p>
                  {s.withdrawnAt && (
                    <p className="text-meta text-fg-2">
                      Rút lúc {formatMoment(s.withdrawnAt)}
                      {s.withdrawalReason && `: ${s.withdrawalReason}`}
                    </p>
                  )}
                </div>
                <DocumentPreviewButtons
                  name={`Chữ ký ${party.toLowerCase()}`}
                  request={(disposition) => getSignatureUrl(viewer, p.contractId, s.signatureId, disposition)}
                />
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-3 text-meta text-fg-2">{p.disclaimer}</p>
    </Panel>
  )
}

/** Chỉ có khi hợp đồng ký đủ hai bên trên ứng dụng; bản giấy xem ở trang hợp đồng */
export function FinalDocumentPanel({
  p,
  viewer,
  retry,
}: {
  p: SigningPackageView
  viewer: SigningViewer
  retry?: ReactNode
}) {
  const doc = p.finalDocument
  if (!doc) return null
  const meta = finalDocumentMeta(doc.status)
  return (
    <Panel>
      <PanelHeader title="PDF hợp đồng đã ký" action={<Badge tone={meta.tone}>{meta.label}</Badge>} />
      {doc.status === 'GENERATED' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="tnum text-body text-fg-2">Tạo lúc {formatMoment(doc.generatedAt)}</p>
          <DocumentPreviewButtons
            name="PDF hợp đồng đã ký"
            request={(disposition) => getFinalDocumentUrl(viewer, p.contractId, disposition)}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-body text-fg-2">
            {doc.status === 'FAILED'
              ? 'Hợp đồng đã ký và có hiệu lực. Chỉ bản PDF chưa tạo được.'
              : 'Hợp đồng đã ký. Trang tự cập nhật khi PDF xong.'}
          </p>
          {retry}
        </div>
      )}
    </Panel>
  )
}
