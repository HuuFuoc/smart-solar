import { Badge } from '@/components/common/ui/badge'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { packageKindLabel, packageStateMeta } from '@/features/after-sales/afterSalesDisplay'
import { isAbandonedOrder } from '@/features/after-sales/panelCoverageRules'
import { coveredPanelLabel } from '@/features/after-sales/servicePackageDisplay'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import type { SubscriptionView } from '@/types/res/customerAfterSalesRes'

// Gói dịch vụ đã mua của công trình trên trang yêu cầu (`purchasedPackages`, backend 9b9a1c5), tách riêng khỏi bảo hành gốc và đổi
// mới miễn phí: không gộp thời hạn, không đổi lịch bảo hành đã ký. Chỉ gói "Đang hiệu lực" mới đang bảo vệ. Gói theo tấm pin chỉ
// bảo vệ các tấm được liệt kê. Đơn chưa trả tiền đã huỷ / hết hạn không hiện ở đây (khách xem lại ở trang Gói dịch vụ)

/** Kỳ của gói; gói thiên tai có thời gian chờ thì ghi thêm ngày thực sự bắt đầu bảo vệ */
function term(s: SubscriptionView) {
  if (!s.startsAt || !s.endsAt) return null
  const range = `${formatDateVn(s.startsAt)} đến ${formatDateVn(s.endsAt)}`
  return s.coverageStartsAt && s.coverageStartsAt !== s.startsAt
    ? `${range}, bảo vệ từ ${formatDateVn(s.coverageStartsAt)}`
    : range
}

export function PurchasedPackagesPanel({ packages }: { packages: SubscriptionView[] | null | undefined }) {
  const list = (packages ?? []).filter((s) => !isAbandonedOrder(s))
  if (list.length === 0) return null
  return (
    <Panel>
      <PanelHeader title="Gói dịch vụ đã mua" description="Tách riêng với bảo hành gốc của thiết bị" />
      <PanelBody>
        <ul className="divide-y divide-line">
          {list.map((s) => {
            const state = packageStateMeta(s, formatDateVn)
            const when = term(s)
            return (
              <li key={s.subscriptionId} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-body font-medium text-fg">{s.packageName}</span>
                  <Badge tone={state.tone}>{state.label}</Badge>
                </div>
                <p className="text-meta text-fg-2">
                  {packageKindLabel(s.kind)}
                  {when && (
                    <>
                      , <span className="tnum">{when}</span>
                    </>
                  )}
                </p>
                {(s.coveredPanels?.length ?? 0) > 0 && (
                  <ul className="list-disc pl-5 text-meta text-fg-2">
                    {s.coveredPanels!.map((a) => (
                      <li key={a.allocationId}>{coveredPanelLabel(a)}</li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </PanelBody>
    </Panel>
  )
}
