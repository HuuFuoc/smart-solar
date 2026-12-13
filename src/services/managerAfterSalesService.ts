import type {
  AssetCorrectionRequest,
  AssignTaskRequest,
  CancellationDecisionRequest,
  CoverageRequest,
  DecisionRequest,
  DisputeReviewRequest,
  DuplicateRequest,
  OffSiteOutcomeRequest,
  OffSiteTrackingRequest,
  ReplacementApprovalRequest,
  ScheduleVisitRequest,
  StopWorkRequest,
} from '@/types/req/managerAfterSalesReq'
import type { EquipmentPage, EquipmentRecordView, PickupReceiptView } from '@/types/res/equipmentPickupRes'
import type { AfterSalesReasonRequest } from '@/types/req/customerAfterSalesReq'
import type {
  InstalledAssetView,
  ServiceEvidenceUrlView,
  ServiceRequestSummary,
  ServiceRequestView,
} from '@/types/res/customerAfterSalesRes'
import type { BundledPackageView, SalesAssigneeView, StaffSubscriptionView } from '@/types/res/managerAfterSalesRes'
import type { PagedResult } from '@/types/res/paymentPlanRes'
import type { SalesTaskView } from '@/types/res/salesAfterSalesRes'
import { get, post, put } from '@/services/api/client'
import { ENDPOINTS } from '@/services/api/endpoints'
import { listUsers } from '@/services/adminUserService'

// Yêu cầu bảo hành, sửa chữa, bảo trì phía quản lý và quản trị (backend cho MANAGER, ADMIN)

const api = ENDPOINTS.managerAfterSales

/** Mọi yêu cầu, mọi trạng thái */
export function listRequests() {
  return get<ServiceRequestSummary[]>(api.requests)
}

export function getRequest(requestId: string) {
  return get<ServiceRequestView>(api.request(requestId))
}

/** Link xem ảnh của yêu cầu, ký sẵn và hết hạn sau vài phút */
export function getEvidenceUrl(requestId: string, evidenceId: string) {
  return get<ServiceEvidenceUrlView>(api.evidenceUrl(requestId, evidenceId), { params: { disposition: 'inline' } })
}

/** Xếp buổi hẹn (hoặc đổi buổi chưa bắt đầu, khi đó bắt buộc lý do). Gửi revision của yêu cầu để không ghi đè */
export function scheduleVisit(requestId: string, body: ScheduleVisitRequest) {
  return post<ServiceRequestView>(api.visits(requestId), body)
}

/** Ai chịu chi phí từng hạng mục; hạng mục khách trả tiền sẽ sang kinh doanh báo giá */
export function decideCoverage(requestId: string, body: CoverageRequest) {
  return post<ServiceRequestView>(api.coverage(requestId), body)
}

/** Khách không đồng ý kết quả: bắt làm lại, hoặc giữ kết quả. Bắt buộc ghi lời giải thích cho khách */
export function reviewDispute(requestId: string, body: DisputeReviewRequest) {
  return post<ServiceRequestView>(api.disputeReview(requestId), body)
}

/** Khách xin huỷ việc đã trả tiền: đồng ý hoặc từ chối */
export function decideCancellation(requestId: string, body: CancellationDecisionRequest) {
  return post<ServiceRequestView>(api.cancellationDecision(requestId), body)
}

/**
 * Duyệt / từ chối hỗ trợ của gói thiên tai (claim SUBMITTED hoặc RECONSIDERATION_REQUESTED). Từ chối bắt buộc lý do. Không
 * có revision: hai người cùng quyết định thì người sau nhận AFTER_SALES_INVALID_STATE
 */
export function decideClaim(requestId: string, body: DecisionRequest) {
  return post<ServiceRequestView>(api.claimDecision(requestId), body)
}

/** Đóng yêu cầu thành CLOSED_DUPLICATE, gắn với yêu cầu gốc cùng công trình (backend kiểm cùng công trình, chưa trả tiền) */
export function markDuplicate(requestId: string, body: DuplicateRequest) {
  return post<ServiceRequestView>(api.duplicate(requestId), body)
}

