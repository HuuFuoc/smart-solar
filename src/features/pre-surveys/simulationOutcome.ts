import { PROVIDER_FAILURES } from '../../common/simulation.ts'
import { isRegionalBasis, regionReasonText } from './regionalEstimate.ts'
import type { Tone } from '@/components/common/ui/badge'
import type { ClimateInfo, ClimateMonth, EnergyInfo, ProviderFailure } from '@/types/res/simulationsRes'

// Kết quả của hai nguồn dữ liệu ngoài trong một lần mô phỏng (backend CreateSimulationHandler, 5774ff4): sản lượng từ PVGIS và khí hậu
// từ NASA POWER chạy song song, mỗi nguồn có trạng thái, lý do và độ phủ điểm mẫu riêng. Một nguồn lỗi không làm nguồn kia mất số, nên
// câu báo chỉ nói đúng thành phần bị thiếu. Web không thử lại hay bù số: backend đã tự thử lại các điểm mẫu lỗi trong ngân sách của nó.
// Import tương đối để chạy được bằng node --test

const SUCCEEDED = 'SUCCEEDED'

/** Thành phần có đủ số: sản lượng còn tính là đủ khi không xếp được tấm (NOT_APPLICABLE), vì không có gì để tính */
const energyReady = (status: string | null | undefined) => status === SUCCEEDED || status === 'NOT_APPLICABLE'

/**
 * Nhãn trạng thái của một lần chạy. COMPLETED và PARTIALLY_COMPLETED đều là kết quả đã lưu; nhãn của PARTIALLY_COMPLETED nói thành phần
 * nào thiếu theo energy.status và climate.status (không đoán khi backend không gửi trạng thái khí hậu)
 */
export function simulationStatusMeta(
  status: string | null | undefined,
  energyStatus?: string | null,
  climateStatus?: string | null,
): { label: string; tone: Tone } {
  if (status === 'COMPLETED') return { label: 'Hoàn tất', tone: 'neutral' }
  if (status === 'PARTIALLY_COMPLETED') {
    const climateMissing = climateStatus != null && climateStatus !== SUCCEEDED
    if (energyReady(energyStatus)) {
      if (climateMissing) return { label: 'Thiếu số liệu khí hậu', tone: 'warn' }
      return energyStatus === 'NOT_APPLICABLE'
        ? { label: 'Không có sản lượng', tone: 'warn' }
        : { label: 'Thiếu số liệu khí hậu', tone: 'warn' }
    }
    if (climateMissing) return { label: 'Thiếu sản lượng và khí hậu', tone: 'warn' }
    return { label: 'Thiếu số liệu sản lượng', tone: 'warn' }
  }
  return { label: status || '—', tone: 'neutral' }
}

export function providerFailureText(failure: ProviderFailure | null | undefined) {
  if (!failure) return null
  return PROVIDER_FAILURES[failure.code] ?? failure.code
}

/** Câu cho mã lỗi của nguồn khi backend chỉ gửi mã ở `reason` (không kèm failure) */
const reasonFailureText = (reason: string | null | undefined) => (reason ? (PROVIDER_FAILURES[reason] ?? null) : null)

/**
 * Vì sao chưa có sản lượng. Không bao giờ hiện 0 kWh khi chưa có dữ liệu. Kết quả theo vùng không cần toạ độ công trình (thiếu toạ độ chỉ
 * làm mất bóng che tại mái), nên không bao giờ báo "chưa có toạ độ" cho kết quả theo vùng
 */
export function energyMissingText(energy: EnergyInfo, basis?: string | null) {
  if (energy.status === 'NOT_APPLICABLE') return 'Không xếp được tấm nào nên không tính sản lượng.'
  const region = regionReasonText(energy.reason, 'energy')
  if (region) return region
  const regional = isRegionalBasis(basis) || isRegionalBasis(energy.estimateBasis)
  if (energy.reason === 'LOCATION_MISSING' && !regional) return 'Địa điểm chưa có toạ độ nên chưa tính được sản lượng.'
  const failure =
    energy.scenarios.map((scenario) => providerFailureText(scenario.failure)).find(Boolean) ??
    reasonFailureText(energy.reason)
  if (failure) return `Chưa lấy được số liệu bức xạ từ PVGIS: ${failure}. Chạy lại sau ít phút.`
  if (energy.status === 'FAILED') return 'Chưa lấy được số liệu bức xạ từ PVGIS. Chạy lại sau ít phút.'
  return 'Chưa có số liệu sản lượng.'
}

/** Khí hậu theo vùng: theo cách tính của kết quả, không theo việc có khối `regional` (khối này null khi NASA POWER lỗi) */
export const isRegionalClimate = (climate: Pick<ClimateInfo, 'estimateBasis' | 'regional'>, basis?: string | null) =>
  Boolean(climate.regional) || isRegionalBasis(climate.estimateBasis) || isRegionalBasis(basis)

/**
 * Vì sao chưa có số liệu khí hậu. `hasLocation`: công trình có toạ độ. Kết quả theo vùng không cần toạ độ nên không báo thiếu toạ độ;
 * kết quả cũ tính tại toạ độ công trình thì thiếu toạ độ là lý do thật
 */
export function climateMissingText(climate: ClimateInfo, hasLocation: boolean, basis?: string | null) {
  const region = regionReasonText(climate.reason, 'climate')
  if (region) return region
  if (!isRegionalClimate(climate, basis) && (climate.reason === 'LOCATION_MISSING' || !hasLocation))
    return 'Địa điểm chưa có toạ độ nên chưa có số liệu khí hậu.'
  const failure = providerFailureText(climate.failure) ?? reasonFailureText(climate.reason)
  if (failure) return `Chưa lấy được số liệu khí hậu từ NASA POWER: ${failure}. Chạy lại sau ít phút.`
  return 'Chưa lấy được số liệu khí hậu từ NASA POWER. Chạy lại sau ít phút.'
}

/** Khí hậu chỉ dựa trên một phần điểm mẫu (DEGRADED): số vẫn dùng được nhưng kém chắc chắn hơn */
export const climateDegraded = (climate: Pick<ClimateInfo, 'status' | 'regional'>) =>
  climate.status === SUCCEEDED && climate.regional?.quality === 'DEGRADED'

/** Một cột của biểu đồ mưa. `mm` null là tháng không có số liệu: không vẽ cột và không coi là 0 mm */
export type RainfallBar = { month: number; label: string; mm: number | null }

/** 12 tháng T1 đến T12 theo `month` của backend; tháng thiếu hoặc lượng mưa null giữ null, 0 mm là 0 thật */
export function rainfallBars(monthly: readonly Pick<ClimateMonth, 'month' | 'precipitationMm'>[]): RainfallBar[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const value = monthly.find((m) => m.month === month)?.precipitationMm
    return { month, label: `T${month}`, mm: typeof value === 'number' && Number.isFinite(value) ? value : null }
  })
}

/** Có ít nhất một tháng có số liệu mưa (kể cả 0 mm) thì mới vẽ biểu đồ */
export const hasRainfall = (bars: readonly RainfallBar[]) => bars.some((bar) => bar.mm !== null)
