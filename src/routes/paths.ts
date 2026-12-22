// Mọi đường dẫn của app, mỗi portal một nhóm
export const ROUTES = {
  // Công khai và xác thực
  home: '/',
  comingSoon: '/coming-soon',
  /** Danh mục sản phẩm công khai (GET /api/products) */
  products: '/products',
  product: '/products/:id',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  verifyEmail: '/verify-email',
  forbidden: '/403',
  /** ReturnUrl / CancelUrl của PayOS do backend cấu hình; chỉ chuyển khách về trang đã mở link thanh toán */
  paymentReturn: '/payments/return',
  paymentCancel: '/payments/cancel',
  /** Cùng vai trò như hai đường trên: backend đã deploy đặt ReturnUrl / CancelUrl là /return, /cancel */
  payosReturn: '/return',
  payosCancel: '/cancel',
  /** Chỉ có ở dev */
  styleguide: '/styleguide',

  customer: {
    home: '/customer',
    dashboard: '/customer/dashboard',
    assessment: '/customer/assessment',
    /** Yêu cầu khảo sát đã gửi: đặt / đổi / huỷ giờ */
    requests: '/customer/requests',
    /** Đặt khảo sát tại công trình cho một địa điểm, không qua đánh giá sơ bộ */
    directBooking: '/customer/requests/new',
    request: '/customer/requests/:id',
    /** Công trình lắp đặt: tiến độ, ảnh thi công, nghiệm thu, bàn giao */
    projects: '/customer/projects',
    project: '/customer/projects/:id',
    /** Hợp đồng lắp đặt: ký (gửi bản ký tay), thanh toán PayOS */
    contracts: '/customer/contracts',
    contract: '/customer/contracts/:id',
    /** Ký trên ứng dụng: theo dõi, tải bản cuối, trả lời yêu cầu ký lại; kèm bảng bảo hành chi tiết */
    contractSigning: '/customer/contracts/:id/signing',
    /** Gói bảo vệ thiên tai, bảo trì định kỳ: mua, thanh toán PayOS, huỷ trước khi hiệu lực, đặt lượt bảo trì */
    packages: '/customer/packages',
    /** Thông báo trong ứng dụng của bảo hành, sửa chữa, gói dịch vụ */
    notifications: '/customer/notifications',
    /** Bảo hành, sửa chữa, bảo trì lẻ: yêu cầu đã gửi */
    afterSales: '/customer/after-sales',
    afterSalesRequest: '/customer/after-sales/:id',
    products: '/customer/products',
    product: '/customer/products/:id',
  },

  ops: {
    home: '/ops',
    dashboard: '/ops/dashboard',
    surveys: '/ops/surveys',
    /** Tab "Của tôi" có đường dẫn riêng để menu đánh dấu đúng */
    surveysMine: '/ops/surveys/mine',
    survey: '/ops/surveys/:id',
    /** Danh sách mọi hợp đồng (chỉ đọc) */
    contracts: '/ops/contracts',
    /** Một phiên bản hợp đồng lắp đặt, chỉ xem */
    contract: '/ops/contracts/:id',
    contractSigning: '/ops/contracts/:id/signing',
    /** Bàn thu tiền (chỉ xem với kinh doanh): dùng chung trang với quản lý / quản trị */
    payments: '/ops/payments',
    /** Việc báo giá sửa chữa, bảo trì, việc nhắc khách; chi tiết theo mã yêu cầu */
    afterSales: '/ops/after-sales',
    afterSalesRequest: '/ops/after-sales/:id',
    products: '/ops/products',
    product: '/ops/products/:id',
  },

  tech: {
    home: '/tech',
    /** Tổng quan việc của kỹ thuật viên: lịch tuần này, việc tiếp theo */
    dashboard: '/tech/dashboard',
    /** Lịch khảo sát được phân công */
    jobs: '/tech/jobs',
    job: '/tech/jobs/:id',
    /** Một lịch trong khu vực đang chờ người nhận (chưa là việc của mình) */
    openJob: '/tech/jobs/open/:id',
    /** Công trình lắp đặt quản lý giao */
    installations: '/tech/installations',
    installation: '/tech/installations/:id',
    /** Hợp đồng đã ký của công trình mình khảo sát: ghi ngày thi công đã thống nhất với khách */
    installationSchedules: '/tech/installation-schedules',
    /** Danh sách mọi hợp đồng (chỉ đọc); hợp đồng 30/70 của công trình mình khảo sát thì thu tiền và tải trang ký ở đây */
    contracts: '/tech/contracts',
    contract: '/tech/contracts/:id',
    contractSigning: '/tech/contracts/:id/signing',
    /** Bổ sung thông tin hợp đồng và hoàn tất để ký (chỉ người đã khảo sát) */
    contractReview: '/tech/contracts/:id/technical-review',
    /** Buổi hẹn bảo hành, sửa chữa, bảo trì; chi tiết theo mã buổi hẹn */
    afterSales: '/tech/after-sales',
    afterSalesVisit: '/tech/after-sales/:id',
    /**
     * Mua thiết bị thay thế (backend dc7dc5a): báo giá theo mã yêu cầu khảo sát của lần mua, không có lịch khảo sát. `?buoi=` là buổi hẹn
     * đã mở lần mua, để quay lại
     */
    replacementPurchase: '/tech/after-sales/replacement-purchases/:id',
    schedule: '/tech/schedule',
    products: '/tech/products',
    product: '/tech/products/:id',
  },

  manage: {
    home: '/manage',
    /** Tổng quan thi công và việc chờ quản lý */
    dashboard: '/manage/dashboard',
    /** Cấu hình lịch + lịch ngày của kỹ thuật viên (quản lý dùng chung trang với quản trị) */
    technicians: '/manage/technicians',
    technician: '/manage/technicians/:id',
    products: '/manage/products',
    product: '/manage/products/:id',
    /** Dự án thi công + hợp đồng chờ tạo dự án (quản lý dùng chung trang với quản trị) */
    installations: '/manage/installations',
    installation: '/manage/installations/:id',
    /** Danh sách mọi hợp đồng, lọc và tìm ở server */
    contracts: '/manage/contracts',
    /** Một phiên bản hợp đồng: soạn, phát hành, gửi ký, duyệt bản ký, xác nhận tiền mặt (dùng chung trang với quản trị) */
    contract: '/manage/contracts/:id',
    contractSigning: '/manage/contracts/:id/signing',
    /** Hợp đồng chờ quản lý ký xác nhận (Business V4) */
    contractReviews: '/manage/contract-reviews',
    contractReview: '/manage/contract-reviews/:id',
    /** Lịch thi công kỹ thuật viên đã thống nhất với khách: cần hẹn lại, xác nhận lại, huỷ */
    installationSchedules: '/manage/installation-schedules',
    /** Yêu cầu bảo hành, sửa chữa, bảo trì (quản lý dùng chung trang với quản trị) */
    afterSales: '/manage/after-sales',
    afterSalesRequest: '/manage/after-sales/:id',
    /** Gói dịch vụ đi kèm hợp đồng lắp đặt: trạng thái, đối soát lại khi số tấm pin đã lắp khác hợp đồng */
    bundledPackages: '/manage/bundled-packages',
    /** Gói khách đã mua (mua riêng và gói đi kèm đã tạo), chỉ đọc */
    subscriptions: '/manage/subscriptions',
    /** Xếp kỹ thuật viên cho công trình chưa có người nhận lịch (quản lý dùng chung trang với quản trị) */
    dispatch: '/manage/dispatch',
    dispatchRequest: '/manage/dispatch/:id',
    /** Hàng việc sau bán của kinh doanh: xem, lọc (quản lý dùng chung trang với quản trị) */
    salesTasks: '/manage/sales-tasks',
    /** Bàn thu tiền và sổ tiền chưa áp: quản lý chỉ xem, kinh doanh / quản trị xác nhận tiền mặt */
    payments: '/manage/payments',
    /** Phiếu thu tiền mặt kỹ thuật viên gửi: hàng chờ xác nhận, chi tiết theo mã phiếu (dùng chung trang với quản trị) */
    businessReadiness: '/manage/business-readiness',
    diagnosticFaults: '/manage/diagnostic-faults',
    /** Chính sách bảo hành: quản lý đọc và kích hoạt */
    warrantyPolicies: '/manage/warranty-policies',
  },

  admin: {
    home: '/admin',
    dashboard: '/admin/dashboard',
    users: '/admin/users',
    user: '/admin/users/:id',
    technicians: '/admin/technicians',
    technician: '/admin/technicians/:id',
    products: '/admin/products',
    product: '/admin/products/:id',
    installations: '/admin/installations',
    installation: '/admin/installations/:id',
    contracts: '/admin/contracts',
    /** Một phiên bản hợp đồng: soạn, phát hành, gửi ký, duyệt bản ký, xác nhận tiền mặt */
    contract: '/admin/contracts/:id',
    contractSigning: '/admin/contracts/:id/signing',
    installationSchedules: '/admin/installation-schedules',
    payments: '/admin/payments',
    packages: '/admin/packages',
    /** Gói dịch vụ đi kèm hợp đồng lắp đặt (cùng trang với quản lý) */
    bundledPackages: '/admin/bundled-packages',
    subscriptions: '/admin/subscriptions',
    afterSales: '/admin/after-sales',
    afterSalesRequest: '/admin/after-sales/:id',
    /** Cấu hình còn thiếu cho duyệt kỹ thuật, ký trên ứng dụng, bảo hành theo mã lỗi */
    businessReadiness: '/admin/business-readiness',
    contractSignatories: '/admin/contract-signatories',
    diagnosticFaults: '/admin/diagnostic-faults',
    warrantyPolicies: '/admin/warranty-policies',
    dispatch: '/admin/dispatch',
    dispatchRequest: '/admin/dispatch/:id',
    settings: '/admin/settings',
    /** Khu vực phục vụ: phường, xã của khu, kỹ thuật viên thuộc khu */
    zones: '/admin/zones',
    zone: '/admin/zones/:id',
    /** Thời hạn bảo hành lắp đặt / sửa chữa cho kinh doanh chọn */
    warrantyOptions: '/admin/warranty-options',
    /** Hàng việc sau bán của kinh doanh: giao / giao lại */
    salesTasks: '/admin/sales-tasks',
    /** Báo cáo thu tiền và hoạt động sau bán, xuất CSV */
    reports: '/admin/reports',
    /** Kho tri thức của chatbot; chi tiết theo mã tài liệu */
    knowledgeBase: '/admin/knowledge-base',
    knowledgeDocument: '/admin/knowledge-base/:id',
    /** Chi phí của trợ lý (sổ chi phí, ngân sách, giới hạn) */
    aiUsage: '/admin/ai-usage',
    /** Sổ thiết bị IoT (ESP32): đăng ký, khoá, đổi khoá. Gắn vào công trình làm trên trang Thi công */
    iotDevices: '/admin/iot-devices',
  },

  // Đường cũ của kỹ thuật viên, mọi đường chuyển về /tech
  field: {
    home: '/field',
  },
} as const

export function withId(pattern: string, id: string) {
  return pattern.replace(':id', id)
}

/** Trang báo giá của lần mua thiết bị thay thế (không lịch khảo sát); `visitId` để quay lại buổi đã mở lần mua */
export function replacementPurchasePath(surveyRequestId: string, visitId?: string | null) {
  const path = withId(ROUTES.tech.replacementPurchase, surveyRequestId)
  return visitId ? `${path}?buoi=${encodeURIComponent(visitId)}` : path
}
