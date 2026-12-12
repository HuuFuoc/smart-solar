import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { Facts } from '@/features/pre-surveys/Facts'
import { directionLabel } from '@/features/pre-surveys/preSurveyDisplay'
import { ESTIMATE_ONLY_NOTE, formatKwh, mountingLabel } from '@/features/pre-surveys/simulationDisplay'
import { usePreSurveyEstimateQuery } from '@/hooks/useContractSigning'
import type { PreSurveyEstimateView } from '@/types/res/contractSigningRes'

// Số ước tính của mô phỏng khách chọn lúc đánh giá sơ bộ. Chỉ để đối chiếu với số đo tại công trình, không sửa và không chép vào biên bản

export function PreSurveyEstimateFacts({ estimate: e }: { estimate: PreSurveyEstimateView }) {
  return (
    <div className="space-y-3">
      <Facts
        items={[
          { k: 'Tấm pin', v: `${e.productName} (${e.productSku})` },
          { k: 'Kiểu lắp', v: mountingLabel(e.mountingType) },
          { k: 'Số tấm ước tính', v: `${e.estimatedPanelCount} tấm` },
          { k: 'Công suất ước tính', v: `${e.estimatedCapacityKwp.toLocaleString('vi-VN')} kWp` },
          {
            k: 'Ước lượng điện có thể thu được',
            v:
              e.estimatedAnnualEnergyKwh === null ? (
                'Chưa tính được'
              ) : (
                <>
                  {formatKwh(e.estimatedAnnualEnergyKwh)} kWh/năm
                  <span className="block text-meta text-fg-2">{ESTIMATE_ONLY_NOTE}</span>
                </>
              ),
          },
          {
            k: 'Độ dốc, hướng tấm pin',
            v: `${e.panelTiltDegree.toLocaleString('vi-VN')} độ, ${directionLabel(e.panelAzimuthDegree)}`,
          },
        ]}
      />
      <p className="text-meta text-fg-2">Số ước tính để tham khảo, không phải cam kết sản lượng.</p>
    </div>
  )
}

/** Trang khảo sát của kỹ thuật viên. Không có ước tính (khách đặt trực tiếp) hoặc đọc lỗi thì không chen vào việc khảo sát */
export function PreSurveyEstimatePanel({ appointmentId }: { appointmentId: string }) {
  const { data } = usePreSurveyEstimateQuery(appointmentId)
  if (!data) return null
  return (
    <Panel raised>
      <PanelHeader title="Ước tính trước khảo sát" description="Đối chiếu với số đo thật, không thay cho việc đo." />
      <PreSurveyEstimateFacts estimate={data} />
    </Panel>
  )
}
