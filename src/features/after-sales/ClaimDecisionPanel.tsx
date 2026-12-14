import { Badge } from '@/components/common/ui/badge'
import { KeyValueList, Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { claimStatusMeta, disasterTypeLabel } from '@/features/after-sales/managerAfterSalesDisplay'
import { coverageDecisionAhead } from '@/features/after-sales/managerAfterSalesRules'
import { formatVnd } from '@/features/after-sales/serviceDisplay'
import { claimReasonText } from '@/features/after-sales/servicePackageDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { DisasterClaimView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'

// Hỗ trợ của gói thiên tai cho một yêu cầu báo lỗi, chỉ để xem (backend f302d0d): hệ thống tự xét lại khi xét chẩn đoán của kỹ thuật
// viên, theo kỳ đã trả, ngày sự cố, thời gian chờ, loại thiên tai và ảnh hiện trạng thiệt hại của buổi. Đủ điều kiện thì APPROVED (không
// người duyệt), không đủ thì NOT_ELIGIBLE kèm lý do, chưa có ảnh thì vẫn SUBMITTED. Không còn quản lý duyệt / từ chối. REJECTED chỉ là
// quyết định cũ; khách xin xét lại một lần thì hệ thống xét lại ngay. Số tiền hỗ trợ do backend tính trên báo giá. FE không tự tính

function ClaimFacts({ claim }: { claim: DisasterClaimView }) {
  const items = [
    { k: 'Loại thiên tai', v: disasterTypeLabel(claim.disasterType) },
    { k: 'Xảy ra lúc', v: formatMoment(claim.incidentOccurredAt) },
    { k: 'Tỷ lệ hỗ trợ của gói', v: <span className="tnum">{claim.coveragePercent} %</span> },
    { k: 'Hạn mức mỗi sự cố', v: <span className="tnum">{formatVnd(claim.perIncidentLimit)}</span> },
    // Gói theo tấm pin: xét theo kỳ đang bảo vệ đúng tấm khách báo hư hại (backend 763cb0b)
    ...(claim.coverageAllocationId ? [{ k: 'Phạm vi xét', v: 'Gói bảo vệ theo tấm pin của tấm bị hư hại' }] : []),
    { k: 'Đã giữ cho yêu cầu này', v: <span className="tnum">{formatVnd(claim.supportReserved)}</span> },
    { k: 'Đã chi', v: <span className="tnum">{formatVnd(claim.supportConsumed)}</span> },
  ]
  if (claim.reconsiderationRequestedAt)
    items.push({ k: 'Khách xin xét lại lúc', v: formatMoment(claim.reconsiderationRequestedAt) })
  if (claim.decisionReason)
    items.push({ k: 'Lý do quyết định', v: claimReasonText(claim.decisionReason) ?? claim.decisionReason })
  return <KeyValueList items={items} columns={2} />
}

/** Quản lý, quản trị cùng xem; không có thao tác duyệt */
export function ClaimDecisionPanel({ request }: { request: ServiceRequestView }) {
  const claim = request.claim
  if (!claim) return null
  const status = claimStatusMeta(claim.status)
  return (
    <Panel id="claim" className="scroll-mt-6">
      <PanelHeader title="Hỗ trợ của gói thiên tai" action={<Badge tone={status.tone}>{status.label}</Badge>} />
      <PanelBody className="space-y-4">
        <ClaimFacts claim={claim} />
        {claim.status === 'NOT_ELIGIBLE' && (
          <Notice tone="neutral">
            {claimReasonText(claim.decisionReason) ??
              'Không có gói bảo vệ thiên tai nào còn hiệu lực cho loại thiên tai và thời điểm này nên không xét hỗ trợ được.'}
          </Notice>
        )}
        {(claim.status === 'SUBMITTED' || claim.status === 'RECONSIDERATION_REQUESTED') && (
          <Notice tone="info">
            Hệ thống tự xét hỗ trợ khi kỹ thuật viên gửi kết quả kiểm tra có ảnh hiện trạng thiệt hại. Đã có ảnh mà chưa
            có kết quả thì bấm Xét lại ở khối Đang đánh giá bảo hành.
          </Notice>
        )}
        {claim.status === 'APPROVED' && coverageDecisionAhead(request) && (
          <Notice tone="neutral">
            Được hỗ trợ tự động. Hạng mục bị thiên tai làm hỏng tính theo "Gói bảo vệ thiên tai"; số tiền gói hỗ trợ
            hiện trên báo giá của kỹ thuật viên.
          </Notice>
        )}
        {claim.status === 'REJECTED' && (
          <p className="text-body text-fg-2">
            Quyết định từ chối trước đây.{' '}
            {claim.canRequestReconsideration
              ? 'Khách còn được xin xét lại một lần; hệ thống sẽ xét lại ngay theo luật hiện tại.'
              : 'Khách đã dùng lần xin xét lại.'}
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}
