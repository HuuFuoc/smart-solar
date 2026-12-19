import type { RegionalEstimate } from '@/types/res/simulationsRes'

// Ước tính theo vùng TP.HCM sau sáp nhập (backend PR #22). Không import giá trị qua "@/" để chạy được bằng node --test

export const REGIONAL_BASIS = 'HCMC_2025_REGIONAL_AREA_WEIGHTED'
export const LEGACY_BASIS = 'SITE_POINT_PVGIS_LEGACY'
export const REGIONAL_LABEL = 'Ước tính trung bình khu vực TP.HCM (sau sáp nhập)'

/** Cách tính sản lượng của một kết quả; không có thông tin thì không gắn nhãn, không đoán là cách mới */
export function estimateBasisLabel(basis: string | null | undefined, regional?: RegionalEstimate | null) {
  if (regional?.label) return regional.label
  if (basis === REGIONAL_BASIS) return REGIONAL_LABEL
  if (basis === LEGACY_BASIS) return 'Tính tại toạ độ công trình (cách cũ)'
  return basis ?? null
}

export const isRegionalBasis = (basis: string | null | undefined) => basis === REGIONAL_BASIS

/** "26 / 26 điểm mẫu, phủ 100% diện tích" */
export function regionalCoverageText(regional: RegionalEstimate) {
  const percent = oneDecimalPercent.format(regional.coveredWeightFraction)
  return `${regional.succeededSampleCount} / ${regional.sampleCount} điểm mẫu, phủ ${percent} diện tích`
}

const oneDecimalPercent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 })

/** Thành phần của kết quả: sản lượng (PVGIS) hay khí hậu (NASA POWER). Backend tính và báo lỗi riêng từng thành phần */
export type SimulationComponent = 'energy' | 'climate'

/**
 * Lý do không có số theo vùng TP.HCM; null khi không phải lý do vùng. Ba lý do về địa điểm và công tắc (ngoài vùng, chưa rõ vùng,
 * tạm tắt) áp cho cả hai thành phần. Thiếu điểm mẫu là lỗi của một nguồn (energy.reason hoặc climate.reason của
 * CreateSimulationHandler), nên câu chỉ nói thành phần đó; không có `component` thì nói chung, không kể tên thành phần nào
 */
export function regionReasonText(reason: string | null | undefined, component?: SimulationComponent) {
  switch (reason) {
    case 'REGION_NOT_SUPPORTED':
      return 'Địa điểm nằm ngoài TP.HCM (sau sáp nhập) nên không ước tính sản lượng và khí hậu.'
    case 'REGION_UNKNOWN':
      return 'Chưa xác định được địa điểm thuộc TP.HCM: thiếu phường, xã và toạ độ. Cập nhật địa chỉ rồi chạy lại.'
    case 'REGIONAL_BASELINE_DISABLED':
      return 'Ước tính theo khu vực đang tạm tắt nên chưa có sản lượng và khí hậu.'
    case 'REGIONAL_COVERAGE_INSUFFICIENT':
      if (component === 'energy')
        return 'Chưa đủ điểm mẫu của khu vực có số liệu bức xạ PVGIS nên chưa có sản lượng. Chạy lại sau ít phút.'
      if (component === 'climate')
        return 'Chưa đủ điểm mẫu của khu vực có số liệu NASA POWER nên chưa có số liệu khí hậu. Chạy lại sau ít phút.'
      return 'Chưa đủ điểm mẫu của khu vực có số liệu. Chạy lại sau ít phút.'
    default:
      return null
  }
}
