// Viết tay vì swagger chỉ khai "200 OK" (tag TechnicianOnSiteSurvey, StaffOnSiteSurvey)
// Theo record C# của Modules.OnSiteSurveys trong image smartsolar-api đang chạy (dịch ngược DLL)
// Kinh doanh / quản lý đọc cùng kiểu này qua GET /api/survey-requests/{id}/onsite-survey

/** Số đo và nhận xét tại công trình (OnSiteSurveyData). Số thập phân của BE trả về là số JSON */
export type OnSiteSurveyData = {
  roofType: string | null
  roofMaterial: string | null
  roofLengthM: number | null
  roofWidthM: number | null
  usableAreaM2: number | null
  tiltDegree: number | null
  azimuthDegree: number | null
  /** GOOD | FAIR | POOR */
  roofCondition: string | null
  electricalCabinetNotes: string | null
  electricalConnectionNotes: string | null
  /** FEASIBLE | NOT_FEASIBLE, do backend suy ra từ ba tiêu chí; FEASIBLE_WITH_CONDITIONS chỉ ở biên bản cũ */
  installationFeasibility: string | null
  proposedInverterLocation: string | null
  proposedPanelLayoutNotes: string | null
  measuredLatitude: number | null
  measuredLongitude: number | null
  notes: string | null
  /** Cùng danh sách với `obstacles` của view */
  obstacles: OnSiteSurveyObstacleView[] | null
  /** Thiết bị và dịch vụ kỹ thuật viên chốt; null khi chưa ghi. Báo giá tự lập đọc bảng này */
  billOfMaterials: OnSiteSurveyBillOfMaterials | null
  // Đánh giá kỹ thuật để quản lý duyệt hợp đồng (backend a36a92c); biên bản cũ thì null
  /** SUITABLE | NOT_SUITABLE (SUITABLE_WITH_CONDITIONS chỉ ở biên bản cũ) */
  structuralSuitability: string | null
  structuralAssessmentNotes: string | null
  electricalSuitability: string | null
  safetyRequirements: string | null
  feasibilityReasons: string | null
  /** Tiêu chí thứ ba từ 12/12/2026; biên bản cũ thì null */
  fireSafetySuitability?: string | null
}

/** BillOfMaterialsInput: chỉ mã sản phẩm + số lượng theo đơn vị của sản phẩm, không có giá */
export type OnSiteSurveyBillOfMaterials = {
  materials: { productId: string; quantity: number }[] | null
  serviceItems: { productId: string; quantity: number }[] | null
  installationNotes: string | null
}

export type OnSiteSurveyObstacleView = {
  /** CHIMNEY | WATER_TANK | SKYLIGHT | ANTENNA | VENT | TREE_SHADE | BUILDING_SHADE | OTHER */
  kind: string
  description: string | null
  heightM: number | null
  areaM2: number | null
}

export type OnSiteSurveyAttachmentView = {
  attachmentId: string
  fileId: string
  /** ROOF | ELECTRICAL | OBSTACLE | SITE | DOCUMENT */
  category: string
  caption: string | null
  addedAt: string
  /** Có khi tệp được gắn qua một lần bổ sung sau khi đã hoàn thành */
  amendmentId: string | null
}

export type OnSiteSurveyAmendmentView = {
  amendmentNumber: number
  authorUserId: string
  reason: string
  /** { tênTrường: { old, new } } */
  changes: unknown
  createdAt: string
}

/** GET/PUT .../onsite-survey, start, attachments, complete đều trả bản này */
export type OnSiteSurveyView = {
  reportId: string
  surveyRequestId: string
  /** null với biên bản kế thừa của lần mua thiết bị thay thế (backend dc7dc5a): không ai tới khảo sát nên không có lịch */
  appointmentId: string | null
  technicianUserId: string
  /** DRAFT | IN_PROGRESS | COMPLETED */
  status: string
  /** 0 khi chưa hoàn thành, 1 khi hoàn thành, tăng mỗi lần bổ sung */
  version: number
  /** Gửi làm `revision` khi lưu / hoàn thành */
  revision: number
  startedAt: string | null
  completedAt: string | null
  data: OnSiteSurveyData
  obstacles: OnSiteSurveyObstacleView[]
  attachments: OnSiteSurveyAttachmentView[]
  amendments: OnSiteSurveyAmendmentView[]
  updatedAt: string
  /** Biên bản gốc của công trình hiện hữu được dùng lại và lần (version) của nó lúc dùng; null khi biên bản đo tại công trình */
  reusedFromReportId?: string | null
  reusedFromVersion?: number | null
}

/** GET .../attachments/{attachmentId}/url (AttachedFileUrlView) */
export type OnSiteSurveyAttachmentUrlView = {
  id: string
  url: string
  expiresAt: string
  /** inline | attachment */
  disposition: string
  contentType: string
  fileName: string
}

/**
 * GET …/onsite-survey/replacement-basis (ReplacementSurveyBasisView, backend 75ce204): lịch khảo sát của lần mua thiết bị thay thế dùng
 * lại được biên bản khảo sát của công trình hiện hữu không. `originalData` là số đo của biên bản gốc, chỉ để đọc (`billOfMaterials` luôn
 * null). `purchaseSurveyStatus`: biên bản riêng của lần mua (null | IN_PROGRESS | COMPLETED). `confirmed`: biên bản đó hoàn thành bằng xác
 * nhận tương thích
 */
export type ReplacementSurveyBasisView = {
  surveyRequestId: string
  appointmentId: string
  originalAssetId: string
  originalSerialNumber: string | null
  canConfirm: boolean
  /** ORIGINAL_SURVEY_NOT_FOUND | ORIGINAL_SURVEY_INCOMPLETE | ORIGINAL_SURVEY_NOT_FEASIBLE */
  reassessmentReasons: string[]
  originalSurveyRequestId: string | null
  originalReportId: string | null
  originalVersion: number | null
  originalCompletedAt: string | null
  originalData: OnSiteSurveyData | null
  originalObstacles: OnSiteSurveyObstacleView[]
  purchaseSurveyStatus: string | null
  confirmed: boolean
}
