import { BlockTitle } from '@/components/common/ui/block-title'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import { useRepairWarrantiesQuery } from '@/hooks/useStructuredAfterSales'

/** Bảo hành của phần đã sửa, backend bắt đầu tính khi khách nghiệm thu. Chưa có hoặc chưa đọc được thì không hiện khối */
export function RepairWarranties({ viewer, requestId }: { viewer: 'staff' | 'customer'; requestId: string }) {
  const { data } = useRepairWarrantiesQuery(viewer, requestId)
  if (!data?.length) return null
  return (
    <Panel>
      <PanelHeader title={<BlockTitle icon="verified_user">Bảo hành phần đã sửa</BlockTitle>} />
      <PanelBody>
        <ul className="divide-y divide-line">
          {data.map((w) => (
            <li key={w.itemId} className="space-y-1 py-3 first:pt-0 last:pb-0">
              <p className="text-title font-semibold text-fg">{w.description}</p>
              <p className="tnum text-body text-fg-2">
                {w.startsAt && w.endsAt
                  ? `Từ ${formatDateVn(w.startsAt)} tới ${formatDateVn(w.endsAt)}`
                  : w.months
                    ? `${w.months} tháng, tính từ lúc khách nghiệm thu`
                    : 'Không có bảo hành phần sửa'}
              </p>
              {w.completedScope && <p className="text-body text-fg-2">Phạm vi: {w.completedScope}</p>}
              {w.policy?.conditions && <p className="text-meta text-fg-2">Điều kiện: {w.policy.conditions}</p>}
              {w.policy?.exclusions && <p className="text-meta text-fg-2">Loại trừ: {w.policy.exclusions}</p>}
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  )
}
