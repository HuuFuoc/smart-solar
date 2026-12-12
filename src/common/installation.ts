import type { Tone } from '@/components/common/ui/badge'

// Enum của dự án lắp đặt (Modules.Installations của backend), dùng chung cho mọi vai trò

/** Người đang xem dự án, quyết định màu của trạng thái */
export type InstallationViewer = 'customer' | 'technician' | 'staff'

export const INSTALLATION_STATUS_LABELS: Record<string, string> = {
  PENDING_ASSIGNMENT: 'Chờ xếp kỹ thuật viên',
  PENDING_TECHNICIAN_ACCEPTANCE: 'Chờ kỹ thuật viên nhận việc',
  SCHEDULED: 'Đã lên lịch lắp đặt',
  IN_PROGRESS: 'Đang lắp đặt',
  // Kỹ thuật viên đã báo hoàn thành, khách nghiệm thu hoặc yêu cầu làm lại trong ứng dụng (backend 7d27054)
  PENDING_CUSTOMER_ACCEPTANCE: 'Chờ khách nghiệm thu',
  REWORK_REQUIRED: 'Cần sửa lại',
  COMPLETED: 'Đã bàn giao',
  CANCELLED: 'Đã huỷ',
}

// Khách xem công trình của chính mình nên gọi là "bạn"
export const CUSTOMER_INSTALLATION_LABELS: Record<string, string> = {
  PENDING_ASSIGNMENT: 'Đang xếp kỹ thuật viên',
  PENDING_CUSTOMER_ACCEPTANCE: 'Chờ bạn nghiệm thu',
  REWORK_REQUIRED: 'Đang sửa lại theo yêu cầu',
}

// Đỏ là việc người xem phải làm: kỹ thuật viên thấy việc chờ nhận / cần sửa lại, quản lý thấy dự án chưa có kỹ thuật viên, khách
// thấy báo cáo hoàn thành chờ mình nghiệm thu (quản lý không nghiệm thu thay khách, chỉ trả về làm lại)
export const INSTALLATION_STATUS_TONES: Record<InstallationViewer, Record<string, Tone>> = {
  customer: {
    PENDING_ASSIGNMENT: 'info',
    PENDING_TECHNICIAN_ACCEPTANCE: 'info',
    SCHEDULED: 'ok',
    IN_PROGRESS: 'info',
    PENDING_CUSTOMER_ACCEPTANCE: 'danger',
    REWORK_REQUIRED: 'info',
    COMPLETED: 'neutral',
    CANCELLED: 'neutral',
  },
  technician: {
    PENDING_ASSIGNMENT: 'info',
    PENDING_TECHNICIAN_ACCEPTANCE: 'danger',
    SCHEDULED: 'ok',
    IN_PROGRESS: 'info',
    PENDING_CUSTOMER_ACCEPTANCE: 'info',
    REWORK_REQUIRED: 'danger',
    COMPLETED: 'neutral',
    CANCELLED: 'neutral',
  },
  staff: {
    PENDING_ASSIGNMENT: 'danger',
    PENDING_TECHNICIAN_ACCEPTANCE: 'info',
    SCHEDULED: 'ok',
    IN_PROGRESS: 'info',
    PENDING_CUSTOMER_ACCEPTANCE: 'info',
    REWORK_REQUIRED: 'info',
    COMPLETED: 'neutral',
    CANCELLED: 'neutral',
  },
}

/** Loại thiết bị đã lắp (assetType) */
export const ASSET_TYPES: Record<string, string> = {
  PANEL: 'Tấm pin',
  INVERTER: 'Inverter',
  BATTERY: 'Pin lưu trữ',
  METER: 'Đồng hồ điện',
  OTHER: 'Thiết bị khác',
}

// Kết quả từng lần nghiệm thu (acceptances[].decision). Lần đang chờ đã báo đỏ ở trạng thái dự án nên ở đây là info
export const ACCEPTANCE_DECISIONS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ nghiệm thu', tone: 'info' },
  ACCEPTED: { label: 'Đã nghiệm thu', tone: 'ok' },
  REWORK_REQUESTED: { label: 'Yêu cầu sửa lại', tone: 'neutral' },
}

