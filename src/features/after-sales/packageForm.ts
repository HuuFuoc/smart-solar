import { SERVICE_PACKAGE_KINDS } from '@/common/afterSales'
import { PER_PANEL, isPerPanelUnit, pricingUnitOf, withPricingUnit } from '@/features/after-sales/packagePricing'
import type { PackageRequest } from '@/types/req/adminAfterSalesReq'
import type { PackageView, ServicePackageKind } from '@/types/res/customerAfterSalesRes'

// Form thêm / sửa gói dịch vụ. Luật bám ValidatePackage của backend a82c8bb (ServicePackageHandlers); backend vẫn kiểm tra lại.
// Chỉ còn hai loại bán được: bảo vệ thiên tai (loại thiên tai, tỷ lệ hỗ trợ, hai hạn mức) và gia hạn bảo hành (luôn theo tấm pin,
// 6, 12 hoặc 24 tháng). Bảo trì định kỳ đã ngừng: backend từ chối loại MAINTENANCE và bỏ `visitMonths`. Đơn vị tính giá chọn lúc
// tạo, không đổi được sau đó

export const PACKAGE_LIMITS = {
  /** Backend cắt tên quá 150 ký tự, mô tả quá 2000 ký tự */
  name: 150,
  description: 2000,
  minMonths: 1,
  maxMonths: 120,
}

export type PackageFormValues = {
  kind: ServicePackageKind
  name: string
  description: string
  price: string
  durationMonths: string
  coveredDisasterTypes: string[]
  coveragePercent: string
  perIncidentLimit: string
  termLimit: string
  /** Link ảnh bìa; ảnh chọn từ máy nằm ngoài form, tải lên lúc lưu */
  imageUrl: string
  isActive: boolean
  /** PER_PANEL | PER_INSTALLATION_LEGACY; chỉ chọn được khi tạo */
  pricingUnit: string
}

export type PackageField = Exclude<keyof PackageFormValues, 'kind' | 'isActive' | 'pricingUnit'>
export type PackageErrors = Partial<Record<PackageField, string>>

export function emptyPackage(kind: ServicePackageKind): PackageFormValues {
  return {
    kind,
    name: '',
    description: '',
    price: '',
    durationMonths: '12',
    coveredDisasterTypes: [],
    coveragePercent: '',
    perIncidentLimit: '',
    termLimit: '',
    imageUrl: '',
    isActive: true,
    // Gói mới mặc định theo tấm pin: chỉ gói theo tấm pin bán kèm báo giá lắp đặt (danh mục của kỹ thuật viên bỏ gói theo hệ thống).
    // Form luôn gửi đơn vị khi tạo nên không phụ thuộc mặc định "theo hệ thống" của backend; quản trị vẫn chọn lại được
    pricingUnit: PER_PANEL,
  }
}

const vndText = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const decimalText = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2, useGrouping: false })
const money = (value: number | null) => (value == null ? '' : vndText.format(value))

export function valuesFromPackage(p: PackageView): PackageFormValues {
  return {
    kind: p.kind,
    name: p.name,
    description: p.description ?? '',
    price: money(p.price),
    durationMonths: String(p.durationMonths),
    coveredDisasterTypes: [...p.coveredDisasterTypes],
    coveragePercent: p.coveragePercent == null ? '' : decimalText.format(p.coveragePercent),
    perIncidentLimit: money(p.perIncidentLimit),
    termLimit: money(p.termLimit),
    imageUrl: p.imageUrl ?? '',
    isActive: p.isActive,
    pricingUnit: pricingUnitOf(p),
  }
}

/** Số tiền nguyên VND: "1500000", "1.500.000" hoặc "1 500 000"; sai dạng thì null */
export function parseVnd(text: string) {
  const value = text.trim()
  if (!/^\d+$/.test(value) && !/^\d{1,3}([.\s]\d{3})+$/.test(value)) return null
  return Number(value.replace(/[.\s]/g, ''))
}

/** "72,5" hoặc "72.5", tối đa 2 chữ số thập phân */
function parsePercent(text: string) {
  const value = text.trim().replace(',', '.')
  return /^\d+(\.\d{1,2})?$/.test(value) ? Number(value) : null
}

function wholeMonths(text: string) {
  const value = text.trim()
  return /^\d+$/.test(value) ? Number(value) : null
}

