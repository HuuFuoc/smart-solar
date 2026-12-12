import type { PanelSelection } from '@/features/after-sales/panelCoverageRules'
import type { PackageDisclosureView, PanelAssetView } from '@/types/res/customerAfterSalesRes'

// Công bố tấm pin đang mang đi sửa khi khách mua gói theo tấm pin (backend eaea35b, PackageDisclosures.cs). Tấm đang ở xưởng / hãng
// vẫn mua được nhưng khách phải đọc bản công bố và tự tick đồng ý; FE không bao giờ tự đồng ý thay khách. Token là SHA-256 của đúng
// nội dung đã hiện: tình trạng tấm hay lựa chọn đổi thì token đổi và phải đồng ý lại. Không import giá trị qua "@/" để chạy được
// bằng node --test

/** Lỗi mua gói kèm bản công bố mới trong `details`: hiện lại bản đó, bỏ đồng ý cũ */
export const DISCLOSURE_ERROR_CODES: readonly string[] = [
  'SERVICE_PACKAGE_DISCLOSURE_ACKNOWLEDGEMENT_REQUIRED',
  'SERVICE_PACKAGE_DISCLOSURE_CHANGED',
]

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Đọc bản công bố trong `details` của lỗi 409; không đúng dạng thì null */
export function disclosureFromError(error: unknown): PackageDisclosureView | null {
  if (!isRecord(error) || typeof error.code !== 'string' || !DISCLOSURE_ERROR_CODES.includes(error.code)) return null
  const d = error.details
  if (!isRecord(d) || !Array.isArray(d.devices) || typeof d.contractId !== 'string') return null
  return {
    contractId: d.contractId,
    contractNumber: typeof d.contractNumber === 'string' ? d.contractNumber : null,
    devices: d.devices.filter(isRecord) as unknown as PackageDisclosureView['devices'],
    version: typeof d.version === 'string' ? d.version : null,
    disclosureToken: typeof d.disclosureToken === 'string' ? d.disclosureToken : null,
    acknowledgementStatement: typeof d.acknowledgementStatement === 'string' ? d.acknowledgementStatement : null,
    acknowledgementRequired: d.acknowledgementRequired === true,
  }
}

const availableFor = (panel: Pick<PanelAssetView, 'coverage'>, kind: string) =>
  panel.coverage.find((c) => c.kind === kind)?.availableUnits ?? 0

/**
 * Tấm đang mang đi sửa nằm trong lựa chọn sẽ gửi đi. Mua theo số tấm mặc định thì backend lấy mọi tấm còn mua được của loại gói;
 * chọn từng tấm thì chỉ các tấm đã chọn. Rỗng là không cần công bố
 */
export function offSiteSelection(
  panels: Pick<PanelAssetView, 'assetId' | 'coverage' | 'offSite'>[],
  kind: string,
  mode: 'DEFAULT' | 'PICK',
  selection: PanelSelection,
): string[] {
  return panels
    .filter((p) => p.offSite && (mode === 'DEFAULT' ? availableFor(p, kind) > 0 : (selection[p.assetId] ?? 0) > 0))
    .map((p) => p.assetId)
    .sort()
}

/** Khoá của một lựa chọn tấm pin, không phụ thuộc thứ tự */
export const selectionKey = (assetIds: readonly string[]) => [...assetIds].sort().join(',')

/** Đồng ý khách đã tick: gắn với đúng token và đúng lựa chọn lúc tick */
export type DisclosureConsent = { token: string; key: string } | null

/** Đồng ý còn dùng được: cùng token của bản công bố đang hiện và cùng lựa chọn tấm pin */
export const consentValid = (consent: DisclosureConsent, disclosure: PackageDisclosureView | null, key: string) =>
  consent !== null &&
  disclosure !== null &&
  disclosure.disclosureToken !== null &&
  consent.token === disclosure.disclosureToken &&
  consent.key === key

/** Có phải chặn mua tới khi khách đồng ý không */
export const disclosureBlocks = (disclosure: PackageDisclosureView | null, consent: DisclosureConsent, key: string) =>
  disclosure !== null && disclosure.acknowledgementRequired && !consentValid(consent, disclosure, key)

/** Tình trạng sửa của tấm đang mang đi (repairStatus) */
export const OFF_SITE_REPAIR_STATUSES: Record<string, string> = {
  AWAITING_PICKUP_ACKNOWLEDGEMENT: 'Đã mang đi, chờ bạn xác nhận phiếu nhận',
  UNDER_REPAIR: 'Đang kiểm tra, sửa chữa',
  REPAIRED_AWAITING_RETURN: 'Đã sửa xong, chờ trả về công trình',
}

export const offSiteRepairStatusLabel = (status: string | null) =>
  (status && OFF_SITE_REPAIR_STATUSES[status]) || 'Không xác định'

/** Vì sao tấm pin không mua gói được (excludedPanels[].reason) */
export const EXCLUDED_PANEL_REASONS: Record<string, string> = {
  NON_OPERATIONAL: 'Không hoạt động',
  PENDING_ACCEPTANCE: 'Thiết bị thay chờ nghiệm thu',
  REPLACED: 'Đã được thay',
  NOT_REPAIRED: 'Không sửa được',
  REPLACEMENT_APPROVED: 'Đã duyệt thay thiết bị',
}

export const excludedPanelReasonLabel = (reason: string | null | undefined) =>
  (reason && EXCLUDED_PANEL_REASONS[reason]) || 'Không xác định'
