import type {
  ContinueRepairRequest,
  DiagnosedItemRequest,
  FinishOnSiteRequest,
  InspectionReportRequest,
  ReplacementRequest,
} from '@/types/req/technicianAfterSalesReq'
import type { DiagnosisCorrectionRequest } from '@/types/req/technicianWarrantyReq'
import type { InstalledAssetView, ServiceItemView } from '@/types/res/customerAfterSalesRes'
import type { ServiceItemDiagnosisView } from '@/types/res/structuredAfterSalesRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Luật buổi hẹn phía kỹ thuật viên: báo cáo kiểm tra (kể cả ở lại bắt đầu làm), bắt đầu làm trong buổi kiểm tra, kết thúc buổi
// chờ, hạng mục phát sinh khi sửa. Bám TechnicianServiceHandlers và AfterSalesWorkflow.NextStatus của backend `main`
// (7c79fa8). Chỉ để bật / tắt nút và báo lỗi trước khi gửi; backend vẫn kiểm lại. Không import giá trị qua "@/" để chạy
// được bằng node --test

/** Text.Trim của backend: phần dài hơn bị cắt, nên chặn ở ô nhập */
export const REPORT_MAX = 4000
export const ITEM_DESCRIPTION_MAX = 500
export const ITEM_DIAGNOSIS_MAX = 2000
export const ITEM_PARTS_MAX = 1000
export const OBSERVED_MAX = 2000
export const CAUSE_MAX = 1000
export const FINISH_NOTE_MAX = 500

/** Phần chẩn đoán có mã lỗi (backend a36a92c): chọn mã đã đăng ký, hoặc ghi hiện trạng khi lỗi không có trong danh mục */
export type FaultDraft = {
  faultCode: string
  unresolved: boolean
  observedCondition: string
  cause: string
  /** Cách sửa đề xuất: ON_SITE | OFF_SITE | REPLACEMENT, rỗng là chưa đề xuất; quản lý chốt */
  repairMethod: string
}

export type ItemDraft = FaultDraft & {
  assetId: string
  description: string
  diagnosis: string
  requiredParts: string
  /**
   * Chỉ form kiểm tra: các thiết bị bị lỗi giống nhau của hạng mục (vd nhiều tấm pin cùng hỏng). Backend nhận một thiết bị mỗi
   * hạng mục nên khi gửi tách thành một hạng mục cho mỗi thiết bị, cùng tên, chẩn đoán, vật tư; quản lý xét bảo hành từng thiết bị
   */
  assetIds?: string[]
}

/** Thiết bị của một hạng mục nháp: danh sách đã chọn, không có thì thiết bị đơn lẻ (rỗng là không gắn thiết bị) */
export const itemAssetIds = (i: Pick<ItemDraft, 'assetId' | 'assetIds'>) =>
  i.assetIds && i.assetIds.length > 0 ? i.assetIds : i.assetId ? [i.assetId] : []

const emptyFault = (): FaultDraft => ({
  faultCode: '',
  unresolved: false,
  observedCondition: '',
  cause: '',
  repairMethod: '',
})

export const emptyItemDraft = (): ItemDraft => ({
  assetId: '',
  description: '',
  diagnosis: '',
  requiredParts: '',
  ...emptyFault(),
})

/** Mã lỗi dùng được cho mọi thiết bị đã chọn. Không gắn thiết bị thì chỉ lỗi thi công; lỗi thi công dùng được cho mọi thiết bị */
export const applicableFaults = <T extends { appliesTo: string[] }>(faults: T[], assetTypes: string[]) =>
  faults.filter(
    (f) =>
      f.appliesTo.includes('INSTALLATION') ||
      (assetTypes.length > 0 && assetTypes.every((type) => f.appliesTo.includes(type))),
  )

/** Cách sửa cần một thiết bị cụ thể: mang thiết bị đi sửa, hoặc thay thiết bị. Hạng mục không gắn thiết bị (lỗi thi công) không dùng được */
const DEVICE_METHODS = ['OFF_SITE', 'REPLACEMENT']

/**
 * Đổi thiết bị của hạng mục. Chọn thiết bị chỉ để biết thiết bị nào hỏng: không tự chọn cách sửa, không tự xét bảo hành. Mã lỗi không
 * còn hợp với các thiết bị mới thì bỏ, kèm cách sửa đã chọn cho mã lỗi đó; bỏ hết thiết bị thì bỏ cách sửa cần thiết bị. Còn lại giữ
 * nguyên những gì kỹ thuật viên đã chọn
 */
export function faultDraftForAssets<T extends { code: string; appliesTo: string[] }>(
  draft: Pick<FaultDraft, 'faultCode' | 'repairMethod'>,
  assetTypes: string[],
  faults: T[],
): Pick<FaultDraft, 'faultCode' | 'repairMethod'> {
  const fits = !draft.faultCode || applicableFaults(faults, assetTypes).some((f) => f.code === draft.faultCode)
  let repairMethod = fits ? draft.repairMethod : ''
  if (assetTypes.length === 0 && DEVICE_METHODS.includes(repairMethod)) repairMethod = ''
  return { faultCode: fits ? draft.faultCode : '', repairMethod }
}

/** Các loại thiết bị khác nhau trong một hạng mục: chỉ còn mã lỗi thi công, nên tách mỗi loại thành một hạng mục */
export const mixedAssetTypes = (assetTypes: string[]) => new Set(assetTypes).size > 1

/**
 * Số thiết bị xem thử bảo hành cho một hạng mục. Mỗi thiết bị một lần hỏi (backend xét riêng từng thiết bị, không thiết bị nào mượn
 * kết quả của thiết bị khác); giới hạn để không vượt hạn mức đọc 90 lần / phút của backend khi chọn nhiều tấm pin cùng lúc
 */
export const PREVIEW_ASSET_MAX = 6

/** Thiết bị được xem thử: tối đa PREVIEW_ASSET_MAX theo thứ tự đã chọn; hạng mục không gắn thiết bị xem thử phần thi công (null) */
export const previewAssetIds = (assetIds: string[], max = PREVIEW_ASSET_MAX): (string | null)[] =>
  assetIds.length === 0 ? [null] : assetIds.slice(0, max)

type PreviewEvaluation = {
  result: string
  warrantyType: string | null
  candidates: readonly {
    warrantyType: string
    result: string
    remedyScope: readonly string[]
    reasonCodes: readonly string[]
  }[]
}

