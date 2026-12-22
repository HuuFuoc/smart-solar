import type { ApiErrorBody } from '@/types/res/apiRes'

// Lỗi API. `details` không có kiểu trong swagger nên parser nhận nhiều dạng
// Câu hiển thị: bản dịch theo `code`, nếu không có thì message của server, cuối cùng là câu theo HTTP status

/** Lỗi theo từng field, đã chuẩn hoá về { tenField: "thông báo đầu tiên" }. */
export type FieldErrors = Record<string, string>

export class ApiError extends Error {
  readonly status: number
  readonly code: string | null
  readonly fieldErrors: FieldErrors
  readonly traceId: string | null
  readonly details: unknown
  /** Số giây phải chờ theo header Retry-After (429); null khi server không gửi. */
  readonly retryAfter: number | null
  /** Câu gốc tiếng Anh của server, có khi kèm mã lý do trong ngoặc */
  readonly serverMessage: string | null

  constructor(init: {
    status: number
    message: string
    code?: string | null
    fieldErrors?: FieldErrors
    traceId?: string | null
    details?: unknown
    retryAfter?: number | null
    serverMessage?: string | null
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code ?? null
    this.fieldErrors = init.fieldErrors ?? {}
    this.traceId = init.traceId ?? null
    this.details = init.details
    this.retryAfter = init.retryAfter ?? null
    this.serverMessage = init.serverMessage ?? null
  }

  get hasFieldErrors() {
    return Object.keys(this.fieldErrors).length > 0
  }
}

// Bản dịch theo mã lỗi. Mã chưa có ở đây thì dùng message của server
/** Mã do web đặt khi hết thời gian chờ của request (axios timeout), không phải mã của backend */
export const REQUEST_TIMEOUT = 'REQUEST_TIMEOUT'

const ERROR_MESSAGES: Record<string, string> = {
  REQUEST_TIMEOUT: 'Máy chủ phản hồi quá lâu nên đã ngừng chờ. Thử lại sau ít phút.',
  AUTH_INVALID_CREDENTIALS: 'Email hoặc mật khẩu không chính xác, hoặc tài khoản chưa thể đăng nhập.',
  AUTH_EMAIL_ALREADY_EXISTS: 'Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác.',
  AUTH_VALIDATION_FAILED: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các ô được đánh dấu.',
  AUTH_VERIFICATION_TOKEN_INVALID_OR_EXPIRED: 'Liên kết xác minh không hợp lệ hoặc đã hết hạn.',
  AUTH_PASSWORD_RESET_TOKEN_INVALID_OR_EXPIRED: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
  AUTH_REFRESH_TOKEN_INVALID: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  AUTH_UNAUTHORIZED: 'Bạn cần đăng nhập để thực hiện thao tác này.',
  AUTH_TOO_MANY_REQUESTS: 'Bạn thao tác quá nhanh. Vui lòng chờ ít phút rồi thử lại.',
  SCHEMA_NOT_READY: 'Hệ thống đang cập nhật. Vui lòng thử lại sau ít phút.',
  // Đổi mật khẩu
  AUTH_CURRENT_PASSWORD_INVALID: 'Mật khẩu hiện tại không đúng.',
  // Sản phẩm
  CATALOG_PRODUCT_NOT_FOUND: 'Không tìm thấy sản phẩm. Có thể sản phẩm đã bị xoá.',
  // Khách hàng, đánh giá sơ bộ, yêu cầu khảo sát
  PRESURVEY_UNAUTHORIZED: 'Bạn cần đăng nhập để thực hiện thao tác này.',
  PRESURVEY_VALIDATION_FAILED: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các ô được đánh dấu.',
  CUSTOMER_ALREADY_EXISTS: 'Tài khoản này đã có hồ sơ khách hàng.',
  CUSTOMER_PROFILE_NOT_FOUND: 'Tài khoản chưa có hồ sơ khách hàng. Hãy khai báo thông tin khách hàng trước.',
  PROPERTY_SITE_NOT_FOUND: 'Không tìm thấy địa điểm lắp đặt.',
  PROPERTY_SITE_NOT_OWNED: 'Địa điểm này không thuộc tài khoản của bạn.',
  ADMINISTRATIVE_LOCATION_UNKNOWN: 'Phường, xã này không có trong danh mục. Chọn lại trong danh sách.',
  ADMINISTRATIVE_LOCATION_SUPERSEDED:
    'Phường, xã này đã sáp nhập hoặc đổi tên. Chọn phường, xã hiện tại trong danh sách.',
  ADMINISTRATIVE_LOCATION_OUT_OF_SERVICE_AREA: 'Hiện Smart Solar chỉ nhận công trình tại TP.HCM.',
  PRE_SURVEY_NOT_FOUND: 'Không tìm thấy bản đánh giá.',
  PRE_SURVEY_NOT_OWNED: 'Bản đánh giá này không thuộc tài khoản của bạn.',
  PRE_SURVEY_NOT_EDITABLE: 'Bản đánh giá đã gửi nên không sửa được nữa.',
  PRE_SURVEY_ALREADY_SUBMITTED: 'Bản đánh giá này đã được gửi trước đó.',
  PRE_SURVEY_INCOMPLETE: 'Bản đánh giá còn thiếu số liệu. Điền đủ các ô ở bước số liệu mặt lắp rồi gửi lại.',
  SURVEY_REQUEST_UNAVAILABLE: 'Yêu cầu này đã có người nhận hoặc không còn chờ xử lý.',
  SURVEY_REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu khảo sát.',
  // Đặt khảo sát trực tiếp (không qua đánh giá sơ bộ)
  SURVEY_REQUEST_ALREADY_OPEN:
    'Địa điểm này đang có một yêu cầu khảo sát gửi từ đánh giá sơ bộ. Đặt giờ trên yêu cầu đó, hoặc rút yêu cầu đó trước.',
  CONTACT_PHONE_REQUIRED: 'Tài khoản chưa có số điện thoại. Ghi số điện thoại để kỹ thuật viên liên hệ.',
  SURVEY_REQUEST_NOT_ASSIGNED: 'Yêu cầu này không do bạn phụ trách nên không xem được chi tiết.',
  // Rút / đóng yêu cầu (khách rút, kinh doanh đóng). Đã đóng thì không mở lại
  SURVEY_REQUEST_CLOSED: 'Yêu cầu này đã đóng nên không thay đổi được nữa.',
  SURVEY_REQUEST_CONTRACT_EXISTS: 'Yêu cầu đã có hợp đồng nên không rút hoặc đóng được.',
  SURVEY_REQUEST_APPOINTMENT_OPEN: 'Yêu cầu còn lịch khảo sát đang hẹn. Huỷ lịch trước rồi thử lại.',
  SURVEY_REQUEST_NOT_FEASIBLE_UNCONFIRMED:
    'Chỉ chọn "Khảo sát kết luận không lắp được" khi biên bản khảo sát kết luận như vậy.',
  SURVEY_REQUEST_CLOSURE_CONFLICT: 'Báo giá của yêu cầu vừa thay đổi (có thể khách vừa đồng ý). Tải lại rồi xem lại.',
  // Mặt lắp và mô phỏng
  PRE_SURVEY_CONCURRENTLY_MODIFIED:
    'Bản đánh giá vừa được sửa ở nơi khác (tab hoặc máy khác). Tải lại bản mới nhất rồi lưu lại.',
  SIMULATION_VALIDATION_FAILED: 'Cấu hình mô phỏng chưa hợp lệ. Kiểm tra lại các ô được đánh dấu.',
  SURFACE_NOT_DEFINED: 'Chưa lưu mặt lắp. Lưu kích thước mặt lắp rồi chạy mô phỏng.',
  PRODUCT_NOT_FOUND: 'Tấm pin này không còn bán. Chọn tấm pin khác.',
  PRODUCT_NOT_SOLAR_PANEL: 'Sản phẩm đã chọn không phải tấm pin. Chọn tấm pin khác.',
  PRODUCT_SPEC_INCOMPLETE: 'Tấm pin này thiếu công suất hoặc kích thước nên chưa mô phỏng được. Chọn tấm pin khác.',
  INSTALLATION_BELOW_DOCUMENTED_MINIMUM:
    'Khoảng cách đã nhập nhỏ hơn mức tối thiểu trong tài liệu của nhà sản xuất. Tăng khoảng cách rồi chạy lại.',
  INSTALLATION_PARAMETER_REQUIRED: 'Thiếu một khoảng cách lắp đặt bắt buộc. Nhập đủ các ô khoảng cách rồi chạy lại.',
  PANEL_FACES_INTO_SURFACE:
    'Với góc và hướng này, mặt tấm pin sẽ quay vào mặt mái. Đổi hướng tấm hoặc giảm góc nghiêng.',
  PANEL_ORIENTATION_UNSUPPORTED: 'Bản mô phỏng chưa hỗ trợ góc và hướng tấm pin này. Thử góc nghiêng hoặc hướng khác.',
  SIMULATION_LAYOUT_LIMIT_EXCEEDED:
    'Bố trí vượt 5.000 tấm, giới hạn của bản mô phỏng sơ bộ. Thu nhỏ mặt lắp hoặc chọn tấm pin lớn hơn.',
  SIMULATION_SOURCE_CHANGED: 'Mặt lắp vừa thay đổi sau lần tải trước. Đã tải lại mặt lắp, hãy chạy mô phỏng lại.',
  SIMULATION_NOT_FOUND: 'Không tìm thấy lần mô phỏng này.',
  SIMULATION_ACCESS_DENIED: 'Bạn không có quyền xem mô phỏng của bản đánh giá này.',
  SIMULATION_EXPIRED: 'Kết quả lần chạy này đã hết hạn (hệ thống chỉ giữ 24 giờ). Chạy lại mô phỏng.',
  SIMULATION_CACHE_UNAVAILABLE: 'Tạm thời không đọc được kết quả mô phỏng. Thử lại sau ít phút.',
  SIMULATION_SELECTION_CONFLICT: 'Mô phỏng chính vừa được đổi ở nơi khác. Đã tải lại, hãy chọn lại.',
  // Lịch khảo sát
  SCHEDULING_VALIDATION_FAILED: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các ô được đánh dấu.',
  SURVEY_SLOT_UNAVAILABLE: 'Giờ vừa chọn không còn trống. Danh sách giờ đã được tải lại, hãy chọn giờ khác.',
  SURVEY_BOOKING_ALREADY_EXISTS: 'Yêu cầu này đã có lịch hẹn. Tải lại trang để xem lịch hiện tại.',
  SURVEY_BOOKING_NOT_FOUND: 'Yêu cầu này chưa có lịch hẹn đang hiệu lực.',
  INVALID_BOOKING_TIME:
    'Giờ này không đặt được: giờ bắt đầu phải theo mốc 30 phút, nằm trọn trong giờ làm của kỹ thuật viên, cách bây giờ đủ thời gian đặt trước tối thiểu và trong 30 ngày tới.',
  INVALID_BOOKING_STATE:
    'Lịch hẹn đã đổi trạng thái (đã phân công, đã qua giờ hoặc đã huỷ) nên không làm được thao tác này. Tải lại để xem trạng thái mới.',
  TECHNICIAN_NOT_AVAILABLE: 'Kỹ thuật viên này không nhận được lịch vào giờ đó. Tải lại danh sách và chọn người khác.',
  TECHNICIAN_NOT_FOUND: 'Không tìm thấy kỹ thuật viên.',
  APPOINTMENT_CONCURRENCY_CONFLICT: 'Lịch hẹn vừa được thay đổi ở nơi khác. Đã tải lại, hãy thử lại.',
  SITE_LOCATION_REQUIRED: 'Địa điểm chưa có mã phường, xã nên chưa biết thuộc khu vực nào để xếp kỹ thuật viên.',
  NO_ZONE_COVERAGE: 'Phường, xã của công trình chưa thuộc khu vực phục vụ nào. Bộ phận kinh doanh sẽ liên hệ xếp lịch.',
  ZONE_NOT_SERVICEABLE: 'Khu vực của công trình đang tạm ngừng nhận lịch.',
  NO_ZONE_TECHNICIAN: 'Khu vực của công trình chưa có kỹ thuật viên. Bộ phận kinh doanh sẽ liên hệ xếp lịch.',
  NO_AVAILABLE_TECHNICIAN: 'Kỹ thuật viên của khu vực đã kín lịch. Chọn ngày khác.',
  SCHEDULE_CONFLICT: 'Giờ này kỹ thuật viên của khu vực đã kín lịch. Chọn giờ khác.',
  APPOINTMENT_ALREADY_TAKEN: 'Lịch này vừa có người nhận trước. Danh sách đã được tải lại.',
  SURVEY_REQUEST_NOT_OWNED: 'Bạn chưa nhận yêu cầu này nên chưa phân công được. Nhận yêu cầu trước.',
  ASSIGNMENT_REASON_REQUIRED: 'Ghi lý do phân công.',
  // Điều phối khi khu vực chưa có kỹ thuật viên nhận lịch
  DISPATCH_REQUEST_OPEN:
    'Yêu cầu đang chờ Smart Solar xếp kỹ thuật viên. Trả lời đề xuất hoặc huỷ yêu cầu xếp lịch trước.',
  DISPATCH_NOT_NEEDED: 'Khu vực của công trình đã có giờ trống vào các khung bạn chọn. Hãy đặt giờ trực tiếp.',
  DISPATCH_REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu xếp kỹ thuật viên.',
  DISPATCH_PROPOSAL_NOT_FOUND: 'Không tìm thấy đề xuất này.',
  DISPATCH_INVALID_STATE: 'Yêu cầu xếp kỹ thuật viên đã xử lý xong hoặc vừa đổi trạng thái. Tải lại để xem.',
  DISPATCH_STALE_REVISION: 'Yêu cầu vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  DISPATCH_REASON_REQUIRED: 'Ghi lý do.',
  PROPOSAL_ALREADY_PENDING: 'Đang có một đề xuất chờ khách trả lời. Rút đề xuất đó trước.',
  PROPOSAL_NOT_PENDING: 'Đề xuất này đã được trả lời hoặc không còn hiệu lực.',
  PROPOSAL_EXPIRED: 'Đề xuất đã hết hạn trả lời. Smart Solar sẽ gửi đề xuất khác.',
  APPOINTMENT_RECOVERY_REASON_REQUIRED: 'Lịch đã qua giờ mà chưa khảo sát: ghi lý do đổi giờ.',
  ONSITE_SURVEY_IN_PROGRESS: 'Kỹ thuật viên đã bắt đầu khảo sát nên không đổi giờ được nữa.',
  TECHNICIAN_OUTSIDE_ZONE: 'Kỹ thuật viên này không thuộc khu vực của công trình.',
  SITE_HAS_ACTIVE_BOOKING: 'Địa điểm đang có lịch khảo sát nên chưa đổi được vị trí.',
  APPOINTMENT_NOT_FOUND: 'Không tìm thấy lịch hẹn, hoặc lịch không còn giao cho bạn.',
  TECHNICIAN_HAS_CONFLICTING_APPOINTMENTS:
    'Thay đổi này làm hỏng lịch hẹn đã có. Đổi giờ hoặc chuyển các lịch bên dưới cho người khác trước.',
  TECHNICIAN_PROFILE_REQUIRED: 'Lưu hồ sơ nhận lịch của kỹ thuật viên trước.',
  // Chức năng chưa bật trên hệ thống (lắp đặt, sau bán, kho tri thức)
  FEATURE_PENDING_MIGRATION: 'Chức năng này chưa được bật trên hệ thống. Liên hệ quản trị hệ thống.',
  // Lắp đặt (mọi vai trò)
  VALIDATION_FAILED: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các ô được đánh dấu.',
  INSTALLATION_PROJECT_NOT_FOUND: 'Không tìm thấy công trình, hoặc bạn không còn quyền xem công trình này.',
  INSTALLATION_INVALID_STATE:
    'Công trình đã đổi trạng thái nên không làm được thao tác này. Tải lại để xem trạng thái mới.',
  INSTALLATION_STALE_REVISION: 'Công trình vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  INSTALLATION_REASON_REQUIRED: 'Ghi lý do.',
  INSTALLATION_NOT_HANDED_OVER: 'Công trình chưa được bàn giao.',
  INSTALLATION_EVIDENCE_NOT_FOUND: 'Không tìm thấy ảnh này trong công trình.',
  INSTALLATION_EVIDENCE_OBJECT_MISSING: 'Ảnh này không còn nên không xem được nữa.',
  // Lắp đặt: kỹ thuật viên
  INSTALLATION_ASSIGNMENT_NOT_PENDING:
    'Bạn đã nhận việc này nên không từ chối được nữa. Báo quản lý nếu cần đổi người.',
  INSTALLATION_ASSIGNMENT_NOT_ACCEPTED: 'Nhận việc trước rồi mới thi công được.',
  INSTALLATION_TOO_EARLY_TO_START: 'Chưa tới ngày thi công nên chưa bắt đầu được.',
  INSTALLATION_SCHEDULE_EXPIRED: 'Đã hết khung giờ thi công. Báo quản lý xếp lại lịch trước khi bắt đầu.',
  INSTALLATION_EVIDENCE_REQUIRED: 'Cần ít nhất một ảnh thi công của lượt này trước khi gửi báo cáo hoàn thành.',
  INSTALLATION_ASSETS_REQUIRED: 'Ghi tấm pin và inverter đã lắp trước khi gửi báo cáo hoàn thành.',
  INSTALLATION_DUPLICATE_SERIAL:
    'Có serial đã được ghi trên hệ thống (trùng hãng và serial). Không serial nào của lần này được lưu. Kiểm tra lại.',
  // Ghi serial theo danh sách / dãy (backend 0ff75df)
  INSTALLATION_SERIAL_BATCH_VALIDATION_FAILED:
    'Danh sách hoặc dãy serial chưa hợp lệ. Kiểm tra các ô được đánh dấu; không serial nào của lần này được lưu.',
  INSTALLATION_ASSET_QUANTITY_EXCEEDED:
    'Vượt số lượng đã ký trong hợp đồng của một sản phẩm. Sửa hoặc xoá dòng ghi nhầm trước.',
  INSTALLATION_EQUIPMENT_NOT_CONTRACTED:
    'Sản phẩm này không có trong hợp đồng đã ký. Chỉ lắp được đúng sản phẩm của hợp đồng (không thay sản phẩm khác).',
  INSTALLATION_CONTRACTED_EQUIPMENT_MISMATCH:
    'Thiết bị đã lắp chưa đúng sản phẩm và số lượng của hợp đồng đã ký. Sửa lại thiết bị rồi gửi lại.',
  INSTALLATION_SERIALS_REQUIRED:
    'Còn tấm pin hoặc inverter ghi theo lô chưa có serial. Đổi các lô đó sang serial rồi gửi lại báo cáo.',
  INSTALLATION_ASSET_PRODUCT_VALIDATION_FAILED:
    'Thiết bị không khớp danh mục: loại thiết bị, hãng hoặc model khác sản phẩm đã chọn, hoặc pin lưu trữ / đồng hồ chưa chọn sản phẩm của hợp đồng.',
  INSTALLATION_ASSET_QUANTITY_VALIDATION_FAILED:
    'Số lượng hoặc số serial của một dòng chưa hợp lệ. Kiểm tra các dòng được đánh dấu.',
  INSTALLATION_ASSET_NOT_FOUND: 'Dòng thiết bị này không còn (có thể đã xoá). Đã tải lại.',
  INSTALLATION_ASSET_UNCHANGED: 'Thông tin không đổi so với lúc ghi.',
  INSTALLATION_ASSET_PROTECTED: 'Thiết bị này đã có bảo hành hoặc lịch sử sau bán nên không sửa, xoá được.',
  INSTALLATION_REWORK_SCHEDULE_REQUIRED: 'Chờ quản lý xếp lịch sửa lại rồi mới sửa được.',
  INSTALLATION_IDEMPOTENCY_KEY_REUSED: 'Lần lưu này trùng với một lần lưu khác. Bấm Lưu lại một lần nữa.',
  INSTALLATION_IDEMPOTENCY_KEY_VALIDATION_FAILED: 'Không lưu được thiết bị. Tải lại trang rồi thử lại.',
  INSTALLATION_MATERIAL_QUANTITY_VALIDATION_FAILED: 'Số lượng vật tư chưa hợp lệ: từ 0 đến 1.000.000, tối đa 3 số lẻ.',
  INSTALLATION_MATERIAL_PRODUCT_VALIDATION_FAILED:
    'Sản phẩm này không ghi như vật tư được (dịch vụ, hoặc thiết bị cần ghi ở mục Thiết bị đã lắp).',
  INSTALLATION_MATERIAL_ALREADY_RECORDED: 'Vật tư này đã có số ghi trước đó. Ghi lý do để sửa số.',
  INSTALLATION_MATERIAL_UNCHANGED: 'Số lượng không đổi so với lúc ghi.',
  INSTALLATION_MATERIAL_NOT_FOUND: 'Bản ghi vật tư này không còn (có thể đã bỏ). Đã tải lại.',
  // Lắp đặt: quản lý
  INSTALLATION_CONTRACT_NOT_FOUND: 'Không tìm thấy hợp đồng.',
  INSTALLATION_CONTRACT_NOT_PAID:
    'Hợp đồng chưa sẵn sàng thi công: hợp đồng trả 30/70 cần đủ chữ ký của khách và quản lý và đã nhận 30%; hợp đồng cũ cần đã thanh toán đủ.',
  INSTALLATION_SURVEY_NOT_VALID:
    'Biên bản khảo sát chưa kết luận lắp được (kết cấu mái, PCCC hoặc điện không phù hợp, hoặc là kết luận có điều kiện của biên bản cũ).',
  INSTALLATION_PROJECT_EXISTS: 'Hợp đồng này đã có dự án thi công. Danh sách đã được tải lại.',
  INSTALLATION_INVALID_SCHEDULE:
    'Khoảng thời gian chưa hợp lệ: kết thúc phải sau bắt đầu, bắt đầu ở tương lai, trong vòng một năm tới và không dài quá số ngày hệ thống cho phép cho một lần phân công.',
  CROSS_ZONE_AUTHORIZATION_REQUIRED:
    'Kỹ thuật viên này không thuộc khu vực của công trình: đánh dấu cho phép phân công ngoài khu vực và ghi lý do.',
  TECHNICIAN_SCHEDULE_CONFLICT:
    'Kỹ thuật viên đã có lịch khác (hoặc chưa đủ thời gian nghỉ giữa hai việc) trong khoảng này. Chọn người khác hoặc đổi thời gian.',
  TECHNICIAN_ON_LEAVE: 'Kỹ thuật viên nghỉ trong khoảng thời gian này.',
  OUTSIDE_WORKING_HOURS: 'Khoảng thời gian nằm ngoài ngày làm hoặc giờ làm của kỹ thuật viên.',
  TECHNICIAN_SCHEDULING_DISABLED: 'Kỹ thuật viên đang tắt nhận lịch.',
  TECHNICIAN_INACTIVE: 'Tài khoản này không phải kỹ thuật viên đang hoạt động.',
  // Tải tệp lên kho
  FILE_INVALID_PURPOSE: 'Mục đích tải tệp không hợp lệ.',
  FILE_UPLOAD_NOT_ALLOWED: 'Tài khoản của bạn không được tải loại tệp này lên.',
  FILE_TYPE_NOT_ALLOWED: 'Loại tệp này không được nhận ở đây. Kiểm tra loại tệp và đuôi tên tệp.',
  FILE_TOO_LARGE: 'Tệp rỗng hoặc lớn hơn cỡ cho phép.',
  FILE_BUCKET_NOT_ALLOWED: 'Chức năng tải tệp đang tạm tắt. Liên hệ quản trị hệ thống.',
  FILE_INVALID_OBJECT_KEY: 'Vị trí lưu tệp không hợp lệ. Tải lại tệp.',
  FILE_ALREADY_REGISTERED: 'Tệp này đã được đăng ký. Tải lại tệp.',
  FILE_NOT_FOUND: 'Không tìm thấy tệp, hoặc tệp do tài khoản khác tải lên.',
  FILE_NOT_VERIFIED: 'Tệp chưa được xác minh nên chưa dùng được.',
  FILE_WRONG_PURPOSE: 'Tệp này được tải lên cho việc khác nên không dùng ở đây được.',
  FILE_NOT_OWNED: 'Tệp này do tài khoản khác tải lên.',
  FILE_ALREADY_LINKED: 'Ảnh này đã được gắn trước đó.',
  FILE_CONTENT_CHANGED: 'Tệp trên kho đã thay đổi sau khi xác minh nên không dùng được nữa.',
  FILE_STORAGE_UNAVAILABLE: 'Hệ thống chưa kiểm tra được tệp. Thử lại sau ít phút.',
  FILE_NOT_SIGNABLE: 'Không mở được tệp này.',
  FILE_OBJECT_MISSING: 'Tệp không còn trên kho lưu trữ (bị xoá hoặc đổi). Chọn lại tệp rồi thử lại.',
  STORAGE_NOT_CONFIGURED: 'Chức năng tải tệp đang tạm tắt. Liên hệ quản trị hệ thống.',
  STORAGE_UNAVAILABLE: 'Tạm thời chưa mở được tệp. Thử lại sau ít phút.',
  STORAGE_PUBLIC_URL_NOT_CONFIGURED: 'Hiện chưa nhận ảnh tải từ máy. Dán link ảnh (https) thay thế.',
  // Gói dịch vụ sau lắp đặt (khách hàng). Mua gói dùng mã PROJECT_NOT_FOUND khi không tìm thấy hợp đồng
  AFTER_SALES_PROJECT_NOT_FOUND: 'Không tìm thấy hợp đồng hoặc công trình này trong tài khoản của bạn.',
  AFTER_SALES_VALIDATION_FAILED: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra lại các ô được đánh dấu.',
  AFTER_SALES_INVALID_STATE: 'Trạng thái đã thay đổi nên không làm được thao tác này. Tải lại để xem trạng thái mới.',
  AFTER_SALES_STALE_REVISION: 'Dữ liệu vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  AFTER_SALES_REASON_REQUIRED: 'Ghi lý do.',
  NOTIFICATION_NOT_FOUND: 'Không tìm thấy thông báo này.',
  SERVICE_PACKAGE_NOT_FOUND: 'Không tìm thấy gói này. Danh sách gói đã được tải lại.',
  SERVICE_PACKAGE_INACTIVE: 'Gói này đã ngừng bán. Danh sách gói đã được tải lại.',
  SERVICE_SUBSCRIPTION_NOT_FOUND: 'Không tìm thấy gói đã mua.',
  // Backend 763cb0b dùng chung mã này cho: kỳ cùng loại đã trả chờ bắt đầu, tấm pin đã có / đang giữ chỗ, gói cả công trình và gói
  // theo tấm pin trùng nhau, gói đi kèm hợp đồng còn chờ đối soát
  SERVICE_SUBSCRIPTION_OVERLAP:
    'Đã có gói cùng loại đang áp dụng, đã thanh toán chờ bắt đầu hoặc đang giữ chỗ cho công trình / các tấm pin này trong cùng thời gian, nên chưa mua thêm được.',
  // Bảo hành, sửa chữa, bảo trì
  AFTER_SALES_NOT_HANDED_OVER: 'Công trình chưa bàn giao nên chưa gửi yêu cầu bảo hành, bảo trì được.',
  SERVICE_REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu này.',
  SERVICE_ITEM_NOT_FOUND: 'Không tìm thấy hạng mục này. Đã tải lại, kiểm tra rồi thử lại.',
  SERVICE_VISIT_NOT_FOUND: 'Không tìm thấy buổi hẹn, hoặc buổi hẹn không còn giao cho bạn.',
  SERVICE_QUOTATION_NOT_FOUND: 'Không tìm thấy báo giá.',
  SERVICE_QUOTATION_DECIDED_ON_SITE:
    'Báo giá này do kỹ thuật viên lập và chốt tại công trình. Kỹ thuật viên ghi câu trả lời của bạn, bạn không cần làm gì.',
  SERVICE_QUOTATION_EXPIRED: 'Báo giá đã hết hạn. Liên hệ Smart Solar để nhận báo giá mới.',
  SERVICE_QUOTATION_PRICE_MISSING:
    'Có sản phẩm chưa có giá trong danh mục nên chưa lập được báo giá. Đổi sản phẩm khác hoặc nhờ quản trị đặt giá.',
  SERVICE_QUOTATION_PRODUCT_UNAVAILABLE: 'Có sản phẩm đã ngừng bán hoặc không tính giá bằng VND. Chọn sản phẩm khác.',
  AFTER_SALES_ASSET_NOT_FOUND: 'Thiết bị đã chọn không thuộc công trình này.',
  AFTER_SALES_MANUFACTURER_WARRANTY_POLICY_PENDING:
    'Chưa xét theo bảo hành của hãng được vì quy định xử lý chưa ban hành. Chọn hình thức khác.',
  AFTER_SALES_WARRANTY_SOURCE_UNVERIFIED:
    'Thiết bị này chưa có hạn bảo hành của hãng được xác nhận (theo danh mục sản phẩm, tính từ ngày khách nghiệm thu).',
  AFTER_SALES_WARRANTY_ACTIVATION_RECORDED: 'Thiết bị này đã có ngày kích hoạt bảo hành. Ngày đã ghi không sửa được.',
  AFTER_SALES_PAYMENT_REQUIRED: 'Khách chưa thanh toán phần phải trả tiền nên chưa làm được.',
  AFTER_SALES_PAID_CANCELLATION_UNSUPPORTED:
    'Việc hoặc gói đã thanh toán không huỷ được trên hệ thống, vì hệ thống không xử lý hoàn tiền.',
  AFTER_SALES_EVIDENCE_REQUIRED: 'Cần ít nhất một ảnh hiện trường của buổi này trước khi gửi báo cáo.',
  AFTER_SALES_PARTS_UNAVAILABLE:
    'Chưa đủ linh kiện nên không bắt đầu làm được. Kết thúc buổi bảo hành, bảo trì để quản lý xếp buổi sửa.',
  AFTER_SALES_REPAIR_TIME_INSUFFICIENT:
    'Thời gian sửa vượt khung giờ của buổi này. Kết thúc buổi bảo hành, bảo trì để quản lý xếp buổi sửa riêng.',
  AFTER_SALES_CHANGE_TOO_LATE: 'Đã quá hạn đổi hoặc huỷ trên mạng. Liên hệ Smart Solar.',
  AFTER_SALES_TECHNICIAN_UNAVAILABLE:
    'Kỹ thuật viên không nhận được buổi hẹn vào giờ này (trùng lịch, nghỉ hoặc ngoài giờ làm). Chọn người khác hoặc đổi giờ.',
  MAINTENANCE_BOOKING_TOO_SOON: 'Ngày hẹn quá gần so với thời gian phải đặt trước. Chọn ngày xa hơn.',
  SITE_HAS_ACTIVE_INSTALLATION: 'Công trình đang thi công nên chưa đổi được phường, xã của địa điểm.',
  // Khảo sát tại công trình
  ONSITE_APPOINTMENT_NOT_FOUND: 'Không tìm thấy lịch khảo sát, hoặc lịch không còn giao cho bạn.',
  ONSITE_APPOINTMENT_NOT_CONFIRMED: 'Nhận lịch này trước rồi mới khảo sát được.',
  ONSITE_SURVEY_TOO_EARLY: 'Chưa tới giờ bắt đầu khảo sát. Bắt đầu được khi gần tới giờ hẹn.',
  ONSITE_SURVEY_NOT_FOUND: 'Bấm Bắt đầu khảo sát trước rồi mới thêm ảnh được.',
  ONSITE_SURVEY_ALREADY_COMPLETED: 'Khảo sát này đã hoàn thành. Muốn sửa thì gửi bổ sung biên bản kèm lý do.',
  ONSITE_SURVEY_NOT_COMPLETED: 'Biên bản chưa hoàn thành nên chưa bổ sung được. Sửa thẳng trên biên bản rồi lưu.',
  ONSITE_SURVEY_NOT_STARTED: 'Bấm Bắt đầu khảo sát tại công trình trước khi hoàn thành.',
  ONSITE_SURVEY_INCOMPLETE: 'Còn thiếu số đo hoặc đánh giá bắt buộc. Điền các ô được đánh dấu rồi hoàn thành lại.',
  ONSITE_SURVEY_STALE_REVISION: 'Biên bản vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  ONSITE_SURVEY_BOM_VALIDATION_FAILED:
    'Bảng vật tư có sản phẩm không còn bán, sai loại hoặc số lượng chưa đúng. Sửa các dòng được đánh dấu rồi thử lại.',
  ONSITE_SURVEY_EVIDENCE_REQUIRED: 'Cần ít nhất một ảnh loại Mái trước khi hoàn thành khảo sát.',
  ONSITE_SURVEY_ATTACHMENT_NOT_FOUND: 'Không tìm thấy ảnh này trong biên bản.',
  INVALID_STATE_TRANSITION:
    'Trạng thái đã thay đổi nên không làm được thao tác này. Tải lại trang để xem trạng thái mới.',
  SALES_TASK_NOT_FOUND: 'Không tìm thấy việc này.',
  SALES_TASK_ALREADY_CLAIMED: 'Việc này vừa có người nhận trước. Danh sách đã được tải lại.',
  AFTER_SALES_DUPLICATE_SERIAL: 'Đã có thiết bị khác cùng hãng và số serial này. Kiểm tra lại số serial.',
  // Thiết bị mang đi sửa
  EQUIPMENT_PICKUP_RECEIPT_NOT_FOUND: 'Không tìm thấy phiếu nhận thiết bị này.',
  EQUIPMENT_PICKUP_ITEM_NOT_FOUND: 'Không tìm thấy thiết bị này trong phiếu nhận.',
  AFTER_SALES_EQUIPMENT_ALREADY_OFF_SITE: 'Thiết bị này đang nằm trong một phiếu nhận khác.',
  AFTER_SALES_EQUIPMENT_OFF_SITE: 'Còn thiết bị mang đi sửa chưa lắp lại nên chưa làm được bước này.',
  AFTER_SALES_ASSET_NOT_SERIALISED:
    'Dòng này là lô ghi theo số lượng. Tách thiết bị khỏi lô (ghi serial) rồi mới mang đi được.',
  AFTER_SALES_SERIAL_MISMATCH: 'Serial không khớp. Thiết bị chưa được nhận lắp lại.',
  AFTER_SALES_PICKUP_ACKNOWLEDGEMENT_REQUIRED:
    'Khách chưa xác nhận phiếu nhận thiết bị của buổi này. Nhờ khách xác nhận, hoặc rút phiếu nếu không mang đi nữa.',
  AFTER_SALES_RETURN_NOT_READY: 'Thiết bị chưa về Smart Solar hoặc chưa sẵn sàng trả lại. Thông tin đã được tải lại.',
  AFTER_SALES_RETURN_ALREADY_BOOKED: 'Thiết bị này đã có lịch hẹn trả. Thông tin đã được tải lại.',
  AFTER_SALES_RETURN_NOT_BOOKED: 'Khách chưa hẹn ngày nhận lại thiết bị này nên chưa xếp buổi trả được.',
  AFTER_SALES_RETURN_RECEIPT_REQUIRED:
    'Thiết bị trả lại khi chưa sửa được cần khách xác nhận đã nhận lại, không phải nghiệm thu sửa chữa.',
  WARRANTY_REPLACEMENT_NOT_ELIGIBLE:
    'Thiết bị chưa được đổi mới miễn phí (chưa ghi không sửa được, hoặc hệ thống xét không đủ điều kiện). Thông tin đã được tải lại.',
  // Mua thiết bị thay thế tại công trình (backend 9bff5a9)
  AFTER_SALES_DAMAGE_NOT_RECORDED: 'Ghi hư hỏng của thiết bị trước khi mời khách mua thiết bị thay thế.',
  AFTER_SALES_REPAIR_POSSIBLE:
    'Cách sửa của thiết bị không phải thay thiết bị: sửa theo quy trình sửa chữa. Không sửa được thì chẩn đoán lại với cách sửa Thay thiết bị.',
  AFTER_SALES_ENTITLEMENT_UNRESOLVED: 'Bảo hành của hạng mục chưa được quyết định. Bổ sung thông tin rồi thử lại.',
  AFTER_SALES_FREE_REPLACEMENT_APPLICABLE:
    'Bảo hành chịu thiết bị: thay theo quy trình bảo hành, không bán thiết bị mới cho khách.',
  AFTER_SALES_CHARGEABLE_REPLACEMENT_RETIRED:
    'Thay thiết bị có tính tiền không đề xuất ở đây nữa: kỹ thuật viên mời khách mua thiết bị thay thế (hợp đồng mới) trong buổi trả thiết bị.',
  // Khảo sát rút gọn của lần mua thiết bị thay thế (backend 75ce204)
  ONSITE_SURVEY_NOT_REPLACEMENT_PURCHASE:
    'Lịch này không phải mua thiết bị thay thế: khảo sát tại công trình như bình thường.',
  // Dùng lại biên bản khảo sát gốc cho lần mua thiết bị thay thế, báo cáo công việc thay thiết bị (backend dc7dc5a)
  AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED:
    'Không dùng lại được biên bản khảo sát gốc nên chưa mở mua thiết bị thay thế. Thiết bị thay thế cần khảo sát mới. Chưa có gì được ghi.',
  AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED:
    'Có hạng mục thay thiết bị chưa có thiết bị thay thế. Thêm thiết bị thay thế, hoặc bỏ đánh dấu Đã làm xong nếu chưa thay được. Chưa có gì được ghi.',
  ONSITE_SURVEY_REASSESSMENT_REQUIRED:
    'Không dùng lại được biên bản khảo sát của công trình hiện hữu cho lần thay này: khảo sát đầy đủ trên cùng lịch hẹn. Chưa có gì được ghi.',
  AFTER_SALES_PARTS_REQUIRE_CATALOG_PRICING:
    'Báo giá của kinh doanh chỉ tính nhân công và vận chuyển. Vật tư do kỹ thuật viên của yêu cầu chọn từ danh mục; thiết bị mới khách tự trả thì kỹ thuật viên mời khách mua thiết bị thay thế.',
  AFTER_SALES_REPLACEMENT_REQUIRES_PURCHASE:
    'Có hạng mục thay thiết bị mới khách tự trả, hoặc dòng báo giá là thiết bị nguyên chiếc (tấm pin, inverter, pin lưu trữ, đồng hồ). Thiết bị mới không báo giá ở đây: kỹ thuật viên mời khách mua thiết bị thay thế trong buổi hẹn. Bỏ dòng thiết bị rồi gửi lại.',
  AFTER_SALES_DISASTER_REPLACEMENT_EXCLUDED:
    'Gói bảo vệ thiên tai không hỗ trợ mua thiết bị mới. Hạng mục thay thiết bị chọn Khách trả tiền, hoặc đổi cách sửa thành sửa chữa.',
  // Đổi mới miễn phí và đăng ký thiết bị thay thế (backend 9b9a1c5)
  AFTER_SALES_REPLACEMENT_PRODUCT_INCOMPATIBLE:
    'Thiết bị thay thế không khớp: đổi mới miễn phí phải đúng sản phẩm của thiết bị gốc; thay đã trả tiền phải cùng loại thiết bị; hãng, model phải đúng danh mục.',
  AFTER_SALES_REPLACEMENT_PRODUCT_BLOCKED:
    'Không đăng ký được thiết bị thay miễn phí: thiết bị gốc không có sản phẩm danh mục hoặc sản phẩm đã bị xoá khỏi danh mục. Báo chủ doanh nghiệp xử lý ngoài hệ thống.',
  AFTER_SALES_REPLACEMENT_ENTITLEMENT_FINALIZED:
    'Quyền đổi mới miễn phí đã được chốt khi ghi không sửa được nên không ghi thêm thông tin đổi mới được nữa.',
  AFTER_SALES_COVERAGE_DECIDED_AUTOMATICALLY:
    'Hạng mục này do hệ thống tự xét bảo hành theo lịch bảo hành của hợp đồng. Quản lý chỉ quyết định chi phí cho hợp đồng cũ không có lịch bảo hành.',
  AFTER_SALES_REPLACEMENT_FUNDING_UNRESOLVED:
    'Hạng mục này không thuộc bảo hành nên chưa đăng ký thiết bị thay thế được (chưa có quy định ai trả).',
  AFTER_SALES_LOT_IDENTIFICATION_INVALID: 'Chọn một lô đang dùng, chưa có serial, của công trình này.',
  DISASTER_CLAIM_NOT_APPROVED:
    'Hỗ trợ của gói thiên tai chưa đủ điều kiện (hệ thống tự xét theo ảnh hiện trạng thiệt hại) nên chưa chọn gói thiên tai được.',
  DISASTER_RECONSIDERATION_USED: 'Yêu cầu này đã được xét lại một lần.',
  // Báo giá lắp đặt
  QUOTATION_NOT_FOUND: 'Không tìm thấy báo giá.',
  QUOTATION_SURVEY_NOT_COMPLETED: 'Kỹ thuật viên chưa hoàn thành khảo sát tại công trình nên chưa lập báo giá được.',
  QUOTATION_DRAFT_EXISTS: 'Yêu cầu này đã có một bản nháp báo giá. Đã tải lại, sửa tiếp bản đó.',
  QUOTATION_ACTIVE_EXISTS: 'Yêu cầu này đã có báo giá đã chốt. Lập bản sửa từ báo giá đó.',
  QUOTATION_NOT_DRAFT: 'Báo giá đã chốt nên không sửa được nữa. Lập bản sửa để đổi nội dung.',
  QUOTATION_NOT_ISSUED:
    'Báo giá này chưa chốt hoặc không còn chờ khách quyết định (đã có bản mới hoặc vừa thay đổi). Đã tải lại.',
  QUOTATION_EXPIRED: 'Báo giá đã hết hạn. Lập bản sửa để lấy giá danh mục hiện tại.',
  QUOTATION_INVALID_LINE:
    'Số liệu báo giá chưa hợp lệ: số lượng phải lớn hơn 0, đơn giá không âm, giảm giá không quá số tiền trước giảm và tổng phải lớn hơn 0.',
  QUOTATION_EMPTY: 'Thêm ít nhất một dòng trước khi chốt báo giá.',
  // 9b9a1c5: hợp đồng lắp đặt phải có thiết bị danh mục
  QUOTATION_EQUIPMENT_REQUIRED:
    'Thêm thiết bị cần lắp đặt (tấm pin, biến tần, pin lưu trữ hoặc đồng hồ) trước khi phát hành báo giá.',
  // 17bde5f: hoàn tất hợp đồng 30/70 cần họ tên trong tài khoản khách và số định danh 12 chữ số
  CONTRACT_CUSTOMER_IDENTITY_VALIDATION_FAILED:
    'Chưa hoàn tất được: nhập Số định danh cá nhân/CCCD của khách (đúng 12 chữ số) rồi lưu; khách cần có họ tên trong hồ sơ tài khoản.',
  CONTRACT_EQUIPMENT_REQUIRED:
    'Báo giá của hợp đồng chưa có thiết bị cần lắp đặt (tấm pin, biến tần, pin lưu trữ hoặc đồng hồ). Sửa báo giá trong giỏ rồi hoàn tất lại hợp đồng.',
  QUOTATION_STALE_REVISION: 'Báo giá vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  QUOTATION_PRODUCT_UNAVAILABLE: 'Sản phẩm này đã ngừng bán hoặc không bán bằng VND. Chọn sản phẩm khác.',
  QUOTATION_ALREADY_ACCEPTED: 'Khách đã đồng ý báo giá này. Mở hợp đồng 30/70 để thu khoản 30%.',
  QUOTATION_PAYMENT_STARTED:
    'Đã mở thanh toán khoản 30% (hoặc đã nhận tiền) nên chưa ghi khách đổi ý được. Huỷ mã QR / bỏ chọn tiền mặt trước; tiền đã nhận thì không rút được.',
  QUOTATION_NOT_AGREED: 'Ghi khách đồng ý trước rồi mới mở thanh toán.',
  QUOTATION_CANNOT_REVISE: 'Không lập bản sửa được vì khách vừa đồng ý hoặc báo giá vừa thay đổi. Đã tải lại.',
  QUOTATION_SURVEY_CHANGED:
    'Biên bản khảo sát được bổ sung sau khi lập báo giá này nên báo giá không dùng tiếp được. Đã tải lại.',
  QUOTATION_SURVEY_NOT_FEASIBLE: 'Kỹ thuật viên kết luận công trình không lắp được nên không lập báo giá.',
  QUOTATION_REQUEST_CLOSED: 'Yêu cầu khảo sát đã đóng hoặc khách đã rút nên không làm tiếp báo giá được.',
  QUOTATION_PRICE_MISSING: 'Sản phẩm này chưa có giá trong danh mục nên chưa báo giá được. Nhờ quản trị cập nhật giá.',
  QUOTATION_SURVEY_NOT_FOUND:
    'Không tìm thấy yêu cầu khảo sát, hoặc bạn không phải kỹ thuật viên đã khảo sát yêu cầu này.',
  // Gói dịch vụ đi kèm báo giá, gói mua riêng theo tấm pin (backend 763cb0b): câu ở nhóm "Mã chung" cuối bảng
  // Hợp đồng lắp đặt (phía nhân viên)
  CONTRACT_NOT_FOUND: 'Không tìm thấy hợp đồng, hoặc bạn không phụ trách hợp đồng này.',
  // Gói thanh toán 30/70, hợp đồng ký giấy
  CONTRACT_PAYMENT_PLAN_NOT_APPLICABLE:
    'Thao tác này không dùng cho hợp đồng này (hợp đồng trả 30/70 và hợp đồng trả 100% theo cách cũ có các bước khác nhau). Đã tải lại.',
  PAYMENT_CONTRACT_HAS_INSTALLMENTS:
    'Hợp đồng này trả theo hai khoản 30% và 70%. Thanh toán từng khoản ở khối "Thanh toán theo khoản".',
  CONTRACT_INSTALLMENT_NOT_FOUND: 'Không tìm thấy khoản thanh toán này của hợp đồng.',
  CONTRACT_INSTALLMENT_NOT_PAYABLE:
    'Khoản này chưa trả được lúc này: hợp đồng cần được hai bên ký trước khi đặt cọc 30%, khoản 70% mở khi khách nghiệm thu.',
  CONTRACT_INSTALLMENT_ALREADY_PAID: 'Khoản này đã được thanh toán. Đã tải lại.',
  CONTRACT_PAYMENT_PLAN_AMOUNT_NOT_SUPPORTED: 'Tổng báo giá quá nhỏ để chia hai khoản 30% và 70%. Lập bản sửa.',
  CONTRACT_DEPOSIT_REQUIRED: 'Khoản 30% chưa được xác minh nên chưa tải hợp đồng giấy đã ký được.',
  CONTRACT_SIGNATURE_NOT_STARTED: 'Ghi số trang của hợp đồng giấy trước khi tải từng trang.',
  CONTRACT_SIGNATURE_SET_NOT_FOUND: 'Chưa có bộ trang hợp đồng giấy nào.',
  CONTRACT_SIGNED_PAGE_OUT_OF_RANGE: 'Số trang này nằm ngoài số trang đã khai.',
  CONTRACT_SIGNED_PAGES_INCOMPLETE: 'Còn thiếu trang nên chưa chốt được. Tải đủ các trang còn thiếu.',
  CONTRACT_SIGNATURE_ALREADY_FINALIZED: 'Các trang hợp đồng giấy đã được chốt nên không sửa được nữa.',
  CONTRACT_QUOTATION_NOT_ACCEPTED: 'Chỉ lập được hợp đồng từ báo giá khách đã đồng ý.',
  CONTRACT_PAYMENT_REQUIRED:
    'Hợp đồng chỉ lập khi báo giá đã được thanh toán (tiền được xác minh thì hệ thống tự lập). Báo giá này chưa có thanh toán đã xác minh.',
  SURVEY_REQUEST_PAYMENT_IN_PROGRESS:
    'Yêu cầu này đang có thanh toán báo giá mở hoặc đã nhận tiền nên không rút / đóng được. Liên hệ Smart Solar.',
  CONTRACT_ALREADY_EXISTS: 'Báo giá này đã có hợp đồng hoặc đang có phụ lục nháp. Đã tải lại, làm tiếp trên bản đó.',
  CONTRACT_INVALID_STATE:
    'Hợp đồng vừa đổi trạng thái nên không làm được thao tác này. Đã tải lại để xem trạng thái mới.',
  CONTRACT_STALE_REVISION: 'Hợp đồng vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  CONTRACT_CANONICAL_HASH_MISMATCH:
    'PDF không được tạo từ phiên bản hợp đồng đang xem (mã nội dung không khớp). Tạo lại PDF từ đúng phiên bản.',
  CONTRACT_DOCUMENT_MISSING: 'Gắn PDF hợp đồng chính thức trước khi gửi khách ký.',
  CONTRACT_SUBMISSION_NOT_FOUND: 'Không tìm thấy bản ký này của hợp đồng.',
  CONTRACT_WRONG_DOCUMENT_VERSION: 'Bản ký không phải bản in của PDF hợp đồng chính thức hiện tại.',
  CONTRACT_REJECTION_REASON_REQUIRED: 'Ghi lý do từ chối để kỹ thuật viên biết cần sửa gì.',
  CONTRACT_WARRANTY_VALIDATION_FAILED: 'Thời hạn bảo hành này không còn được dùng. Chọn lại thời hạn trong danh sách.',
  CONTRACT_WARRANTY_REQUIRED:
    'Chưa có thời hạn bảo hành lắp đặt mặc định nên chưa lập được hợp đồng. Nhờ quản trị thêm thời hạn bảo hành lắp đặt trong cài đặt.',
  CONTRACT_SURVEY_CHANGED:
    'Biên bản khảo sát được bổ sung sau khi lập báo giá. Lập báo giá sửa trước rồi mới lập hợp đồng.',
  CONTRACT_REQUEST_CLOSED: 'Yêu cầu khảo sát đã đóng hoặc khách đã rút nên không lập được hợp đồng.',
  CONTRACT_DRAFT_DISCARDED:
    'Bản nháp hợp đồng của báo giá này đã bị huỷ nên không lập hợp đồng mới từ báo giá đó được.',
  CONTRACT_TERMS_REQUIRED: 'Ghi điều khoản hợp đồng trước khi phát hành.',
  CONTRACT_NOT_DISCARDABLE:
    'Chỉ huỷ được bản nháp đầu tiên chưa phát hành. Hợp đồng đã phát hành hoặc phụ lục nháp thì không huỷ được.',
  CONTRACT_DISCARD_REASON_REQUIRED: 'Ghi lý do huỷ bản nháp, tối đa 1000 ký tự.',
  // Thanh toán PayOS
  PAYMENT_CHECKOUT_IN_PROGRESS:
    'Đang có một lần thanh toán chưa xong cho gói cùng loại hoặc cho hợp đồng này. Thanh toán hoặc huỷ đơn đó trước.',
  PAYMENT_PROVIDER_NOT_CONFIGURED: 'Thanh toán trực tuyến đang tạm tắt. Liên hệ Smart Solar.',
  PAYMENT_PROVIDER_ERROR: 'PayOS chưa tạo được link thanh toán. Thử lại sau ít phút.',
  PAYMENT_AMOUNT_NOT_SUPPORTED: 'Số tiền thanh toán không hợp lệ hoặc vượt giới hạn của một lần thanh toán.',
  PAYMENT_TOO_MANY_ATTEMPTS: 'Bạn đã tạo nhiều link thanh toán trong ít phút. Chờ một lát rồi thử lại.',
  PAYMENT_ATTEMPT_NOT_FOUND: 'Không tìm thấy lần thanh toán này.',
  PAYMENT_CONTRACT_NOT_FOUND: 'Không tìm thấy hợp đồng.',
  PAYMENT_CONTRACT_NOT_SIGNED: 'Hợp đồng chưa được duyệt bản ký nên chưa thanh toán được.',
  PAYMENT_ALREADY_PAID: 'Khoản này đã được thanh toán. Danh sách đã được tải lại.',
  // 409: đang chọn tiền mặt, hoặc lần chọn tiền mặt vừa đổi ở nơi khác khi bỏ chọn (backend a82c8bb)
  PAYMENT_CASH_SELECTED:
    'Cách trả tiền mặt vừa thay đổi hoặc đang được chọn. Trạng thái đã tải lại; bỏ chọn tiền mặt trước nếu muốn trả qua PayOS.',
  PAYMENT_CASH_NOT_SELECTED: 'Khách chưa chọn trả tiền mặt cho khoản này, hoặc vừa bỏ chọn. Đã tải lại.',
  PAYMENT_CASH_AMOUNT_MISMATCH: 'Số tiền xác nhận phải đúng bằng số cần thu; không ghi nhận trả thiếu hay trả dư.',
  PAYMENT_CASH_ITEM_NOT_PAYABLE:
    'Khoản này không còn thu được (báo giá đã hết hạn, bị từ chối hoặc đã thay bản mới). Chưa ghi nhận gì. Đã tải lại.',
  PAYMENT_CASH_RECEIPT_DUPLICATE: 'Số phiếu thu này đã dùng cho một lần thanh toán khác. Kiểm tra lại số phiếu thu.',
  // Phiếu thu tiền mặt gửi trước Business V4: chỉ còn đọc (gửi / xét duyệt trả 410). Giữ câu cho lỗi đọc và lệnh cũ còn sót
  PAYMENT_CASH_RECEIPT_CONTEXT_MISMATCH: 'Lần thu tiền mặt không khớp với khoản này. Đã tải lại.',
  // Business V4 (backend 0b95388): tiền mặt khoản 30/70, báo giá hậu mãi, gói dịch vụ chỉ kỹ thuật viên được giao xác nhận
  PAYMENT_CASH_CONFIRMED_BY_TECHNICIAN:
    'Khoản tiền mặt này do kỹ thuật viên được giao xác nhận trên ứng dụng khi nhận tiền. Nhân viên không xác nhận trên web.',
  // Lịch thi công đã thống nhất với khách
  INSTALLATION_SCHEDULE_NOT_FOUND: 'Không tìm thấy lịch thi công này.',
  INSTALLATION_SCHEDULE_CONTRACT_NOT_FOUND:
    'Không tìm thấy hợp đồng, hoặc bạn không phải kỹ thuật viên đã khảo sát công trình này.',
  INSTALLATION_SCHEDULE_CONTRACT_NOT_SIGNED: 'Chỉ hẹn được ngày thi công sau khi hợp đồng đã được ký.',
  INSTALLATION_SCHEDULE_AGREEMENT_REQUIRED: 'Ghi khách đã đồng ý ngày này thế nào và lúc nào.',
  INSTALLATION_SCHEDULE_REASON_REQUIRED: 'Ghi lý do.',
  INSTALLATION_SCHEDULE_INVALID:
    'Khoảng thời gian chưa hợp lệ: giờ bắt đầu phải ở tương lai, trước giờ kết thúc và trong giới hạn hẹn trước.',
  INSTALLATION_SCHEDULE_TECHNICIAN_INELIGIBLE:
    'Kỹ thuật viên không nhận được khoảng thời gian này (ngoài giờ làm, đang nghỉ, đã có việc khác hoặc ngoài khu vực).',
  INSTALLATION_SCHEDULE_INSTALLATION_STARTED:
    'Công trình đã bắt đầu thi công hoặc đã huỷ nên không đổi lịch ở đây được.',
  INSTALLATION_SCHEDULE_ASSIGNED_TO_OTHER_TECHNICIAN: 'Quản lý đã giao công trình này cho kỹ thuật viên khác.',
  INSTALLATION_SCHEDULE_STALE_REVISION: 'Lịch thi công vừa được đổi ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  INSTALLATION_SCHEDULE_NOT_LIVE: 'Lịch này đã được thay hoặc đã huỷ. Đã tải lại.',
  INSTALLATION_SCHEDULE_COVERAGE_UNAVAILABLE:
    'Khu vực của công trình hiện chưa có kỹ thuật viên phục vụ; quản lý sẽ sắp xếp lịch thi công.',
  // Báo giá, duyệt giá, sinh tự động kiểu cũ đã bỏ
  ENDPOINT_RETIRED: 'Chức năng này đã đổi cách làm. Tải lại trang để dùng cách mới.',
  // Giám sát IoT
  IOT_VALIDATION_FAILED: 'Thông tin thiết bị chưa hợp lệ. Kiểm tra các ô được đánh dấu.',
  IOT_DEVICE_NOT_FOUND: 'Không tìm thấy thiết bị có mã này. Kiểm tra lại mã hoặc nhờ quản trị đăng ký thiết bị.',
  IOT_BINDING_NOT_FOUND: 'Công trình này chưa gắn thiết bị đo.',
  IOT_DEVICE_ID_TAKEN: 'Mã thiết bị này đã được đăng ký. Dùng mã khác.',
  IOT_DEVICE_ALREADY_BOUND: 'Thiết bị đang gắn ở công trình khác. Tháo ở công trình đó trước rồi gắn lại.',
  IOT_PROJECT_ALREADY_BOUND: 'Công trình đã có thiết bị đo khác.',
  IOT_PROJECT_NOT_BINDABLE: 'Công trình đã huỷ nên không gắn thiết bị được.',
  IOT_BINDING_NOT_ACTIVE: 'Thiết bị đã được tháo trước đó. Trang đã tải lại.',
  IOT_DEVICE_NOT_DISABLED: 'Thiết bị đang không bị khoá.',
  IOT_DEVICE_DISABLED: 'Thiết bị đang bị khoá. Nhờ quản trị mở khoá trước.',
  IOT_STALE_REVISION: 'Thiết bị vừa được cập nhật ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
  IOT_STORAGE_UNAVAILABLE: 'Hệ thống giám sát tạm thời chưa lưu được số đo. Thử lại sau ít phút.',
  // Khu vực phục vụ
  ZONE_NOT_FOUND: 'Không tìm thấy khu vực này.',
  ZONE_MANAGEMENT_FORBIDDEN: 'Chỉ quản trị viên đang hoạt động mới tạo hoặc sửa khu vực.',
  ZONE_SCOPE_FORBIDDEN: 'Bạn không phụ trách khu vực này.',
  ZONE_CODE_EXISTS: 'Đã có khu vực dùng mã này. Chọn mã khác.',
  ZONE_STALE_REVISION: 'Khu vực vừa được sửa ở nơi khác. Đã tải lại, kiểm tra rồi làm lại.',
  ZONE_IN_USE:
    'Khu vực còn lịch khảo sát hoặc công trình chưa xong nên chưa tắt được. Hoàn tất, huỷ hoặc chuyển các việc đó trước.',
  COMMUNE_ALREADY_MAPPED: 'Có phường, xã đang thuộc một khu khác đang hoạt động. Gỡ khỏi khu đó trước.',
  COMMUNE_IN_USE:
    'Có phường, xã đang có lịch khảo sát hoặc công trình chưa xong nên chưa gỡ được. Hoàn tất, huỷ hoặc chuyển các việc đó trước.',
  RESPONSIBLE_MANAGER_INVALID: 'Người phụ trách phải là tài khoản quản lý hoặc quản trị đang hoạt động.',
  SALES_USER_INVALID: 'Người được chọn không phải nhân viên kinh doanh đang hoạt động.',
  // Kho tri thức AI và cấu hình chatbot
  RAG_DOCUMENT_NOT_FOUND: 'Không tìm thấy tài liệu này.',
  RAG_VERSION_NOT_FOUND: 'Không tìm thấy phiên bản này của tài liệu.',
  RAG_JOB_NOT_FOUND: 'Không tìm thấy lượt nạp này.',
  RAG_INVALID_STATE: 'Tài liệu vừa đổi trạng thái nên không làm được thao tác này. Đã tải lại để xem trạng thái mới.',
  RAG_STALE_REVISION: 'Tài liệu vừa được sửa ở nơi khác. Đã tải lại, kiểm tra rồi làm lại.',
  RAG_SERVICE_UNAVAILABLE: 'Dịch vụ chatbot tạm thời không phản hồi. Thử lại sau ít phút.',
  RAG_TIMEOUT: 'Trợ lý trả lời quá lâu nên đã dừng. Thử lại, câu hỏi ngắn hơn sẽ nhanh hơn.',
  RAG_BUSY: 'Trợ lý đang bận trả lời câu hỏi khác. Thử lại sau vài giây.',
  RAG_ADVISOR_UNAVAILABLE: 'Phần tư vấn cấu hình tạm thời chưa dùng được. Thử lại sau; các câu hỏi khác vẫn hỏi được.',
  RAG_SESSION_NOT_FOUND: 'Không tìm thấy cuộc trò chuyện này. Mở cuộc trò chuyện mới để hỏi tiếp.',
  // Ngưỡng do quản trị đặt; `details.maxCharacters` (nếu có) được ghép vào câu ở chatDisplay.ts
  RAG_MESSAGE_TOO_LONG: 'Câu hỏi dài quá số ký tự cho phép. Rút gọn rồi gửi lại.',
  // Hạn mức số câu / ngày của từng người hoặc hạn mức chung, backend không nói là hạn mức nào
  RAG_QUOTA_EXCEEDED: 'Bạn đã dùng hết lượt hỏi trợ lý hiện tại.',
  AI_USER_QUOTA_EXCEEDED: 'Bạn đã dùng hết lượt hỏi trợ lý hiện tại.',
  AI_GLOBAL_TOKEN_QUOTA: 'Bạn đã dùng hết lượt hỏi trợ lý hiện tại.',
  RAG_TOO_MANY_CONCURRENT_REQUESTS: 'Câu hỏi khác của bạn đang được trả lời. Chờ xong rồi hỏi tiếp.',
  AI_CONCURRENCY_LIMIT: 'Câu hỏi khác của bạn đang được trả lời. Chờ xong rồi hỏi tiếp.',
  AI_REQUEST_IN_PROGRESS: 'Câu hỏi này vẫn đang được trả lời. Chờ một lát rồi gửi lại.',
  AI_GLOBAL_CONCURRENCY_LIMIT: 'Trợ lý đang bận trả lời nhiều người.',
  // Hạn mức chi phí theo ngày hoặc theo tháng, nên không hẹn "ngày mai"
  AI_BUDGET_EXCEEDED: 'Trợ lý tạm ngưng trả lời vì đã chạm hạn mức chung của hệ thống.',
  AI_GENERATION_DISABLED:
    'Trợ lý đang tạm ngưng trả lời theo cài đặt của quản trị. Câu hỏi tư vấn cấu hình (diện tích, ngân sách, điện tiêu thụ) vẫn hỏi được.',
  AI_USAGE_NOT_FOUND: 'Dòng này đã được đối soát hoặc không còn. Đã tải lại danh sách.',
  AI_USAGE_REVIEW_INVALID: 'Chi phí phải từ 0 đến 100 USD (tối đa 6 chữ số lẻ) và có ghi chú.',
  RAG_CONFIG_VALIDATION_FAILED: 'Cấu hình chưa hợp lệ. Kiểm tra lại các tham số được báo lỗi.',
  RAG_CONFIG_STALE_REVISION: 'Cấu hình vừa được sửa ở nơi khác. Đã tải lại, kiểm tra rồi làm lại.',
  RAG_CONFIG_DRAFT_NOT_FOUND: 'Không còn bản nháp nào. Đã tải lại cấu hình.',
  RAG_CONFIG_VERSION_NOT_FOUND: 'Không tìm thấy phiên bản cấu hình này.',
  RAG_CONFIG_INVALID_STATE: 'Chỉ khôi phục được phiên bản đã từng dùng, không phải phiên bản đang dùng.',
  // Ảnh sản phẩm
  PRODUCT_IMAGE_NOT_FOUND: 'Không tìm thấy ảnh này. Đã tải lại danh sách ảnh.',
  PRODUCT_IMAGE_DUPLICATE: 'Sản phẩm đã có ảnh dùng đúng link này.',
  PRODUCT_IMAGE_CONFLICT: 'Ảnh của sản phẩm vừa được đổi ở nơi khác. Đã tải lại, kiểm tra rồi làm lại.',
  PRODUCT_IMAGE_LIMIT_REACHED: 'Sản phẩm đã đủ số ảnh tối đa. Xoá bớt ảnh rồi thêm lại.',
  PRODUCT_IMAGE_ORDER_MISMATCH: 'Danh sách ảnh vừa thay đổi. Đã tải lại, sắp xếp lại rồi lưu.',
  // Quản lý tài khoản
  ADMIN_USER_NOT_FOUND: 'Không tìm thấy tài khoản.',
  ADMIN_INVALID_ROLE: 'Vai trò không hợp lệ.',
  ADMIN_INVALID_STATUS_TRANSITION:
    'Không chuyển được sang trạng thái này. Tài khoản chưa xác minh email thì gửi link kích hoạt; chỉ tài khoản đang hoạt động mới tạm khoá được.',
  ADMIN_LAST_ACTIVE_ADMIN: 'Đây là quản trị viên đang hoạt động cuối cùng. Cấp quyền quản trị cho người khác trước.',
  ADMIN_CANNOT_MODIFY_OWN_ACCOUNT: 'Bạn không thể đổi trạng thái hay xoá chính tài khoản của mình.',
  ACCOUNT_HAS_ACTIVE_WORK:
    'Tài khoản còn lịch khảo sát sắp tới hoặc yêu cầu khảo sát đang xử lý. Chuyển các việc này cho người khác trước.',
  ADMIN_USER_DELETED: 'Tài khoản đã bị xoá nên không sửa được.',
  ADMIN_RECOVERY_NOT_ALLOWED: 'Tài khoản đang tạm khoá hoặc bị vô hiệu: kích hoạt lại trước khi gửi link.',
  // Danh mục lỗi chẩn đoán, chính sách bảo hành (Business V3)
  DIAGNOSTIC_FAULT_NOT_FOUND: 'Không tìm thấy mã lỗi chẩn đoán này.',
  DIAGNOSTIC_FAULT_CODE_EXISTS: 'Mã lỗi này đã có. Dùng mã khác hoặc sửa mã đang có.',
  DIAGNOSTIC_FAULT_CATCH_ALL_VALIDATION_FAILED:
    'Không dùng mã chung chung như OTHER, UNKNOWN. Mỗi mã phải chỉ một lỗi cụ thể.',
  DIAGNOSTIC_FAULT_NOT_APPLICABLE_VALIDATION_FAILED:
    'Mã lỗi không áp dụng cho thiết bị hoặc phạm vi này, hoặc đã ngừng dùng. Chọn mã khác.',
  WARRANTY_POLICY_NOT_FOUND: 'Không tìm thấy chính sách bảo hành này.',
  WARRANTY_VALIDATION_FAILED: 'Thông tin bảo hành chưa hợp lệ. Kiểm tra các ô được đánh dấu.',
  WARRANTY_POLICY_IMMUTABLE: 'Chỉ sửa được bản nháp. Muốn đổi chính sách đang áp dụng thì tạo phiên bản mới.',
  WARRANTY_STALE_REVISION: 'Dữ liệu vừa được sửa ở nơi khác. Đã tải lại, kiểm tra rồi làm lại.',
  WARRANTY_INVALID_STATE: 'Trạng thái hiện tại không cho phép thao tác này. Đã tải lại để xem trạng thái mới.',
  // Chuẩn bị và ký hợp đồng trên ứng dụng (Business V4: khách ký trước, quản lý ký xác nhận sau, không còn duyệt kỹ thuật riêng)
  CONTRACT_TECHNICAL_APPROVAL_REQUIRED: 'Kỹ thuật viên cần hoàn tất bản hiện tại của hợp đồng trước khi làm bước này.',
  CONTRACT_WARRANTY_POLICY_MISSING:
    'Có thiết bị hoặc phần thi công chưa có chính sách bảo hành đang áp dụng. Quản trị lập chính sách, quản lý kích hoạt rồi làm lại.',
  CONTRACT_SURVEY_NOT_FEASIBLE:
    'Biên bản khảo sát chưa đủ đánh giá bắt buộc hoặc kết luận không lắp được nên chưa hoàn tất hay ký hợp đồng được.',
  CONTRACT_PAYMENT_OPEN: 'Hợp đồng đang có thanh toán mở hoặc đã nhận tiền nên không đổi được.',
  CONTRACT_SIGNING_NOT_READY: 'Hợp đồng chưa đủ điều kiện ký. Xem các mục còn thiếu rồi thử lại.',
  CONTRACT_SIGNING_DOCUMENT_CHANGED: 'Nội dung hợp đồng vừa thay đổi. Đã tải lại, đọc lại bản mới rồi ký.',
  CONTRACT_SIGNING_ALREADY_SIGNED: 'Hợp đồng đã được ký ở bước này. Đã tải lại.',
  CONTRACT_SIGNING_TERMS_VALIDATION_FAILED: 'Cần xác nhận đồng ý điều khoản của đúng phiên bản đang hiển thị.',
  CONTRACT_SIGNING_CUSTOMER_FIRST: 'Khách hàng phải ký trước, sau đó quản lý mới ký xác nhận.',
  CONTRACT_SIGNING_METHOD_CONFLICT: 'Hợp đồng đang ký theo cách khác (giấy hoặc ứng dụng). Không ký lẫn hai cách.',
  CONTRACT_SIGNING_NOTHING_TO_RESET: 'Không có chữ ký nào cần ký lại.',
  CONTRACT_SIGNING_SESSION_MISMATCH: 'Phiên ký đã đổi. Đã tải lại, kiểm tra rồi làm lại.',
  CONTRACT_SIGNATORY_NOT_AUTHORIZED: 'Bạn chưa được uỷ quyền ký hợp đồng. Liên hệ quản trị.',
  CONTRACT_SIGNATORY_NOT_FOUND: 'Không tìm thấy uỷ quyền ký này hoặc đã thu hồi.',
  CONTRACT_SIGNATURE_NOT_FOUND: 'Không tìm thấy chữ ký này.',
  CONTRACT_FINAL_DOCUMENT_NOT_FOUND: 'Chưa có bản PDF cuối của hợp đồng này.',
  CONTRACT_FINAL_DOCUMENT_NOT_READY: 'Bản PDF cuối chưa tạo xong. Chữ ký vẫn có hiệu lực, thử mở lại sau.',
  // Chẩn đoán có mã lỗi, quyết định bảo hành
  AFTER_SALES_DIAGNOSIS_UNRESOLVED:
    'Có hạng mục chưa xác định được lỗi hoặc đang chờ kỹ thuật viên sửa chẩn đoán. Làm rõ trước khi quyết định hay báo giá.',
  AFTER_SALES_COVERAGE_NOT_SUPPORTED: 'Kết quả đánh giá bảo hành không cho phép chọn cách tính chi phí này.',
  AFTER_SALES_REPAIR_METHOD_NOT_APPROVED:
    'Quản lý chưa duyệt cách sửa này cho thiết bị (mang đi sửa hoặc thay thiết bị).',
  AFTER_SALES_EVALUATION_FACTS_MISSING:
    'Còn thiếu dữ liệu (ảnh của lỗi, cách sửa hoặc ngày bắt đầu bảo hành) nên hệ thống chưa xét được bảo hành.',
  AFTER_SALES_REPAIR_POLICY_MISSING:
    'Chưa có chính sách bảo hành sửa chữa đang áp dụng. Quản trị lập chính sách, quản lý kích hoạt rồi làm lại.',
  AFTER_SALES_PARTIAL_REMEDY_UNDETERMINED:
    'Bảo hành chỉ chịu một phần việc sửa và chưa tách được phần khách trả. Quản lý xem lại quyết định của hạng mục này.',
  AFTER_SALES_COVERED_COMPONENT_CHARGED: 'Báo giá đang tính tiền phần bảo hành đã chịu. Bỏ phần đó rồi gửi lại.',
  // Mã chung
  AUTH_FORBIDDEN: 'Tài khoản của bạn không có quyền xem nội dung này.',
  RESOURCE_NOT_FOUND: 'Nội dung có thể đã bị xoá, hoặc đường dẫn không đúng.',
  REQUEST_NOT_ACCEPTABLE: 'Hệ thống không hỗ trợ thao tác này.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  INTERNAL_ERROR: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
  CONCURRENCY_CONFLICT: 'Dữ liệu vừa được sửa ở nơi khác. Tải lại rồi thử lại.',
  AUTH_ACCOUNT_NOT_ACTIVE: 'Tài khoản này chưa đổi được mật khẩu.',
  CATALOG_SKU_ALREADY_EXISTS: 'Đã có sản phẩm dùng mã này. Chọn mã khác.',
  WARRANTY_OPTION_NOT_FOUND: 'Không tìm thấy lựa chọn bảo hành này.',
  ONSITE_SURVEY_COMMERCIALLY_LOCKED: 'Yêu cầu này đã có hợp đồng nên không bổ sung biên bản khảo sát được nữa.',
  ONSITE_SURVEY_REQUEST_CLOSED: 'Yêu cầu khảo sát đã được rút hoặc đã đóng nên không sửa được nữa.',
  DISASTER_SUPPORT_LIMIT_REACHED: 'Gói bảo vệ thiên tai đã hết hạn mức hỗ trợ.',
  SERVICE_EVIDENCE_NOT_FOUND: 'Không tìm thấy ảnh này.',
  BUNDLED_PACKAGE_NOT_FOUND: 'Không tìm thấy gói đi kèm này.',
  SERVICE_PACKAGE_PRICING_UNIT_VALIDATION_FAILED:
    'Gói tính theo tấm và gói cho cả công trình phải mua riêng. Kiểm tra lại gói và số tấm.',
  SERVICE_PANEL_SELECTION_VALIDATION_FAILED: 'Các tấm pin đã chọn không hợp lệ cho gói này. Chọn lại.',
  // Tấm pin đang mang đi sửa trong lựa chọn mua gói (backend eaea35b): `details` là bản công bố mới
  SERVICE_PACKAGE_DISCLOSURE_ACKNOWLEDGEMENT_REQUIRED:
    'Có tấm pin đang mang đi sửa trong lựa chọn. Đọc thông tin về các tấm này và tick ô đồng ý trước khi mua.',
  SERVICE_PACKAGE_DISCLOSURE_CHANGED:
    'Tình trạng tấm pin đang mang đi sửa vừa thay đổi. Đọc lại thông tin mới và tick ô đồng ý lần nữa.',
  AFTER_SALES_REPLACEMENT_PURCHASE_EXISTS: 'Thiết bị này đã được mua thay thế theo cách cũ và đã thanh toán.',
  QUOTATION_INVALID_PANEL_QUANTITY: 'Có gói tính theo tấm nên số tấm pin phải là số nguyên.',
  QUOTATION_NO_ELIGIBLE_PANELS: 'Gói tính theo tấm cần có tấm pin trong báo giá. Thêm tấm pin hoặc bỏ gói.',
  QUOTATION_SERVICE_PACKAGE_INACTIVE: 'Gói này đã ngừng bán. Chọn gói khác.',
  QUOTATION_SERVICE_PACKAGE_INCOMPATIBLE: 'Gói này không bán kèm báo giá lắp đặt được. Chọn gói khác.',
  QUOTATION_SERVICE_PACKAGE_NOT_FOUND: 'Không tìm thấy gói này trong báo giá.',
  QUOTATION_TOTAL_OUT_OF_RANGE: 'Tổng báo giá vượt mức cho phép.',
  RAG_PUBLISH_CONFIRMATION_REQUIRED: 'Xác nhận công bố cho mọi người dùng trước khi công bố.',
  SETTINGS_VERSION_CONFLICT: 'Cài đặt vừa được sửa ở nơi khác. Tải lại rồi thử lại.',
  SYSTEM_SETTING_INVALID_UNIT: 'Đơn vị của cài đặt chưa đúng.',
  SYSTEM_SETTING_INVALID_VALUE: 'Giá trị cài đặt chưa hợp lệ.',
  SYSTEM_SETTING_NOT_EDITABLE: 'Cài đặt này không sửa được.',
  SYSTEM_SETTING_RULE_VIOLATION: 'Các giá trị cài đặt mâu thuẫn nhau. Kiểm tra lại.',
  SYSTEM_SETTING_UNKNOWN_KEY: 'Không có cài đặt này.',
  SYSTEM_SETTING_VALIDATION_FAILED: 'Cài đặt chưa hợp lệ. Kiểm tra lại các ô được đánh dấu.',
}

/** Bản dịch theo mã lỗi; chưa có trong bảng thì trả null. */
export function messageForCode(code: string | null | undefined) {
  if (!code) return null
  return ERROR_MESSAGES[code] ?? null
}

/** Thông báo mặc định theo HTTP status khi server không trả message. */
const STATUS_MESSAGES: Record<number, string> = {
  400: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại.',
  // Đăng nhập sai luôn có mã AUTH_INVALID_CREDENTIALS; 401 không mã chỉ còn là phiên hết hạn.
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Nội dung có thể đã bị xoá, hoặc đường dẫn không đúng.',
  409: 'Dữ liệu đã tồn tại trên hệ thống.',
  410: 'Chức năng này đã đổi cách làm. Tải lại trang để dùng cách mới.',
  // Thân request quá lớn (vd. điều khoản hợp đồng vượt 1 MiB); máy chủ có thể trả 413 không kèm ApiResponse
  413: 'Nội dung gửi lên quá lớn (vượt giới hạn 1 MB của máy chủ). Rút gọn rồi gửi lại.',
  422: 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại.',
  429: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
  500: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
  502: 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
  503: 'Hệ thống đang bảo trì. Vui lòng thử lại sau.',
  504: 'Hệ thống phản hồi quá lâu. Vui lòng thử lại.',
}

/** Mất mạng / không gọi được server (status = 0). */
export const NETWORK_ERROR_MESSAGE = 'Không kết nối được Smart Solar. Kiểm tra mạng rồi thử lại.'

export function messageForStatus(status: number) {
  if (status === 0) return NETWORK_ERROR_MESSAGE
  return STATUS_MESSAGES[status] ?? 'Đã xảy ra lỗi. Vui lòng thử lại.'
}

function firstString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstString(item)
      if (found) return found
    }
  }
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Chuẩn hoá `details` về { field: message }. Nhận 3 dạng:
// { email: ["..."] }, [{ field, message }], { errors: { ... } }
// Dạng khác trả về {}
export function parseFieldErrors(details: unknown): FieldErrors {
  if (!details) return {}

  // Dạng 3: mở lớp bọc "errors" rồi xử lý tiếp như dạng 1.
  if (isRecord(details) && 'errors' in details && (isRecord(details.errors) || Array.isArray(details.errors))) {
    return parseFieldErrors(details.errors)
  }

  // Dạng 2
  if (Array.isArray(details)) {
    const result: FieldErrors = {}
    for (const item of details) {
      if (!isRecord(item)) continue
      const field = firstString(item.field ?? item.name ?? item.propertyName ?? item.key)
      const message = firstString(item.message ?? item.error ?? item.errorMessage ?? item.description)
      if (field && message && !(field in result)) result[field] = message
    }
    return result
  }

  // Dạng 1
  if (isRecord(details)) {
    const result: FieldErrors = {}
    for (const [field, value] of Object.entries(details)) {
      const message = firstString(value)
      if (message) result[field] = message
    }
    return result
  }

  return {}
}