/** Dừng ngoại lệ việc đã bắt đầu, lý do bắt buộc */
export function stopWork(requestId: string, body: StopWorkRequest) {
  return post<ServiceRequestView>(api.stop(requestId), body)
}

/** Bảo trì lẻ Smart Solar không thực hiện được: huỷ yêu cầu. Lý do bắt buộc */
export function markNotFulfilled(requestId: string, body: AfterSalesReasonRequest) {
  return post<ServiceRequestView>(api.notFulfilled(requestId), body)
}

/** Sửa thông tin thiết bị đã lắp: ô null giữ nguyên, lý do bắt buộc; backend ghi giá trị cũ và mới vào lịch sử */
export function correctAsset(assetId: string, body: AssetCorrectionRequest) {
  return put<InstalledAssetView>(api.asset(assetId), body)
}

/** Tài khoản kinh doanh đang hoạt động để giao việc, đọc từ GET /admin/users (chỉ quản trị gọi được) */
// shortcut: một trang 100 tài khoản kinh doanh; nhiều hơn thì cần ô tìm theo tên
export async function listSalesAssignees(): Promise<SalesAssigneeView[]> {
  const page = await listUsers({ role: 'SALES', status: 'ACTIVE', pageSize: 100, sort: 'name', direction: 'asc' })
  return page.items.map((u) => ({ userId: u.id, fullName: u.fullName }))
}

/** Hàng việc của kinh doanh; không truyền `status` là mọi trạng thái */
export function listTasks(status?: string) {
  return get<SalesTaskView[]>(api.tasks, { params: status ? { status } : undefined })
}

/** Giao việc chưa ai nhận, hoặc giao lại việc đã có người (bắt buộc lý do). Người nhận phải là kinh doanh đang hoạt động */
export function assignTask(taskId: string, body: AssignTaskRequest) {
  return post<SalesTaskView>(api.assignTask(taskId), body)
}

/** Ngày kích hoạt bảo hành hãng của thiết bị (ISO kèm múi giờ, không ở tương lai) + tài liệu PROJECT_DOCUMENT đã xác minh */
export type WarrantyActivationBody = { activatedAt: string; evidenceFileId: string; reason: string }

/** Ghi một lần, không sửa được. Hạn bảo hành = ngày kích hoạt + số tháng của danh mục */
export function recordWarrantyActivation(assetId: string, body: WarrantyActivationBody) {
  return post<InstalledAssetView>(api.warrantyActivation(assetId), body)
}

/** Bộ lọc của danh sách gói đi kèm hợp đồng; `status` rỗng là mọi trạng thái. Trang đánh số từ 1, phân trang ở server */
export type BundledPackageQuery = { status?: string; page: number; pageSize: number }

/** Gói đi kèm hợp đồng lắp đặt, mới nhất trước (backend 763cb0b, quản lý và quản trị) */
export function listBundledPackages({ status, page, pageSize }: BundledPackageQuery) {
  return get<PagedResult<BundledPackageView>>(api.bundledPackages, {
    params: { status: status || undefined, page, pageSize },
  })
}

/**
 * Đối soát lại một gói đang chờ đối soát, sau khi đã sửa sổ thiết bị đã lắp. Không có body. Backend chỉ tạo kỳ gói khi mọi điều kiện
 * đúng (đã trả đủ, đã bàn giao, số tấm pin đang hoạt động bằng số trong hợp đồng); không đổi số tiền nào. Trả trạng thái mới của gói;
 * gói không còn chờ đối soát thì 409 AFTER_SALES_INVALID_STATE
 */
export function reconcileBundledPackage(commitmentId: string) {
  return post<BundledPackageView>(api.reconcileBundledPackage(commitmentId))
}