/** Dấu của một kết quả xem thử: hai thiết bị cùng dấu thì có cùng kết luận bảo hành */
export function evaluationSignature(e: PreviewEvaluation) {
  const sorted = (list: readonly string[]) => [...list].sort().join(',')
  const candidates = e.candidates
    .map((c) => `${c.warrantyType}:${c.result}:${sorted(c.remedyScope)}:${sorted(c.reasonCodes)}`)
    .sort()
  return `${e.result}|${e.warrantyType ?? ''}|${candidates.join(';')}`
}

/**
 * Gom kết quả xem thử của các thiết bị theo kết luận: thiết bị cùng kết luận chung một khối, khác kết luận thì khối riêng. Thứ tự theo
 * thiết bị đầu tiên của mỗi khối; thiết bị chưa có kết quả thì bỏ qua
 */
export function groupPreviews<E extends PreviewEvaluation>(
  entries: readonly { assetId: string | null; evaluation: E | undefined }[],
): { assetIds: (string | null)[]; evaluation: E }[] {
  const groups = new Map<string, { assetIds: (string | null)[]; evaluation: E }>()
  for (const { assetId, evaluation } of entries) {
    if (!evaluation) continue
    const key = evaluationSignature(evaluation)
    const group = groups.get(key)
    if (group) group.assetIds.push(assetId)
    else groups.set(key, { assetIds: [assetId], evaluation })
  }
  return [...groups.values()]
}

export type FaultErrors = { faultCode?: string; observedCondition?: string }

export function faultErrors(d: FaultDraft): FaultErrors {
  if (d.unresolved)
    return d.observedCondition.trim() ? {} : { observedCondition: 'Mô tả hiện trạng của lỗi chưa có mã.' }
  return d.faultCode ? {} : { faultCode: 'Chọn mã lỗi, hoặc đánh dấu lỗi không có trong danh mục.' }
}

/** Không gửi mã lỗi kèm `unresolved`: backend từ chối cả hai cùng lúc */
const faultBody = (d: FaultDraft) => ({
  faultCode: d.unresolved ? null : d.faultCode,
  unresolved: d.unresolved,
  observedCondition: d.observedCondition.trim() || null,
  cause: d.cause.trim() || null,
  repairMethod: d.repairMethod || null,
})

/** Sửa chẩn đoán: hiện trạng trống gửi "" để xoá (null là giữ bản cũ) */
export const correctionBody = (d: FaultDraft, diagnosis: string): DiagnosisCorrectionRequest => ({
  ...faultBody(d),
  observedCondition: d.observedCondition.trim(),
  diagnosis: diagnosis.trim(),
})

// ---- điều kiện theo trạng thái buổi hẹn

/** Buổi kiểm tra đang làm và chưa gửi kết quả (gửi với stayOnSite thì buổi vẫn IN_PROGRESS nhưng đã có kết quả) */
export const canReportInspection = (v: TechnicianVisitView) =>
  v.purpose === 'INSPECTION' && v.status === 'IN_PROGRESS' && !v.waitingOnSite

/** Đã gửi kết quả kiểm tra kèm stayOnSite, buổi và khung giờ vẫn giữ: chỉ người đã nhận mới bắt đầu làm được */
export const canContinueRepair = (v: TechnicianVisitView) => v.waitingOnSite && v.assignmentStatus === 'ACCEPTED'

export const canFinishOnSite = (v: TechnicianVisitView) => v.waitingOnSite

/** AddSupplementaryItemAsync: chỉ trong buổi sửa / làm lại đang làm */
export const canAddSupplementary = (v: TechnicianVisitView) =>
  (v.purpose === 'REPAIR' || v.purpose === 'REWORK') && v.status === 'IN_PROGRESS'

/** ReportWorkAsync: buổi sửa, bảo trì, làm lại đang làm */
export const canReportWork = (v: TechnicianVisitView) => v.purpose !== 'INSPECTION' && v.status === 'IN_PROGRESS'

// ---- báo cáo kiểm tra

export type InspectionDraft = { report: string; noFault: boolean; stayOnSite: boolean; items: ItemDraft[] }

export function itemDraftError(item: ItemDraft): string | null {
  if (!item.description.trim() || !item.diagnosis.trim()) return 'Mỗi hạng mục cần ghi tên và chẩn đoán.'
  if (item.description.trim().length > ITEM_DESCRIPTION_MAX) return `Tên hạng mục tối đa ${ITEM_DESCRIPTION_MAX} ký tự.`
  if (item.diagnosis.trim().length > ITEM_DIAGNOSIS_MAX) return `Chẩn đoán tối đa ${ITEM_DIAGNOSIS_MAX} ký tự.`
  if (item.requiredParts.trim().length > ITEM_PARTS_MAX) return `Vật tư cần tối đa ${ITEM_PARTS_MAX} ký tự.`
  return Object.values(faultErrors(item))[0] ?? null
}

/** ReportInspectionAsync: cần mô tả; hoặc không lỗi, hoặc ít nhất một hạng mục đủ tên và chẩn đoán */
export function inspectionError(d: InspectionDraft): string | null {
  if (!d.report.trim()) return 'Ghi bạn đã kiểm tra gì và thấy gì.'
  if (d.report.trim().length > REPORT_MAX) return `Kết quả kiểm tra tối đa ${REPORT_MAX} ký tự.`
  if (d.noFault) return null
  if (d.items.length === 0) return 'Thêm ít nhất một hạng mục hỏng, hoặc đánh dấu Không phát hiện lỗi.'
  for (const item of d.items) {
    const problem = itemDraftError(item)
    if (problem) return problem
  }
  const ids = d.items.flatMap(itemAssetIds)
  if (new Set(ids).size !== ids.length) return 'Mỗi thiết bị chỉ ghi ở một hạng mục.'
  return null
}

/**
 * Không ở lại công trình để bắt đầu làm luôn khi các hạng mục đã chọn cách sửa đều là mang đi sửa hoặc thay thiết bị: việc đó không làm
 * xong ngay trong buổi. Còn một hạng mục sửa tại công trình thì vẫn ở lại được để làm hạng mục đó; hạng mục chưa đề xuất không tính
 */
export function stayOnSiteBlocked(items: readonly Pick<ItemDraft, 'repairMethod'>[]) {
  const methods = items.map((i) => i.repairMethod)
  return !methods.includes('ON_SITE') && methods.some((m) => DEVICE_METHODS.includes(m))
}

const onSiteCount = (items: readonly Pick<ItemDraft, 'repairMethod'>[]) =>
  items.filter((i) => i.repairMethod === 'ON_SITE').length

/**
 * Ô "Ở lại công trình" sau khi đổi các hạng mục: không ở lại được thì bỏ đánh dấu; vừa chọn sửa tại công trình ở một hạng mục thì tự
 * đánh dấu (kỹ thuật viên vẫn bỏ được); còn lại giữ như kỹ thuật viên đã chọn
 */
