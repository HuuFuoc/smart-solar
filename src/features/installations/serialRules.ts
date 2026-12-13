// Ghi serial thiết bị lắp đặt (backend 0ff75df, InstallationSerialBatch.cs): một serial, danh sách serial hoặc dãy liên tiếp,
// mỗi serial thành một thiết bị số lượng 1. Luật nhập bám SerialBatchRules.Expand; số lượng được phép bám
// AuthorizedQuantityProblemAsync (tấm pin, inverter không vượt số trong hợp đồng). Backend vẫn là nơi quyết định.
// Không dùng "@/" để chạy node --test

import type { AssetRequest, SerialBatchRequest } from '@/types/req/technicianInstallationsReq'

export const SERIAL_LIMITS = {
  /** Số serial tối đa của một lần gửi (InstallationLimits.MaxAssetsPerRequest) */
  perRequest: 500,
  serialLength: 100,
  /** Tiền tố / hậu tố của dãy */
  affixLength: 40,
  /** Số chữ số của phần số trong dãy (vừa số nguyên 64 bit) */
  rangeDigits: 18,
  position: 100,
} as const

/** Loại thiết bị bắt buộc có serial riêng khi báo hoàn thành */
export const SERIAL_REQUIRED_TYPES = ['PANEL', 'INVERTER'] as const
export const requiresSerial = (assetType: string) => (SERIAL_REQUIRED_TYPES as readonly string[]).includes(assetType)

/** single: một serial; list: danh sách serial rời; range: dãy liên tiếp; lot: lô đếm theo số lượng (tạm với tấm pin, inverter) */
export type SerialMode = 'single' | 'list' | 'range' | 'lot'

export const SERIAL_MODE_LABELS: Record<SerialMode, string> = {
  single: 'Một serial',
  list: 'Danh sách serial',
  range: 'Dãy serial liên tiếp',
  lot: 'Lô theo số lượng',
}

/** Backend cắt khoảng trắng đầu cuối và đổi sang chữ hoa trước khi lưu, so trùng */
export const normalizeSerial = (text: string) => text.trim().toUpperCase()

/** Tách danh sách người dùng dán vào: mỗi dòng, dấu phẩy hoặc chấm phẩy là một serial; dòng trống bỏ qua */
export function splitSerialList(text: string): string[] {
  return text
    .split(/[\r\n,;]+/)
    .map(normalizeSerial)
    .filter((s) => s.length > 0)
}

const preview = (items: readonly string[], max = 5) =>
  items.length > max ? `${items.slice(0, max).join(', ')} và ${items.length - max} serial khác` : items.join(', ')

/** Serial lặp lại trong cùng một danh sách (đã chuẩn hoá), theo thứ tự gặp lần hai */
export function duplicateSerials(serials: readonly string[]): string[] {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const s of serials) {
    if (seen.has(s)) repeated.add(s)
    seen.add(s)
  }
  return [...repeated]
}

export type SerialListResult = { serials: string[]; error: string | null }

/** Kiểm danh sách (cả ô một serial): ít nhất một, tối đa 500, mỗi serial tối đa 100 ký tự, không lặp */
export function validateSerialList(text: string): SerialListResult {
  const serials = splitSerialList(text)
  if (serials.length === 0) return { serials, error: 'Nhập ít nhất một serial.' }
  if (serials.length > SERIAL_LIMITS.perRequest)
    return {
      serials,
      error: `Mỗi lần ghi tối đa ${SERIAL_LIMITS.perRequest} serial (đang có ${serials.length}). Chia thành nhiều lần ghi.`,
    }
  const long = serials.find((s) => s.length > SERIAL_LIMITS.serialLength)
  if (long) return { serials, error: `Serial ${long.slice(0, 20)}… dài quá ${SERIAL_LIMITS.serialLength} ký tự.` }
  const repeated = duplicateSerials(serials)
  if (repeated.length > 0) return { serials, error: `Serial bị lặp: ${preview(repeated)}.` }
  return { serials, error: null }
}

/** Một serial: ô nhập chỉ nhận đúng một giá trị */
export function validateSingleSerial(text: string): SerialListResult {
  const serials = splitSerialList(text)
  if (serials.length === 0) return { serials, error: 'Nhập serial in trên nhãn thiết bị.' }
  if (serials.length > 1)
    return { serials, error: 'Ô này chỉ nhận một serial. Nhiều serial thì chọn "Danh sách serial".' }
  return validateSerialList(text)
}