/** Ai đóng lần nghiệm thu (acceptances[].decidedBy). CUSTOMER chỉ còn ở dữ liệu cũ (khách nghiệm thu trong ứng dụng) */
export const ACCEPTANCE_DECIDERS: Record<string, string> = {
  CUSTOMER: 'Khách hàng',
  STAFF: 'Quản lý',
}

// Kỹ thuật viên xem việc của chính mình nên gọi là "bạn"
export const TECHNICIAN_INSTALLATION_LABELS: Record<string, string> = {
  PENDING_TECHNICIAN_ACCEPTANCE: 'Chờ bạn nhận việc',
  SCHEDULED: 'Đã nhận, chờ lắp đặt',
}

/** Phân công của chính kỹ thuật viên đang xem (myAssignmentStatus) */
export const TECHNICIAN_ASSIGNMENT_STATUSES: Record<string, string> = {
  PENDING: 'Chờ bạn trả lời',
  ACCEPTED: 'Bạn đã nhận',
  DECLINED: 'Bạn đã từ chối',
  REPLACED: 'Đã giao người khác',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã huỷ',
}

// Vì sao kỹ thuật viên chưa bắt đầu lắp đặt được (startBlockedReason). null = không ghi lý do, chỉ khoá nút
export const START_BLOCKED_REASONS: Record<string, string | null> = {
  INSTALLATION_ASSIGNMENT_NOT_ACCEPTED: 'Nhận việc trước rồi mới bắt đầu lắp đặt được.',
  INSTALLATION_CONTRACT_NOT_PAID: 'Hợp đồng chưa đủ chữ ký của khách và quản lý hoặc chưa nhận tiền cọc.',
  INSTALLATION_SURVEY_NOT_VALID: 'Biên bản khảo sát chưa kết luận lắp được. Báo quản lý xử lý.',
  INSTALLATION_INVALID_STATE: null,
  INSTALLATION_TOO_EARLY_TO_START: 'Chưa tới ngày lắp đặt.',
  INSTALLATION_SCHEDULE_EXPIRED: 'Đã hết khung giờ lắp đặt. Báo quản lý xếp lại lịch trước khi bắt đầu.',
  INSTALLATION_CHECKLIST_INCOMPLETE: null,
}

/** Điều kiện bắt đầu thi công theo `startConditions.blockedReason`, cho quản lý / quản trị: thiếu gì và ai xử lý */
export const START_CONDITION_BLOCKERS: Record<string, { title: string; owner: string }> = {
  INSTALLATION_CONTRACT_NOT_PAID: {
    title: 'Hợp đồng chưa đủ hai chữ ký hoặc chưa nhận 30%',
    owner: 'Khách ký và trả 30%, quản lý ký xác nhận hợp đồng.',
  },
  INSTALLATION_SURVEY_NOT_VALID: {
    title: 'Biên bản khảo sát chưa kết luận lắp được',
    owner: 'Kỹ thuật viên khảo sát bổ sung biên bản; đã ký hợp đồng thì theo thủ tục thay đổi hợp đồng.',
  },
}

// Các khoá dưới đây chỉ quản lý / quản trị thấy (checklist, lịch sử phân công, nhật ký là dữ liệu nội bộ)

/** Trạng thái một lần phân công kỹ thuật viên (assignments[].status) */
export const ASSIGNMENT_STATUSES: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Chờ kỹ thuật viên nhận', tone: 'info' },
  ACCEPTED: { label: 'Kỹ thuật viên đã nhận', tone: 'ok' },
  DECLINED: { label: 'Kỹ thuật viên từ chối', tone: 'neutral' },
  REPLACED: { label: 'Đã đổi người hoặc đổi lịch', tone: 'neutral' },
  COMPLETED: { label: 'Đã hoàn thành', tone: 'neutral' },
  CANCELLED: { label: 'Đã huỷ', tone: 'neutral' },
}

// Tình trạng một mục checklist trước khi thi công. Mục bắt buộc còn PENDING thì kỹ thuật viên chưa bắt đầu được;
// SATISFIED là xác nhận của quản lý / quản trị, tài liệu không bắt buộc (backend 26cf594)
export const CHECKLIST_STATUSES = {
  pending: 'PENDING',
  satisfied: 'SATISFIED',
  notApplicable: 'NOT_APPLICABLE',
} as const