export function stayOnSiteAfter(
  before: readonly Pick<ItemDraft, 'repairMethod'>[],
  after: readonly Pick<ItemDraft, 'repairMethod'>[],
  stay: boolean,
) {
  if (stayOnSiteBlocked(after)) return false
  return onSiteCount(after) > onSiteCount(before) ? true : stay
}

const itemBody = (i: ItemDraft): DiagnosedItemRequest => ({
  assetId: i.assetId || null,
  description: i.description.trim(),
  diagnosis: i.diagnosis.trim(),
  requiredParts: i.requiredParts.trim() || null,
  ...faultBody(i),
})

/**
 * Backend từ chối không lỗi kèm stayOnSite ("Nothing to repair"), nên chỉ gửi true khi có hạng mục; hạng mục chỉ mang đi sửa hoặc thay
 * thiết bị thì cũng không gửi true (stayOnSiteBlocked)
 */
export function inspectionBody(d: InspectionDraft): InspectionReportRequest {
  return {
    report: d.report.trim(),
    noFaultFound: d.noFault,
    // Mỗi thiết bị một hạng mục, theo thứ tự đã chọn; hạng mục không gắn thiết bị gửi một dòng
    items: d.noFault
      ? []
      : d.items.flatMap((i) => {
          const ids = itemAssetIds(i)
          return ids.length > 0 ? ids.map((assetId) => itemBody({ ...i, assetId })) : [itemBody(i)]
        }),
    stayOnSite: !d.noFault && d.stayOnSite && !stayOnSiteBlocked(d.items),
  }
}

// ---- chờ tại công trình, bắt đầu làm

/** Số nguyên phút; null khi trống, NaN khi gõ không phải số nguyên dương */
export function parseMinutes(text: string): number | null {
  const t = text.trim()
  if (!t) return null
  return /^\d+$/.test(t) ? Number(t) : Number.NaN
}

/** "Bắt đầu làm" (backend 9b9a1c5): không hỏi thời gian ước tính nữa, chỉ có đủ linh kiện hay không */
export type ContinueDraft = { partsAvailable: boolean | null }
export type ContinueErrors = { parts?: string }

export function continueRepairErrors(d: ContinueDraft): ContinueErrors {
  return d.partsAvailable === null ? { parts: 'Chọn có đủ linh kiện hay không.' } : {}
}

export function continueRepairBody(d: ContinueDraft): ContinueRepairRequest {
  return { partsAvailable: d.partsAvailable === true }
}

/** Số phút còn lại của khung giờ đã giữ cho buổi này (giờ máy, chỉ để gợi ý) */
export function minutesLeft(v: TechnicianVisitView, now = Date.now()) {
  return Math.max(0, Math.floor((new Date(v.endsAt).getTime() - now) / 60_000))
}

/** Gợi ý theo giờ máy khi khung giờ của buổi đã hết: backend không cho bắt đầu làm nữa (AFTER_SALES_REPAIR_TIME_INSUFFICIENT) */
export function repairTimeWarning(v: TechnicianVisitView, now = Date.now()): string | null {
  return minutesLeft(v, now) === 0 ? 'Khung giờ của buổi này đã hết, hệ thống sẽ không cho bắt đầu làm.' : null
}

/**
 * Tình hình các hạng mục theo AfterSalesWorkflow.NextStatus: còn đang đánh giá bảo hành (backend tự quyết, 9b9a1c5), chờ báo giá, chờ khách đồng ý và
 * trả tiền, hay đã có việc được phép làm. Chỉ để kỹ thuật viên biết đang chờ gì; nút Bắt đầu làm vẫn để backend quyết định
 */
export type Readiness = 'decision' | 'quotation' | 'payment' | 'ready' | 'purchase' | 'none'

/** Khách phải trả: cả hạng mục, hoặc phần bảo hành không chịu của hạng mục được bảo hành một phần */
export const needsQuotation = (i: Pick<ServiceItemView, 'coverage' | 'payableRemedies'>) =>
  i.coverage === 'CHARGEABLE' || i.coverage === 'DISASTER_PROTECTION' || (i.payableRemedies?.length ?? 0) > 0

/**
 * Loại tiền được tính cho hạng mục bảo hành một phần (PARTS | LABOR | TRANSPORT); null là không giới hạn. Công sửa tính vào LABOR,
 * thiết bị thay tính vào PARTS
 */
export function payableKinds(i: Pick<ServiceItemView, 'payableRemedies'>): string[] | null {
  if (!i.payableRemedies?.length) return null
  const kind: Record<string, string> = { REPAIR: 'LABOR', REPLACEMENT: 'PARTS' }
  return [...new Set(i.payableRemedies.map((r) => kind[r] ?? r))]
}

/** Các loại tiền bảo hành đã chịu mà báo giá vẫn tính; backend từ chối cả báo giá */
export function coveredCharges(i: Pick<ServiceItemView, 'payableRemedies'>, kinds: string[]): string[] {
  const payable = payableKinds(i)
  return payable ? [...new Set(kinds)].filter((k) => !payable.includes(k)) : []
}

export function readiness(
  items: ServiceItemView[],
  repairMethods: Record<string, string | null> = {},
): { state: Readiness; count: number } {
  const count = (test: (i: ServiceItemView) => boolean) => items.filter(test).length
  const undecided = count((i) => i.coverage === 'PENDING' && i.status === 'OPEN')
  if (undecided > 0) return { state: 'decision', count: undecided }
  const toQuote = count(
    (i) => needsQuotation(i) && i.status === 'OPEN' && !isReplacementSale(i, repairMethods[i.itemId]),
  )
  if (toQuote > 0) return { state: 'quotation', count: toQuote }
  const quoted = count((i) => i.status === 'QUOTED')
  if (quoted > 0) return { state: 'payment', count: quoted }
  const authorized = count((i) => i.status === 'AUTHORIZED')
  if (authorized > 0) return { state: 'ready', count: authorized }
  const purchase = replacementSaleItems(items, repairMethods).length
  if (purchase > 0) return { state: 'purchase', count: purchase }
  return { state: 'none', count: 0 }
}