export type SerialRangeInput = { prefix: string; start: string; end: string; suffix: string }
export type RangeField = 'prefix' | 'start' | 'end' | 'suffix' | 'range'
export type RangeResult = {
  errors: Partial<Record<RangeField, string>>
  /** Số serial của dãy khi start / end hợp lệ (kể cả khi vượt 500) */
  count: bigint | null
  first: string | null
  last: string | null
  /** Danh sách serial sinh ra; null khi dãy chưa hợp lệ */
  serials: string[] | null
}

export const emptyRange = (): SerialRangeInput => ({ prefix: '', start: '', end: '', suffix: '' })

const AFFIX = /^[A-Za-z0-9\-_/.]*$/
const DIGITS = new RegExp(`^\\d{1,${SERIAL_LIMITS.rangeDigits}}$`)

function affixError(value: string) {
  if (value.length > SERIAL_LIMITS.affixLength || !AFFIX.test(value))
    return `Tối đa ${SERIAL_LIMITS.affixLength} ký tự: chữ không dấu, số, dấu - _ / .`
  return undefined
}

/** Số thứ n của dãy, giữ đủ số chữ số (số 0 đứng đầu) */
const serialAt = (r: SerialRangeInput, n: bigint, width: number) =>
  `${r.prefix.trim()}${n.toString().padStart(width, '0')}${r.suffix.trim()}`.toUpperCase()

/**
 * Kiểm và sinh dãy serial. Phần số dùng BigInt (18 chữ số vượt Number.MAX_SAFE_INTEGER). start / end cùng số chữ số,
 * end ≥ start, tối đa 500 serial một lần
 */
export function expandRange(r: SerialRangeInput): RangeResult {
  const prefix = r.prefix.trim()
  const suffix = r.suffix.trim()
  const start = r.start.trim()
  const end = r.end.trim()
  const errors: RangeResult['errors'] = {}
  const prefixError = affixError(prefix)
  const suffixError = affixError(suffix)
  if (prefixError) errors.prefix = prefixError
  if (suffixError) errors.suffix = suffixError
  if (!DIGITS.test(start))
    errors.start = start ? `Chỉ gồm 1 đến ${SERIAL_LIMITS.rangeDigits} chữ số, giữ số 0 đứng đầu.` : 'Nhập số đầu dãy.'
  if (!DIGITS.test(end))
    errors.end = end ? `Chỉ gồm 1 đến ${SERIAL_LIMITS.rangeDigits} chữ số, giữ số 0 đứng đầu.` : 'Nhập số cuối dãy.'
  const none = { count: null, first: null, last: null, serials: null }
  if (errors.start || errors.end) return { errors, ...none }
  if (start.length !== end.length)
    return { errors: { ...errors, end: `Số cuối phải có đúng ${start.length} chữ số như số đầu.` }, ...none }
  const first = BigInt(start)
  const last = BigInt(end)
  if (last < first) return { errors: { ...errors, end: 'Số cuối không được nhỏ hơn số đầu.' }, ...none }
  const count = last - first + 1n
  const width = start.length
  const bounds = { count, first: serialAt(r, first, width), last: serialAt(r, last, width) }
  if (count > BigInt(SERIAL_LIMITS.perRequest))
    errors.range = `Dãy có ${count.toLocaleString('vi-VN')} serial, mỗi lần ghi tối đa ${SERIAL_LIMITS.perRequest}. Chia thành nhiều dãy.`
  if (Object.keys(errors).length > 0) return { errors, ...bounds, serials: null }
  const serials: string[] = []
  for (let n = first; n <= last; n += 1n) serials.push(serialAt(r, n, width))
  return { errors, ...bounds, serials }
}

/** "12 serial: JK000001 … JK000012"; một serial thì chỉ in serial đó */
export function serialPreviewText(count: number | bigint, first: string, last: string) {
  const n = typeof count === 'bigint' ? count : BigInt(count)
  if (n === 1n) return `1 serial: ${first}`
  return `${n.toLocaleString('vi-VN')} serial: ${first} … ${last}`
}

export type SerialInputCheck = {
  errors: Partial<Record<RangeField | 'serials', string>>
  /** null khi còn lỗi */
  serials: string[] | null
  /** Số serial để hiện (dãy quá lớn vẫn báo đúng số, chặn ở 1.000.000) */
  count: number
  preview: string | null
}