/** Số theo dõi của hãng / xưởng và ngày dự kiến trả; gửi kèm revision của phiếu */
export function updatePickupTracking(receiptId: string, body: OffSiteTrackingRequest) {
  return put<PickupReceiptView>(api.pickupTracking(receiptId), body)
}

/** REPAIRED: thiết bị đã về, chờ lắp lại. NOT_REPAIRED: kèm tài liệu của hãng / xưởng và nơi giữ thiết bị cũ, tự chuyển sang thay thế */
export function recordPickupOutcome(pickupItemId: string, body: OffSiteOutcomeRequest) {
  return post<PickupReceiptView>(api.pickupOutcome(pickupItemId), body)
}

/** Đăng ký thiết bị thay thế (chỉ ghi thiết bị, không duyệt; 9b9a1c5), kèm tài liệu của hãng */
export function approvePickupReplacement(pickupItemId: string, body: ReplacementApprovalRequest) {
  return post<PickupReceiptView>(api.pickupReplacement(pickupItemId), body)
}

/** Thiết bị đã có quyết định đã về công ty, sẵn sàng trả; gọi lại không đổi gì */
export function markPickupReadyForReturn(pickupItemId: string) {
  return post<PickupReceiptView>(api.pickupReadyForReturn(pickupItemId))
}

// shortcut: đọc tối đa 10 trang (1000 thiết bị), công trình lớn hơn thì cần tìm theo serial
const EQUIPMENT_PAGE_SIZE = 100
const EQUIPMENT_MAX_PAGES = 10

// shortcut: đọc tối đa 5 trang (500 kỳ gia hạn) của một công trình, đủ cho số tấm pin của một công trình hiện nay
const SUBSCRIPTION_PAGE_SIZE = 100
const SUBSCRIPTION_MAX_PAGES = 5

/** Bộ lọc gói khách đã mua; chuỗi rỗng là không lọc. Trang đánh số từ 1, phân trang ở server */
export type StaffSubscriptionQuery = {
  projectId?: string
  kind?: string
  status?: string
  page: number
  pageSize: number
}

/** Gói khách đã mua (mua riêng và gói đi kèm đã tạo), mới nhất trước; chỉ đọc, quản lý và quản trị */
export function listStaffSubscriptions({ projectId, kind, status, page, pageSize }: StaffSubscriptionQuery) {
  return get<PagedResult<StaffSubscriptionView>>(api.subscriptions, {
    params: { projectId: projectId || undefined, kind: kind || undefined, status: status || undefined, page, pageSize },
  })
}

/** Một gói khách đã mua; gói bảo trì có thêm các lượt bảo trì */
export function getStaffSubscription(subscriptionId: string) {
  return get<StaffSubscriptionView>(api.subscription(subscriptionId))
}

/** Mọi kỳ gia hạn bảo hành của một công trình, mọi trạng thái; backend lọc và xếp mới nhất trước */
export async function listProjectWarrantyExtensions(projectId: string) {
  const rows: StaffSubscriptionView[] = []
  for (let page = 1; page <= SUBSCRIPTION_MAX_PAGES; page++) {
    const result = await listStaffSubscriptions({
      projectId,
      kind: 'WARRANTY_EXTENSION',
      page,
      pageSize: SUBSCRIPTION_PAGE_SIZE,
    })
    rows.push(...result.items)
    if (page >= result.totalPages) break
  }
  return rows
}

/** Mọi thiết bị của công trình của yêu cầu, kèm hạn bảo hành và trạng thái đang mang đi sửa */
export async function listRequestEquipment(requestId: string) {
  const rows: EquipmentRecordView[] = []
  for (let page = 1; page <= EQUIPMENT_MAX_PAGES; page++) {
    const result = await get<EquipmentPage>(ENDPOINTS.staffEquipment.list, {
      params: { requestId, page, pageSize: EQUIPMENT_PAGE_SIZE },
    })
    rows.push(...result.items)
    if (page >= result.totalPages) break
  }
  return rows
}