/** Ba lỗi của ContinueWithRepairAsync khi chưa bắt đầu làm được: báo lý do và chỉ cách kết thúc buổi bảo hành, bảo trì */
export function onSiteBlock(code: string | null | undefined): { title: string; body: string } | null {
  if (code === 'AFTER_SALES_PAYMENT_REQUIRED')
    return {
      title: 'Chưa được phép sửa',
      body: 'Còn hạng mục đang đánh giá bảo hành (còn thiếu ảnh, cách sửa hoặc ngày bắt đầu bảo hành), hoặc khách chưa đồng ý và thanh toán phần phải trả. Chờ thêm, hoặc kết thúc buổi bảo hành, bảo trì để quản lý xếp buổi sửa riêng.',
    }
  if (code === 'AFTER_SALES_PARTS_UNAVAILABLE')
    return {
      title: 'Thiếu linh kiện',
      body: 'Không bắt đầu làm được khi chưa đủ linh kiện. Kết thúc buổi bảo hành, bảo trì, quản lý sẽ xếp buổi sửa khi có linh kiện.',
    }
  if (code === 'AFTER_SALES_REPAIR_TIME_INSUFFICIENT')
    return {
      title: 'Đã hết khung giờ của buổi này',
      body: 'Khung giờ đã giữ cho buổi kiểm tra đã hết. Kết thúc buổi bảo hành, bảo trì, quản lý sẽ xếp buổi sửa riêng.',
    }
  return null
}

export function finishBody(note: string): FinishOnSiteRequest {
  return { note: note.trim() || null }
}

// ---- hạng mục phát sinh khi sửa

export type SupplementaryErrors = FaultErrors & { description?: string; diagnosis?: string; requiredParts?: string }

export function supplementaryErrors(d: ItemDraft): SupplementaryErrors {
  const errors: SupplementaryErrors = faultErrors(d)
  const description = d.description.trim()
  const diagnosis = d.diagnosis.trim()
  if (!description) errors.description = 'Ghi tên hạng mục.'
  else if (description.length > ITEM_DESCRIPTION_MAX) errors.description = `Tối đa ${ITEM_DESCRIPTION_MAX} ký tự.`
  if (!diagnosis) errors.diagnosis = 'Ghi chẩn đoán.'
  else if (diagnosis.length > ITEM_DIAGNOSIS_MAX) errors.diagnosis = `Tối đa ${ITEM_DIAGNOSIS_MAX} ký tự.`
  if (d.requiredParts.trim().length > ITEM_PARTS_MAX) errors.requiredParts = `Tối đa ${ITEM_PARTS_MAX} ký tự.`
  return errors
}

export const supplementaryBody = (d: ItemDraft): DiagnosedItemRequest => itemBody(d)

// ---- báo giá kỹ thuật viên lập từ danh mục (ServiceQuotationTechnicianPricing của backend 8f70cb2)

export const REPAIR_QUOTE_MAX_COMPONENTS = 20
export const REPAIR_QUOTE_MAX_QUANTITY = 10_000
export const REPAIR_QUOTE_DESCRIPTION_MAX = 300
export const REPAIR_QUOTE_NOTE_MAX = 1000
export const REPAIR_QUOTE_CUSTOM_NAME_MAX = 200

/** Hạng mục khách phải trả (quản lý đã xét là CHARGEABLE / DISASTER_PROTECTION) và chưa được duyệt làm: phải có trong báo giá */
/**
 * Hạng mục thay thiết bị mới khách tự trả (ItemCoverages.IsReplacementSale, backend 9bff5a9): cách sửa là thay thiết bị và hạng mục
 * tính tiền (hay hỗ trợ thiên tai cũ) không có phần bảo hành, hoặc bảo hành một phần để lại tiền thiết bị (REPLACEMENT phải trả).
 * View hạng mục không có cách sửa: truyền `repairMethod` khi đọc được từ chẩn đoán (kỹ thuật viên, quản lý). Thiếu cách sửa thì chỉ
 * nhận ra trường hợp bảo hành một phần; còn lại backend từ chối báo giá (AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE)
 */
export function isReplacementSale(
  i: Pick<ServiceItemView, 'coverage' | 'payableRemedies'>,
  repairMethod?: string | null,
): boolean {
  if (i.payableRemedies?.includes('REPLACEMENT')) return true
  return (
    repairMethod === 'REPLACEMENT' &&
    (i.coverage === 'CHARGEABLE' || i.coverage === 'DISASTER_PROTECTION') &&
    !(i.payableRemedies?.length ?? 0)
  )
}

/** Cách sửa theo mã hạng mục, lấy từ danh sách chẩn đoán (bối cảnh bảo hành của buổi hẹn, chẩn đoán của quản lý) */
export const repairMethodsOf = (items: Pick<ServiceItemDiagnosisView, 'itemId' | 'repairMethod'>[] | undefined) =>
  Object.fromEntries((items ?? []).map((i) => [i.itemId, i.repairMethod])) as Record<string, string | null>

/**
 * Hạng mục cần báo giá: khách phải trả, đang mở hoặc đã báo giá. Hạng mục thay thiết bị mới khách trả còn mở thì không báo giá ở
 * đây mà kỹ thuật viên mời khách mua thiết bị thay thế (Flow 2); hạng mục đã báo giá từ trước giữ nguyên
 */
export const quotableItems = <T extends Pick<ServiceItemView, 'itemId' | 'coverage' | 'status' | 'payableRemedies'>>(
  items: T[],
  repairMethods: Record<string, string | null> = {},
) =>
  items.filter(
    (i) =>
      needsQuotation(i) &&
      (i.status === 'QUOTED' || (i.status === 'OPEN' && !isReplacementSale(i, repairMethods[i.itemId]))),
  )

/** Hạng mục thay thiết bị mới đang mở, chờ khách quyết định mua thiết bị thay thế */
export const replacementSaleItems = <
  T extends Pick<ServiceItemView, 'itemId' | 'coverage' | 'status' | 'payableRemedies'>,
>(
  items: T[],
  repairMethods: Record<string, string | null> = {},
) => items.filter((i) => i.status === 'OPEN' && isReplacementSale(i, repairMethods[i.itemId]))

/**
 * Buổi sửa mà việc còn lại chỉ là thay thiết bị mới khách tự trả. Backend 5774ff4 xếp được buổi này (READY_FOR_WORK) nhưng không cho bắt
 * đầu vì chưa hạng mục nào AUTHORIZED (StartAsync, AFTER_SALES_PAYMENT_REQUIRED), mà chưa bắt đầu thì không ghi hư hỏng, không mời mua
 * được. Chỉ dùng để giải thích khi backend đã từ chối, không tự chặn nút Bắt đầu
 */
export const REPLACEMENT_SALE_START_BLOCKED =
  'Chưa bắt đầu được: việc còn lại là thay thiết bị mới khách tự trả, hệ thống không cho bắt đầu một buổi sửa riêng cho việc này. Mở buổi kiểm tra đã gửi kết quả của yêu cầu này: ghi hư hỏng và mời khách mua ở đó, không cần ở lại công trình.'