/** Retry-After dạng số giây hoặc ngày giờ HTTP */
export function parseRetryAfter(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds))
  const at = Date.parse(value)
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - Date.now()) / 1000))
}

/** Dựng ApiError từ payload lỗi của server (đã có wrapper hoặc chỉ có ApiError). */
export function toApiError(status: number, body: unknown, retryAfter: number | null = null): ApiError {
  let raw: ApiErrorBody | null = null
  let traceId: string | null = null

  if (isRecord(body)) {
    traceId = firstString(body.traceId)
    if (isRecord(body.error)) raw = body.error as ApiErrorBody
    else if ('code' in body || 'message' in body) raw = body as ApiErrorBody
  }

  const code = firstString(raw?.code)
  const serverMessage = firstString(raw?.message)
  const fieldErrors = parseFieldErrors(raw?.details)

  return new ApiError({
    status,
    // Ưu tiên bản dịch theo mã, rồi message của server (lỗi 5xx là câu kỹ thuật nên bỏ), cuối cùng là câu theo status
    message:
      messageForCode(code) ??
      (status >= 500 ? messageForStatus(status) : serverMessage) ??
      firstString(Object.values(fieldErrors)) ??
      messageForStatus(status),
    code,
    fieldErrors,
    traceId,
    details: raw?.details,
    retryAfter,
    serverMessage,
  })
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

export function errorMessage(error: unknown, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.') {
  if (isApiError(error)) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/** Chức năng chưa bật (503 FEATURE_PENDING_MIGRATION) hoặc DB chưa chạy đủ migration (SCHEMA_NOT_READY) */
export function isFeatureUnavailable(error: unknown) {
  return isApiError(error) && (error.code === 'FEATURE_PENDING_MIGRATION' || error.code === 'SCHEMA_NOT_READY')
}

/** Tên các migration còn chờ chạy, khi backend trả kèm trong `details.pendingMigrations` */
export function pendingMigrationsOf(error: unknown): string[] {
  if (!isApiError(error) || !isRecord(error.details)) return []
  const list = error.details.pendingMigrations
  return Array.isArray(list) ? list.filter((m): m is string => typeof m === 'string') : []
}

/**
 * Chức năng cũ đã bị backend gỡ (410 ENDPOINT_RETIRED); `details.replacement` ghi cách làm mới (tiếng Anh, không hiện). 410 khác
 * mã (FILE_OBJECT_MISSING: tệp không còn trên kho) không phải chức năng bị gỡ
 */
export function isEndpointRetired(error: unknown) {
  return isApiError(error) && (error.code === 'ENDPOINT_RETIRED' || (error.status === 410 && !error.code))
}

/** Một trường trong `details` của lỗi (vd. `surveyRequestId` của 409 khi đặt khảo sát trực tiếp) */
export function detailOf(error: unknown, key: string): unknown {
  if (!isApiError(error) || !isRecord(error.details)) return undefined
  return error.details[key]
}

/** Câu lỗi kèm số giây phải chờ khi bị giới hạn số lần (429 + Retry-After) */
export function rateLimitedMessage(error: unknown) {
  if (isApiError(error) && error.status === 429 && error.retryAfter)
    return `Bạn thao tác quá nhanh. Thử lại sau ${error.retryAfter} giây.`
  return errorMessage(error)
}
