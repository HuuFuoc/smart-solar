import { quotableItems as quotable } from './technicianVisitRules.ts'
import {
  CUSTOMER_TODO_STATUSES,
  FINAL_REQUEST_STATUSES,
  INSTALLATION_WARRANTY_STATUSES,
  ITEM_COVERAGES,
  ITEM_STATUSES,
  MANAGER_TODO_STATUSES,
  SALES_TASK_STATUSES,
  SALES_TASK_TYPES,
  SERVICE_OUTCOMES,
  SERVICE_PHOTO_CAPTIONS,
  SERVICE_QUOTATION_STATUSES,
  SERVICE_REQUEST_KINDS,
  SERVICE_REQUEST_STATUSES,
  VISIT_PURPOSES,
  VISIT_STATUSES,
} from '@/common/afterSales'
import type { Tone } from '@/components/common/ui/badge'
import { hasEquipmentAway } from '@/features/after-sales/pickupRules'
import type { TrackerStep } from '@/components/common/ui/progress-tracker'
import { assetTypeLabel, formatDateOnly, formatWarrantyMonths } from '@/features/installations/installationDisplay'
import { vnDate } from '@/features/scheduling/schedulingDisplay'
import type { InstalledAssetView, ServiceRequestView, ServiceVisitView } from '@/types/res/customerAfterSalesRes'
import { formatMoney } from '@/utils/format'

// Nhãn và điều kiện của yêu cầu bảo hành, sửa chữa, bảo trì. Điều kiện bám handler của backend; backend vẫn kiểm tra lại

export type ServiceViewer = 'customer' | 'manager' | 'sales'

export const requestKindLabel = (kind: string) => SERVICE_REQUEST_KINDS[kind] ?? kind
export const visitPurposeLabel = (purpose: string) => VISIT_PURPOSES[purpose] ?? purpose
export const coverageLabel = (coverage: string) => ITEM_COVERAGES[coverage] ?? coverage

/** Nhãn phương thức khắc phục, viết thường để ghép câu */
const REMEDY_WORDS: Record<string, string> = {
  REPAIR: 'sửa chữa',
  REPLACEMENT: 'thay thiết bị',
  PARTS: 'linh kiện',
  LABOR: 'nhân công',
  TRANSPORT: 'vận chuyển',
}
const remedyWords = (remedies: readonly string[] | null | undefined) =>
  (remedies ?? [])
    .map((r) => REMEDY_WORDS[r])
    .filter(Boolean)
    .join(', ')

/**
 * Một câu ngắn về ai trả chi phí của hạng mục, dựng từ mã bảo hành và phần khách trả. Không dùng câu giải thích tiếng Anh backend
 * ghi khi tự xét bảo hành
 */
export function coverageText(item: {
  coverage: string
  coveredRemedies?: readonly string[] | null
  payableRemedies?: readonly string[] | null
}) {
  if (item.coverage === 'PENDING') return 'Chi phí: đang xét bảo hành.'
  if (item.coverage === 'CHARGEABLE') return 'Chi phí: khách trả.'
  const label = ITEM_COVERAGES[item.coverage]
  if (!label) return 'Chi phí: chưa xác định.'
  const payable = remedyWords(item.payableRemedies)
  if (!payable) return `Chi phí: ${label} chi trả, khách không mất phí.`
  const covered = remedyWords(item.coveredRemedies)
  return `Chi phí: ${label} chi trả${covered ? ` ${covered}` : ' một phần'}; khách trả ${payable}.`
}

/** Câu nhân viên tự ghi (tiếng Việt có dấu) thì hiện; câu máy của backend (tiếng Anh, không dấu) thì bỏ */
export const staffNote = (text: string | null | undefined) =>
  text && /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(text) ? text.trim() : null