export const onlyReplacementSaleLeft = (
  v: Pick<TechnicianVisitView, 'purpose' | 'items'>,
  repairMethods: Record<string, string | null> = {},
) =>
  v.purpose === 'REPAIR' &&
  !v.items.some((i) => i.status === 'AUTHORIZED') &&
  replacementSaleItems(v.items, repairMethods).length > 0

/** Báo giá được khi yêu cầu không phải bảo trì của gói, buổi hẹn chưa bị từ chối và còn hạng mục khách phải trả */
export const canQuoteRepair = (
  v: Pick<TechnicianVisitView, 'requestKind' | 'status' | 'items'>,
  repairMethods: Record<string, string | null> = {},
) => v.requestKind !== 'MAINTENANCE' && v.status !== 'DECLINED' && quotableItems(v.items, repairMethods).length > 0

/**
 * Loại của dòng tự nhập (backend 9bff5a9): chỉ nhân công, vận chuyển. Vật tư luôn chọn từ danh mục để backend phân loại theo loại
 * sản phẩm; dòng vật tư tự nhập ở bản cũ chỉ để xem, không gửi lại
 */
export const CUSTOM_COMPONENT_KINDS = ['LABOR', 'TRANSPORT'] as const
export type CustomComponentKind = (typeof CUSTOM_COMPONENT_KINDS)[number]

/** Thiết bị theo dõi theo từng máy (ProductTypes.TrackedEquipmentTypes): không bán như vật tư sửa chữa */
export const WHOLE_DEVICE_TYPES = ['SOLAR_PANEL', 'INVERTER', 'BATTERY', 'METER'] as const

/** Sản phẩm là cả thiết bị (theo mã loại sản phẩm, không theo tên) */
export const isWholeDeviceType = (productType: string | null | undefined) =>
  (WHOLE_DEVICE_TYPES as readonly string[]).includes(productType?.trim().toUpperCase() ?? '')

/** Sản phẩm danh mục dùng được trong báo giá sửa chữa: mọi loại trừ thiết bị nguyên chiếc */
export const repairCatalogProducts = <T extends { productType?: string | null }>(products: T[]) =>
  products.filter((p) => !isWholeDeviceType(p.productType))

/** Loại tiền backend gán cho sản phẩm danh mục (ServiceQuotationTechnicianPricing): vận chuyển, dịch vụ khác là nhân công, còn lại vật tư */
export function catalogComponentKind(productType: string | null | undefined): 'PARTS' | 'LABOR' | 'TRANSPORT' {
  const type = productType?.trim().toUpperCase() ?? ''
  if (type === 'TRANSPORT') return 'TRANSPORT'
  return type === 'INSTALLATION_LABOR' || type === 'OTHER_SERVICE' ? 'LABOR' : 'PARTS'
}

/** Dòng của bản báo giá cũ không gửi lại được: vật tư tự nhập (backend chỉ nhận LABOR / TRANSPORT) và thiết bị nguyên chiếc */
export const isHistoricalOnlyComponent = (c: { source?: string | null; kind: string; productType: string | null }) =>
  c.source === 'CUSTOM'
    ? !(CUSTOM_COMPONENT_KINDS as readonly string[]).includes(c.kind)
    : isWholeDeviceType(c.productType)

/**
 * Dòng kỹ thuật viên tự nhập ngoài danh mục (backend 5c63168): không có sản phẩm, không tạo sản phẩm danh mục. Số lượng, đơn giá giữ
 * dạng chữ đang gõ; `key` chỉ để vẽ và xoá dòng trên form
 */
export type CustomComponentDraft = {
  key: string
  name: string
  kind: CustomComponentKind
  quantity: string
  unitPrice: string
}

export type RepairQuoteLine = {
  itemId: string
  description: string
  components: { productId: string; quantity: number }[]
  /** Thiếu là không có dòng tự nhập */
  customComponents?: CustomComponentDraft[]
}

/** Số lượng gõ tay: dấu phẩy hay chấm thập phân đều được; không phải số thì NaN */
export function readCustomQuantity(text: string) {
  const t = text.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN
}

/** Đơn giá VND gõ tay: chỉ chữ số, cho phép dấu chấm / khoảng trắng ngăn nghìn (150.000); khác thì NaN */
export function readVnd(text: string) {
  const t = text.trim()
  return /^\d[\d.\s]*$/.test(t) ? Number(t.replace(/[.\s]/g, '')) : Number.NaN
}

/** Lỗi của một dòng tự nhập theo luật backend; null là hợp lệ */
export function customComponentError(c: CustomComponentDraft): string | null {
  const name = c.name.trim()
  if (!name) return 'Ghi tên hạng mục tự nhập.'
  if (name.length > REPAIR_QUOTE_CUSTOM_NAME_MAX) return `Tên tối đa ${REPAIR_QUOTE_CUSTOM_NAME_MAX} ký tự.`
  if (!CUSTOM_COMPONENT_KINDS.includes(c.kind)) return 'Chọn loại vật tư, nhân công hoặc vận chuyển.'
  const quantity = readCustomQuantity(c.quantity)
  if (!(quantity > 0) || quantity > REPAIR_QUOTE_MAX_QUANTITY)
    return `Số lượng lớn hơn 0 và tối đa ${REPAIR_QUOTE_MAX_QUANTITY.toLocaleString('vi-VN')}.`
  const price = readVnd(c.unitPrice)
  if (!Number.isSafeInteger(price) || price <= 0) return 'Đơn giá là số tiền VND nguyên, lớn hơn 0.'
  return null
}

/** Thành tiền ước tính của dòng tự nhập (chỉ để xem; backend tính và làm tròn); null khi chưa đủ số */
export function customComponentEstimate(c: Pick<CustomComponentDraft, 'quantity' | 'unitPrice'>) {
  const quantity = readCustomQuantity(c.quantity)
  const price = readVnd(c.unitPrice)
  return quantity > 0 && price > 0 ? quantity * price : null
}

/**
 * Lỗi theo hạng mục (khoá itemId): mỗi hạng mục 1–20 thành phần (sản phẩm danh mục khác nhau và dòng tự nhập), số lượng > 0 và
 * ≤ 10.000, mô tả ≤ 300; dòng tự nhập có tên ≤ 200, loại PARTS / LABOR / TRANSPORT, đơn giá VND nguyên dương
 */