/** Kiểm ô nhập theo cách ghi: một serial, danh sách hoặc dãy */
export function checkSerialInput(
  mode: 'single' | 'list' | 'range',
  input: { single?: string; list?: string; range?: SerialRangeInput },
): SerialInputCheck {
  if (mode === 'range') {
    const r = expandRange(input.range ?? emptyRange())
    return {
      errors: r.errors,
      serials: r.serials,
      count: r.count === null ? 0 : Number(r.count > 1_000_000n ? 1_000_000n : r.count),
      preview: r.count !== null && r.first && r.last ? serialPreviewText(r.count, r.first, r.last) : null,
    }
  }
  const r = mode === 'single' ? validateSingleSerial(input.single ?? '') : validateSerialList(input.list ?? '')
  const n = r.serials.length
  return {
    errors: r.error ? { serials: r.error } : {},
    serials: r.error ? null : r.serials,
    count: n,
    preview: n > 0 ? serialPreviewText(n, r.serials[0]!, r.serials[n - 1]!) : null,
  }
}

export type SerialProduct = {
  assetType: string
  productId: string
  manufacturer: string
  model: string
}

/** Thân lệnh POST …/assets/serial-batch: đúng một trong danh sách / dãy */
export function serialBatchBody(
  product: SerialProduct,
  input: { kind: 'list'; serials: readonly string[] } | { kind: 'range'; range: SerialRangeInput },
  positionCode: string,
): SerialBatchRequest {
  const base = {
    assetType: product.assetType,
    productId: product.productId,
    manufacturer: product.manufacturer.trim(),
    model: product.model.trim(),
    positionCode: positionCode.trim() || null,
  }
  if (input.kind === 'list') return { ...base, serialNumbers: [...input.serials] }
  const r = input.range
  return {
    ...base,
    range: {
      prefix: r.prefix.trim() || null,
      start: r.start.trim(),
      end: r.end.trim(),
      suffix: r.suffix.trim() || null,
    },
  }
}

/** Thân lệnh POST …/assets cho một thiết bị có serial (số lượng luôn 1, bảo hành theo danh mục) */
export function singleSerialAsset(product: SerialProduct, serial: string, positionCode: string): AssetRequest {
  return {
    assetType: product.assetType,
    productId: product.productId,
    manufacturer: product.manufacturer.trim(),
    model: product.model.trim(),
    serialNumber: normalizeSerial(serial),
    positionCode: positionCode.trim() || null,
    warrantyMonths: null,
    quantity: null,
  }
}

// ---- Số lượng được phép, serial đã có / còn thiếu ----

type ContractedLike = { assetType: string; contractedQuantity: number; trackingKind?: string | null }
type AssetLike = { assetId: string; assetType: string; serialNumber: string | null; quantity: number }

/**
 * Số được phép lắp theo loại: tổng số trong hợp đồng của tấm pin / inverter, làm tròn xuống. Loại không có trong hợp đồng
 * (hợp đồng cũ, không có sản phẩm danh mục) thì không giới hạn nên không có trong kết quả
 */
export function authorizedByType(items: readonly ContractedLike[]): Map<string, number> {
  const sums = new Map<string, number>()
  for (const i of items) {
    if (!requiresSerial(i.assetType)) continue
    sums.set(i.assetType, (sums.get(i.assetType) ?? 0) + i.contractedQuantity)
  }
  return new Map([...sums].map(([type, sum]) => [type, Math.floor(sum + 1e-9)]))
}

export type TypeCoverage = {
  assetType: string
  /** null khi hợp đồng không giới hạn loại này */
  contracted: number | null
  registered: number
  withSerial: number
  withoutSerial: number
  /** Còn được ghi thêm; null khi không giới hạn */
  remaining: number | null
  /** Đã ghi vượt số được phép (dữ liệu cũ); chỉ sửa giảm được */
  over: number
}

