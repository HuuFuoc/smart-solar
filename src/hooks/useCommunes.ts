import { useQuery } from '@tanstack/react-query'
import { HCM_PROVINCE, getCommunes, getProvinces } from '@/services/administrativeUnitService'
import type { ApiError } from '@/services/api/errors'
import type { ProvinceView } from '@/types/res/administrativeUnitsRes'

// Danh mục hành chính, công khai và gần như không đổi (backend cho cache 1 giờ). Mọi cổng dùng chung khoá nên chỉ tải một lần
// mỗi phiên. Danh mục lỗi thì báo lỗi, không thay bằng danh sách viết sẵn. Chỉ danh mục hiện hành: backend f302d0d bỏ tra địa chỉ
// cũ (legacy-lookup trả 404)

export const administrativeUnitKeys = {
  all: ['administrative-units'] as const,
  provinces: ['administrative-units', 'provinces'] as const,
  communes: (provinceCode: string) => ['administrative-units', 'communes', provinceCode] as const,
}

// 4xx (kể cả 429 của giới hạn 60 lần / phút) thử lại cũng vậy
const retryServerErrors = (count: number, error: ApiError) => !(error.status >= 400 && error.status < 500) && count < 1

/** Phường, xã của TP.HCM. Danh sách gần như không đổi nên chỉ tải một lần */
export function useHcmCommunesQuery() {
  return useQuery({
    queryKey: administrativeUnitKeys.communes(HCM_PROVINCE.code),
    queryFn: () => getCommunes(HCM_PROVINCE.code),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
  })
}

/**
 * Tỉnh đang nhận công trình (mã cố định 79) theo danh mục. `data` null khi danh mục không còn mã này: báo lỗi, không mở rộng
 * phạm vi phục vụ theo các tỉnh khác danh mục trả về
 */
export function useServiceProvinceQuery() {
  return useQuery<ProvinceView[], ApiError, ProvinceView | null>({
    queryKey: administrativeUnitKeys.provinces,
    queryFn: () => getProvinces(),
    select: (list) => list.find((p) => p.code === HCM_PROVINCE.code) ?? null,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: retryServerErrors,
  })
}
