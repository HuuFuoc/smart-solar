// Tra cứu thiết bị đã ghi cho nhân viên (GET /api/staff/equipment, backend 0ff75df, EquipmentLookupHandlers): chỉ đọc, luôn phân trang,
// cần ít nhất một tiêu chí chính (serial, khách, hợp đồng, công trình, địa điểm, yêu cầu). Loại thiết bị chỉ lọc thêm, không đứng
// một mình. Serial khớp một phần, không phân biệt hoa thường, ít nhất 3 ký tự. Backend vẫn là nơi quyết định.
// Không dùng "@/" để chạy node --test

export const EQUIPMENT_ASSET_TYPES = ['PANEL', 'INVERTER', 'BATTERY', 'METER', 'OTHER'] as const

export const EQUIPMENT_LOOKUP_LIMITS = {
  serialMin: 3,
  serialMax: 100,
  pageSizeDefault: 20,
  pageSizeMax: 100,
  pageMax: 10_000,
} as const

/** Tiêu chí chính: trang đặt sẵn theo ngữ cảnh (công trình, hợp đồng...) */
export type EquipmentScope = {
  customerUserId?: string | null
  contractId?: string | null
  projectId?: string | null
  propertySiteId?: string | null
  requestId?: string | null
}

export type EquipmentLookupInput = {
  scope: EquipmentScope
  serial: string
  /** '' là mọi loại */
  assetType: string
  page: number
  pageSize?: number
}

export type EquipmentLookupParams = {
  serial?: string
  customerUserId?: string
  contractId?: string
  projectId?: string
  propertySiteId?: string
  requestId?: string
  assetType?: string
  page: number
  pageSize: number
}

export type EquipmentLookupError = { field: 'serial' | 'assetType' | 'filter'; message: string }

export type EquipmentLookupBuild =
  { params: EquipmentLookupParams; error: null } | { params: null; error: EquipmentLookupError }

const SCOPE_KEYS = ['customerUserId', 'contractId', 'projectId', 'propertySiteId', 'requestId'] as const

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(Math.max(Math.trunc(value), min), max) : fallback

/** Trang 1–10 000, cỡ trang 1–100 (mặc định 20), như PageRequest của backend */
export function normalizePaging(page: number, pageSize?: number) {
  const L = EQUIPMENT_LOOKUP_LIMITS
  return {
    page: clamp(page, 1, L.pageMax, 1),
    pageSize: pageSize === undefined ? L.pageSizeDefault : clamp(pageSize, 1, L.pageSizeMax, L.pageSizeDefault),
  }
}

/**
 * Tham số gửi backend. Lỗi khi: serial 1–2 ký tự; loại không thuộc danh sách; không có tiêu chí chính nào
 * (loại thiết bị một mình không đủ). Serial được cắt khoảng trắng; ô trống thì bỏ
 */
export function buildEquipmentParams(input: EquipmentLookupInput): EquipmentLookupBuild {
  const L = EQUIPMENT_LOOKUP_LIMITS
  const serial = input.serial.trim().slice(0, L.serialMax)
  if (serial.length > 0 && serial.length < L.serialMin)
    return { params: null, error: { field: 'serial', message: `Nhập ít nhất ${L.serialMin} ký tự của serial.` } }

  const assetType = input.assetType.trim().toUpperCase()
  if (assetType && !(EQUIPMENT_ASSET_TYPES as readonly string[]).includes(assetType))
    return { params: null, error: { field: 'assetType', message: 'Loại thiết bị không hợp lệ.' } }

  const scope: Partial<Record<(typeof SCOPE_KEYS)[number], string>> = {}
  for (const key of SCOPE_KEYS) {
    const value = input.scope[key]?.trim()
    if (value) scope[key] = value
  }
  if (!serial && Object.keys(scope).length === 0)
    return {
      params: null,
      error: {
        field: 'filter',
        message: 'Nhập serial (ít nhất 3 ký tự) hoặc mở từ một công trình, hợp đồng để tra cứu.',
      },
    }

  return {
    params: {
      ...(serial ? { serial } : {}),
      ...scope,
      ...(assetType ? { assetType } : {}),
      ...normalizePaging(input.page, input.pageSize),
    },
    error: null,
  }
}

/** Câu tiếng Việt cho lỗi 400 của backend (AFTER_SALES_VALIDATION_FAILED / VALIDATION_FAILED), theo khoá trường */
export function equipmentLookupErrorText(fieldErrors: Record<string, unknown>): string | null {
  if ('serial' in fieldErrors) return `Nhập ít nhất ${EQUIPMENT_LOOKUP_LIMITS.serialMin} ký tự của serial.`
  if ('assetType' in fieldErrors) return 'Loại thiết bị không hợp lệ.'
  if ('filter' in fieldErrors) return 'Cần ít nhất một tiêu chí tra cứu.'
  if ('page' in fieldErrors || 'pageSize' in fieldErrors) return 'Trang không hợp lệ, hãy tải lại danh sách.'
  return null
}

export const EQUIPMENT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang dùng',
  PENDING_ACCEPTANCE: 'Chờ nghiệm thu',
  REPLACED: 'Đã thay thế',
}

/** Trạng thái chưa biết thì hiện mã gốc, không đoán */
export const equipmentStatusLabel = (status: string) => EQUIPMENT_STATUS_LABELS[status] ?? status