export function repairQuoteErrors(lines: RepairQuoteLine[], note: string) {
  const errors: Record<string, string> = {}
  for (const l of lines) {
    const custom = l.customComponents ?? []
    const count = l.components.length + custom.length
    const customIndex = custom.findIndex((c) => customComponentError(c) !== null)
    if (count === 0) errors[l.itemId] = 'Thêm ít nhất một sản phẩm, dịch vụ hoặc hạng mục tự nhập.'
    else if (count > REPAIR_QUOTE_MAX_COMPONENTS)
      errors[l.itemId] = `Tối đa ${REPAIR_QUOTE_MAX_COMPONENTS} sản phẩm và hạng mục tự nhập mỗi hạng mục.`
    else if (new Set(l.components.map((c) => c.productId)).size !== l.components.length)
      errors[l.itemId] = 'Mỗi sản phẩm chỉ một dòng; cộng số lượng vào dòng đã có.'
    else if (l.components.some((c) => !(c.quantity > 0) || c.quantity > REPAIR_QUOTE_MAX_QUANTITY))
      errors[l.itemId] = `Số lượng lớn hơn 0 và tối đa ${REPAIR_QUOTE_MAX_QUANTITY.toLocaleString('vi-VN')}.`
    else if (customIndex >= 0)
      errors[l.itemId] = `Dòng tự nhập ${customIndex + 1}: ${customComponentError(custom[customIndex]!)}`
    else if (l.description.trim().length > REPAIR_QUOTE_DESCRIPTION_MAX)
      errors[l.itemId] = `Mô tả tối đa ${REPAIR_QUOTE_DESCRIPTION_MAX} ký tự.`
  }
  if (note.trim().length > REPAIR_QUOTE_NOTE_MAX) errors.note = `Ghi chú tối đa ${REPAIR_QUOTE_NOTE_MAX} ký tự.`
  return errors
}

/**
 * Không gửi thành tiền hay tổng: backend lấy giá danh mục cho sản phẩm và tính tiền dòng tự nhập từ số lượng × đơn giá. Bảo hành
 * phần sửa để trống là mặc định của hệ thống. Chỉ gửi `customComponents` khi hạng mục có dòng tự nhập
 */
export const repairQuoteBody = (lines: RepairQuoteLine[], note: string) => ({
  lines: lines.map((l) => {
    const custom = l.customComponents ?? []
    return {
      itemId: l.itemId,
      description: l.description.trim() || null,
      components: l.components.map((c) => ({ productId: c.productId, quantity: c.quantity })),
      ...(custom.length > 0
        ? {
            customComponents: custom.map((c) => ({
              name: c.name.trim(),
              quantity: readCustomQuantity(c.quantity),
              unitPrice: readVnd(c.unitPrice),
              kind: c.kind,
            })),
          }
        : {}),
    }
  }),
  repairWarrantyMonths: null,
  note: note.trim() || null,
})

/**
 * Câu báo lỗi theo trường của 400 AFTER_SALES_VALIDATION_FAILED khi gửi báo giá kỹ thuật viên: `customComponents` là dòng tự nhập
 * không hợp lệ (từ 9bff5a9 chỉ nhận nhân công, vận chuyển). null thì dùng câu chung của mã lỗi
 */
export function repairQuoteServerError(error: {
  code?: string | null
  fieldErrors?: Record<string, string>
}): string | null {
  if (error.code !== 'AFTER_SALES_VALIDATION_FAILED') return null
  const fields = Object.keys(error.fieldErrors ?? {}).map((f) => f.toLowerCase())
  if (fields.includes('customcomponents'))
    return 'Dòng tự nhập chỉ là nhân công hoặc vận chuyển, có tên, số lượng và đơn giá VND nguyên dương. Vật tư chọn từ danh mục.'
  if (fields.includes('lines'))
    return 'Mỗi hạng mục khách phải trả cần một dòng báo giá, mỗi sản phẩm chỉ một dòng, số lượng lớn hơn 0.'
  return null
}

/** Thêm sản phẩm vào dòng báo giá; đã có thì cộng số lượng (backend không nhận hai dòng một sản phẩm trong một hạng mục) */
export function addComponent(components: RepairQuoteLine['components'], productId: string, quantity: number) {
  return components.some((c) => c.productId === productId)
    ? components.map((c) => (c.productId === productId ? { ...c, quantity: c.quantity + quantity } : c))
    : [...components, { productId, quantity }]
}

// ---------- Báo giá, thanh toán và xác nhận hoàn thành tại công trình (backend 462733c) ----------

/** Mã các báo giá gắn với hạng mục của buổi hẹn (view buổi hẹn không có danh sách báo giá) */
export function visitQuotationIds(v: Pick<TechnicianVisitView, 'items'>): string[] {
  return [...new Set(v.items.map((i) => i.quotationId).filter((id): id is string => Boolean(id)))]
}

type OnSiteQuote = {
  quotationStatus: string
  nothingToPay: boolean
  current: { status: string; method: string } | null
}

const LIVE_ATTEMPT = ['PENDING', 'PROCESSING']
/** Lần thanh toán đã nhận tiền (kể cả chờ đối soát) */
const MONEY_RECEIVED = ['PAID', 'REVIEW_REQUIRED']

/**
 * Bước của một báo giá tại công trình: `decide` chờ khách đồng ý / không; `pay` đã đồng ý, chưa mở thanh toán; `online` mã QR đang
 * chờ; `cash` khách trả tiền mặt, kỹ thuật viên phụ trách xác nhận đã nhận tiền trên ứng dụng di động (Business V4); `authorized` đã trả hoặc không phải trả, làm được;
 * `unapplied` tiền đã nhận nhưng không áp vào báo giá (vd. thu sau hạn): không mở thanh toán lại, quản lý xử lý; `closed` báo giá
 * đã đóng
 */
export function serviceQuoteStage(q: OnSiteQuote | null | undefined) {
  if (!q) return null
  if (q.quotationStatus === 'ISSUED') return 'decide' as const
  if (q.quotationStatus === 'PAID' || (q.quotationStatus === 'ACCEPTED' && q.nothingToPay)) return 'authorized' as const
  if (q.current && MONEY_RECEIVED.includes(q.current.status)) return 'unapplied' as const
  if (q.quotationStatus !== 'ACCEPTED') return 'closed' as const
  if (q.current && LIVE_ATTEMPT.includes(q.current.status))
    return q.current.method === 'CASH' ? ('cash' as const) : ('online' as const)
  return 'pay' as const
}

/**
 * QR 5 giây một lần; tiền mặt chờ kỹ thuật viên xác nhận 1 phút một lần (không còn phiếu thu chờ duyệt, backend a82c8bb); không có gì
 * đang mở thì thôi hỏi (backend cho 30 lần xem / phút)
 */
export function serviceQuotationPollMs(q: OnSiteQuote | null | undefined): number | false {
  const stage = serviceQuoteStage(q)
  if (stage === 'online') return 5_000
  if (stage === 'cash') return 60_000
  return false
}

export const ON_SITE_NOTE_MAX = 1000

