import { INSTALLATION_SOURCES, MOUNTING_TYPES, NO_PANEL_REASONS, SIMULATION_WARNINGS } from '@/common/simulation'
import type {
  InstallationValue,
  SelectedSimulation,
  ShadingInfo,
  SimulationView,
  SimulationWarning,
} from '@/types/res/simulationsRes'

export {
  REGIONAL_LABEL,
  estimateBasisLabel,
  isRegionalBasis,
  regionReasonText,
  regionalCoverageText,
} from '@/features/pre-surveys/regionalEstimate'
export {
  climateDegraded,
  climateMissingText,
  energyMissingText,
  isRegionalClimate,
  providerFailureText,
  simulationStatusMeta,
} from '@/features/pre-surveys/simulationOutcome'

export function mountingLabel(type: string | null | undefined) {
  const known = MOUNTING_TYPES.find((mounting) => mounting.value === type?.toUpperCase())
  return known?.label ?? type ?? '—'
}

/** Backend chỉ còn bản tóm tắt của mô phỏng đã chọn (kết quả đầy đủ đã hết hạn) */
export function isSummaryOnly(view: SimulationView): view is SelectedSimulation {
  return view.source === 'SUMMARY'
}

export function noPanelsText(reason: string | null | undefined) {
  if (!reason) return 'Không xếp được tấm nào trên mặt lắp này.'
  return NO_PANEL_REASONS[reason] ?? `Không xếp được tấm nào (${reason}).`
}

export function installationSourceLabel(value: InstallationValue) {
  return INSTALLATION_SOURCES[value.source] ?? value.source
}

const twoDecimals = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

/** Số dạng chữ trong câu tiếng Anh ("12.5") thành số kiểu Việt ("12,5") */
function vietnameseNumber(raw: string | undefined) {
  if (raw === undefined || Number.isNaN(Number(raw))) return raw
  return twoDecimals.format(Number(raw))
}

/** Cảnh báo có số trong câu: lấy số từ câu tiếng Anh. Mã chưa biết thì trả null để dùng câu gốc */
function warningWithNumbers(warning: SimulationWarning): string | null {
  if (warning.code === 'DECLARED_AREA_DIFFERS') {
    const match = /area ([\d.]+) m² differs from the drawn surface area ([\d.]+) m²/.exec(warning.message)
    if (!match) return 'Diện tích khai báo khác diện tích mặt lắp đã vẽ. Mô phỏng dùng mặt lắp đã vẽ.'
    const declared = vietnameseNumber(match[1])
    const drawn = vietnameseNumber(match[2])
    return `Diện tích khai báo ${declared} m² khác diện tích mặt lắp đã vẽ ${drawn} m². Mô phỏng dùng mặt lắp đã vẽ.`
  }
  if (warning.code === 'RACK_SUPPORT_HEIGHT_ABOVE_PRELIMINARY_THRESHOLD') {
    const pattern = /edge is ([\d.]+) m above the surface, above the preliminary review threshold of ([\d.]+) m/
    const match = pattern.exec(warning.message)
    if (!match) return 'Mép cao của tấm vượt ngưỡng chiều cao cần kỹ sư xem lại giá đỡ.'
    const height = vietnameseNumber(match[1])
    const threshold = vietnameseNumber(match[2])
    return `Mép cao của tấm cách mặt mái ${height} m, vượt ngưỡng ${threshold} m cần kỹ sư xem lại giá đỡ.`
  }
  if (warning.code === 'ROW_GAP_BELOW_SHADE_ESTIMATE') {
    const match = /Row gap ([\d.]+) mm is below the advisory shading estimate of ([\d.]+) mm/.exec(warning.message)
    if (!match) return 'Khoảng cách hàng nhỏ hơn mức ước tính để tránh bóng đổ giữa các hàng.'
    const gap = vietnameseNumber(match[1])
    const estimate = vietnameseNumber(match[2])
    return `Khoảng cách hàng ${gap} mm nhỏ hơn mức ước tính để tránh bóng đổ ${estimate} mm (ngày hạ chí và đông chí, 9 giờ đến 15 giờ).`
  }
  if (warning.code === 'ENERGY_PROVIDER_FAILED') {
    return 'Chưa tính xong sản lượng cho một cách lắp; chạy lại sau ít phút.'
  }
  if (warning.code === 'CLIMATE_PROVIDER_FAILED') return 'Chưa lấy được số liệu khí hậu; chạy lại sau ít phút.'
  return null
}

