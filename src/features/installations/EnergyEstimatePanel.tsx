import type { UseQueryResult } from '@tanstack/react-query'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { KeyValueList } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { CardHeading } from '@/features/contracts/CustomerContractCards'
import { formatKwh, formatOne } from '@/features/pre-surveys/simulationDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { errorMessage } from '@/services/api/errors'
import type { EnergyMonitoringView } from '@/types/res/customerInstallationsRes'

// Sản lượng dự kiến của công trình, lấy từ mô phỏng khách chọn trước khi lắp. Chưa có đồng hồ đo nên không có số thực tế
// và không có cảnh báo sản lượng thấp; luôn ghi rõ là dự kiến

/** `variant="card"`: tiêu đề IN HOA có icon, chưa có mô phỏng thì khung trống có hình (trang công trình phía khách) */
export function EnergyEstimatePanel({
  query,
  variant = 'plain',
}: {
  query: UseQueryResult<EnergyMonitoringView>
  variant?: 'plain' | 'card'
}) {
  const sim = query.data?.simulated
  const card = variant === 'card'
  return (
    <Panel>
      {card ? (
        <CardHeading icon="bolt" iconClass="text-sun" rule>
          Điện năng dự kiến
        </CardHeading>
      ) : (
        <PanelHeader title="Điện năng dự kiến" />
      )}
      <PanelBody>
        {query.isPending ? (
          <Skeleton className="h-24" />
        ) : query.data === undefined ? (
          <ErrorState
            title="Không tải được điện năng dự kiến."
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
          />
        ) : !sim ? (
          card ? (
            <div className="ct-box ct-well flex flex-col items-center gap-2 px-4 py-6 text-center">
              <Icon name="bar_chart" className="text-[24px] text-fg-3" />
              <p className="text-meta text-fg-2">
                Công trình chưa có mô phỏng đã chọn nên chưa ước tính được sản lượng.
              </p>
            </div>
          ) : (
            <p className="text-body text-fg-2">Công trình chưa có mô phỏng đã chọn nên chưa ước tính được sản lượng.</p>
          )
        ) : (
          <div className="space-y-3">
            <KeyValueList
              items={[
                {
                  k: 'Sản lượng điện ước tính một năm',
                  v: sim.annualEnergyKwh != null ? `${formatKwh(sim.annualEnergyKwh)} kWh` : 'Chưa tính được',
                },
                { k: 'Công suất lắp', v: `${formatOne(sim.installedCapacityKwp)} kWp, ${sim.panelCount} tấm` },
                ...(sim.specificYieldKwhPerKwpYear != null
                  ? [{ k: 'Ước tính mỗi kWp một năm', v: `${formatKwh(sim.specificYieldKwhPerKwpYear)} kWh` }]
                  : []),
                { k: 'Mô phỏng chọn lúc', v: formatMoment(sim.selectedAt) },
              ]}
            />
            <p className="text-meta text-fg-2">
              Ước tính theo mô phỏng chọn trước khi lắp, chưa phải số đo thực tế của hệ thống.
            </p>
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}