/** Ghi chú khi khách không đồng ý (bắt buộc) hoặc khi ghi khách xác nhận hoàn thành (bắt buộc); tối đa 1000 ký tự */
export function onSiteNoteError(note: string, required: boolean): string | null {
  const text = note.trim()
  if (text.length > ON_SITE_NOTE_MAX) return `Tối đa ${ON_SITE_NOTE_MAX} ký tự.`
  if (required && !text) return 'Ghi điều khách nói.'
  return null
}

/** Báo giá đang chờ khách quyết định mới nhất trong yêu cầu backend vừa trả (sau khi lập báo giá), để trình bày cho khách */
export const latestIssuedQuotation = <T extends { status: string; version: number }>(
  view: { quotations: T[] } | null | undefined,
): T | null =>
  [...(view?.quotations ?? [])].filter((q) => q.status === 'ISSUED').sort((a, b) => b.version - a.version)[0] ?? null

// ---------- Thiết bị thay thế trong báo cáo công việc (backend 5c63168, TechnicianServiceHandlers.AddReplacementsAsync) ----------

export const REPLACEMENT_FIELD_MAX = 100
export const REPLACEMENT_SPECIFICATIONS_MAX = 500

/** Một thiết bị mới thay một thiết bị đang hoạt động của công trình; `key` chỉ để vẽ dòng trên form */
export type WorkReplacementDraft = {
  key: string
  replacedAssetId: string
  /** Ô chọn thiết bị mới: '' chưa chọn, 'same' cùng hãng / mẫu với thiết bị cũ, còn lại là mã sản phẩm danh mục */
  choice: string
  manufacturer: string
  model: string
  serialNumber: string
  specifications: string
}

type ReplaceableAsset = Pick<
  InstalledAssetView,
  'assetId' | 'status' | 'quantity' | 'replacesAssetId' | 'serialNumber' | 'offSiteStatus'
>

/**
 * Thiết bị thay được trong báo cáo: đang hoạt động và không ở nơi sửa (thiết bị mang đi sửa chỉ thay qua lần lắp lại đã xác minh,
 * backend AFTER_SALES_EQUIPMENT_OFF_SITE)
 */
export const replaceableAssets = <T extends ReplaceableAsset>(assets: T[]) =>
  assets.filter((a) => a.status === 'ACTIVE' && !a.offSiteStatus)

const ALLOWED_WORK = ['AUTHORIZED', 'DONE']

/**
 * Hạng mục cho phép thay thiết bị của nó trong báo cáo (TechnicianServiceHandlers.ReportWorkAsync, backend 2026-12-18, áp cho MỌI yêu
 * cầu): hạng mục có chẩn đoán với cách sửa thay thiết bị đã được chốt và đã được làm (AUTHORIZED / DONE); hoặc hạng mục cũ (chưa có
 * chẩn đoán), đã được làm, do bảo hành chịu (đã quyết định, không phải khách trả) hoặc đã trả tiền. Hạng mục cũ khách trả chỉ được thay
 * khi báo giá đã trả có bán thiết bị: web không thấy dòng báo giá nên để backend kiểm (AFTER_SALES_REPAIR_METHOD_NOT_APPROVED)
 */
export function allowsReplacement(
  i: Pick<ServiceItemDiagnosisView, 'diagnosisState' | 'repairMethod' | 'repairMethodApproved' | 'status' | 'coverage'>,
) {
  if (!ALLOWED_WORK.includes(i.status)) return false
  if (i.diagnosisState !== null) return i.repairMethod === 'REPLACEMENT' && i.repairMethodApproved
  return i.coverage !== 'PENDING'
}

/**
 * Thiết bị thay được trong báo cáo: chỉ thiết bị có hạng mục cho phép thay (allowsReplacement). Yêu cầu không có hạng mục nào như vậy (vd
 * bảo trì không kiểm tra) thì không thay được thiết bị nào; khách mua thiết bị mới qua luồng mua thiết bị thay thế
 */
export function approvedReplacements<T extends { assetId: string }>(
  assets: T[],
  items: Pick<
    ServiceItemDiagnosisView,
    'assetId' | 'diagnosisState' | 'repairMethod' | 'repairMethodApproved' | 'status' | 'coverage'
  >[],
): T[] {
  const allowed = new Set(items.filter(allowsReplacement).map((i) => i.assetId))
  return assets.filter((a) => allowed.has(a.assetId))
}

/**
 * Thiết bị cũ của hạng mục thay thiết bị (đã chốt, có chẩn đoán) đang báo xong mà chưa có thiết bị mới: chưa có dòng thay thế trong form,
 * chưa có thiết bị mới chờ nghiệm thu từ báo cáo trước, và thiết bị không phải đã mang đi sửa được rồi lắp lại (`repairedOffSite`, mã hạng
 * mục). Backend dc7dc5a từ chối cả báo cáo trong trường hợp này (409 AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED, không ghi gì); web chặn
 * trước để không mất công gửi. Hạng mục cũ chưa có chẩn đoán giữ luật cũ, không chặn
 */
export function replacementsMissing<T extends ReplaceableAsset>(
  reported: readonly string[],
  items: readonly (Pick<
    ServiceItemDiagnosisView,
    'itemId' | 'assetId' | 'repairMethod' | 'repairMethodApproved' | 'status'
  > &
    Partial<Pick<ServiceItemDiagnosisView, 'diagnosisState'>>)[],
  drafts: readonly Pick<WorkReplacementDraft, 'replacedAssetId'>[],
  assets: T[],
  repairedOffSite: ReadonlySet<string> = new Set(),
): T[] {
  const ids = new Set(
    items
      .filter(
        (i) =>
          reported.includes(i.itemId) &&
          !repairedOffSite.has(i.itemId) &&
          i.assetId &&
          i.diagnosisState !== null &&
          i.repairMethod === 'REPLACEMENT' &&
          i.repairMethodApproved &&
          i.status === 'AUTHORIZED',
      )
      .map((i) => i.assetId!),
  )
  return assets.filter(
    (a) =>
      ids.has(a.assetId) &&
      a.status === 'ACTIVE' &&
      pendingReplacements(assets, a.assetId).length === 0 &&
      !drafts.some((d) => d.replacedAssetId === a.assetId),
  )
}

/** Hạng mục thay thiết bị đã chốt: báo xong thì phải có thiết bị thay thế (hoặc thiết bị đã sửa được ngoài xưởng) */
export const isReplacementItem = (
  i: Pick<ServiceItemDiagnosisView, 'repairMethod' | 'repairMethodApproved'> & { diagnosisState?: string | null },
) => i.diagnosisState !== null && i.repairMethod === 'REPLACEMENT' && Boolean(i.repairMethodApproved)