/** Bảng tóm tắt tấm pin / inverter: hợp đồng, đã lắp, có serial, thiếu serial, còn được ghi */
export function serialCoverage(items: readonly ContractedLike[], assets: readonly AssetLike[]): TypeCoverage[] {
  const authorized = authorizedByType(items)
  return SERIAL_REQUIRED_TYPES.map((assetType) => {
    const own = assets.filter((a) => a.assetType === assetType)
    const registered = own.reduce((sum, a) => sum + a.quantity, 0)
    const withSerial = own.filter((a) => a.serialNumber).reduce((sum, a) => sum + a.quantity, 0)
    const contracted = authorized.get(assetType) ?? null
    return {
      assetType,
      contracted,
      registered,
      withSerial,
      withoutSerial: registered - withSerial,
      remaining: contracted === null ? null : Math.max(contracted - registered, 0),
      over: contracted === null ? 0 : Math.max(registered - contracted, 0),
    }
  }).filter((c) => c.contracted !== null || c.registered > 0)
}

/** Còn được ghi bao nhiêu thiết bị loại này; null khi không giới hạn */
export function remainingFor(assetType: string, coverage: readonly TypeCoverage[]) {
  if (!requiresSerial(assetType)) return null
  return coverage.find((c) => c.assetType === assetType)?.remaining ?? null
}

/** Câu chặn trước khi gửi khi số serial vượt số còn được ghi; null khi không vượt hoặc không giới hạn */
export function quantityLimitText(count: number, remaining: number | null, label: string) {
  if (remaining === null || count <= remaining) return null
  return remaining === 0
    ? `Đã ghi đủ ${label.toLowerCase()} theo hợp đồng. Sửa hoặc xoá dòng ghi nhầm trước khi ghi thêm.`
    : `Hợp đồng chỉ còn được ghi ${remaining} ${label.toLowerCase()}, lần này có ${count}.`
}

export type UnidentifiedEntry = { assetId: string; assetType: string; quantity: number }

/** Lô tấm pin / inverter chưa có serial: phải thay bằng serial trước khi báo hoàn thành */
export function unidentifiedAssets(assets: readonly AssetLike[]): UnidentifiedEntry[] {
  return assets
    .filter((a) => requiresSerial(a.assetType) && !a.serialNumber)
    .map((a) => ({ assetId: a.assetId, assetType: a.assetType, quantity: a.quantity }))
}

/** `details.unidentified[]` của INSTALLATION_SERIALS_REQUIRED */
export function unidentifiedFromDetails(details: unknown): UnidentifiedEntry[] {
  const list =
    typeof details === 'object' && details !== null ? (details as { unidentified?: unknown }).unidentified : null
  if (!Array.isArray(list)) return []
  return list.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return []
    const { assetId, assetType, quantity } = item as Record<string, unknown>
    return typeof assetId === 'string' && typeof assetType === 'string'
      ? [{ assetId, assetType, quantity: typeof quantity === 'number' ? quantity : 1 }]
      : []
  })
}

/** "4 tấm pin và 1 inverter chưa có serial" */
export function unidentifiedText(entries: readonly UnidentifiedEntry[], labelOf: (type: string) => string) {
  if (entries.length === 0) return null
  const byType = new Map<string, number>()
  for (const e of entries) byType.set(e.assetType, (byType.get(e.assetType) ?? 0) + e.quantity)
  const parts = [...byType].map(([type, n]) => `${n.toLocaleString('vi-VN')} ${labelOf(type).toLowerCase()}`)
  return `${parts.join(' và ')} chưa có serial`
}

// ---- Đổi lô tạm sang serial ----

/**
 * Cách đổi một lô N thiết bị (không serial) sang `count` serial, hai lệnh riêng nên không nguyên tử:
 * - remove: count ≥ N, xoá lô rồi ghi serial (ghi trước thì vượt số hợp đồng nên backend chặn);
 * - reduce: count < N, sửa lô còn N − count rồi ghi serial, phần còn lại của lô vẫn chờ serial.
 * Kiểm trước số được phép: sau bước 1 còn `before` thiết bị loại này, ghi thêm `count` không được vượt hợp đồng
 */
export type LotConversionPlan = {
  step: 'remove' | 'reduce'
  /** Số thiết bị lô còn giữ khi reduce */
  keep: number
  /** Câu chặn trước khi gửi; null khi đổi được */
  error: string | null
  /** Câu nhắc khi số serial khác số của lô */
  note: string | null
}

