// Endpoint của backend, tính từ /api: '/products' là GET /api/products. Khác ROUTES là đường dẫn trang trên trình duyệt
// Mỗi tag swagger một nhóm, method nằm ở service. Tham số đã được encodeURIComponent ở đây

const encode = (value: string) => encodeURIComponent(value)

export const ENDPOINTS = {
  // Xác thực
  auth: {
    register: '/auth/register',
    verifyEmail: '/auth/verify-email',
    resendVerification: '/auth/resend-verification',
    login: '/auth/login',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
    changePassword: '/auth/change-password',
  },

  // Sản phẩm
  products: {
    base: '/products',
    byId: (id: string) => `/products/${encode(id)}`,
  },
  adminProducts: {
    base: '/admin/products',
    byId: (id: string) => `/admin/products/${encode(id)}`,
    status: (id: string) => `/admin/products/${encode(id)}/status`,
    images: (id: string) => `/admin/products/${encode(id)}/images`,
    image: (id: string, imageId: string) => `/admin/products/${encode(id)}/images/${encode(imageId)}`,
    imageOrder: (id: string) => `/admin/products/${encode(id)}/images/order`,
    imagePrimary: (id: string, imageId: string) => `/admin/products/${encode(id)}/images/${encode(imageId)}/primary`,
  },

  // Khách hàng: hồ sơ, địa điểm, đánh giá sơ bộ, mặt lắp, mô phỏng, đặt giờ khảo sát, theo dõi lắp đặt, hợp đồng, gói dịch vụ
  customers: {
    base: '/customers/me',
    sites: '/customers/me/sites',
    preSurveys: '/customers/me/pre-surveys',
  },
  customerSiteLocation: {
    administrativeLocation: (siteId: string) => `/customers/me/sites/${encode(siteId)}/administrative-location`,
  },
  administrativeUnits: {
    provinces: '/administrative-units/provinces',
    communes: '/administrative-units/communes',
    legacyLookup: '/administrative-units/legacy-lookup',
  },
  preSurveys: {
    base: '/pre-surveys',
    byId: (preSurveyId: string) => `/pre-surveys/${encode(preSurveyId)}`,
    submit: (preSurveyId: string) => `/pre-surveys/${encode(preSurveyId)}/submit`,
  },
  preSurveySurface: {
    surface: (preSurveyId: string) => `/pre-surveys/${encode(preSurveyId)}/surface`,
  },
  simulations: {
    base: (preSurveyId: string) => `/pre-surveys/${encode(preSurveyId)}/simulations`,
    byId: (preSurveyId: string, simulationId: string) =>
      `/pre-surveys/${encode(preSurveyId)}/simulations/${encode(simulationId)}`,
    select: (preSurveyId: string, simulationId: string) =>
      `/pre-surveys/${encode(preSurveyId)}/simulations/${encode(simulationId)}/select`,
    selection: (preSurveyId: string) => `/pre-surveys/${encode(preSurveyId)}/simulations/selection`,
  },
  surveySlots: {
    base: '/survey-slots',
  },
  customerSurveyRequests: {
    base: '/customers/me/survey-requests',
    // Đặt khảo sát thẳng cho một địa điểm của khách, không qua đánh giá sơ bộ
    direct: '/customers/me/survey-requests/direct',
    byId: (surveyRequestId: string) => `/customers/me/survey-requests/${encode(surveyRequestId)}`,
    booking: (surveyRequestId: string) => `/customers/me/survey-requests/${encode(surveyRequestId)}/booking`,
    bookingCancel: (surveyRequestId: string) =>
      `/customers/me/survey-requests/${encode(surveyRequestId)}/booking/cancel`,
    withdraw: (surveyRequestId: string) => `/customers/me/survey-requests/${encode(surveyRequestId)}/withdraw`,
  },
  customerDispatch: {
    base: (surveyRequestId: string) => `/customers/me/survey-requests/${encode(surveyRequestId)}/dispatch-request`,
    accept: (surveyRequestId: string, proposalId: string) =>
      `/customers/me/survey-requests/${encode(surveyRequestId)}/dispatch-request/proposals/${encode(proposalId)}/accept`,
    decline: (surveyRequestId: string, proposalId: string) =>
      `/customers/me/survey-requests/${encode(surveyRequestId)}/dispatch-request/proposals/${encode(proposalId)}/decline`,
    cancel: (surveyRequestId: string) =>
      `/customers/me/survey-requests/${encode(surveyRequestId)}/dispatch-request/cancel`,
  },
  customerInstallations: {
    base: '/customers/me/installation-projects',
    byId: (projectId: string) => `/customers/me/installation-projects/${encode(projectId)}`,
    evidence: (projectId: string) => `/customers/me/installation-projects/${encode(projectId)}/evidence`,
    evidenceUrl: (projectId: string, evidenceId: string) =>
      `/customers/me/installation-projects/${encode(projectId)}/evidence/${encode(evidenceId)}/url`,
    handover: (projectId: string) => `/customers/me/installation-projects/${encode(projectId)}/handover`,
    energyMonitoring: (projectId: string) =>
      `/customers/me/installation-projects/${encode(projectId)}/energy-monitoring`,
  },
  customerContracts: {
    base: '/customers/me/contracts',
    byId: (contractId: string) => `/customers/me/contracts/${encode(contractId)}`,
    officialDocumentUrl: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/official-document/url`,
    submissionUrl: (contractId: string, submissionId: string) =>
      `/customers/me/contracts/${encode(contractId)}/submissions/${encode(submissionId)}/url`,
  },
  // Thanh toán 100% hợp đồng đã ký: PayOS hoặc tiền mặt (kinh doanh / quản trị xác nhận đã nhận)
  customerPayments: {
    base: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/payments`,
    cash: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/payments/cash`,
    cancel: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/payments/cancel`,
  },
  // Lịch thi công kỹ thuật viên đã thống nhất với khách
  customerInstallationSchedules: {
    base: '/customers/me/installation-schedules',
    byContract: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/installation-schedule`,
    changeRequest: (scheduleId: string) => `/customers/me/installation-schedules/${encode(scheduleId)}/change-request`,
  },
  customerAfterSales: {
    packages: '/customers/me/after-sales/packages',
    purchases: '/customers/me/after-sales/purchases',
    subscriptions: '/customers/me/after-sales/subscriptions',
    /** Gói tính theo tấm pin: tấm pin của công trình, số tấm còn mua được theo loại gói (backend 763cb0b) */
    panelCoverage: (contractId: string) => `/customers/me/after-sales/contracts/${encode(contractId)}/panel-coverage`,
    cancelSubscription: (subscriptionId: string) =>
      `/customers/me/after-sales/subscriptions/${encode(subscriptionId)}/cancel`,
    payment: (attemptId: string) => `/customers/me/after-sales/payments/${encode(attemptId)}`,
    /** Đơn mua gói riêng trả tiền mặt: trạng thái thu tiền và phiếu thu (backend 1cc8805) */
    packagePayment: (attemptId: string) => `/customers/me/after-sales/package-payments/${encode(attemptId)}`,
    // Bảo hành, sửa chữa, bảo trì lẻ
    warranty: (projectId: string) => `/customers/me/after-sales/installations/${encode(projectId)}/warranty`,
    faultRequests: '/customers/me/after-sales/fault-requests',
    oneTimeMaintenance: '/customers/me/after-sales/one-time-maintenance',
    requests: '/customers/me/after-sales/requests',
    request: (requestId: string) => `/customers/me/after-sales/requests/${encode(requestId)}`,
    cancelRequest: (requestId: string) => `/customers/me/after-sales/requests/${encode(requestId)}/cancel`,
    completion: (requestId: string) => `/customers/me/after-sales/requests/${encode(requestId)}/completion`,
    confirmAppointment: (requestId: string) =>
      `/customers/me/after-sales/requests/${encode(requestId)}/confirm-appointment`,
    acceptQuotation: (quotationId: string) => `/customers/me/after-sales/quotations/${encode(quotationId)}/accept`,
    rejectQuotation: (quotationId: string) => `/customers/me/after-sales/quotations/${encode(quotationId)}/reject`,
    checkoutQuotation: (quotationId: string) => `/customers/me/after-sales/quotations/${encode(quotationId)}/checkout`,
    cashQuotation: (quotationId: string) => `/customers/me/after-sales/quotations/${encode(quotationId)}/cash`,
    cancelCashQuotation: (quotationId: string) =>
      `/customers/me/after-sales/quotations/${encode(quotationId)}/cash/cancel`,
    evidenceUrl: (requestId: string, evidenceId: string) =>
      `/customers/me/after-sales/requests/${encode(requestId)}/evidence/${encode(evidenceId)}/url`,
    // Lượt bảo trì của gói, đổi giờ, xin xét lại hỗ trợ thiên tai, báo lỗi từ lần bảo trì, thông báo
    bookMaintenance: (entitlementId: string) => `/customers/me/after-sales/maintenance/${encode(entitlementId)}/book`,
    reschedule: (requestId: string) => `/customers/me/after-sales/requests/${encode(requestId)}/reschedule`,
    reconsideration: (requestId: string) => `/customers/me/after-sales/requests/${encode(requestId)}/reconsideration`,
    reportFault: (requestId: string) => `/customers/me/after-sales/requests/${encode(requestId)}/report-fault`,
    notifications: '/customers/me/after-sales/notifications',
    notificationRead: (notificationId: string) =>
      `/customers/me/after-sales/notifications/${encode(notificationId)}/read`,
    // Phiếu nhận thiết bị mang đi sửa: khách xác nhận đã giao thiết bị
    acknowledgePickup: (receiptId: string) =>
      `/customers/me/after-sales/pickup-receipts/${encode(receiptId)}/acknowledge`,
  },

  // Kinh doanh
  surveyRequests: {
    pending: '/survey-requests/pending',
    my: '/survey-requests/my',
    escalated: '/survey-requests/escalated',
    byId: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}`,
    claim: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/claim`,
    assignTechnician: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/assign-technician`,
    reassignTechnician: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/reassign-technician`,
    reschedule: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/reschedule`,
    close: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/close`,
  },
  technicianAvailability: {
    base: '/technicians/availability',
  },
  salesAfterSales: {
    warrantyOptions: '/sales/after-sales/warranty-options',
    openTasks: '/sales/after-sales/tasks/open',
    myTasks: '/sales/after-sales/tasks/mine',
    claimTask: (taskId: string) => `/sales/after-sales/tasks/${encode(taskId)}/claim`,
    startTask: (taskId: string) => `/sales/after-sales/tasks/${encode(taskId)}/start`,
    followUp: (taskId: string) => `/sales/after-sales/tasks/${encode(taskId)}/follow-up`,
    request: (requestId: string) => `/sales/after-sales/requests/${encode(requestId)}`,
    quotations: (requestId: string) => `/sales/after-sales/requests/${encode(requestId)}/quotations`,
  },
  // Báo giá lắp đặt, chỉ đọc: kinh doanh xem yêu cầu mình phụ trách, quản lý / quản trị xem mọi yêu cầu. Lệnh ghi cũ của kinh
  // doanh (lập, sửa, gửi, tự tạo, hàng chờ xem lại, duyệt giá) backend trả 410 ENDPOINT_RETIRED
  salesQuotations: {
    bySurveyRequest: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/quotations`,
    byId: (quotationId: string) => `/quotations/${encode(quotationId)}`,
  },
  // Hợp đồng lắp đặt phía nhân viên (tag SalesContracts): kinh doanh chỉ đọc, quản lý / quản trị soạn, phát hành, gửi ký, duyệt
  // bản ký. Thanh toán của hợp đồng (tag StaffPayments): kinh doanh / quản lý / quản trị đọc, kinh doanh / quản trị xác nhận tiền mặt
  contracts: {
    fromQuotation: (quotationId: string) => `/quotations/${encode(quotationId)}/contracts`,
    bySurveyRequest: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/contracts`,
    byId: (contractId: string) => `/contracts/${encode(contractId)}`,
    issue: (contractId: string) => `/contracts/${encode(contractId)}/issue`,
    officialDocument: (contractId: string) => `/contracts/${encode(contractId)}/official-document`,
    officialDocumentUrl: (contractId: string) => `/contracts/${encode(contractId)}/official-document/url`,
    submissionUrl: (contractId: string, submissionId: string) =>
      `/contracts/${encode(contractId)}/submissions/${encode(submissionId)}/url`,
    publish: (contractId: string) => `/contracts/${encode(contractId)}/publish`,
    discard: (contractId: string) => `/contracts/${encode(contractId)}/discard`,
    review: (contractId: string) => `/contracts/${encode(contractId)}/review`,
    // Bản hợp đồng giấy đã ký do kinh doanh phụ trách / quản lý / quản trị tải lên
    signedDocument: (contractId: string) => `/contracts/${encode(contractId)}/signed-document`,
    amendments: (contractId: string) => `/contracts/${encode(contractId)}/amendments`,
    payments: (contractId: string) => `/contracts/${encode(contractId)}/payments`,
    cashConfirm: (contractId: string) => `/contracts/${encode(contractId)}/payments/cash/confirm`,
  },

  // Kỹ thuật viên
  technicianAppointments: {
    base: '/technicians/me/appointments',
    byId: (appointmentId: string) => `/technicians/me/appointments/${encode(appointmentId)}`,
    open: '/technicians/me/open-appointments',
    openById: (appointmentId: string) => `/technicians/me/open-appointments/${encode(appointmentId)}`,
    accept: (appointmentId: string) => `/technicians/me/appointments/${encode(appointmentId)}/accept`,
    release: (appointmentId: string) => `/technicians/me/appointments/${encode(appointmentId)}/release`,
    schedule: '/technicians/me/schedule',
  },
  // Khảo sát tại công trình: kỹ thuật viên ghi theo lịch đã nhận, kinh doanh / quản lý đọc theo yêu cầu khảo sát
  technicianOnSiteSurvey: {
    base: (appointmentId: string) => `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey`,
    start: (appointmentId: string) => `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/start`,
    attachments: (appointmentId: string) =>
      `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/attachments`,
    attachment: (appointmentId: string, attachmentId: string) =>
      `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/attachments/${encode(attachmentId)}`,
    attachmentUrl: (appointmentId: string, attachmentId: string) =>
      `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/attachments/${encode(attachmentId)}/url`,
    complete: (appointmentId: string) => `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/complete`,
    amendments: (appointmentId: string) =>
      `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/amendments`,
    /** Số ước tính lúc đánh giá sơ bộ, chỉ đọc, để đối chiếu với số đo thật */
    preSurveyEstimate: (appointmentId: string) =>
      `/technicians/me/appointments/${encode(appointmentId)}/onsite-survey/pre-survey-estimate`,
  },
  // Tra cứu thiết bị đã lắp (chỉ đọc, phân trang): kỹ thuật viên, kinh doanh, quản lý, quản trị; ít nhất một điều kiện lọc
  staffEquipment: {
    list: '/staff/equipment',
  },
  staffOnSiteSurvey: {
    base: (surveyRequestId: string) => `/survey-requests/${encode(surveyRequestId)}/onsite-survey`,
    attachmentUrl: (surveyRequestId: string, attachmentId: string) =>
      `/survey-requests/${encode(surveyRequestId)}/onsite-survey/attachments/${encode(attachmentId)}/url`,
  },
  technicianSchedule: {
    schedule: (technicianUserId: string) => `/technicians/${encode(technicianUserId)}/schedule`,
  },
  // Báo giá lắp đặt do kỹ thuật viên đã khảo sát lập, trình bày và chốt tại công trình: giỏ (sản phẩm danh mục + số lượng, giá
  // và tổng do backend tính), chốt giá, ghi quyết định của khách, mở thanh toán QR / tiền mặt
  technicianQuotations: {
    create: (surveyRequestId: string) => `/technician/survey-requests/${encode(surveyRequestId)}/quotation`,
    bySurveyRequest: (surveyRequestId: string) => `/technician/survey-requests/${encode(surveyRequestId)}/quotations`,
    byId: (quotationId: string) => `/technician/quotations/${encode(quotationId)}`,
    lines: (quotationId: string) => `/technician/quotations/${encode(quotationId)}/lines`,
    line: (quotationId: string, lineId: string) =>
      `/technician/quotations/${encode(quotationId)}/lines/${encode(lineId)}`,
    issue: (quotationId: string) => `/technician/quotations/${encode(quotationId)}/issue`,
    revisions: (quotationId: string) => `/technician/quotations/${encode(quotationId)}/revisions`,
    onSiteDecision: (quotationId: string) => `/technician/quotations/${encode(quotationId)}/on-site-decision`,
    payment: (quotationId: string) => `/technician/quotations/${encode(quotationId)}/payment`,
    paymentCancel: (quotationId: string) => `/technician/quotations/${encode(quotationId)}/payment/cancel`,
    /** Gói dịch vụ đi kèm (backend 763cb0b): PUT chọn / đổi, DELETE ?revision= bỏ; `kind` là MAINTENANCE | DISASTER_PROTECTION */
    servicePackage: (quotationId: string, kind: string) =>
      `/technician/quotations/${encode(quotationId)}/service-packages/${encode(kind)}`,
  },
  /** Danh mục gói PER_PANEL đang bán để gắn vào báo giá (?kind=), chỉ kỹ thuật viên đọc */
  technicianServicePackages: '/technician/service-packages',
  // Lịch thi công: kỹ thuật viên đã khảo sát ghi ngày thống nhất trực tiếp với khách khi hợp đồng đã có và đã trả tiền (hoặc đã
  // ký với hợp đồng cũ). Khung trống chỉ để chọn ngày; gửi khung cho khách chọn đã bỏ (410)
  technicianInstallationSchedules: {
    base: '/technicians/me/installation-schedules',
    byContract: (contractId: string) => `/technicians/me/contracts/${encode(contractId)}/installation-schedule`,
    cancel: (scheduleId: string) => `/technicians/me/installation-schedules/${encode(scheduleId)}/cancel`,
    availability: (contractId: string) => `/technicians/me/contracts/${encode(contractId)}/installation-availability`,
  },
  technicianInstallations: {
    base: '/technicians/me/installation-projects',
    byId: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}`,
    accept: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}/accept`,
    decline: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}/decline`,
    start: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}/start`,
    evidence: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}/evidence`,
    evidenceUrl: (projectId: string, evidenceId: string) =>
      `/technicians/me/installation-projects/${encode(projectId)}/evidence/${encode(evidenceId)}/url`,
    assets: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}/assets`,
    // Ghi một danh sách hoặc một dãy serial của một sản phẩm (tối đa 500), mỗi serial một thiết bị
    serialBatch: (projectId: string) =>
      `/technicians/me/installation-projects/${encode(projectId)}/assets/serial-batch`,
    // Sửa / xoá một dòng thiết bị ghi nhầm (PUT thân lệnh đầy đủ, DELETE ?revision=&reason=)
    asset: (projectId: string, assetId: string) =>
      `/technicians/me/installation-projects/${encode(projectId)}/assets/${encode(assetId)}`,
    // Hợp đồng so với thực tế: thiết bị đã lắp và vật tư đã dùng
    contractedEquipment: (projectId: string) =>
      `/technicians/me/installation-projects/${encode(projectId)}/contracted-equipment`,
    materials: (projectId: string) => `/technicians/me/installation-projects/${encode(projectId)}/materials`,
    material: (projectId: string, materialUsageId: string) =>
      `/technicians/me/installation-projects/${encode(projectId)}/materials/${encode(materialUsageId)}`,
    completionReport: (projectId: string) =>
      `/technicians/me/installation-projects/${encode(projectId)}/completion-report`,
  },
  technicianAfterSales: {
    visits: '/technicians/me/after-sales/visits',
    visit: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}`,
    respond: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/respond`,
    start: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/start`,
    evidence: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/evidence`,
    evidenceUrl: (visitId: string, evidenceId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/evidence/${encode(evidenceId)}/url`,
    inspection: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/inspection`,
    continueRepair: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/continue-repair`,
    finish: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/finish`,
    supplementaryItems: (visitId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/supplementary-items`,
    workReport: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/work-report`,
    absence: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/absence`,
    // Kỹ thuật viên của buổi hẹn lập báo giá sửa chữa / bảo trì lẻ đã kiểm tra từ sản phẩm danh mục
    quotations: (requestId: string) => `/technicians/me/after-sales/requests/${encode(requestId)}/quotations`,
    // Khách xác nhận kết quả tại công trình, kỹ thuật viên ghi bằng tài khoản của mình
    completionConfirmation: (requestId: string) =>
      `/technicians/me/after-sales/requests/${encode(requestId)}/completion-confirmation`,
    // Báo giá do kỹ thuật viên lập: ghi quyết định của khách tại chỗ, mở / xem / huỷ thanh toán QR hoặc tiền mặt
    quotationOnSiteDecision: (quotationId: string) =>
      `/technicians/me/after-sales/quotations/${encode(quotationId)}/on-site-decision`,
    quotationPayment: (quotationId: string) => `/technicians/me/after-sales/quotations/${encode(quotationId)}/payment`,
    quotationPaymentCancel: (quotationId: string) =>
      `/technicians/me/after-sales/quotations/${encode(quotationId)}/payment/cancel`,
    // Phiếu thu tiền mặt kỹ thuật viên chụp sau khi nhận tiền; kinh doanh / quản trị duyệt mới thành đã trả
    quotationCashReceipt: (quotationId: string) =>
      `/technicians/me/after-sales/quotations/${encode(quotationId)}/payment/cash-receipt`,
    quotationCashReceiptEvidenceUrl: (quotationId: string, receiptId: string) =>
      `/technicians/me/after-sales/quotations/${encode(quotationId)}/payment/cash-receipts/${encode(receiptId)}/evidence/url`,
    // Mang thiết bị đi sửa, trả và lắp lại, tách một thiết bị khỏi lô, so serial trên thiết bị với công trình
    pickupReceipts: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/pickup-receipts`,
    cancelPickup: (visitId: string, receiptId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/pickup-receipts/${encode(receiptId)}/cancel`,
    returnPickupItem: (visitId: string, pickupItemId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/pickup-items/${encode(pickupItemId)}/return`,
    deviceIdentifications: (visitId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/device-identifications`,
    serialChecks: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/serial-checks`,
  },

  // Thi công, phía quản lý và quản trị
  managerInstallations: {
    readyContracts: '/installations/ready-contracts',
    createFromContract: (contractId: string) => `/contracts/${encode(contractId)}/installation-project`,
    projects: '/installation-projects',
    byId: (projectId: string) => `/installation-projects/${encode(projectId)}`,
    candidates: (projectId: string) => `/installation-projects/${encode(projectId)}/technician-candidates`,
    contractedEquipment: (projectId: string) => `/installation-projects/${encode(projectId)}/contracted-equipment`,
    assignment: (projectId: string) => `/installation-projects/${encode(projectId)}/assignment`,
    checklistItem: (projectId: string, itemId: string) =>
      `/installation-projects/${encode(projectId)}/checklist/${encode(itemId)}`,
    cancel: (projectId: string) => `/installation-projects/${encode(projectId)}/cancel`,
    // Quản lý / quản trị chỉ trả báo cáo về làm lại; nghiệm thu là của khách (nghiệm thu nội bộ cũ trả 410 từ 7d27054)
    returnToRework: (projectId: string) => `/installation-projects/${encode(projectId)}/return-to-rework`,
    evidence: (projectId: string) => `/installation-projects/${encode(projectId)}/evidence`,
    evidenceUrl: (projectId: string, evidenceId: string) =>
      `/installation-projects/${encode(projectId)}/evidence/${encode(evidenceId)}/url`,
    handover: (projectId: string) => `/installation-projects/${encode(projectId)}/handover`,
    approveSubstitution: (projectId: string) =>
      `/installation-projects/${encode(projectId)}/equipment-substitution/approve`,
    energyMonitoring: (projectId: string) => `/installation-projects/${encode(projectId)}/energy-monitoring`,
  },
  // Lịch thi công phía quản lý / quản trị: hàng chờ hẹn lại, xác nhận lại, ghi lịch cho kỹ thuật viên khác, huỷ
  managerInstallationSchedules: {
    base: '/manager/installation-schedules',
    byContract: (contractId: string) => `/manager/contracts/${encode(contractId)}/installation-schedule`,
    confirm: (contractId: string) => `/manager/contracts/${encode(contractId)}/installation-schedule/confirm`,
    cancel: (scheduleId: string) => `/manager/installation-schedules/${encode(scheduleId)}/cancel`,
  },
  // Bảo hành, sửa chữa, bảo trì (quản lý và quản trị)
  managerAfterSales: {
    requests: '/manager/after-sales/requests',
    request: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}`,
    visits: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/visits`,
    coverage: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/coverage`,
    disputeReview: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/dispute-review`,
    cancellationDecision: (requestId: string) =>
      `/manager/after-sales/requests/${encode(requestId)}/cancellation-decision`,
    claimDecision: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/claim-decision`,
    duplicate: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/duplicate`,
    stop: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/stop`,
    notFulfilled: (requestId: string) => `/manager/after-sales/requests/${encode(requestId)}/not-fulfilled`,
    evidenceUrl: (requestId: string, evidenceId: string) =>
      `/manager/after-sales/requests/${encode(requestId)}/evidence/${encode(evidenceId)}/url`,
    asset: (assetId: string) => `/manager/after-sales/assets/${encode(assetId)}`,
    warrantyActivation: (assetId: string) => `/manager/after-sales/assets/${encode(assetId)}/warranty-activation`,
    tasks: '/manager/after-sales/tasks',
    assignTask: (taskId: string) => `/manager/after-sales/tasks/${encode(taskId)}/assign`,
    // Sổ tiền đã nhận nhưng không áp vào khoản nào, chỉ đọc
    unappliedMoney: '/manager/after-sales/unapplied-money',
    /** Gói đi kèm hợp đồng lắp đặt (?status=&page=&pageSize=) và đối soát lại sau khi sửa thiết bị đã lắp (backend 763cb0b) */
    bundledPackages: '/manager/after-sales/bundled-packages',
    /** Gói khách đã mua, chỉ đọc, luôn phân trang (?customerUserId=&contractId=&projectId=&assetId=&kind=&status=&page=&pageSize=) */
    subscriptions: '/manager/after-sales/subscriptions',
    subscription: (subscriptionId: string) => `/manager/after-sales/subscriptions/${encode(subscriptionId)}`,
    reconcileBundledPackage: (commitmentId: string) =>
      `/manager/after-sales/bundled-packages/${encode(commitmentId)}/reconcile`,
    // Thiết bị mang đi sửa: số theo dõi, kết quả sửa, duyệt thiết bị thay thế
    pickupTracking: (receiptId: string) => `/manager/after-sales/pickup-receipts/${encode(receiptId)}/tracking`,
    pickupOutcome: (pickupItemId: string) => `/manager/after-sales/pickup-items/${encode(pickupItemId)}/outcome`,
    pickupReplacement: (pickupItemId: string) =>
      `/manager/after-sales/pickup-items/${encode(pickupItemId)}/replacement`,
  },
  // Bàn thu tiền: mọi lần thanh toán (lọc cách trả, trạng thái, ngày), xác nhận tiền mặt theo lần thanh toán
  managerPayments: {
    base: '/manager/payments',
    cashConfirm: (attemptId: string) => `/manager/payments/${encode(attemptId)}/cash/confirm`,
    // Hàng đợi phiếu thu kỹ thuật viên gửi (?status=&kind=&page=&pageSize=), chung cho khoản 30/70, báo giá hậu mãi và mua gói dịch vụ
    cashReceipts: '/manager/payments/cash-receipts',
    cashReceipt: (receiptId: string) => `/manager/payments/cash-receipts/${encode(receiptId)}`,
    cashReceiptEvidenceUrl: (receiptId: string) => `/manager/payments/cash-receipts/${encode(receiptId)}/evidence/url`,
    acceptCashReceipt: (receiptId: string) => `/manager/payments/cash-receipts/${encode(receiptId)}/accept`,
    rejectCashReceipt: (receiptId: string) => `/manager/payments/cash-receipts/${encode(receiptId)}/reject`,
  },

  // Điều phối kỹ thuật viên cho công trình chưa có người nhận lịch (quản lý và quản trị)
  adminDispatch: {
    base: '/admin/dispatch-requests',
    byId: (id: string) => `/admin/dispatch-requests/${encode(id)}`,
    candidates: (id: string) => `/admin/dispatch-requests/${encode(id)}/candidates`,
    assign: (id: string) => `/admin/dispatch-requests/${encode(id)}/assign`,
    proposals: (id: string) => `/admin/dispatch-requests/${encode(id)}/proposals`,
    withdraw: (id: string, proposalId: string) =>
      `/admin/dispatch-requests/${encode(id)}/proposals/${encode(proposalId)}/withdraw`,
    unserviceable: (id: string) => `/admin/dispatch-requests/${encode(id)}/unserviceable`,
    close: (id: string) => `/admin/dispatch-requests/${encode(id)}/close`,
  },

  // Quản trị
  adminUsers: {
    base: '/admin/users',
    byId: (userId: string) => `/admin/users/${encode(userId)}`,
    status: (userId: string) => `/admin/users/${encode(userId)}/status`,
    roles: (userId: string) => `/admin/users/${encode(userId)}/roles`,
    sendPasswordReset: (userId: string) => `/admin/users/${encode(userId)}/send-password-reset`,
  },
  adminTechnicians: {
    base: '/admin/technicians',
    profile: (technicianUserId: string) => `/admin/technicians/${encode(technicianUserId)}/profile`,
    zones: (technicianUserId: string) => `/admin/technicians/${encode(technicianUserId)}/zones`,
    workingSchedule: (technicianUserId: string) => `/admin/technicians/${encode(technicianUserId)}/working-schedule`,
    unavailablePeriods: (technicianUserId: string) =>
      `/admin/technicians/${encode(technicianUserId)}/unavailable-periods`,
    unavailablePeriod: (technicianUserId: string, periodId: string) =>
      `/admin/technicians/${encode(technicianUserId)}/unavailable-periods/${encode(periodId)}`,
  },
  // Khu vực phục vụ: quản trị ghi, quản lý đọc
  operationalZones: {
    base: '/admin/operational-zones',
    coverage: '/admin/operational-zones/coverage',
    byId: (zoneId: string) => `/admin/operational-zones/${encode(zoneId)}`,
    communes: (zoneId: string) => `/admin/operational-zones/${encode(zoneId)}/communes`,
    technicians: (zoneId: string) => `/admin/operational-zones/${encode(zoneId)}/technicians`,
  },
  // Phân công thẳng kỹ thuật viên và đổi kinh doanh phụ trách (quản lý và quản trị)
  adminSurvey: {
    assignTechnician: (appointmentId: string) =>
      `/admin/survey-appointments/${encode(appointmentId)}/assign-technician`,
    salesOwner: (surveyRequestId: string) => `/admin/survey-requests/${encode(surveyRequestId)}/sales-owner`,
    reschedule: (surveyRequestId: string) => `/admin/survey-requests/${encode(surveyRequestId)}/reschedule`,
  },
  adminAfterSales: {
    packages: '/admin/after-sales/packages',
    package: (packageId: string) => `/admin/after-sales/packages/${encode(packageId)}`,
    warrantyOptions: '/admin/after-sales/warranty-options',
    dashboard: '/admin/after-sales/dashboard',
    dashboardExport: '/admin/after-sales/dashboard/export',
    overview: '/admin/after-sales/dashboard/overview',
  },
  // Chatbot hỏi đáp theo tài liệu đã công bố (mọi người đăng nhập, chỉ đọc phiên của mình)
  chat: {
    messages: '/chat/messages',
    // Tư vấn cấu hình theo số liệu nhập, không lưu vào phiên
    advisor: '/chat/advisor',
    sessions: '/chat/sessions',
    session: (sessionId: string) => `/chat/sessions/${encode(sessionId)}`,
  },
  // Kho tri thức của chatbot (chỉ quản trị)
  knowledgeDocuments: {
    base: '/admin/knowledge-documents',
    byId: (documentId: string) => `/admin/knowledge-documents/${encode(documentId)}`,
    versions: (documentId: string) => `/admin/knowledge-documents/${encode(documentId)}/versions`,
    publish: (documentId: string) => `/admin/knowledge-documents/${encode(documentId)}/publish`,
    unpublish: (documentId: string) => `/admin/knowledge-documents/${encode(documentId)}/unpublish`,
    reindex: (documentId: string) => `/admin/knowledge-documents/${encode(documentId)}/reindex`,
    retryJob: (documentId: string, jobId: string) =>
      `/admin/knowledge-documents/${encode(documentId)}/jobs/${encode(jobId)}/retry`,
    archive: (documentId: string) => `/admin/knowledge-documents/${encode(documentId)}/archive`,
    sharedVisibilityReview: '/admin/knowledge-documents/shared-visibility-review',
  },
  adminSystemSettings: {
    scheduling: '/admin/system-settings/scheduling',
    history: '/admin/system-settings/scheduling/history',
  },
  adminRagConfig: {
    base: '/admin/rag-configuration',
    models: '/admin/rag-configuration/models',
    versions: '/admin/rag-configuration/versions',
    draft: '/admin/rag-configuration/draft',
    validate: '/admin/rag-configuration/draft/validate',
    activate: '/admin/rag-configuration/draft/activate',
    rollback: '/admin/rag-configuration/rollback',
    reindexStale: '/admin/rag-configuration/reindex-stale',
  },
  // Sổ chi phí AI và ngân sách, chỉ quản trị
  adminRagUsage: {
    summary: '/admin/rag-usage/summary',
    timeseries: '/admin/rag-usage/timeseries',
    byModel: '/admin/rag-usage/by-model',
    byOperation: '/admin/rag-usage/by-operation',
    byRole: '/admin/rag-usage/by-role',
    topUsers: '/admin/rag-usage/top-users',
    requests: '/admin/rag-usage/requests',
    review: (ledgerId: string) => `/admin/rag-usage/${encode(ledgerId)}/review`,
  },
  adminRagBudget: '/admin/rag-budget',

  // Giám sát dòng điện bằng ESP32 + ACS712: quản trị đăng ký thiết bị, quản lý / quản trị gắn vào công trình, khách xem số đo
  adminIotDevices: {
    base: '/admin/iot/devices',
    byId: (id: string) => `/admin/iot/devices/${encode(id)}`,
    disable: (id: string) => `/admin/iot/devices/${encode(id)}/disable`,
    enable: (id: string) => `/admin/iot/devices/${encode(id)}/enable`,
    rotate: (id: string) => `/admin/iot/devices/${encode(id)}/rotate-credential`,
  },
  staffIot: {
    bind: (projectId: string) => `/installation-projects/${encode(projectId)}/iot-device`,
    bindings: '/iot/bindings',
    release: (bindingId: string) => `/iot/bindings/${encode(bindingId)}/release`,
  },
  // Thiết bị, số đo mới nhất, lịch sử số đo của một công trình; nhân viên và khách khác tiền tố
  iotMonitoring: {
    staff: (projectId: string) => `/installation-projects/${encode(projectId)}/energy-monitoring`,
    customer: (projectId: string) => `/customers/me/installation-projects/${encode(projectId)}/energy-monitoring`,
  },

  // Tệp tải lên kho S3, mọi vai trò
  // Gói thanh toán 30/70 (backend 7d27054): khoản trả, trang hợp đồng giấy đã ký, danh sách hợp đồng, thu hồi công nợ, tài chính
  installments: {
    technician: (contractId: string, sequence: number) =>
      `/technician/contracts/${encode(contractId)}/installments/${sequence}/payment`,
    technicianCancel: (contractId: string, sequence: number) =>
      `/technician/contracts/${encode(contractId)}/installments/${sequence}/payment/cancel`,
    /** Kỹ thuật viên gửi phiếu thu của lần trả tiền mặt đang mở (backend 147c66e) */
    technicianCashReceipt: (contractId: string, sequence: number) =>
      `/technician/contracts/${encode(contractId)}/installments/${sequence}/payment/cash-receipt`,
    technicianCashReceiptEvidenceUrl: (contractId: string, sequence: number, receiptId: string) =>
      `/technician/contracts/${encode(contractId)}/installments/${sequence}/payment/cash-receipts/${encode(receiptId)}/evidence/url`,
    customer: (contractId: string, sequence: number) =>
      `/customers/me/contracts/${encode(contractId)}/installments/${sequence}/payment`,
    customerCancel: (contractId: string, sequence: number) =>
      `/customers/me/contracts/${encode(contractId)}/installments/${sequence}/payment/cancel`,
    /** Nhân viên chỉ đọc */
    staff: (contractId: string, sequence: number) =>
      `/contracts/${encode(contractId)}/installments/${sequence}/payment`,
  },
  signatureSets: {
    technicianStart: (contractId: string) => `/technician/contracts/${encode(contractId)}/signature-set`,
    technicianPage: (contractId: string, pageNumber: number) =>
      `/technician/contracts/${encode(contractId)}/signature-set/pages/${pageNumber}`,
    technicianFinalize: (contractId: string) => `/technician/contracts/${encode(contractId)}/signature-set/finalize`,
    /** Quản lý / quản trị hỗ trợ */
    supportStart: (contractId: string) => `/contracts/${encode(contractId)}/signature-set`,
    supportPage: (contractId: string, pageNumber: number) =>
      `/contracts/${encode(contractId)}/signature-set/pages/${pageNumber}`,
    supportFinalize: (contractId: string) => `/contracts/${encode(contractId)}/signature-set/finalize`,
    staffList: (contractId: string) => `/contracts/${encode(contractId)}/signature-sets`,
    staffPageUrl: (contractId: string, fileId: string) =>
      `/contracts/${encode(contractId)}/signed-pages/${encode(fileId)}/url`,
    customerList: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/signature-sets`,
    customerPageUrl: (contractId: string, fileId: string) =>
      `/customers/me/contracts/${encode(contractId)}/signed-pages/${encode(fileId)}/url`,
  },
  contractDirectory: {
    base: '/contracts',
  },
  customerAcceptance: {
    decide: (projectId: string) => `/customers/me/installation-projects/${encode(projectId)}/acceptance`,
  },
  collections: {
    base: '/collections',
    byId: (caseId: string) => `/collections/${encode(caseId)}`,
    activities: (caseId: string) => `/collections/${encode(caseId)}/activities`,
    escalate: (caseId: string) => `/collections/${encode(caseId)}/escalate`,
    legalReview: (caseId: string) => `/collections/${encode(caseId)}/legal-review`,
    resolve: (caseId: string) => `/collections/${encode(caseId)}/resolve`,
  },
  adminFinance: {
    overview: '/admin/finance/overview',
  },

  files: {
    presignedUpload: '/files/presigned-upload',
    base: '/files',
    byId: (fileId: string) => `/files/${encode(fileId)}`,
    verify: (fileId: string) => `/files/${encode(fileId)}/verify`,
  },

  // Business V3: cấu hình bảo hành và uỷ quyền ký. Quản trị soạn; quản lý đọc và kích hoạt chính sách
  businessV3: {
    /** Quản trị, quản lý */
    readiness: '/admin/business-v3/readiness',
    signatories: '/admin/contract-signatories',
    revokeSignatory: (signatoryId: string) => `/admin/contract-signatories/${encode(signatoryId)}/revoke`,
  },
  adminWarranty: {
    faults: '/admin/warranty/diagnostic-faults',
    fault: (faultId: string) => `/admin/warranty/diagnostic-faults/${encode(faultId)}`,
    policies: '/admin/warranty/policies',
    policy: (policyId: string) => `/admin/warranty/policies/${encode(policyId)}`,
    retirePolicy: (policyId: string) => `/admin/warranty/policies/${encode(policyId)}/retire`,
  },
  managerWarranty: {
    faults: '/manager/warranty/diagnostic-faults',
    policies: '/manager/warranty/policies',
    policy: (policyId: string) => `/manager/warranty/policies/${encode(policyId)}`,
    activatePolicy: (policyId: string) => `/manager/warranty/policies/${encode(policyId)}/activate`,
  },
  // Duyệt kỹ thuật hợp đồng 30/70: kỹ thuật viên khảo sát bổ sung và gửi, chỉ quản lý duyệt / trả lại
  technicianContractReview: {
    base: (contractId: string) => `/technician/contracts/${encode(contractId)}/technical-review`,
    supplement: (contractId: string) => `/technician/contracts/${encode(contractId)}/technical-review/supplement`,
    submit: (contractId: string) => `/technician/contracts/${encode(contractId)}/technical-review/submit`,
  },
  managerContractReview: {
    queue: '/manager/contracts/technical-reviews',
    base: (contractId: string) => `/manager/contracts/${encode(contractId)}/technical-review`,
    approve: (contractId: string) => `/manager/contracts/${encode(contractId)}/technical-review/approve`,
    return: (contractId: string) => `/manager/contracts/${encode(contractId)}/technical-review/return`,
  },
  contractWarrantySchedule: {
    staff: (contractId: string) => `/contracts/${encode(contractId)}/warranty-schedule`,
    customer: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/warranty-schedule`,
  },
  // Ký hợp đồng trên ứng dụng: nhân viên có uỷ quyền ký phần công ty; khách ký bằng ứng dụng điện thoại
  staffSigning: {
    base: (contractId: string) => `/contracts/${encode(contractId)}/signing`,
    companySign: (contractId: string) => `/contracts/${encode(contractId)}/signing/company-sign`,
    resetRequest: (contractId: string) => `/contracts/${encode(contractId)}/signing/reset-request`,
    finalDocument: (contractId: string) => `/contracts/${encode(contractId)}/signing/final-document`,
    finalDocumentUrl: (contractId: string) => `/contracts/${encode(contractId)}/signing/final-document/url`,
    finalDocumentRetry: (contractId: string) => `/contracts/${encode(contractId)}/signing/final-document/retry`,
    signatureUrl: (contractId: string, signatureId: string) =>
      `/contracts/${encode(contractId)}/signing/signatures/${encode(signatureId)}/url`,
  },
  customerSigning: {
    base: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/signing`,
    withdraw: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/signing/withdraw`,
    resetAnswer: (contractId: string) => `/customers/me/contracts/${encode(contractId)}/signing/reset-answer`,
    finalDocumentUrl: (contractId: string) =>
      `/customers/me/contracts/${encode(contractId)}/signing/final-document/url`,
    signatureUrl: (contractId: string, signatureId: string) =>
      `/customers/me/contracts/${encode(contractId)}/signing/signatures/${encode(signatureId)}/url`,
  },
  // Điều kiện kỹ thuật trước khi thi công: quản lý và quản trị xem, chỉ quản lý quyết định
  installationReadiness: {
    staff: (projectId: string) => `/staff/installation-projects/${encode(projectId)}/readiness`,
    decide: (projectId: string) => `/manager/installation-projects/${encode(projectId)}/readiness`,
  },
  // Sau bán có mã lỗi: đánh giá bảo hành, xác nhận điều kiện, cách xử lý khi sửa không được, hoàn tiền
  structuredAfterSales: {
    techFaults: '/technicians/me/after-sales/diagnostic-faults',
    warrantyContext: (visitId: string) => `/technicians/me/after-sales/visits/${encode(visitId)}/warranty-context`,
    warrantyEvaluation: (visitId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/warranty-evaluation`,
    correctDiagnosis: (visitId: string, itemId: string) =>
      `/technicians/me/after-sales/visits/${encode(visitId)}/items/${encode(itemId)}/diagnosis`,
    staffDiagnosis: (requestId: string) => `/staff/after-sales/requests/${encode(requestId)}/diagnosis`,
    staffRepairWarranties: (requestId: string) => `/staff/after-sales/requests/${encode(requestId)}/repair-warranties`,
    customerRepairWarranties: (requestId: string) =>
      `/customers/me/after-sales/requests/${encode(requestId)}/repair-warranties`,
    policyFacts: (requestId: string, itemId: string) =>
      `/manager/after-sales/requests/${encode(requestId)}/items/${encode(itemId)}/policy-facts`,
    diagnosisCorrection: (requestId: string, itemId: string) =>
      `/manager/after-sales/requests/${encode(requestId)}/items/${encode(itemId)}/diagnosis-correction`,
    chargeableReplacement: (pickupItemId: string) =>
      `/manager/after-sales/pickup-items/${encode(pickupItemId)}/chargeable-replacement`,
    unrepairedReturn: (pickupItemId: string) =>
      `/manager/after-sales/pickup-items/${encode(pickupItemId)}/unrepaired-return`,
    returnAcknowledgement: (pickupItemId: string) =>
      `/customers/me/after-sales/pickup-items/${encode(pickupItemId)}/return-acknowledgement`,
    refunds: '/sales/after-sales/refunds',
    settleRefund: (refundId: string) => `/sales/after-sales/refunds/${encode(refundId)}/settle`,
    financialReview: (pickupItemId: string) =>
      `/sales/after-sales/pickup-items/${encode(pickupItemId)}/financial-review`,
  },
} as const