/** `regional`: kết quả tính theo vùng, nơi LOCATION_MISSING chỉ có nghĩa là chưa tính bóng che tại mái */
export function warningText(warning: SimulationWarning, regional = false) {
  if (regional && warning.code === 'LOCATION_MISSING')
    return 'Địa điểm chưa có toạ độ nên chưa tính bóng che tại mái; sản lượng theo khu vực là khi tấm không bị che.'
  return SIMULATION_WARNINGS[warning.code] ?? warningWithNumbers(warning) ?? warning.message
}

export const ENERGY_DISCLAIMER =
  'Ước tính năm điển hình của PVGIS từ số liệu lịch sử, không phải dự báo cho một năm cụ thể và không phải cam kết sản lượng.'
export const REGIONAL_ENERGY_DISCLAIMER =
  'Trung bình năm điển hình của cả khu vực TP.HCM (sau sáp nhập) do Smart Solar tổng hợp từ PVGIS, nhân theo công suất lắp; không phải dự báo hay số đo tại mái, không phải cam kết sản lượng.'
export const REGIONAL_CLIMATE_DISCLAIMER =
  'Trung bình tháng trong quá khứ của NASA POWER trên cả khu vực TP.HCM (sau sáp nhập), chỉ để tham khảo; không dùng để tính sản lượng.'
export const CLIMATE_DISCLAIMER =
  'Trung bình tháng trong quá khứ của NASA POWER, chỉ để tham khảo; không dùng để tính sản lượng.'

const wholeNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
const exactlyOneDecimal = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

type MaybeNumber = number | null | undefined

/** Dòng nhỏ dưới số điện ước lượng */
export const ESTIMATE_ONLY_NOTE = 'Chỉ là ước lượng, không phải số đo thực tế'

/** Số kWh, làm tròn tới số nguyên */
export function formatKwh(value: MaybeNumber) {
  return value == null ? '—' : wholeNumber.format(value)
}

/** Tối đa 1 chữ số lẻ */
export function formatOne(value: MaybeNumber) {
  return value == null ? '—' : oneDecimal.format(value)
}

/** Luôn đúng 1 chữ số lẻ (28,0 cạnh 26,2) để cột số trong bảng thẳng hàng */
export function formatFixed1(value: MaybeNumber) {
  return value == null ? '—' : exactlyOneDecimal.format(value)
}

/** Tối đa 2 chữ số lẻ */
export function formatTwo(value: MaybeNumber) {
  return value == null ? '—' : twoDecimals.format(value)
}

export function formatM2(value: MaybeNumber) {
  return value == null ? '—' : `${twoDecimals.format(value)} m²`
}

export function formatMm(value: MaybeNumber) {
  return value == null ? '—' : `${wholeNumber.format(value)} mm`
}

export const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12']
export const MONTH_NAMES = MONTHS.map((_, index) => `Tháng ${index + 1}`)

/** Sản lượng đã trừ bóng che của vật cản và các hàng tấm (backend tính theo từng giờ) */
export function shadingApplied(shading: ShadingInfo | null | undefined) {
  return shading?.status === 'SUCCEEDED'
}

/** Câu tóm tắt bóng che dưới biểu đồ sản lượng; null khi không có gì để nói */
export function shadingSummary(shading: ShadingInfo | null | undefined) {
  if (!shading || shading.status !== 'SUCCEEDED') return null
  if (shading.reason === 'NO_OCCLUDERS') return 'Không có vật cản nào che tấm pin nên sản lượng không bị trừ bóng che.'
  const panels = shading.shadedPanelCount ? `, ${shading.shadedPanelCount} tấm bị che một phần` : ''
  return `Đã trừ bóng che của vật cản và các hàng tấm: giảm ${formatTwo(shading.annualLossPercent)}% (${formatKwh(shading.annualEnergyLossKwh)} kWh/năm)${panels}. Khi không bị che: ${formatKwh(shading.annualEnergyBeforeShadingKwh)} kWh/năm.`
}

/**
 * Vì sao lần chạy này chưa trừ bóng che, chỉ khi người dùng sửa được (nhập chiều cao vật cản) hoặc cần biết giới hạn; null khi đã
 * trừ, khi lý do đã có thông báo khác (thiếu toạ độ, không có tấm) và khi backend không lấy được bức xạ theo giờ (FAILED: không báo)
 */
export function shadingMissingText(shading: ShadingInfo | null | undefined) {
  if (!shading || shading.status !== 'UNAVAILABLE') return null
  if (shading.reason === 'OBSTACLE_HEIGHT_MISSING')
    return 'Chưa trừ bóng che vì có vật cản chưa nhập chiều cao. Nhập chiều cao vật cản rồi chạy lại để có sản lượng sát thực tế.'
  if (shading.reason === 'COMPUTATION_LIMIT')
    return 'Mặt lắp có quá nhiều tấm nên chưa tính được bóng che, sản lượng là khi tấm không bị che.'
  return null
}