/** 409 AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED: hạng mục và thiết bị cũ chưa được thay (`details.items`) */
export function replacementDeviceRequiredItems(
  details: unknown,
): { itemId: string; assetId: string; serialNumber: string | null }[] {
  const items = (details && typeof details === 'object' ? (details as { items?: unknown }).items : null) ?? []
  if (!Array.isArray(items)) return []
  return items.flatMap((x) => {
    const i = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    return typeof i.itemId === 'string' && typeof i.assetId === 'string'
      ? [
          {
            itemId: i.itemId,
            assetId: i.assetId,
            serialNumber: typeof i.serialNumber === 'string' ? i.serialNumber : null,
          },
        ]
      : []
  })
}

/** Câu báo lỗi của 409 AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED: không có gì được ghi, bản nháp giữ nguyên */
export function replacementDeviceRequiredText(missing: readonly { serialNumber: string | null }[]) {
  const serials = missing.map((m) => m.serialNumber).filter(Boolean)
  return `Chưa gửi được: ${serials.length > 0 ? `thiết bị ${serials.join(', ')}` : 'thiết bị của hạng mục thay thiết bị'} chưa có thiết bị thay thế. Thêm thiết bị thay thế cho thiết bị cũ đó, hoặc bỏ đánh dấu Đã làm xong nếu chưa thay được (hạng mục giữ chờ buổi sau). Chưa có gì được ghi.`
}

/**
 * Hạng mục gửi trong báo cáo công việc: chỉ hạng mục kỹ thuật viên đánh dấu đã làm xong. Backend chuyển mọi hạng mục được gửi thành
 * DONE (ReportWorkAsync); hạng mục chưa xong không gửi thì giữ AUTHORIZED và yêu cầu chờ buổi sau, không bị ghi là đã sửa
 */
export const reportedItemIds = (authorized: readonly string[], done: Readonly<Record<string, boolean>>) =>
  authorized.filter((id) => done[id] === true)

/**
 * Dòng thay thiết bị mà hạng mục của thiết bị cũ chưa làm xong: chưa đánh dấu xong trong báo cáo này và cũng chưa DONE từ trước. Thay
 * thiết bị là phần việc của hạng mục đó, nên không ghi thiết bị mới khi việc chưa xong
 */
export function replacementsWithoutWork(
  drafts: readonly Pick<WorkReplacementDraft, 'key' | 'replacedAssetId'>[],
  items: readonly Pick<
    ServiceItemDiagnosisView,
    'itemId' | 'assetId' | 'status' | 'diagnosisState' | 'repairMethod' | 'repairMethodApproved' | 'coverage'
  >[],
  reported: readonly string[],
): string[] {
  // Chỉ tính hạng mục cho phép thay thiết bị đó: hạng mục sửa khác của cùng thiết bị đã xong không thay cho hạng mục thay thiết bị
  const done = (i: (typeof items)[number]) =>
    allowsReplacement(i) && (i.status === 'DONE' || reported.includes(i.itemId))
  return drafts
    .filter((d) => d.replacedAssetId)
    .filter((d) => !items.some((i) => i.assetId === d.replacedAssetId && done(i)))
    .map((d) => d.key)
}

/** Thiết bị mới đang chờ khách nghiệm thu của một thiết bị cũ (thay ở báo cáo trước) */
export const pendingReplacements = <T extends ReplaceableAsset>(assets: T[], assetId: string) =>
  assets.filter((a) => a.replacesAssetId === assetId && a.status === 'PENDING_ACCEPTANCE')

/** Số lần còn thay được thiết bị cũ (số thiết bị của dòng trừ phần đang chờ nghiệm thu và các dòng khác đang chọn trong form) */
export function replacementsLeft(
  assets: ReplaceableAsset[],
  drafts: Pick<WorkReplacementDraft, 'key' | 'replacedAssetId'>[],
  assetId: string,
  exceptKey?: string,
) {
  const asset = assets.find((a) => a.assetId === assetId)
  if (!asset) return 0
  const chosen = drafts.filter((d) => d.replacedAssetId === assetId && d.key !== exceptKey).length
  return asset.quantity - pendingReplacements(assets, assetId).length - chosen
}

/** Lỗi từng dòng thay thế (khoá `key`), theo luật backend; rỗng là gửi được */
export function replacementDraftErrors(drafts: WorkReplacementDraft[], assets: ReplaceableAsset[]) {
  const errors: Record<string, string> = {}
  const serials = new Set<string>()
  for (const d of drafts) {
    const manufacturer = d.manufacturer.trim()
    const model = d.model.trim()
    const serial = d.serialNumber.trim()
    const key = `${manufacturer.toLowerCase()}\u0001${serial.toLowerCase()}`
    let problem: string | null = null
    if (!d.replacedAssetId) problem = 'Chọn thiết bị cũ được thay.'
    else if (!replaceableAssets(assets).some((a) => a.assetId === d.replacedAssetId))
      problem = 'Thiết bị cũ không còn hoạt động trên công trình, chọn lại.'
    else if (replacementsLeft(assets, drafts, d.replacedAssetId, d.key) < 1)
      problem = 'Thiết bị cũ này đã có thiết bị thay thế đang chờ khách nghiệm thu, không thay thêm được.'
    else if (!manufacturer || !model) problem = 'Chọn thiết bị mới.'
    else if (!serial) problem = 'Ghi serial của thiết bị mới.'
    else if ([manufacturer, model, serial].some((t) => t.length > REPLACEMENT_FIELD_MAX))
      problem = `Hãng, mẫu, serial tối đa ${REPLACEMENT_FIELD_MAX} ký tự.`
    else if (d.specifications.trim().length > REPLACEMENT_SPECIFICATIONS_MAX)
      problem = `Thông số tối đa ${REPLACEMENT_SPECIFICATIONS_MAX} ký tự.`
    else if (serials.has(key)) problem = `Serial ${serial} của ${manufacturer} đã ghi ở dòng khác.`
    if (manufacturer && serial) serials.add(key)
    if (problem) errors[d.key] = problem
  }
  return errors
}

/** Dòng gửi đi: đã bỏ khoảng trắng hai đầu, thông số trống thì null; thiết bị chọn từ danh mục kèm mã sản phẩm (bảo hành khi khách mua) */
export const replacementsBody = (drafts: WorkReplacementDraft[]): ReplacementRequest[] =>
  drafts.map((d) => ({
    replacedAssetId: d.replacedAssetId,
    manufacturer: d.manufacturer.trim(),
    model: d.model.trim(),
    serialNumber: d.serialNumber.trim(),
    specifications: d.specifications.trim() || null,
    ...(d.choice && d.choice !== 'same' ? { productId: d.choice } : {}),
  }))
