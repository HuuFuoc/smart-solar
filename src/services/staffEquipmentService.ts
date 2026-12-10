import { get } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import type { EquipmentLookupParams } from '@/features/equipment-lookup/equipmentLookupRules'
import type { EquipmentRecordPage } from '@/types/res/staffEquipmentRes'

// Tra cứu thiết bị đã ghi (kỹ thuật viên, kinh doanh, quản lý, quản trị). Chỉ đọc: không có lệnh ghi nào ở đây.
// Cần bật InstallationWorkflow; tham số đã kiểm bằng buildEquipmentParams

export function listStaffEquipment(params: EquipmentLookupParams) {
  return get<EquipmentRecordPage>(ENDPOINTS.staffEquipment.list, { params })
}
