// Viết tay vì swagger của tag StaffEquipment chỉ khai "200 OK". Theo record C# EquipmentRecordView (Modules.AfterSales,
// backend 0ff75df) và PagedResult<T>. Giờ trả về kèm +07:00
import type { PagedResult } from '@/types/res/adminSystemSettingsRes'

/** Một dòng thiết bị đã ghi: thiết bị có serial (quantity 1) hoặc lô đếm theo số lượng (serialNumber null, quantity > 1) */
export type EquipmentRecordView = {
  assetId: string
  productId: string | null
  productName: string | null
  assetType: string
  manufacturer: string
  model: string
  serialNumber: string | null
  quantity: number
  positionCode: string | null
  projectId: string
  contractId: string
  contractNumber: string
  customerUserId: string
  customerName: string | null
  propertySiteId: string
  registeredAt: string
  handoverAt: string | null
  warrantyMonths: number | null
  warrantySource: string | null
  /** Ngày bắt đầu / hết bảo hành thiết bị do backend tính; null là chưa xác định */
  warrantyStartsAt: string | null
  warrantyEndsAt: string | null
  /** ACTIVE, PENDING_ACCEPTANCE, REPLACED */
  status: string
  offSiteStatus: string | null
  replacesAssetId: string | null
  replacedByAssetId: string | null
  serviceRequestId: string | null
}

export type EquipmentRecordPage = PagedResult<EquipmentRecordView>
