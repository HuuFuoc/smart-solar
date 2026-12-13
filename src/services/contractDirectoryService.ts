import type { ContractDirectoryQuery } from '@/types/req/paymentPlanReq'
import type { ContractDirectoryItem, PagedResult } from '@/types/res/paymentPlanRes'
import { get } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'

// Danh sách mọi hợp đồng cho kinh doanh, kỹ thuật viên, quản lý, quản trị (chỉ đọc, phân trang ở server, tối đa 100 dòng / trang).
// Đọc không cho quyền ghi: lệnh ghi vẫn theo từng đường của nó

/**
 * Backend (ContractDirectoryHandlers.Item) tính chặng trên một hợp đồng dựng lại thiếu TechnicalReviewStatus và DepositPaidAt, nên
 * IsReadyForInstallation coi mọi hợp đồng SIGNED là hợp đồng cũ (ký sau khi trả 30%) và trả READY_FOR_INSTALLATION dù chưa nhận
 * đồng nào. Sẵn sàng thi công khi chưa trả 30% là chặng chờ khách trả 30%, như trang chi tiết hợp đồng
 */
function fixStage(item: ContractDirectoryItem): ContractDirectoryItem {
  return item.stage === 'READY_FOR_INSTALLATION' && !item.depositPaid
    ? { ...item, stage: 'SIGNED_AWAITING_DEPOSIT' }
    : item
}

export async function listContracts(query: ContractDirectoryQuery) {
  const page = await get<PagedResult<ContractDirectoryItem>>(ENDPOINTS.contractDirectory.base, { params: query })
  return { ...page, items: page.items.map(fixStage) }
}