export function lotConversionPlan(
  lot: { assetType: string; quantity: number },
  count: number,
  coverage: readonly TypeCoverage[],
  label: string,
): LotConversionPlan {
  const type = coverage.find((c) => c.assetType === lot.assetType)
  const limit = type?.contracted ?? null
  const registered = type?.registered ?? lot.quantity
  const name = label.toLowerCase()
  // Tổng thiết bị loại này sau khi đổi: giữ phần còn lại của lô thì tổng không đổi, xoá lô thì tổng đổi theo số serial
  const afterReduce = registered
  const afterRemove = registered - lot.quantity + count
  const fits = (after: number) => limit === null || after <= limit

  if (count < lot.quantity && fits(afterReduce))
    return {
      step: 'reduce',
      keep: lot.quantity - count,
      error: null,
      note: `Lô còn ${lot.quantity - count} ${name} chưa có serial, đổi tiếp sau.`,
    }
  if (fits(afterRemove))
    return {
      step: 'remove',
      keep: 0,
      error: null,
      note:
        count < lot.quantity
          ? `Lô ghi dư so với hợp đồng: xoá cả lô ${lot.quantity} ${name}, chỉ ghi ${count} serial.`
          : count > lot.quantity
            ? `Ghi thêm ${count - lot.quantity} ${name} ngoài số của lô.`
            : null,
    }
  return {
    step: count < lot.quantity ? 'reduce' : 'remove',
    keep: 0,
    error: `Sau khi đổi sẽ có ${afterRemove} ${name}, hợp đồng cho phép ${limit}. Bớt serial hoặc xoá dòng ghi nhầm trước.`,
    note: null,
  }
}

// ---- Lỗi của backend ----

/** `assetType` khi backend báo theo loại (trước 9b9a1c5), `name` khi báo theo sản phẩm của hợp đồng */
export type QuantityProblem = { assetType?: string; name?: string; numbers: number[] }

/**
 * `details` của INSTALLATION_ASSET_QUANTITY_EXCEEDED. Từ 9b9a1c5 theo từng sản phẩm của hợp đồng:
 * `{ "product:{id}": ["Tấm pin A: contracted 10, already registered 9, requested 2."] }` (ghi thêm) hoặc
 * `["Tấm pin A: contracted 10, registered 10, after the correction 11."]` (sửa). Bản cũ theo loại: `{ "type:PANEL": [...] }`.
 * Trả về các số theo thứ tự câu (bỏ số nằm trong tên sản phẩm)
 */
export function quantityExceededFrom(details: unknown): QuantityProblem[] {
  if (typeof details !== 'object' || details === null) return []
  return Object.entries(details as Record<string, unknown>).flatMap(([key, value]): QuantityProblem[] => {
    const match = /^(type|product):(.+)$/.exec(key)
    const text = Array.isArray(value)
      ? value.find((v) => typeof v === 'string')
      : typeof value === 'string'
        ? value
        : null
    if (!match || typeof text !== 'string') return []
    if (match[1] === 'type')
      return [{ assetType: match[2]!, numbers: [...text.matchAll(/\d+/g)].map((m) => Number(m[0])) }]
    const cut = text.lastIndexOf(': contracted')
    const rest = cut > 0 ? text.slice(cut) : text
    const numbers = [...rest.matchAll(/\d+/g)].map((m) => Number(m[0]))
    return [cut > 0 ? { name: text.slice(0, cut).trim(), numbers } : { numbers }]
  })
}

/** Câu tiếng Việt cho INSTALLATION_ASSET_QUANTITY_EXCEEDED; null khi backend không kèm chi tiết */
export function quantityExceededText(details: unknown, labelOf: (type: string) => string) {
  const problems = quantityExceededFrom(details)
  if (problems.length === 0) return null
  const parts = problems.map(({ assetType, name, numbers }) => {
    const label = name ?? (assetType ? labelOf(assetType).toLowerCase() : 'thiết bị')
    const [authorized, registered, requested] = numbers
    if (authorized === undefined || registered === undefined) return `${label} vượt số hợp đồng`
    if (requested === undefined) return `${label}: hợp đồng ${authorized}, đã ghi ${registered}`
    return `${label}: hợp đồng ${authorized}, đã ghi ${registered}, lần này ${requested}`
  })
  return `Vượt số lượng đã ký trong hợp đồng (${parts.join('; ')}). Sửa hoặc xoá dòng ghi nhầm trước; không ghi thêm được quá số đã ký.`
}

export type ContractDifference = {
  productId: string | null
  productType: string | null
  name: string | null
  contractedQuantity: number
  installedQuantity: number
}

