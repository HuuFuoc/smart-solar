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
  /** FEASIBLE | FEASIBLE_WITH_CONDITIONS | NOT_FEASIBLE */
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
  // Đánh giá kỹ thuật của kỹ thuật viên (backend a36a92c, thêm PCCC và giấy tờ pháp lý ở 41c6517); biên bản cũ thì null
  /** SUITABLE | SUITABLE_WITH_CONDITIONS | NOT_SUITABLE */
  structuralSuitability: string | null
  structuralAssessmentNotes: string | null
  electricalSuitability: string | null
  /** Đánh giá PCCC của kỹ thuật viên, không phải văn bản thẩm duyệt */
  fireSafetySuitability?: string | null
  safetyRequirements: string | null
  feasibilityReasons: string | null
  /** Giấy tờ pháp lý công trình cần (REQUIRED_PERMITS): [] là không cần, null là chưa đánh giá */
  requiredPermits?: string[] | null
}

/** Kết luận có điều kiện: kỹ thuật viên xác nhận đã đáp ứng cho đúng bản biên bản hiện tại trước khi hoàn tất hợp đồng */
export type SurveyConditionsView = {
  hasConditions: boolean
  /** true khi không có điều kiện, hoặc đã xác nhận cho bản hiện tại */
  confirmed: boolean
  confirmedVersion: number | null
  confirmedAt: string | null
  confirmedByUserId: string | null
  note: string | null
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
  appointmentId: string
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
  /** null với máy chủ trước 41c6517 */
  conditions?: SurveyConditionsView | null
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