export const outcomeLabel = (outcome: string) => SERVICE_OUTCOMES[outcome] ?? outcome
export const salesTaskTypeLabel = (type: string) => SALES_TASK_TYPES[type] ?? type
export const salesTaskStatusLabel = (status: string) => SALES_TASK_STATUSES[status] ?? status
// Chú thích backend tự ghi cho ảnh của phiếu nhận thiết bị (EquipmentPickupHandlers), có mã phiếu và serial
const PHOTO_CAPTION_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^pickup (\S+): serial label (.+)$/, (m) => `Tem serial ${m[2]} lúc mang đi (phiếu ${m[1]})`],
  [/^pickup (\S+): device (.+)$/, (m) => `Thiết bị ${m[2]} lúc mang đi (phiếu ${m[1]})`],
  [/^return (\S+): serial label (.+)$/, (m) => `Tem serial ${m[2]} lúc lắp lại`],
  [/^return (\S+): device (.+)$/, (m) => `Thiết bị ${m[2]} lúc lắp lại`],
  [/^repair failed (\S+): (.+)$/, (m) => `Giấy xác nhận không sửa được thiết bị ${m[2]}`],
  [/^manufacturer replacement (\S+): (\S+) \S+ (.+)$/, (m) => `Giấy thay thiết bị ${m[2]} bằng ${m[3]}`],
  [/^identified device (.+): serial label$/, (m) => `Tem serial ${m[1]} khi tách khỏi lô`],
  [/^identified device (.+)$/, (m) => `Thiết bị ${m[1]} khi tách khỏi lô`],
]

export function photoCaption(caption: string | null) {
  if (!caption) return null
  if (SERVICE_PHOTO_CAPTIONS[caption]) return SERVICE_PHOTO_CAPTIONS[caption]
  for (const [pattern, text] of PHOTO_CAPTION_PATTERNS) {
    const m = caption.match(pattern)
    if (m) return text(m)
  }
  return caption
}
/** Việc của kinh doanh trên màn Bảo hành, sửa chữa: báo giá sửa chữa và báo giá bảo trì lẻ */
export const isQuotationTask = (task: { taskType: string }) =>
  task.taskType === 'REPAIR_QUOTATION' || task.taskType === 'MAINTENANCE_QUOTATION'

const neutral = (label: string): { label: string; tone: Tone } => ({ label, tone: 'neutral' })

export const itemStatusMeta = (status: string) => ITEM_STATUSES[status] ?? neutral(status)
export const visitStatusMeta = (status: string) => VISIT_STATUSES[status] ?? neutral(status)
export const quotationStatusMeta = (status: string) => SERVICE_QUOTATION_STATUSES[status] ?? neutral(status)
export const warrantyStatusMeta = (status: string) => INSTALLATION_WARRANTY_STATUSES[status] ?? neutral(status)

export const formatVnd = (amount: number) => formatMoney(amount, 'VND')

/** "Inverter Huawei SUN2000 (serial ABC)"; lô ghi theo số lượng: "Tấm pin Jinko Tiger Neo (100 thiết bị, không ghi serial)" */
export function assetName(
  asset: Pick<InstalledAssetView, 'assetType' | 'manufacturer' | 'model' | 'serialNumber' | 'quantity'>,
) {
  const detail = asset.serialNumber ? `serial ${asset.serialNumber}` : `${asset.quantity} thiết bị, không ghi serial`
  return `${assetTypeLabel(asset.assetType)} ${asset.manufacturer} ${asset.model} (${detail})`
}

/**
 * Bảo hành của hãng cho một thiết bị. Thời hạn lấy từ danh mục sản phẩm; ngày hết hạn chỉ có khi Smart Solar đã xác nhận
 * ngày kích hoạt với hãng, không tự tính từ ngày bàn giao
 */