/** `details.differences` của INSTALLATION_CONTRACTED_EQUIPMENT_MISMATCH (báo cáo hoàn thành, nghiệm thu; backend 9b9a1c5) */
export function contractDifferencesFrom(details: unknown): ContractDifference[] {
  const list = (details as { differences?: unknown } | null)?.differences
  if (!Array.isArray(list)) return []
  return list.flatMap((d) => {
    if (typeof d !== 'object' || d === null) return []
    const r = d as Record<string, unknown>
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
    return [
      {
        productId: str(r.productId),
        productType: str(r.productType),
        name: str(r.name),
        contractedQuantity: num(r.contractedQuantity),
        installedQuantity: num(r.installedQuantity),
      },
    ]
  })
}

/** "Thiết bị đã lắp khác hợp đồng: Tấm pin A hợp đồng 10, đã ghi 9; ..."; null khi backend không kèm chi tiết */
export function contractDifferencesText(details: unknown, labelOf: (type: string) => string) {
  const diffs = contractDifferencesFrom(details)
  if (diffs.length === 0) return null
  const parts = diffs.map((d) => {
    const label = d.name ?? (d.productType ? labelOf(d.productType) : 'Thiết bị')
    return d.contractedQuantity === 0
      ? `${label} không có trong hợp đồng, đã ghi ${d.installedQuantity}`
      : `${label} hợp đồng ${d.contractedQuantity}, đã ghi ${d.installedQuantity}`
  })
  return `Thiết bị đã lắp khác hợp đồng đã ký (${parts.join('; ')}). Lắp và ghi đúng sản phẩm, số lượng của hợp đồng rồi gửi lại.`
}

/**
 * `details` của INSTALLATION_EQUIPMENT_NOT_CONTRACTED (`assets[i].productId` hoặc `productId`) và
 * INSTALLATION_ASSET_PRODUCT_VALIDATION_FAILED (`productId`, `manufacturer`, `model`, có thể kèm `assets[i].`): tên ô bị lỗi,
 * không kèm chỉ số dòng
 */
export function assetFieldErrorsFrom(details: unknown): Set<'productId' | 'manufacturer' | 'model'> {
  const out = new Set<'productId' | 'manufacturer' | 'model'>()
  if (typeof details !== 'object' || details === null) return out
  for (const key of Object.keys(details as Record<string, unknown>)) {
    const field = key.replace(/^assets\[\d+\]\./, '')
    if (field === 'productId' || field === 'manufacturer' || field === 'model') out.add(field)
  }
  return out
}

/**
 * Không biết lệnh ghi đã được lưu chưa: mất kết nối (0) hoặc lỗi máy chủ / cổng (5xx, kể cả 502 / 504 khi proxy mất phản hồi).
 * Khi đó tải lại danh sách để kiểm, bấm lại với cùng nội dung thì dùng lại Idempotency-Key nên backend không ghi trùng
 */
export const outcomeUnknown = (status: number) => status === 0 || status >= 500

/**
 * Mọi serial của lần này đã có trong danh sách thiết bị của sản phẩm này: thường là lần lưu trước mất phản hồi nhưng backend đã
 * lưu. Khi đó không gửi lại (sẽ bị chặn vì trùng hoặc hết số hợp đồng) mà báo đã lưu
 */
export function alreadyRegistered(
  serials: readonly string[],
  productId: string,
  assets: readonly { productId?: string | null; serialNumber: string | null }[],
) {
  if (serials.length === 0) return false
  const saved = new Set(assets.filter((a) => a.productId === productId && a.serialNumber).map((a) => a.serialNumber))
  return serials.every((s) => saved.has(s))
}

/** Serial trùng trong câu gốc của INSTALLATION_DUPLICATE_SERIAL ("Serial JK1 from JINKO is already registered.") */
export function duplicateSerialFrom(serverMessage: string | null | undefined) {
  const match = /Serial (.+?) from .+ is already registered/.exec(serverMessage ?? '')
  return match ? match[1]! : null
}

/** Ô của form theo khoá lỗi của INSTALLATION_SERIAL_BATCH_VALIDATION_FAILED (`range.end`, `serialNumbers[3]`, `range`...) */
export function batchErrorField(key: string): RangeField | 'serials' | null {
  if (/^serialNumbers(\[\d+\])?$/.test(key)) return 'serials'
  const match = /^range(?:\.(prefix|start|end|suffix))?$/.exec(key)
  return match ? ((match[1] as RangeField | undefined) ?? 'range') : null
}