export function validatePackage(v: PackageFormValues): PackageErrors {
  const errors: PackageErrors = {}
  if (!v.name.trim()) errors.name = 'Nhập tên gói.'

  const price = parseVnd(v.price)
  if (!v.price.trim()) errors.price = isPerPanelUnit(v.pricingUnit) ? 'Nhập đơn giá một tấm pin.' : 'Nhập giá gói.'
  else if (price === null) errors.price = 'Giá là số tiền nguyên, ví dụ 1500000 hoặc 1.500.000.'
  else if (price <= 0) errors.price = 'Giá phải lớn hơn 0.'

  const months = wholeMonths(v.durationMonths)
  const monthsOk = months !== null && months >= PACKAGE_LIMITS.minMonths && months <= PACKAGE_LIMITS.maxMonths
  if (!monthsOk)
    errors.durationMonths = `Thời hạn là số tháng nguyên, từ ${PACKAGE_LIMITS.minMonths} đến ${PACKAGE_LIMITS.maxMonths}.`

  if (isWarrantyExtension(v.kind)) {
    if (monthsOk && months !== null && !WARRANTY_EXTENSION_MONTHS.includes(months))
      errors.durationMonths = 'Gói gia hạn bảo hành có thời hạn 6, 12 hoặc 24 tháng.'
    return errors
  }

  if (v.coveredDisasterTypes.length === 0) errors.coveredDisasterTypes = 'Chọn ít nhất một loại thiên tai.'

  const percent = parsePercent(v.coveragePercent)
  if (percent === null || percent <= 0 || percent > 100)
    errors.coveragePercent = 'Tỷ lệ hỗ trợ lớn hơn 0 và tối đa 100, nhiều nhất 2 chữ số thập phân.'

  const perIncident = parseVnd(v.perIncidentLimit)
  if (perIncident === null || perIncident <= 0)
    errors.perIncidentLimit = 'Nhập hạn mức mỗi sự cố, là số tiền nguyên lớn hơn 0.'

  const term = parseVnd(v.termLimit)
  if (term === null || term <= 0) errors.termLimit = 'Nhập hạn mức mỗi kỳ, là số tiền nguyên lớn hơn 0.'
  else if (perIncident !== null && term < perIncident)
    errors.termLimit = 'Hạn mức mỗi kỳ phải từ hạn mức mỗi sự cố trở lên.'
  return errors
}

export const hasErrors = (errors: PackageErrors) => Object.keys(errors).length > 0

/** Gói gia hạn bảo hành: backend bắt theo tấm pin và thời hạn 6, 12 hoặc 24 tháng */
export const WARRANTY_EXTENSION_MONTHS: readonly number[] = [6, 12, 24]
export const isWarrantyExtension = (kind: string) => kind === SERVICE_PACKAGE_KINDS.warrantyExtension
const isDisaster = (kind: string) => kind === SERVICE_PACKAGE_KINDS.disasterProtection

/**
 * Body của POST / PUT từ form đã qua validatePackage. Trường của loại gói kia gửi null. `pricingUnit` chỉ gửi khi tạo (sửa gói thì
 * backend giữ đơn vị đang có)
 */
export function toPackageRequest(v: PackageFormValues, revision: number, mode: 'create' | 'update'): PackageRequest {
  const disaster = isDisaster(v.kind)
  const body: PackageRequest = {
    kind: v.kind,
    name: v.name.trim(),
    description: v.description.trim() || null,
    price: parseVnd(v.price)!,
    durationMonths: wholeMonths(v.durationMonths)!,
    coveredDisasterTypes: disaster ? v.coveredDisasterTypes : null,
    coveragePercent: disaster ? parsePercent(v.coveragePercent) : null,
    perIncidentLimit: disaster ? parseVnd(v.perIncidentLimit) : null,
    termLimit: disaster ? parseVnd(v.termLimit) : null,
    imageUrl: v.imageUrl.trim() || null,
    isActive: v.isActive,
    revision,
  }
  // Gia hạn bảo hành luôn theo tấm pin
  return withPricingUnit(body, isWarrantyExtension(v.kind) ? PER_PANEL : v.pricingUnit, mode)
}

/** Body ghi lại nguyên gói, chỉ đổi những trường trong `change` (ngừng bán / mở bán lại) */
export function requestFromPackage(p: PackageView, change: Partial<PackageRequest>): PackageRequest {
  const disaster = isDisaster(p.kind)
  return {
    kind: p.kind,
    name: p.name,
    description: p.description,
    price: p.price,
    durationMonths: p.durationMonths,
    coveredDisasterTypes: disaster ? p.coveredDisasterTypes : null,
    coveragePercent: p.coveragePercent,
    perIncidentLimit: p.perIncidentLimit,
    termLimit: p.termLimit,
    // PUT ghi lại cả gói: không gửi lại link thì backend xoá ảnh bìa
    imageUrl: p.imageUrl,
    isActive: p.isActive,
    revision: p.revision,
    ...change,
  }
}
