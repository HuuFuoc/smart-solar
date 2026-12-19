import { useMemo } from 'react'
import { hasSignedEquipment } from '@/features/installations/assetForm'
import { serialCoverage } from '@/features/installations/serialRules'
import { useContractedEquipmentQuery } from '@/hooks/useTechnicianInstallations'
import type { AssetView } from '@/types/res/customerInstallationsRes'

/**
 * Tấm pin / inverter theo hợp đồng so với đã ghi (có serial, thiếu serial, còn được ghi) của kỹ thuật viên phụ trách.
 * Dùng chung cache với khối "Hợp đồng và thực tế"; chưa tải xong thì coi như không giới hạn và `pending` = true
 */
export function useSerialCoverage(projectId: string, assets: readonly AssetView[], { enabled = true } = {}) {
  const contracted = useContractedEquipmentQuery(projectId, { enabled })
  const coverage = useMemo(() => serialCoverage(contracted.data?.items ?? [], assets), [contracted.data, assets])
  return {
    coverage,
    pending: contracted.isPending,
    /** Hợp đồng có thiết bị đã ký: backend bỏ luật tấm pin + inverter, chỉ kiểm lắp đúng thiết bị đã ký */
    signedEquipment: contracted.data ? hasSignedEquipment(contracted.data.items) : false,
    /** Backend cho ghi / sửa / xoá thiết bị lúc này; null khi chưa tải được */
    canModify: contracted.data?.canModifyAssets ?? null,
    /** Revision của bảng hợp đồng (có thể mới hơn view vừa tải) */
    revision: contracted.data?.revision ?? 0,
  }
}