export const CHECKLIST_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chưa xong',
  SATISFIED: 'Đã đạt',
  NOT_APPLICABLE: 'Không áp dụng',
}

/**
 * Mục checklist mặc định của mỗi dự án (code); backend chỉ có tên tiếng Anh. `todo` hiện khi mục còn Chưa xong,
 * `done` khi đã Đạt
 */
export const CHECKLIST_ITEMS: Record<string, { title: string; todo: string; done: string }> = {
  FIRE_SAFETY_APPROVAL: {
    title: 'Kiểm tra an toàn PCCC',
    todo: 'Kiểm tra an toàn cháy nổ. Bổ sung hồ sơ thẩm định nếu công trình thuộc diện bắt buộc.',
    done: 'Đã kiểm tra an toàn cháy nổ. Bổ sung hồ sơ thẩm định nếu công trình thuộc diện bắt buộc.',
  },
  GRID_CONNECTION_APPROVAL: {
    title: 'Xác minh thủ tục thông báo và đấu nối điện',
    todo: 'Hoàn thành thủ tục pháp lý và đáp ứng yêu cầu đấu nối tương ứng với loại hệ thống.',
    done: 'Đã hoàn thành thủ tục pháp lý và đáp ứng yêu cầu đấu nối tương ứng với loại hệ thống.',
  },
  STRUCTURAL_ASSESSMENT: {
    title: 'Đánh giá an toàn kết cấu mái',
    todo: 'Xác minh khả năng chịu tải và điều kiện lắp đặt hệ thống.',
    done: 'Đã xác minh khả năng chịu tải và điều kiện lắp đặt hệ thống.',
  },
}

/** Loại sự kiện trong nhật ký dự án (events[].eventType) */
export const INSTALLATION_EVENT_TYPES: Record<string, string> = {
  PROJECT_CREATED: 'Tạo dự án từ hợp đồng',
  TECHNICIAN_ASSIGNED: 'Phân công kỹ thuật viên',
  TECHNICIAN_REASSIGNED: 'Đổi kỹ thuật viên',
  RESCHEDULED: 'Đổi lịch thi công',
  ASSIGNMENT_ACCEPTED: 'Kỹ thuật viên nhận việc',
  ASSIGNMENT_DECLINED: 'Kỹ thuật viên từ chối việc',
  PROJECT_STARTED: 'Bắt đầu thi công',
  // Chỉ còn ở nhật ký dự án cũ (bước xác nhận an toàn đã bỏ từ backend 59ee16b)
  SITE_SAFETY_CONFIRMED: 'Kỹ thuật viên xác nhận công trình an toàn',
  SITE_SAFETY_ISSUE_REPORTED: 'Kỹ thuật viên báo công trình chưa an toàn hoặc khác khảo sát',
  EVIDENCE_ADDED: 'Thêm ảnh nghiệm thu',
  ASSETS_REGISTERED: 'Ghi thiết bị đã lắp',
  ASSET_CORRECTED: 'Sửa thiết bị đã ghi',
  ASSET_REMOVED: 'Xoá thiết bị ghi nhầm',
  MATERIAL_RECORDED: 'Ghi vật tư đã dùng',
  MATERIAL_CORRECTED: 'Sửa số vật tư đã dùng',
  MATERIAL_REMOVED: 'Bỏ số vật tư đã ghi',
  COMPLETION_REPORTED: 'Gửi báo cáo hoàn thành',
  INTERNALLY_ACCEPTED: 'Quản lý nghiệm thu nội bộ (cách trước 19/11)',
  CUSTOMER_ACCEPTED: 'Khách nghiệm thu',
  REWORK_REQUESTED: 'Khách yêu cầu làm lại',
  RETURNED_TO_REWORK: 'Quản lý trả về làm lại',
  CHECKLIST_UPDATED: 'Cập nhật checklist',
  PROJECT_CANCELLED: 'Huỷ dự án',
  EQUIPMENT_SUBSTITUTION_APPROVED: 'Duyệt thiết bị khác hợp đồng',
  EQUIPMENT_SUBSTITUTION_CUSTOMER_APPROVED: 'Khách đồng ý thiết bị khác hợp đồng (cách cũ)',
}