export function equipmentWarrantyText(asset: InstalledAssetView, now = Date.now()) {
  if (asset.warrantyMonths == null) return 'Chưa có thông tin bảo hành của hãng'
  if (asset.warrantyMonths === 0) return 'Hãng không bảo hành'
  const months = formatWarrantyMonths(asset.warrantyMonths)
  if (!asset.warrantyEndsAt) return `Bảo hành của hãng ${months}, chưa xác nhận ngày bắt đầu`
  const until = formatDateOnly(vnDate(asset.warrantyEndsAt))
  const ended = new Date(asset.warrantyEndsAt).getTime() < now
  return `Bảo hành của hãng ${months}, ${ended ? 'đã hết hạn' : 'đến'} ${until}`
}

/**
 * Gộp thiết bị đang lắp cùng loại, cùng model và cùng hạn bảo hành của hãng (một công trình có thể có hàng chục tấm pin).
 * Bỏ thiết bị đã thay ra và thiết bị thay thế chưa nghiệm thu
 */
export function groupEquipmentWarranty(assets: InstalledAssetView[]) {
  // assetType / product: loại và "hãng model" tách riêng cho thẻ thiết bị; name là cả hai
  const groups = new Map<string, { name: string; assetType: string; product: string; count: number; text: string }>()
  for (const asset of assets) {
    if (asset.status !== 'ACTIVE') continue
    const product = `${asset.manufacturer} ${asset.model}`
    const name = `${assetTypeLabel(asset.assetType)} ${product}`
    const text = equipmentWarrantyText(asset)
    const key = `${name}|${text}`
    const group = groups.get(key)
    if (group) group.count += asset.quantity
    else groups.set(key, { name, assetType: asset.assetType, product, count: asset.quantity, text })
  }
  return [...groups.values()]
}

/** Trạng thái vòng đời của thiết bị (InstalledAssetStatuses); tách với hỏng (nonOperationalSince) và bảo hành */
export const ASSET_LIFECYCLE_STATUSES: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Đang lắp tại công trình', tone: 'ok' },
  PENDING_ACCEPTANCE: { label: 'Chờ nghiệm thu', tone: 'info' },
  REPLACED: { label: 'Đã thay ra', tone: 'neutral' },
}
export const assetLifecycleMeta = (status: string) =>
  ASSET_LIFECYCLE_STATUSES[status] ?? { label: 'Không xác định', tone: 'neutral' as Tone }

/**
 * Thiết bị cần nói riêng với khách (backend 9bff5a9): đang hỏng, có lần mua thiết bị thay thế, hoặc đã được thay bằng thiết bị mới.
 * Thiết bị ACTIVE vẫn có thể hỏng; bảo hành của thiết bị cũ không chuyển sang thiết bị mua mới
 */
export const assetsNeedingNotice = <
  T extends Pick<InstalledAssetView, 'nonOperationalSince' | 'replacementPurchase' | 'replacedByAssetId'>,
>(
  assets: T[],
) => assets.filter((a) => a.nonOperationalSince || a.replacementPurchase || a.replacedByAssetId)

/** "Còn hạn (đến 10/10/2036)". Backend chỉ ghi hạn bảo hành lắp đặt cho yêu cầu báo lỗi */
export function installationWarrantyText(r: ServiceRequestView) {
  if (!r.installationWarrantyEndsAt) return 'Hợp đồng không ghi thời hạn'
  const until = formatDateOnly(vnDate(r.installationWarrantyEndsAt))
  return `${r.withinInstallationWarranty ? 'Còn hạn' : 'Hết hạn'} (đến ${until})`
}

/** Hạng mục chưa có kết quả xét bảo hành (hệ thống tự xét; hợp đồng cũ thì quản lý quyết định) */
export const pendingItems = (request: ServiceRequestView) =>
  request.items.filter((i) => i.coverage === 'PENDING' && i.status === 'OPEN')

/** Hạng mục cần báo giá: khách trả tiền (hoặc gói thiên tai hỗ trợ một phần), chưa được duyệt */
export const quotableItems = (request: ServiceRequestView) => quotable(request.items)

export const isFinalRequest = (status: string) => FINAL_REQUEST_STATUSES.includes(status)

