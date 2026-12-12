import type { Tone } from '@/components/common/ui/badge'

// Enum của khảo sát tại công trình (Modules.OnSiteSurveys của backend: OnSiteSurveyVocabulary, OnSiteSurveyOptions)

export const ONSITE_SURVEY_STATUSES: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Chưa bắt đầu', tone: 'neutral' },
  IN_PROGRESS: { label: 'Đang khảo sát', tone: 'info' },
  COMPLETED: { label: 'Đã hoàn thành', tone: 'ok' },
}

export const ROOF_CONDITIONS = [
  { value: 'GOOD', label: 'Tốt' },
  { value: 'FAIR', label: 'Trung bình' },
  { value: 'POOR', label: 'Kém' },
] as const

/** Ba yêu cầu kỹ thuật viên xét tại công trình trước khi kết luận khả năng lắp đặt (kết cấu mái, PCCC, đấu nối điện) */
export const FEASIBILITY_REQUIREMENTS = [
  {
    key: 'STRUCTURAL',
    label: 'Kết cấu mái',
    text: 'Mái, xà gồ và khung đỡ chịu được tải của tấm pin và giá đỡ; mái không thấm dột, không mục, không cần gia cố.',
  },
  {
    key: 'FIRE_SAFETY',
    label: 'An toàn PCCC',
    text: 'Có lối đi lại, thao tác trên mái; inverter và tủ điện đặt nơi khô ráo, thông thoáng, xa vật dễ cháy; có chỗ lắp thiết bị ngắt khẩn cấp.',
  },
  {
    key: 'GRID',
    label: 'Đấu nối điện',
    text: 'Tủ điện, dây dẫn và aptomat hiện có đủ tải và đấu nối được với loại hệ thống sẽ lắp.',
  },
] as const

export const INSTALLATION_FEASIBILITIES = [
  {
    value: 'FEASIBLE',
    label: 'Lắp được',
    hint: 'Đạt đủ ba yêu cầu dưới đây, lắp theo phương án bình thường, không cần xử lý thêm.',
  },
  {
    value: 'FEASIBLE_WITH_CONDITIONS',
    label: 'Lắp được, có điều kiện',
    hint: 'Có yêu cầu ở trên chưa đạt nhưng xử lý được trước khi lắp: gia cố mái, dời vật cản, bổ sung thiết bị an toàn, nâng cấp tủ điện hay dây dẫn… Ghi rõ yêu cầu nào và việc cần làm ở ô lý do.',
  },
  {
    value: 'NOT_FEASIBLE',
    label: 'Không lắp được',
    hint: 'Có yêu cầu ở trên không đạt và không xử lý được. Ghi rõ yêu cầu nào và lý do ở ô bên dưới.',
  },
] as const

/**
 * Đánh giá riêng kết cấu, điện và PCCC (đánh giá của kỹ thuật viên, không phải văn bản pháp lý). Có mục "Không phù hợp" hoặc "Phù
 * hợp, có điều kiện" thì không được kết luận "Lắp được"
 */
export const SUITABILITIES = [
  { value: 'SUITABLE', label: 'Phù hợp' },
  { value: 'SUITABLE_WITH_CONDITIONS', label: 'Phù hợp, có điều kiện' },
  { value: 'NOT_SUITABLE', label: 'Không phù hợp' },
] as const

/**
 * Giấy tờ pháp lý công trình cần trước khi thi công (`requiredPermits`, cùng mã với checklist của dự án). Mảng rỗng là không cần giấy
 * tờ nào, null là chưa đánh giá
 */
export const REQUIRED_PERMITS = [
  { value: 'GRID_CONNECTION_APPROVAL', label: 'Thoả thuận đấu nối điện (EVN)' },
  { value: 'FIRE_SAFETY_APPROVAL', label: 'Văn bản thẩm duyệt PCCC' },
  { value: 'STRUCTURAL_ASSESSMENT', label: 'Biên bản kiểm định kết cấu' },
] as const

/** Loại ảnh / tài liệu. Backend bắt ít nhất một ảnh loại ROOF trước khi hoàn thành */
export const ONSITE_ATTACHMENT_CATEGORIES = [
  { value: 'ROOF', label: 'Mái' },
  { value: 'ELECTRICAL', label: 'Tủ điện, đấu nối' },
  { value: 'OBSTACLE', label: 'Vật cản' },
  { value: 'SITE', label: 'Toàn cảnh công trình' },
  { value: 'DOCUMENT', label: 'Giấy tờ' },
] as const

export const ONSITE_OBSTACLE_KINDS = [
  { value: 'WATER_TANK', label: 'Bồn nước' },
  { value: 'CHIMNEY', label: 'Ống khói' },
  { value: 'VENT', label: 'Ống thông gió' },
  { value: 'SKYLIGHT', label: 'Cửa mái lấy sáng' },
  { value: 'ANTENNA', label: 'Ăng-ten' },
  { value: 'TREE_SHADE', label: 'Bóng cây' },
  { value: 'BUILDING_SHADE', label: 'Bóng nhà bên cạnh' },
  { value: 'OTHER', label: 'Khác' },
] as const

/** Gợi ý cho hai ô chữ tự do của backend (roofType, roofMaterial), vẫn gõ được giá trị khác */
export const ROOF_TYPE_SUGGESTIONS = ['Mái bằng', 'Sân thượng', 'Mái dốc một mặt', 'Mái dốc hai mặt', 'Mái nhiều mặt']
export const ROOF_MATERIAL_SUGGESTIONS = ['Tôn', 'Ngói', 'Bê tông', 'Fibro xi măng', 'Kính']

/** Lựa chọn của các ô tủ điện; giá trị chính là chữ ghi vào `electricalCabinetNotes` */
export const CABINET_LOCATION_SUGGESTIONS = [
  'Trong nhà, tầng trệt',
  'Trong nhà, trên lầu',
  'Nhà xe, gara',
  'Ngoài trời, mặt tiền',
  'Cạnh công tơ điện',
]
export const CABINET_PHASES = ['1 pha', '3 pha']
export const MAIN_BREAKER_SUGGESTIONS = ['32 A', '40 A', '50 A', '63 A', '80 A', '100 A', '125 A']
export const CABINET_SPARE_SPACES = ['Còn chỗ lắp thêm aptomat', 'Hết chỗ, cần lắp tủ phụ']

/** Giới hạn của backend (Validate, Trim, OnSiteSurveyOptions) */
export const ONSITE_SURVEY_LIMITS = {
  maxSideM: 500,
  maxObstacles: 50,
  maxObstacleHeightM: 100,
  maxObstacleAreaM2: 10_000,
  roofTextLength: 50,
  longNoteLength: 2000,
  inverterLocationLength: 500,
  notesLength: 4000,
  obstacleDescriptionLength: 500,
  maxAttachments: 60,
} as const
