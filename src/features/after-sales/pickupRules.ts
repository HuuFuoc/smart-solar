import type { InstalledAssetView, ServiceItemView, ServiceRequestView } from '@/types/res/customerAfterSalesRes'
import type { EquipmentRecordView, PickupItemView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type { StaffCoveredPanelView, StaffSubscriptionView } from '@/types/res/managerAfterSalesRes'
import type { CreatePickupRequest, ReturnVerificationRequest } from '@/types/req/technicianAfterSalesReq'
import type { OffSiteOutcomeRequest, ReplacementApprovalRequest } from '@/types/req/managerAfterSalesReq'

// Thiết bị mang đi sửa / bảo hành (backend 0ff75df, EquipmentPickupHandlers): kỹ thuật viên lập phiếu nhận trong buổi sửa,
// khách xác nhận, quản lý ghi kết quả hoặc đăng ký thiết bị thay thế, kỹ thuật viên lắp lại trong buổi sửa sau. Giới hạn chữ
// lấy theo backend để chặn trước khi gửi

export const PICKUP_MAX_ITEMS = 50
export const DESTINATION_NAME_MAX = 200
export const CONDITION_MAX = 500
export const FAULT_MAX = 1000
export const PICKUP_NOTES_MAX = 1000
export const CANCEL_REASON_MAX = 500
export const SERIAL_MAX = 100
export const RETURN_NOTE_MAX = 500
export const ACK_NOTE_MAX = 500
export const TRACKING_REF_MAX = 100
export const OUTCOME_NOTE_MAX = 1000
export const DISPOSITION_MAX = 500
export const REPLACEMENT_NAME_MAX = 100
export const REPLACEMENT_SPEC_MAX = 500
export const REPLACEMENT_REASON_MAX = 500

export const DESTINATIONS: Record<string, string> = {
  MANUFACTURER: 'Hãng sản xuất',
  SERVICE_CENTER: 'Trung tâm bảo hành',
  COMPANY_WORKSHOP: 'Xưởng Smart Solar',
}

export const destinationLabel = (type: string) => DESTINATIONS[type] ?? type

/**
 * Hạn bảo hành của hãng khi chọn được "bảo hành của hãng" cho hạng mục: thiết bị gắn với hạng mục có hạn theo danh mục sản phẩm
 * (tính từ ngày khách nghiệm thu) và còn hạn lúc khách báo lỗi. Không rõ hạn thì không cho chọn, như backend
 */
export function manufacturerWarrantyEnd(
  item: Pick<ServiceItemView, 'assetId'>,
  equipment: Pick<EquipmentRecordView, 'assetId' | 'warrantySource' | 'warrantyEndsAt'>[],
  reportedAt: string,
): string | null {
  const asset = item.assetId ? equipment.find((a) => a.assetId === item.assetId) : undefined
  if (!asset || asset.warrantySource !== 'CATALOG_PRODUCT' || !asset.warrantyEndsAt) return null
  return new Date(reportedAt).getTime() < new Date(asset.warrantyEndsAt).getTime() ? asset.warrantyEndsAt : null
}

const EXTENSION_STATUSES = ['PAID', 'ACTIVE', 'EXPIRED']

/**
 * Kỳ gia hạn bảo hành phủ tấm pin của hạng mục lúc khách báo lỗi, theo cách backend xét (ServiceManagerHandlers): kỳ bảo vệ đúng tấm
 * đó, đã trả tiền trước lúc báo, trạng thái PAID / ACTIVE / EXPIRED và ngày báo nằm trong [bắt đầu, kết thúc). Không có thì null
 */
export function warrantyExtensionTerm<
  T extends Pick<StaffSubscriptionView, 'status' | 'paidAt' | 'startsAt' | 'endsAt'> & {
    coveredPanels: Pick<StaffCoveredPanelView, 'assetId' | 'unitCount'>[]
  },
>(item: Pick<ServiceItemView, 'assetId'>, terms: T[], reportedAt: string): T | null {
  if (!item.assetId) return null
  const at = new Date(reportedAt).getTime()
  const time = (value: string | null) => (value ? new Date(value).getTime() : Number.NaN)
  return (
    terms.find(
      (t) =>
        EXTENSION_STATUSES.includes(t.status) &&
        t.coveredPanels.some((p) => p.assetId === item.assetId && p.unitCount === 1) &&
        time(t.paidAt) <= at &&
        time(t.startsAt) <= at &&
        at < time(t.endsAt),
    ) ?? null
  )
}

export const WARRANTY_EXTENSION_REJECTED =
  'Tấm pin này không có kỳ gia hạn bảo hành đã thanh toán vào lúc khách báo lỗi. Chọn cách tính chi phí khác.'

/** Backend từ chối "gia hạn bảo hành" bằng mã trạng thái chung; nhận ra qua câu gốc để báo đúng lý do */
export function isWarrantyExtensionRejected(error: unknown) {
  const e = error as { code?: unknown; serverMessage?: unknown } | null
  return (
    e?.code === 'AFTER_SALES_INVALID_STATE' &&
    typeof e.serverMessage === 'string' &&
    /warranty extension/i.test(e.serverMessage)
  )
}

// Backend 1cc8805 (ServiceManagerHandlers.DisasterCoverageProblemAsync): hỗ trợ thiên tai đã duyệt chỉ áp cho thiết bị mà chính kỳ
// gói của yêu cầu bảo vệ, xét lại theo loại thiên tai, thời gian chờ và thời điểm xảy ra. Lỗi trả bằng mã trạng thái chung kèm câu gốc
const DISASTER_COVERAGE_REASONS: [RegExp, string][] = [
  [
    /no disaster-protection term of this customer/i,
    'Yêu cầu hỗ trợ đã duyệt không gắn với gói bảo vệ thiên tai nào của công trình này.',
  ],
  [
    /not a paid term that has started/i,
    'Gói bảo vệ thiên tai của yêu cầu hỗ trợ chưa được thanh toán hoặc chưa bắt đầu.',
  ],
  [/protection term has not started/i, 'Gói bảo vệ thiên tai của yêu cầu hỗ trợ chưa bắt đầu bảo vệ.'],
  [/is not covered by the package/i, 'Loại thiên tai của sự cố không nằm trong quyền lợi của gói.'],
  [/before coverage started/i, 'Sự cố xảy ra trước khi gói bắt đầu bảo vệ (trong thời gian chờ hoặc trước kỳ gói).'],
  [/after the protection term ended/i, 'Sự cố xảy ra hoặc được báo sau khi kỳ gói đã kết thúc.'],
  [/equipment does not belong to this installation/i, 'Thiết bị của hạng mục không thuộc công trình này.'],
  [
    /link the item to the damaged panel/i,
    'Gói bảo vệ theo tấm pin chỉ áp cho tấm pin được bảo vệ: hạng mục cần gắn với tấm pin bị hư hại.',
  ],
  [
    /not covered by the disaster-protection term/i,
    'Thiết bị của hạng mục không nằm trong gói bảo vệ thiên tai của yêu cầu hỗ trợ này.',
  ],
]

/**
 * Câu báo khi backend từ chối áp gói bảo vệ thiên tai cho một hạng mục (409 AFTER_SALES_INVALID_STATE, nhận ra qua câu gốc); null khi
 * không phải lỗi này. Không tự đổi cách tính chi phí: quản lý chọn lại
 */
export function disasterCoverageRejection(error: unknown): string | null {
  const e = error as { code?: unknown; serverMessage?: unknown } | null
  if (e?.code !== 'AFTER_SALES_INVALID_STATE' || typeof e.serverMessage !== 'string') return null
  const message = e.serverMessage
  const reason = DISASTER_COVERAGE_REASONS.find(([pattern]) => pattern.test(message))?.[1]
  return reason ? `${reason} Chọn cách tính chi phí khác cho hạng mục này.` : null
}

/** Hạng mục bảo hành (không tính tiền khách): chỉ những hạng mục này được đăng ký thiết bị thay miễn phí */
export const isWarrantyCoverage = (coverage: string) =>
  coverage === 'INSTALLATION_WARRANTY' ||
  coverage === 'REPAIR_WARRANTY' ||
  coverage === 'MANUFACTURER_WARRANTY' ||
  coverage === 'WARRANTY_EXTENSION'

type Tone = 'neutral' | 'info' | 'ok' | 'warn'

export function receiptStatusMeta(status: string): { label: string; tone: Tone } {
  if (status === 'PENDING_ACKNOWLEDGEMENT') return { label: 'Chờ khách xác nhận', tone: 'warn' }
  if (status === 'CONFIRMED') return { label: 'Khách đã xác nhận', tone: 'info' }
  if (status === 'CANCELLED') return { label: 'Đã rút phiếu', tone: 'neutral' }
  return { label: status, tone: 'neutral' }
}

/** Tình trạng một thiết bị của phiếu, cùng câu cho mọi vai trò */
export function pickupItemState(
  item: PickupItemView,
  receipt: Pick<PickupReceiptView, 'status'>,
): { label: string; tone: Tone } {
  if (item.status === 'CANCELLED' || receipt.status === 'CANCELLED') return { label: 'Không mang đi', tone: 'neutral' }
  if (item.status === 'RETURNED')
    return item.repairOutcome === 'NOT_REPAIRED'
      ? { label: 'Đã trả lại, chưa sửa được', tone: 'neutral' }
      : { label: 'Đã lắp lại', tone: 'ok' }
  if (item.status === 'REPLACED') return { label: 'Đã lắp thiết bị thay thế', tone: 'ok' }
  if (receipt.status === 'PENDING_ACKNOWLEDGEMENT') return { label: 'Chờ khách xác nhận giao', tone: 'warn' }
  if (item.repairOutcome === 'REPAIRED') return { label: 'Đã sửa xong, chờ lắp lại', tone: 'info' }
  if (item.repairOutcome === 'REPLACED_BY_MANUFACTURER') return { label: 'Có thiết bị thay thế, chờ lắp', tone: 'info' }
  if (item.repairOutcome === 'NOT_REPAIRED') {
    // Backend tự xét đổi mới miễn phí (c8fd08f); thiếu dữ liệu thì đang xác minh, không còn chờ quản lý duyệt
    if (item.replacementBlocker === 'ENTITLEMENT_INFORMATION_REQUIRED')
      return { label: 'Không sửa được, đang xác minh điều kiện đổi mới', tone: 'warn' }
    if (item.replacementBlocker === 'AWAITING_REPLACEMENT_DEVICE' || item.replacementFunding === 'WARRANTY')
      return { label: 'Được đổi mới miễn phí, chờ thiết bị thay thế', tone: 'info' }
    return { label: 'Không sửa được, đang xử lý', tone: 'warn' }
  }
  return { label: item.label ?? 'Đang ở nơi sửa', tone: 'info' }
}

/** Serial kỹ thuật viên phải thấy trên thiết bị mang về: serial cũ, hoặc serial thiết bị thay thế quản lý đã đăng ký */
export const expectedReturnSerial = (
  item: Pick<PickupItemView, 'repairOutcome' | 'replacement' | 'originalSerialNumber'>,
) =>
  item.repairOutcome === 'REPLACED_BY_MANUFACTURER' && item.replacement
    ? item.replacement.serialNumber
    : item.originalSerialNumber

const awayItems = (receipts: PickupReceiptView[]) =>
  receipts.filter((r) => r.status !== 'CANCELLED').flatMap((r) => r.items.filter((i) => i.status === 'UNDER_REPAIR'))

/** Hạng mục có thiết bị đang ở nơi sửa (kể cả phiếu chờ khách xác nhận): chưa báo kết quả được */
export const offSiteItemIds = (receipts: PickupReceiptView[]) =>
  new Set(awayItems(receipts).map((i) => i.serviceItemId))

/**
 * Hạng mục có thiết bị mang đi sửa được, đã về và đã lắp lại (backend dc7dc5a): hạng mục thay thiết bị của thiết bị đó báo xong mà không
 * cần thiết bị thay thế
 */
export const repairedOffSiteItemIds = (receipts: PickupReceiptView[]) =>
  new Set(
    receipts
      .flatMap((r) => r.items)
      .filter((i) => i.status === 'RETURNED' && i.repairOutcome === 'REPAIRED' && Boolean(i.reinstalledAt))
      .map((i) => i.serviceItemId),
  )

/** Thiết bị đang ở nơi sửa hoặc nằm trong phiếu chờ xác nhận: không mang đi lần nữa */
export const offSiteAssetIds = (receipts: PickupReceiptView[]) => new Set(awayItems(receipts).map((i) => i.assetId))

/** Yêu cầu còn thiết bị chưa lắp lại: không huỷ, không nghiệm thu được */
export const hasEquipmentAway = (request: Pick<ServiceRequestView, 'equipmentPickups'>) =>
  awayItems(request.equipmentPickups ?? []).length > 0

/** Phiếu của buổi này còn chờ khách xác nhận: chưa gửi báo cáo được */
export const pickupAwaitingCustomer = (receipts: PickupReceiptView[], visitId: string) =>
  receipts.some((r) => r.visitId === visitId && r.status === 'PENDING_ACKNOWLEDGEMENT')

type VisitLike = { purpose: string; status: string; assignmentStatus: string | null }

const startedRepair = (v: VisitLike) =>
  (v.purpose === 'REPAIR' || v.purpose === 'REWORK') && v.status === 'IN_PROGRESS' && v.assignmentStatus === 'ACCEPTED'

/** Đang ở công trình (buổi đã bắt đầu, mọi loại buổi): tách thiết bị khỏi lô, so serial */
export const onSite = (v: VisitLike) => v.status === 'IN_PROGRESS' && v.assignmentStatus === 'ACCEPTED'

/** Dòng ghi theo số lượng, chưa có serial từng chiếc */
export const isLot = (asset: Pick<InstalledAssetView, 'serialNumber'>) => asset.serialNumber === null

export const identifiableLots = (assets: InstalledAssetView[]) =>
  assets.filter((a) => isLot(a) && a.status === 'ACTIVE')

export type PickupCandidate = { item: ServiceItemView; devices: InstalledAssetView[] }

/**
 * Hạng mục đã được phép làm và thiết bị có serial mang đi được cho từng hạng mục. Hạng mục gắn một lô thì là các thiết bị cùng
 * loại, hãng, model đã tách khỏi lô (backend so thêm sản phẩm); không gắn thiết bị thì mọi thiết bị có serial
 */
export function pickupCandidates(
  v: VisitLike & { items: ServiceItemView[]; assets: InstalledAssetView[] },
  receipts: PickupReceiptView[],
): PickupCandidate[] {
  if (!startedRepair(v)) return []
  const busyItems = offSiteItemIds(receipts)
  const busyAssets = offSiteAssetIds(receipts)
  const serialised = v.assets.filter((a) => !isLot(a) && a.status === 'ACTIVE' && !busyAssets.has(a.assetId))
  return v.items
    .filter((item) => item.status === 'AUTHORIZED' && !busyItems.has(item.itemId))
    .map((item) => {
      const linked = item.assetId ? v.assets.find((a) => a.assetId === item.assetId) : undefined
      if (!item.assetId) return { item, devices: serialised }
      if (!linked) return { item, devices: [] }
      if (!isLot(linked)) return { item, devices: serialised.filter((a) => a.assetId === linked.assetId) }
      const sameKind = (a: InstalledAssetView) =>
        a.assetType === linked.assetType && a.manufacturer === linked.manufacturer && a.model === linked.model
      return { item, devices: serialised.filter(sameKind) }
    })
}

/**
 * Thiết bị sửa không được còn ở nơi sửa. Quản lý cho trả lại nguyên trạng thì kỹ thuật viên ghi trả được. Máy chủ 45e0452 trả
 * unrepairedReturnAuthorizedAt / returnReadyAt; máy chủ cũ không có thì để backend trả lời
 */
export const canTryUnrepairedReturn = (
  v: VisitLike,
  receipt: Pick<PickupReceiptView, 'status'>,
  item: Pick<
    PickupItemView,
    'status' | 'repairOutcome' | 'replacement' | 'unrepairedReturnAuthorizedAt' | 'returnReadyAt'
  >,
) =>
  startedRepair(v) &&
  receipt.status === 'CONFIRMED' &&
  item.status === 'UNDER_REPAIR' &&
  item.repairOutcome === 'NOT_REPAIRED' &&
  !item.replacement &&
  (!('returnReadyAt' in item) || Boolean(item.unrepairedReturnAuthorizedAt && item.returnReadyAt))

/**
 * Buổi trả thiết bị của mình đã gửi báo cáo mà thiết bị không sửa được đã được giao lại (backend dc7dc5a): vẫn mở mua được từ buổi này,
 * kể cả khi yêu cầu đã đóng NOT_COMPLETED sau khi khách xác nhận nhận lại. Web không có mã buổi trả của thiết bị nên chỉ xét thiết bị đã
 * giao lại; backend kiểm đúng buổi (trả lỗi nếu thiết bị được giao lại ở buổi khác)
 */
const reportedReturnVisit = (v: VisitLike, item: Pick<PickupItemView, 'status'> & { handedBackAt?: string | null }) =>
  (v.purpose === 'REPAIR' || v.purpose === 'REWORK') &&
  v.status === 'REPORTED' &&
  (v.assignmentStatus === 'ACCEPTED' || v.assignmentStatus === 'COMPLETED') &&
  item.status === 'RETURNED' &&
  Boolean(item.handedBackAt)

/**
 * Mua thiết bị thay thế từ buổi trả thiết bị (backend eaea35b, 75ce204, dc7dc5a): thiết bị sửa không được, quản lý đã cho trả nguyên
 * trạng, chưa có thiết bị thay thế đã duyệt, phiếu còn hiệu lực, trong buổi đang làm của mình hoặc buổi trả đã báo cáo. Đã có lần mua
 * đang mở thì không mở thêm (làm tiếp lần đó). Backend vẫn kiểm lại lúc bấm (một lần mua mở cho mỗi thiết bị)
 */
export const canOfferPickupPurchase = (
  v: VisitLike,
  receipt: Pick<PickupReceiptView, 'status'>,
  item: Pick<
    PickupItemView,
    'status' | 'repairOutcome' | 'replacement' | 'unrepairedReturnAuthorizedAt' | 'replacementPurchase' | 'handedBackAt'
  >,
) =>
  (onSite(v) || reportedReturnVisit(v, item)) &&
  receipt.status === 'CONFIRMED' &&
  (item.status === 'UNDER_REPAIR' || item.status === 'RETURNED') &&
  item.repairOutcome === 'NOT_REPAIRED' &&
  Boolean(item.unrepairedReturnAuthorizedAt) &&
  !item.replacement &&
  !openPurchaseOf(item)

/** Lần mua đang mở của thiết bị; bản cũ không có `isOpen` thì coi là mở khi chưa có hợp đồng đóng / huỷ */
export function openPurchaseOf(item: Pick<PickupItemView, 'replacementPurchase'>) {
  const p = item.replacementPurchase
  if (!p) return null
  if (typeof p.isOpen === 'boolean') return p.isOpen ? p : null
  return p.contractStatus === 'CANCELLED' || p.surveyRequestStatus?.toUpperCase() === 'CANCELLED' ? null : p
}

/** Thiết bị đã về (hoặc có thiết bị thay thế) chờ lắp lại trong buổi sửa đang làm */
export function returnableItems(v: VisitLike, receipts: PickupReceiptView[]) {
  if (!startedRepair(v)) return []
  return receipts
    .filter((r) => r.status === 'CONFIRMED')
    .flatMap((r) =>
      r.items
        .filter(
          (i) =>
            i.status === 'UNDER_REPAIR' &&
            (i.repairOutcome === 'REPAIRED' || i.repairOutcome === 'REPLACED_BY_MANUFACTURER') &&
            // Thiết bị thay mà hãng chưa giao về thì chưa lắp được (AFTER_SALES_RETURN_NOT_READY)
            (!('returnReadyAt' in i) || Boolean(i.returnReadyAt)),
        )
        .map((item) => ({ receipt: r, item })),
    )
}

// Kỹ thuật viên lập phiếu nhận

export type PickupDeviceDraft = {
  itemId: string
  assetId: string
  physicalCondition: string
  reportedFault: string
  devicePhoto: File | null
  labelPhoto: File | null
}

export type PickupDraft = {
  destinationType: string
  destinationName: string
  /** Ngày dự kiến trả (YYYY-MM-DD), để trống được */
  expectedReturnDate: string
  notes: string
  acknowledged: boolean
  devices: PickupDeviceDraft[]
}

export type PickupErrors = Partial<
  Record<'destinationType' | 'destinationName' | 'devices' | 'acknowledged', string>
> & {
  device?: Record<number, string>
}

export function pickupErrors(d: PickupDraft): PickupErrors {
  const errors: PickupErrors = {}
  if (!DESTINATIONS[d.destinationType]) errors.destinationType = 'Chọn nơi gửi sửa.'
  const name = d.destinationName.trim()
  if (!name) errors.destinationName = 'Ghi tên hãng, trung tâm hoặc xưởng.'
  else if (name.length > DESTINATION_NAME_MAX) errors.destinationName = `Tối đa ${DESTINATION_NAME_MAX} ký tự.`
  if (d.devices.length === 0) errors.devices = 'Chọn ít nhất một thiết bị mang đi.'
  else if (d.devices.length > PICKUP_MAX_ITEMS) errors.devices = `Một phiếu tối đa ${PICKUP_MAX_ITEMS} thiết bị.`
  else if (new Set(d.devices.map((x) => x.assetId)).size !== d.devices.length)
    errors.devices = 'Một thiết bị được chọn hai lần.'
  const device: Record<number, string> = {}
  d.devices.forEach((x, i) => {
    if (!x.assetId) device[i] = 'Chọn thiết bị.'
    else if (!x.physicalCondition.trim() || x.physicalCondition.trim().length > CONDITION_MAX)
      device[i] = `Ghi tình trạng bên ngoài (tối đa ${CONDITION_MAX} ký tự).`
    else if (!x.reportedFault.trim() || x.reportedFault.trim().length > FAULT_MAX)
      device[i] = `Ghi lỗi (tối đa ${FAULT_MAX} ký tự).`
    else if (!x.devicePhoto || !x.labelPhoto) device[i] = 'Cần ảnh thiết bị và ảnh tem serial.'
  })
  if (Object.keys(device).length > 0) errors.device = device
  if (!d.acknowledged) errors.acknowledged = 'Xác nhận bạn nhận các thiết bị trong phiếu.'
  return errors
}

/** Thân lệnh lập phiếu; `photoIds[i]` là [ảnh thiết bị, ảnh tem] đã tải lên của thiết bị thứ i */
export function pickupBody(
  d: PickupDraft,
  photoIds: [string, string][],
  toTimestamp: (date: string) => string,
): CreatePickupRequest {
  return {
    destinationType: d.destinationType,
    destinationName: d.destinationName.trim(),
    expectedReturnAt: d.expectedReturnDate ? toTimestamp(d.expectedReturnDate) : null,
    notes: d.notes.trim() || null,
    technicianAcknowledged: d.acknowledged,
    items: d.devices.map((x, i) => {
      const ids = photoIds[i]
      if (!ids) throw new Error(`Missing photos of device ${i}`)
      return {
        assetId: x.assetId,
        serviceItemId: x.itemId,
        physicalCondition: x.physicalCondition.trim(),
        reportedFault: x.reportedFault.trim(),
        equipmentPhotoFileId: ids[0],
        serialLabelPhotoFileId: ids[1],
      }
    }),
  }
}

// Kỹ thuật viên lắp lại, tách thiết bị khỏi lô

export type SerialPhotosDraft = { serial: string; devicePhoto: File | null; labelPhoto: File | null; note: string }

export function serialPhotosError(d: SerialPhotosDraft, noteMax = RETURN_NOTE_MAX): string | null {
  const serial = d.serial.trim()
  if (!serial) return 'Gõ serial đọc trên tem của thiết bị.'
  if (serial.length > SERIAL_MAX) return `Serial tối đa ${SERIAL_MAX} ký tự.`
  if (!d.devicePhoto || !d.labelPhoto) return 'Cần ảnh thiết bị và ảnh tem serial.'
  if (d.note.trim().length > noteMax) return `Ghi chú tối đa ${noteMax} ký tự.`
  return null
}

export const returnBody = (d: SerialPhotosDraft, photoIds: [string, string]): ReturnVerificationRequest => ({
  returnedSerialNumber: d.serial.trim(),
  returnPhotoFileId: photoIds[0],
  serialLabelPhotoFileId: photoIds[1],
  note: d.note.trim() || null,
})

// Quản lý theo dõi, ghi kết quả, đăng ký thiết bị thay thế

export const canTrack = (r: PickupReceiptView) =>
  r.status === 'CONFIRMED' && r.items.some((i) => i.status === 'UNDER_REPAIR')

export const canRecordOutcome = (r: PickupReceiptView, i: PickupItemView) =>
  r.status === 'CONFIRMED' && i.status === 'UNDER_REPAIR' && !i.replacement && i.repairOutcome === null

export const canApproveReplacement = (r: PickupReceiptView, i: PickupItemView) =>
  r.status === 'CONFIRMED' &&
  i.status === 'UNDER_REPAIR' &&
  !i.replacement &&
  isWarrantyCoverage(i.coverage) &&
  (i.repairOutcome === null || i.repairOutcome === 'NOT_REPAIRED')

/** Ngày giờ trong khoảng từ lúc nhận tới bây giờ (giờ về công ty), null là hợp lệ khi để trống */
export function receivedBackError(at: string | null, pickedUpAt: string, now = Date.now()): string | null {
  if (!at) return null
  const t = new Date(at).getTime()
  if (Number.isNaN(t)) return 'Ngày không hợp lệ.'
  if (t > now) return 'Ngày nhận về chưa tới.'
  if (t < new Date(pickedUpAt).getTime()) return 'Ngày nhận về trước ngày mang đi.'
  return null
}

export function trackingError(reference: string, expectedReturnAt: string | null, pickedUpAt: string): string | null {
  if (reference.trim().length > TRACKING_REF_MAX) return `Số theo dõi tối đa ${TRACKING_REF_MAX} ký tự.`
  if (expectedReturnAt && new Date(expectedReturnAt).getTime() <= new Date(pickedUpAt).getTime())
    return 'Ngày dự kiến trả phải sau ngày mang đi.'
  return null
}

export type FailedDraft = { note: string; disposition: string; evidence: File | null }

export function failedError(d: FailedDraft): string | null {
  if (!d.evidence) return 'Đính kèm giấy của hãng hoặc xưởng xác nhận không sửa được.'
  if (!d.disposition.trim()) return 'Ghi thiết bị cũ đang ở đâu (vd. hãng giữ theo phiếu RMA).'
  if (d.disposition.trim().length > DISPOSITION_MAX) return `Nơi giữ thiết bị cũ tối đa ${DISPOSITION_MAX} ký tự.`
  if (d.note.trim().length > OUTCOME_NOTE_MAX) return `Ghi chú tối đa ${OUTCOME_NOTE_MAX} ký tự.`
  return null
}

export const failedBody = (d: FailedDraft, evidenceFileId: string): OffSiteOutcomeRequest => ({
  repairOutcome: 'NOT_REPAIRED',
  note: d.note.trim() || null,
  evidenceFileId,
  originalDisposition: d.disposition.trim(),
})

export type ReplacementDraft = {
  /**
   * Đổi mới miễn phí (backend 9b9a1c5): thiết bị thay là đúng sản phẩm danh mục của thiết bị gốc, backend tự lấy sản phẩm, hãng,
   * model; không gửi sản phẩm hay hãng / model gõ tay
   */
  free?: boolean
  /** Sản phẩm danh mục đã bán cho khách, chỉ khi khách trả tiền thay thiết bị (cách cũ): cùng loại thiết bị với thiết bị gốc */
  productId?: string
  manufacturer: string
  model: string
  serialNumber: string
  specifications: string
  reason: string
  evidence: File | null
  /** Thiết bị thay đã về công ty; bỏ chọn khi hãng còn giữ, về rồi thì bấm "Đã về, sẵn sàng trả" */
  readyForReturn?: boolean
}

export type ReplacementErrors = Partial<Record<keyof ReplacementDraft, string>>

export function replacementErrors(
  d: ReplacementDraft,
  original: Pick<PickupItemView, 'manufacturer' | 'originalSerialNumber'>,
) {
  const errors: ReplacementErrors = {}
  const required = (key: 'manufacturer' | 'model' | 'serialNumber', max: number) => {
    const value = d[key].trim()
    if (!value) errors[key] = 'Bắt buộc.'
    else if (value.length > max) errors[key] = `Tối đa ${max} ký tự.`
  }
  // Đổi miễn phí: hãng, model là của sản phẩm gốc (không gõ). Thay đã trả tiền: chọn sản phẩm thì hãng, model theo danh mục
  if (!d.free && !d.productId) {
    required('manufacturer', REPLACEMENT_NAME_MAX)
    required('model', REPLACEMENT_NAME_MAX)
  }
  required('serialNumber', SERIAL_MAX)
  const brand = d.free ? original.manufacturer : d.manufacturer
  if (
    !errors.serialNumber &&
    !errors.manufacturer &&
    brand.trim().toUpperCase() === original.manufacturer.trim().toUpperCase() &&
    d.serialNumber.trim().toUpperCase() === original.originalSerialNumber.trim().toUpperCase()
  )
    errors.serialNumber = 'Trùng serial thiết bị cũ. Thiết bị cũ sửa được thì ghi Đã sửa xong.'
  if (!d.specifications.trim()) errors.specifications = 'Ghi thông số chính của thiết bị thay thế.'
  else if (d.specifications.trim().length > REPLACEMENT_SPEC_MAX)
    errors.specifications = `Tối đa ${REPLACEMENT_SPEC_MAX} ký tự.`
  // Lý do không bắt buộc từ 9b9a1c5
  if (d.reason.trim().length > REPLACEMENT_REASON_MAX) errors.reason = `Tối đa ${REPLACEMENT_REASON_MAX} ký tự.`
  if (!d.evidence) errors.evidence = 'Đính kèm giấy thay thế của hãng.'
  return errors
}

/** POST .../pickup-items/{id}/replacement: đăng ký thiết bị thay thế (chỉ ghi thiết bị, không phải duyệt) */
export const replacementBody = (d: ReplacementDraft, evidenceFileId: string): ReplacementApprovalRequest => ({
  manufacturer: d.free ? null : d.manufacturer.trim() || null,
  model: d.free ? null : d.model.trim() || null,
  serialNumber: d.serialNumber.trim(),
  specifications: d.specifications.trim(),
  reason: d.reason.trim() || null,
  evidenceFileId,
  ...(!d.free && d.productId ? { productId: d.productId } : {}),
  readyForReturn: d.readyForReturn ?? true,
})

/** Thiết bị đã có quyết định (sửa xong, có thiết bị thay, cho trả nguyên trạng) nhưng chưa ghi là đã về công ty */
export const canMarkReadyForReturn = (r: PickupReceiptView, i: PickupItemView) =>
  r.status === 'CONFIRMED' &&
  i.status === 'UNDER_REPAIR' &&
  !i.returnReadyAt &&
  (i.repairOutcome === 'REPAIRED' ||
    i.repairOutcome === 'REPLACED_BY_MANUFACTURER' ||
    (i.repairOutcome === 'NOT_REPAIRED' && Boolean(i.unrepairedReturnAuthorizedAt)))

/** Ghi không sửa được cả khi đã ghi sửa xong (backend bỏ sẵn sàng / lịch hẹn trả của lần trước) */
export const canRecordNotRepaired = (r: PickupReceiptView, i: PickupItemView) =>
  canRecordOutcome(r, i) ||
  (r.status === 'CONFIRMED' && i.status === 'UNDER_REPAIR' && !i.replacement && i.repairOutcome === 'REPAIRED')

const RETURN_KINDS: Record<string, string> = {
  REPAIRED_ORIGINAL: 'trả thiết bị đã sửa',
  REPLACEMENT: 'lắp thiết bị thay thế',
  UNREPAIRED_ORIGINAL: 'trả lại thiết bị chưa sửa được',
}

const BLOCKERS: Record<string, string> = {
  AWAITING_REPLACEMENT_DEVICE: 'Được đổi mới miễn phí, chờ đăng ký thiết bị thay thế.',
  // 9b9a1c5: thiếu thông tin để xét đổi mới; kỹ thuật viên ghi bổ sung, hệ thống tự xét
  ENTITLEMENT_INFORMATION_REQUIRED:
    'Đang xác minh điều kiện đổi mới: còn thiếu dữ liệu (ảnh của lỗi hoặc ngày bắt đầu bảo hành).',
  // Chỉ còn ở đề xuất thay có tính tiền cũ (đã bỏ từ backend eaea35b)
  FINANCIAL_ELIGIBILITY_UNRESOLVED: 'Thay có tính tiền: chờ khách đồng ý và trả tiền.',
  RESOLUTION_REQUIRED:
    'Sửa không được, không thuộc diện đổi mới miễn phí: cho trả lại nguyên trạng; khách mua thiết bị mới qua hợp đồng mua.',
}

/**
 * Tình trạng trả thiết bị về công trình, đọc từ các mốc backend trả: chờ quyết định, đã về công ty, khách đã hẹn, đã trả, khách đã
 * xác nhận. Thiết bị không sửa được thì là "đã giao lại", không bao giờ là "đã lắp lại"
 */
export function returnStateText(i: PickupItemView): string | null {
  if (i.status === 'CANCELLED') return null
  const kind = i.returnKind ? RETURN_KINDS[i.returnKind] : null
  if (i.returnKind === 'UNREPAIRED_ORIGINAL' && i.handedBackAt)
    return i.returnAcknowledgedAt
      ? 'Đã giao lại thiết bị chưa sửa được, khách đã xác nhận.'
      : 'Đã giao lại thiết bị chưa sửa được, chờ khách xác nhận đã nhận.'
  if (i.reinstalledAt) return null
  if (i.returnBookedAt) return `Khách đã hẹn ${kind ?? 'trả thiết bị'}. Xếp buổi hẹn theo giờ khách chọn.`
  if (i.returnReadyAt) return `Đã về công ty, chờ khách hẹn ${kind ?? 'trả thiết bị'}.`
  if (i.replacementBlocker) return BLOCKERS[i.replacementBlocker] ?? null
  if (i.replacement && !i.returnReadyAt) return 'Đã có thiết bị thay thế, chưa về công ty.'
  return null
}

/** Việc của quản lý với thiết bị mang đi, theo thứ tự cần làm trước */
export function managerPickupTodo(receipts: PickupReceiptView[]): 'replacement' | 'outcome' | 'acknowledge' | null {
  const live = receipts.filter((r) => r.status !== 'CANCELLED')
  if (live.some((r) => r.items.some((i) => i.replacementBlocker === 'AWAITING_REPLACEMENT_DEVICE')))
    return 'replacement'
  if (live.some((r) => r.items.some((i) => canRecordOutcome(r, i)))) return 'outcome'
  if (live.some((r) => r.status === 'PENDING_ACKNOWLEDGEMENT')) return 'acknowledge'
  return null
}