/** Việc người xem phải làm ở trạng thái này. Kinh doanh chỉ làm báo giá */
export function isTodo(status: string, viewer: ServiceViewer) {
  if (viewer === 'customer') return CUSTOMER_TODO_STATUSES.includes(status)
  if (viewer === 'manager') return MANAGER_TODO_STATUSES.includes(status)
  return status === 'AWAITING_QUOTATION'
}

/** Đỏ khi người xem phải làm, xanh lá khi hoàn thành, xám khi đã đóng, còn lại là đang chờ người khác */
export function requestStatusMeta(status: string, viewer: ServiceViewer): { label: string; tone: Tone } {
  const label = SERVICE_REQUEST_STATUSES[status] ?? status
  if (isTodo(status, viewer)) return { label, tone: 'danger' }
  if (status === 'COMPLETED') return { label, tone: 'ok' }
  if (isFinalRequest(status)) return { label, tone: 'neutral' }
  return { label, tone: 'info' }
}

/** Việc cần làm lên đầu, rồi yêu cầu đang mở, đã đóng xuống cuối; cùng nhóm thì mới gửi lên trước */
export function byRequestRank<T extends { status: string; createdAt: string }>(viewer: ServiceViewer) {
  const rank = (status: string) => (isTodo(status, viewer) ? 0 : isFinalRequest(status) ? 2 : 1)
  return (a: T, b: T) => rank(a.status) - rank(b.status) || b.createdAt.localeCompare(a.createdAt)
}

/** Buổi hẹn đang mở: đã hẹn hoặc đang làm. Backend chỉ cho một buổi mở mỗi lúc */
export function openVisit(request: ServiceRequestView): ServiceVisitView | null {
  return request.visits.find((v) => v.status === 'SCHEDULED' || v.status === 'IN_PROGRESS') ?? null
}

/** Buổi hẹn khách phải xác nhận (giờ hẹn khác giờ khách chọn) */
export function visitAwaitingCustomer(request: ServiceRequestView) {
  const visit = openVisit(request)
  return visit && visit.status === 'SCHEDULED' && visit.customerConfirmationRequired && !visit.customerConfirmedAt
    ? visit
    : null
}

/** Báo giá còn chờ khách: chờ duyệt hoặc đã đồng ý mà chưa thanh toán */
export function openQuotation(request: ServiceRequestView) {
  return request.quotations.find((q) => q.status === 'ISSUED' || q.status === 'ACCEPTED') ?? null
}

/**
 * Loại buổi hẹn quản lý cần xếp lúc này (ServiceManagerHandlers.PurposeFor), null khi không cần.
 * Buổi đã hẹn mà kỹ thuật viên chưa bắt đầu thì vẫn đổi được (phải ghi lý do)
 */
export function visitToSchedule(request: ServiceRequestView): string | null {
  const visit = openVisit(request)
  if (visit) return visit.status === 'SCHEDULED' ? visit.purpose : null
  if (request.status === 'REWORK_REQUIRED') return 'REWORK'
  if (request.kind === 'FAULT' && request.status === 'SUBMITTED') return 'INSPECTION'
  if (request.kind === 'FAULT' && request.status === 'READY_FOR_WORK') return 'REPAIR'
  if (request.kind === 'MAINTENANCE' && request.status === 'SUBMITTED') return 'MAINTENANCE'
  // Bảo trì lẻ: kiểm tra trước, kỹ thuật viên báo giá, trả tiền xong mới bảo trì
  if (request.kind === 'ONE_TIME_MAINTENANCE' && request.status === 'SUBMITTED') return 'INSPECTION'
  if (request.kind === 'ONE_TIME_MAINTENANCE' && request.status === 'READY_FOR_WORK') return 'MAINTENANCE'
  return null
}

/**
 * Khách huỷ được trên mạng khi chưa bắt đầu làm, chưa có yêu cầu huỷ đang chờ và không còn thiết bị mang đi sửa
 * (ServiceCustomerHandlers.CancelAsync)
 */
