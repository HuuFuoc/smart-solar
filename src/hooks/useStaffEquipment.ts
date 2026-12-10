import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { EquipmentLookupParams } from '@/features/equipment-lookup/equipmentLookupRules'
import type { ApiError } from '@/services/api/errors'
import { listStaffEquipment } from '@/services/staffEquipmentService'

// Đổi trang / bộ lọc thì giữ trang cũ (mờ) tới khi có trang mới. 4xx và chức năng tắt (503) gọi lại vẫn vậy nên không thử lại

export const staffEquipmentKeys = {
  all: ['staff-equipment'] as const,
  list: (params: EquipmentLookupParams) => [...staffEquipmentKeys.all, 'list', params] as const,
}

const retry = (count: number, error: ApiError) =>
  !(error.status >= 400 && error.status < 500) && error.status !== 503 && count < 2

export function useStaffEquipmentQuery(params: EquipmentLookupParams | null) {
  return useQuery({
    queryKey: staffEquipmentKeys.list(params ?? { page: 1, pageSize: 20 }),
    queryFn: () => listStaffEquipment(params!),
    enabled: params !== null,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry,
    placeholderData: keepPreviousData,
  })
}
