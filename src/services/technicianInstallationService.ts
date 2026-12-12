import type {
  AcceptAssignmentRequest,
  AssetsRequest,
  CompletionReportRequest,
  DeclineAssignmentRequest,
  EvidenceRequest,
  InstallationAssetCorrectionRequest,
  MaterialCorrectionRequest,
  MaterialUsageRequest,
  SerialBatchRequest,
  SiteSafetyCheckRequest,
} from '@/types/req/technicianInstallationsReq'
import type {
  ContractedEquipmentView,
  EvidenceDisposition,
  InstallationEvidenceFileView,
  InstallationEvidenceUrlView,
} from '@/types/res/customerInstallationsRes'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'
import { del, get, post, put } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'

// Công trình lắp đặt của kỹ thuật viên phụ trách. Mọi thao tác trả về view mới của công trình
// Chỉ kỹ thuật viên của phân công đang hiệu lực mới làm được; người khác nhận 404 INSTALLATION_PROJECT_NOT_FOUND

const { technicianInstallations: api } = ENDPOINTS

/** Công trình đang được giao, đã nhận hoặc đã hoàn thành */
export function listMyInstallations() {
  return get<InstallationTechnicianView[]>(api.base)
}

export function getMyInstallation(projectId: string) {
  return get<InstallationTechnicianView>(api.byId(projectId))
}

/** Phân công PENDING → ACCEPTED. Đã qua khung giờ được giao thì 409 INSTALLATION_INVALID_STATE */
export function acceptInstallation(projectId: string, body: AcceptAssignmentRequest) {
  return post<InstallationTechnicianView>(api.accept(projectId), body)
}

/** Lý do bắt buộc (tối đa 500 ký tự), quản lý thấy lý do. Việc đã nhận thì không từ chối được */
export function declineInstallation(projectId: string, body: DeclineAssignmentRequest) {
  return post<InstallationTechnicianView>(api.decline(projectId), body)
}

/**
 * SCHEDULED → IN_PROGRESS. Kèm xác nhận tại công trình (an toàn, khớp khảo sát) thì ghi luôn xác nhận cho phân công hiện tại; sau khi
 * đã báo sự cố thì `note` (cách đã xử lý) bắt buộc. Không gửi thân lệnh thì cần xác nhận đã ghi trước đó
 */
export function startInstallation(projectId: string, confirmation?: { note: string | null }) {
  return post<InstallationTechnicianView>(
    api.start(projectId),
    confirmation ? { siteSafe: true, matchesSurvey: true, note: confirmation.note } : undefined,
  )
}

/** Báo công trình chưa an toàn / khác khảo sát (ghi chú bắt buộc, tối đa 10 ảnh INSTALLATION_EVIDENCE), hoặc đánh giá lại là an toàn */
export function recordSafetyCheck(projectId: string, body: SiteSafetyCheckRequest) {
  return post<InstallationTechnicianView>(api.safetyCheck(projectId), body)
}

// Gắn ảnh đã VERIFIED do chính kỹ thuật viên tải lên (uploadFile, mục đích INSTALLATION_EVIDENCE). Chỉ khi đang thi công
// hoặc sửa lại; mỗi tệp gắn một lần (409 FILE_ALREADY_LINKED). Backend cắt chú thích quá 300 ký tự
export function addInstallationEvidence(projectId: string, body: EvidenceRequest) {
  return post<InstallationTechnicianView>(api.evidence(projectId), body)
}

/** Thông tin ảnh thi công, không có vị trí lưu trữ */
export function listInstallationEvidence(projectId: string) {
  return get<InstallationEvidenceFileView[]>(api.evidence(projectId))
}

/** URL ký sẵn cho một ảnh, sống ngắn: xin khi sắp hiện ảnh, không lưu, không ghi log */
export function getInstallationEvidenceUrl(projectId: string, evidenceId: string, disposition: EvidenceDisposition) {
  return get<InstallationEvidenceUrlView>(api.evidenceUrl(projectId, evidenceId), { params: { disposition } })
}

/**
 * 1 đến 500 thiết bị một lần. Serial trùng (cùng hãng) thì 409 INSTALLATION_DUPLICATE_SERIAL. `idempotencyKey`: một khoá cho
 * một lần bấm Lưu, gửi lại đúng khoá + thân lệnh khi lỗi mạng thì backend không ghi trùng
 */
export function registerInstallationAssets(projectId: string, body: AssetsRequest, idempotencyKey: string) {
  return post<InstallationTechnicianView>(api.assets(projectId), body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

/**
 * Một danh sách hoặc một dãy serial của một sản phẩm, tối đa 500 serial, mỗi serial thành một thiết bị số lượng 1. Tất cả hoặc
 * không: một serial lỗi / trùng / vượt số hợp đồng thì không lưu gì. Cùng khoá + cùng thân lệnh thì backend trả lại kết quả cũ
 */
export function registerSerialBatch(projectId: string, body: SerialBatchRequest, idempotencyKey: string) {
  return post<InstallationTechnicianView>(api.serialBatch(projectId), body, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

/** Sửa một dòng thiết bị ghi nhầm: gửi đủ giá trị mới, không gửi bảo hành (theo danh mục) */
export function correctInstallationAsset(projectId: string, assetId: string, body: InstallationAssetCorrectionRequest) {
  return put<InstallationTechnicianView>(api.asset(projectId, assetId), body)
}

/** Xoá dòng ghi nhầm; dòng đã có lịch sử sau bán thì 409 INSTALLATION_ASSET_PROTECTED */
export function removeInstallationAsset(projectId: string, assetId: string, revision: number, reason: string) {
  return del<InstallationTechnicianView>(api.asset(projectId, assetId), { params: { revision, reason } })
}

/** Hợp đồng so với thiết bị đã lắp và vật tư đã dùng; tải không ghi gì */
export function getContractedEquipment(projectId: string) {
  return get<ContractedEquipmentView>(api.contractedEquipment(projectId))
}

/** Ghi lần đầu số vật tư đã dùng (mỗi vật tư một bản ghi); ghi lần hai thì 409 INSTALLATION_MATERIAL_ALREADY_RECORDED */
export function recordMaterial(projectId: string, body: MaterialUsageRequest) {
  return post<ContractedEquipmentView>(api.materials(projectId), body)
}

export function correctMaterial(projectId: string, materialUsageId: string, body: MaterialCorrectionRequest) {
  return put<ContractedEquipmentView>(api.material(projectId, materialUsageId), body)
}

/** Bỏ bản ghi: vật tư về lại "chưa ghi" */
export function removeMaterial(projectId: string, materialUsageId: string, revision: number, reason: string) {
  return del<ContractedEquipmentView>(api.material(projectId, materialUsageId), { params: { revision, reason } })
}

/** IN_PROGRESS / REWORK_REQUIRED → PENDING_CUSTOMER_ACCEPTANCE. Cần ảnh của lượt hiện tại, tấm pin và inverter */
export function reportInstallationCompletion(projectId: string, body: CompletionReportRequest) {
  return post<InstallationTechnicianView>(api.completionReport(projectId), body)
}