export function customerCanCancel(request: ServiceRequestView) {
  const started = ['IN_PROGRESS', 'PENDING_CUSTOMER_ACCEPTANCE', 'DISPUTED', 'REWORK_REQUIRED'].includes(request.status)
  return !isFinalRequest(request.status) && !request.cancellationRequestedAt && !started && !hasEquipmentAway(request)
}

/** Buổi hẹn mới nhất có báo cáo, để khách đọc trước khi nghiệm thu */
export function lastReport(request: ServiceRequestView) {
  return [...request.visits].reverse().find((v) => v.report) ?? null
}

// Ba bước của một yêu cầu (backend 9b9a1c5): Kiểm tra, Sửa chữa (bảo trì), Nghiệm thu. Backend trả `stageStep` giống nhau ở danh
// sách và chi tiết; giao diện không tự suy ra. Báo giá, thanh toán chỉ là bước con có điều kiện của "Sửa chữa" (`stageDetail`)
const STAGE_DETAILS: Record<string, string> = {
  ENTITLEMENT_EVALUATION: 'Đang đánh giá bảo hành',
  QUOTATION: 'Chờ báo giá',
  CUSTOMER_APPROVAL_AND_PAYMENT: 'Chờ khách duyệt và thanh toán',
  READY_TO_START: 'Sẵn sàng làm',
  REWORK: 'Làm lại',
  DISPUTE: 'Khách chưa đồng ý kết quả',
}

export const stageDetailLabel = (detail: string | null | undefined) => (detail ? (STAGE_DETAILS[detail] ?? null) : null)

export function requestTrackerSteps(
  r: Pick<ServiceRequestView, 'kind' | 'status' | 'stageStep' | 'stageDetail'>,
): TrackerStep[] {
  const labels =
    r.kind === 'FAULT'
      ? ['Kiểm tra', 'Sửa chữa', 'Nghiệm thu']
      : r.kind === 'ONE_TIME_MAINTENANCE'
        ? ['Kiểm tra', 'Bảo trì', 'Nghiệm thu']
        : ['Gửi yêu cầu', 'Bảo trì', 'Nghiệm thu']
  // Hoàn thành / không hoàn thành: bước nghiệm thu đã xong. Đã đóng (huỷ, trùng) thì stageStep 0, không bước nào đang làm
  const done = r.status === 'COMPLETED' || r.status === 'NOT_COMPLETED'
  const now = done ? labels.length + 1 : (r.stageStep ?? 0)
  const detail = stageDetailLabel(r.stageDetail)
  return labels.map((label, i) => {
    const step = i + 1
    const state = now > step ? 'done' : now === step ? 'current' : 'todo'
    return state === 'current' && detail ? { label, state, detail } : { label, state }
  })
}

/** Thành phần báo giá kỹ thuật viên tự nhập (backend 5c63168); thiếu `source` là bản cũ, luôn là sản phẩm danh mục */
export const isCustomComponent = (c: { source?: string | null }) => c.source === 'CUSTOM'

/** Loại của thành phần báo giá: PARTS vật tư, LABOR nhân công / dịch vụ, TRANSPORT vận chuyển */
export const componentKindLabel = (kind: string) =>
  kind === 'LABOR' ? 'Nhân công, dịch vụ' : kind === 'PARTS' ? 'Vật tư' : kind === 'TRANSPORT' ? 'Vận chuyển' : kind

/** Khoá vẽ của thành phần báo giá: dòng tự nhập không có mã sản phẩm nên kèm vị trí */
export const componentKey = (c: { productId: string | null; source?: string | null }, index: number) =>
  `${c.source ?? 'CATALOG'}-${c.productId ?? 'custom'}-${index}`

/** Đơn vị in cạnh số lượng: dòng tự nhập luôn UNIT, không in */
export const componentUnit = (c: { unit: string; source?: string | null }) =>
  isCustomComponent(c) || c.unit === 'UNIT' ? '' : ` ${c.unit}`
