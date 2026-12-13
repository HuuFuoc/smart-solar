import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { equipmentComparable } from '@/features/installation-projects/projectDisplay'
import { EquipmentDifferences } from '@/features/installations/EquipmentDifferences'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { InstallationStaffView } from '@/types/res/managerInstallationsRes'

// Tấm pin, inverter đã lắp khác hợp đồng (backend 9b9a1c5): sau khi hai bên ký, thiết bị là đúng thiết bị đã ký, không ai duyệt
// thay được nữa. Công trình đang mở mà khác hợp đồng (CONTRACT_MISMATCH) thì kỹ thuật viên phải sửa lại cho đúng rồi mới báo cáo
// hoàn thành hay nghiệm thu. Lần duyệt cũ (trước 14/12) chỉ còn là lịch sử để tra cứu. Khớp hợp đồng thì không hiện

const STATUS_TEXT: Record<string, { tone: 'warn' | 'info' | 'ok' | 'neutral'; title: string }> = {
  CONTRACT_MISMATCH: { tone: 'warn', title: 'Thiết bị đã lắp khác hợp đồng, cần lắp đúng thiết bị đã ký' },
  SUBSTITUTION_APPROVED: { tone: 'neutral', title: 'Bàn giao theo lần duyệt thay thiết bị trước đây' },
  NOT_CHECKED_AT_HANDOVER: { tone: 'neutral', title: 'Bàn giao trước khi có bước đối chiếu thiết bị' },
}

export function EquipmentPanel({ project: p }: { project: InstallationStaffView }) {
  const equipment = p.equipment
  const meta = equipment && STATUS_TEXT[equipment.status]
  if (!equipment || !meta || !equipmentComparable(p.status)) return null
  const mismatch = equipment.status === 'CONTRACT_MISMATCH'

  return (
    <Panel>
      <PanelHeader title="Thiết bị khác hợp đồng" />
      <PanelBody className="space-y-4">
        <Notice tone={meta.tone} title={meta.title}>
          {mismatch
            ? 'Không đổi được thiết bị đã ký. Kỹ thuật viên sửa hoặc xoá dòng thiết bị khác hợp đồng; chưa gửi báo cáo hoàn thành hay nghiệm thu được cho tới khi khớp.'
            : 'Chênh lệch chỉ để tra cứu.'}
          {equipment.managerApproval && (
            <p className="mt-1 whitespace-pre-line">
              Lần duyệt trước đây lúc <span className="tnum">{formatMoment(equipment.managerApproval.at)}</span>
              {equipment.managerApproval.reason ? `: ${equipment.managerApproval.reason}` : ''}. Chỉ còn là lịch sử.
            </p>
          )}
          {equipment.customerApproval && (
            <p className="mt-1">
              Khách đồng ý lúc <span className="tnum">{formatMoment(equipment.customerApproval.at)}</span> (cách cũ).
            </p>
          )}
        </Notice>
        <EquipmentDifferences items={equipment.differences} />
      </PanelBody>
    </Panel>
  )
}
