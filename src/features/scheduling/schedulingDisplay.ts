import {
  ACCEPTANCE_STATUSES,
  APPOINTMENT_LABELS,
  APPOINTMENT_TONES,
  ASSIGNMENT_SOURCES,
  COVERAGE_STATUSES,
  INELIGIBLE_REASONS,
  TECHNICIAN_APPOINTMENT_LABELS,
  WEEK_DAYS,
  type AppointmentViewer,
} from '../../common/scheduling.ts'
import type { Tone } from '@/components/common/ui/badge'
import { errorMessage, isApiError } from '../../services/api/errors.ts'
import type { ConflictingAppointmentView } from '@/types/res/adminTechniciansRes'
import type { CustomerSurveyRequestView } from '@/types/res/customerSurveyRequestsRes'

// Nhãn và định dạng của lịch khảo sát, dùng chung cho mọi vai trò
// Luôn dùng giờ Việt Nam: ngày gửi API là "YYYY-MM-DD", giờ hẹn kèm "+07:00"
// Không dùng `new Date('2026-10-20')` vì nó hiểu là nửa đêm UTC

export const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'
const VN_OFFSET = '+07:00'

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export type WeekdayStyle = {
  weekday: number
  shortLabel: string
  name: string
  row: string
  bar: string
}

export const DAY_STYLES: Record<number, WeekdayStyle> = {
  1: { weekday: 1, shortLabel: 'T2', name: 'Thứ Hai', row: 'day-header-mon', bar: 'day-bar-mon' },
  2: { weekday: 2, shortLabel: 'T3', name: 'Thứ Ba', row: 'day-header-tue', bar: 'day-bar-tue' },
  3: { weekday: 3, shortLabel: 'T4', name: 'Thứ Tư', row: 'day-header-wed', bar: 'day-bar-wed' },
  4: { weekday: 4, shortLabel: 'T5', name: 'Thứ Năm', row: 'day-header-thu', bar: 'day-bar-thu' },
  5: { weekday: 5, shortLabel: 'T6', name: 'Thứ Sáu', row: 'day-header-fri', bar: 'day-bar-fri' },
  6: { weekday: 6, shortLabel: 'T7', name: 'Thứ Bảy', row: 'day-header-sat', bar: 'day-bar-sat' },
  0: { weekday: 0, shortLabel: 'CN', name: 'Chủ Nhật', row: 'day-header-sun', bar: 'day-bar-sun' },
}

/** Danh sách 7 ngày từ Thứ Hai đến Chủ Nhật cho bộ chọn hoặc bảng lịch tuần */
export const WEEK_DAYS_IN_ORDER: readonly WeekdayStyle[] = [
  DAY_STYLES[1]!,
  DAY_STYLES[2]!,
  DAY_STYLES[3]!,
  DAY_STYLES[4]!,
  DAY_STYLES[5]!,
  DAY_STYLES[6]!,
  DAY_STYLES[0]!,
]

function toDate(value: string | Date) {
  const date = typeof value === 'string' ? new Date(value) : value
  return Number.isNaN(date.getTime()) ? null : date
}

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam của một thời điểm. */
export function vnDate(value: string | Date) {
  const date = toDate(value)
  return date ? dayKeyFormat.format(date) : ''
}

export function todayVn(now: Date = new Date()) {
  return dayKeyFormat.format(now)
}

/** Trả về thứ trong tuần (0: Chủ Nhật, 1..6: Thứ Hai..Thứ Bảy) của chuỗi ngày hoặc ISO */
export function weekdayOf(dateOrIso: string | Date): number {
  if (!dateOrIso) return 1
  const dayStr = typeof dateOrIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso) ? dateOrIso : vnDate(dateOrIso)
  if (!dayStr) return 1
  const d = new Date(`${dayStr}T12:00:00Z`)
  return Number.isNaN(d.getTime()) ? 1 : d.getUTCDay()
}

export function weekdayStyle(dateOrIso: string | Date): WeekdayStyle {
  const w = weekdayOf(dateOrIso)
  return DAY_STYLES[w] ?? DAY_STYLES[1]!
}

/** Cộng ngày trên chuỗi ngày; tính ở 12:00 UTC nên không lệch ngày vì múi giờ. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export type DateFilter = 'all' | 'today' | 'yesterday' | 'day_before' | 'last_3_days' | 'last_7_days' | 'last_30_days'

export const DATE_FILTER_OPTIONS: readonly { value: DateFilter; label: string }[] = [
  { value: 'all', label: 'Tất cả ngày' },
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: 'day_before', label: 'Hôm kia' },
  { value: 'last_3_days', label: '3 ngày gần đây' },
  { value: 'last_7_days', label: '7 ngày gần đây' },
  { value: 'last_30_days', label: '30 ngày gần đây' },
]

/** Kiểm tra chuỗi ngày YYYY-MM-DD có khớp bộ lọc thời gian so với `today` không. */
export function matchesVnDate(itemDate: string, filter: DateFilter, today: string): boolean {
  if (filter === 'all' || !itemDate) return true
  if (filter === 'today') return itemDate === today
  if (filter === 'yesterday') return itemDate === addDays(today, -1)
  if (filter === 'day_before') return itemDate === addDays(today, -2)
  if (filter === 'last_3_days') return itemDate >= addDays(today, -3) && itemDate <= today
  if (filter === 'last_7_days') return itemDate >= addDays(today, -7) && itemDate <= today
  if (filter === 'last_30_days') return itemDate >= addDays(today, -30) && itemDate <= today
  return true
}

/** "22/10/2026" theo giờ Việt Nam. */
export function formatDateVn(iso: string | null | undefined) {
  const day = iso ? vnDate(iso) : ''
  if (!day) return '—'
  const [y, m, d] = day.split('-')
  return `${d}/${m}/${y}`
}

function parts(date: string) {
  const d = new Date(`${date}T12:00:00Z`)
  return { weekday: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear() }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "Thứ Ba, 20/10" (kèm năm khi `year`). */
export function formatDay(date: string, { year = false }: { year?: boolean } = {}) {
  if (!date) return '—'
  const p = parts(date)
  return `${WEEKDAYS[p.weekday]}, ${pad(p.day)}/${pad(p.month)}${year ? `/${p.year}` : ''}`
}

/** Ô ngày của bộ chọn: "T3" và "20/10". */
export function dayChip(date: string) {
  const p = parts(date)
  return { weekday: WEEKDAYS_SHORT[p.weekday]!, date: `${pad(p.day)}/${pad(p.month)}`, isSunday: p.weekday === 0 }
}

/** "Hôm nay", "Ngày mai", "Hôm qua", hoặc "Thứ Ba, 20/10". */
export function relativeDay(date: string, today = todayVn()) {
  if (date === today) return 'Hôm nay'
  if (date === addDays(today, 1)) return 'Ngày mai'
  if (date === addDays(today, -1)) return 'Hôm qua'
  return formatDay(date)
}

/** "08:00" theo giờ Việt Nam. */
export function formatTime(iso: string | null | undefined) {
  const date = iso ? toDate(iso) : null
  return date ? timeFormat.format(date) : '—'
}

/** "08:00-09:30" */
export function formatTimeRange(startIso: string, endIso: string) {
  return `${formatTime(startIso)}–${formatTime(endIso)}`
}

/** "Thứ Ba, 20/10/2026, 08:00-09:30" */
export function formatAppointment(startIso: string, endIso: string) {
  return `${formatDay(vnDate(startIso), { year: true })}, ${formatTimeRange(startIso, endIso)}`
}

/** "Thứ Ba, 20/10/2026, 08:00": chỉ giờ bắt đầu */
export function formatAppointmentStart(startIso: string) {
  return `${formatDay(vnDate(startIso), { year: true })}, ${formatTime(startIso)}`
}

/** "20/10/2026 08:00" theo giờ Việt Nam. */
export function formatMoment(iso: string | null | undefined) {
  const date = iso ? toDate(iso) : null
  if (!date) return '—'
  const p = parts(vnDate(date))
  return `${pad(p.day)}/${pad(p.month)}/${p.year} ${timeFormat.format(date)}`
}

/** Giờ hẹn gửi API: "2026-10-20T08:00:00+07:00". */
export function vnTimestamp(date: string, time: string) {
  return `${date}T${time}:00${VN_OFFSET}`
}

/** Giới hạn đặt trước của backend: 30 ngày kể cả hôm nay */
export const BOOKING_HORIZON_DAYS = 30

/** Ngày mở sẵn: hôm nay, nhưng qua 15:30 thì mở ngày mai vì hôm nay gần như hết giờ trống */
export function initialBookingDate(now: Date = new Date()) {
  const today = todayVn(now)
  return timeFormat.format(now) >= '15:30' ? addDays(today, 1) : today
}

export function appointmentStatusMeta(
  status: string | null | undefined,
  viewer: AppointmentViewer,
): { label: string; tone: Tone } {
  if (!status) return { label: '—', tone: 'neutral' }
  return {
    label:
      (viewer === 'technician' ? TECHNICIAN_APPOINTMENT_LABELS[status] : undefined) ??
      APPOINTMENT_LABELS[status] ??
      status,
    tone: APPOINTMENT_TONES[viewer][status] ?? 'neutral',
  }
}

/**
 * Tiến độ khảo sát của một lịch kỹ thuật viên đã có, tách khỏi cách nhận việc (assignmentSource) để hai cột không nói
 * cùng một chuyện. Suy từ trạng thái, giờ hẹn và cờ quá giờ của backend, không thêm trạng thái mới
 */
export function technicianProgressMeta(
  a: { status: string; startsAt: string; endsAt: string; isOverdue: boolean },
  now = Date.now(),
  /** Nguồn của yêu cầu khảo sát (chi tiết lịch có, danh sách không có) */
  source?: string | null,
): { label: string; tone: Tone } {
  if (a.status === 'COMPLETED') return { label: 'Đã khảo sát', tone: 'neutral' }
  // Lịch của lần mua thiết bị thay thế đóng vì dùng biên bản khảo sát gốc (SURVEY_REUSED): lần mua không bị huỷ
  if (a.status === 'CANCELLED' && source === 'REPLACEMENT_PURCHASE')
    return { label: 'Không khảo sát lại', tone: 'neutral' }
  if (a.status === 'CANCELLED') return { label: 'Đã huỷ', tone: 'neutral' }
  if (a.isOverdue) return { label: 'Quá giờ, chưa khảo sát', tone: 'danger' }
  const start = new Date(a.startsAt).getTime()
  const end = new Date(a.endsAt).getTime()
  if (now >= start && now < end) return { label: 'Đang trong giờ hẹn', tone: 'info' }
  if (now < start) return { label: 'Sắp tới', tone: 'ok' }
  return appointmentStatusMeta(a.status, 'technician')
}

export function assignmentSourceLabel(source: string | null | undefined, viewer: AppointmentViewer) {
  if (!source) return '—'
  if (viewer === 'technician' && source === 'SELF_ACCEPTED') return 'Bạn tự nhận'
  return ASSIGNMENT_SOURCES[source] ?? source
}

/**
 * Đã qua giờ kết thúc mà chưa khảo sát xong. Đổi sang giờ khác thì phải ghi lý do.
 * Danh sách có sẵn `isOverdue` từ backend; trang chi tiết thì tự tính theo cùng quy tắc
 */
export function isAppointmentOverdue(a: { status: string; endsAt: string }, now = Date.now()) {
  const open = ['PENDING_ACCEPTANCE', 'ESCALATED', 'ACCEPTED', 'ASSIGNED'].includes(a.status)
  return open && new Date(a.endsAt).getTime() <= now
}

/** Kỹ thuật viên đã xác nhận lịch (tự nhận hoặc được phân công) */
export function isConfirmed(status: string | null | undefined) {
  return status === 'ACCEPTED' || status === 'ASSIGNED' || status === 'COMPLETED'
}

/** Trạng thái của một lần đặt trong lịch sử (khách hàng) */
export function historyStatusLabel(status: string) {
  return status === 'CANCELLED' ? 'Đã huỷ hoặc đổi giờ' : (APPOINTMENT_LABELS[status] ?? status)
}

export function acceptanceStatusMeta(status: string): { label: string; tone: Tone } {
  return ACCEPTANCE_STATUSES[status] ?? { label: status, tone: 'neutral' }
}

// Gộp trạng thái yêu cầu + lịch hẹn thành một nhãn. Chưa đặt giờ là việc của khách nên tô đỏ
/**
 * Yêu cầu mua thiết bị thay thế đã dùng biên bản khảo sát của hệ thống hiện hữu (backend dc7dc5a): hoàn thành mà không có lịch đang hiệu
 * lực. Lần mua mới không có lịch; lần mua cũ dùng biên bản gốc thì lịch cũ đóng (không phải huỷ lần mua)
 */
export function reusedOriginalSurvey(
  r: Pick<CustomerSurveyRequestView, 'status' | 'appointment'> & { source?: string | null },
) {
  return r.source === 'REPLACEMENT_PURCHASE' && r.status === 'COMPLETED' && !r.appointment
}

export function customerProgress(
  r: Pick<CustomerSurveyRequestView, 'status' | 'appointment'> & { source?: string | null },
): {
  label: string
  tone: Tone
} {
  if (reusedOriginalSurvey(r)) return { label: 'Không cần khảo sát lại', tone: 'neutral' }
  if (r.status === 'COMPLETED') return { label: 'Đã khảo sát xong', tone: 'neutral' }
  if (r.status === 'CANCELLED') return { label: 'Đã rút yêu cầu', tone: 'neutral' }
  if (r.status === 'CLOSED') return { label: 'Đã đóng', tone: 'neutral' }
  const a = r.appointment
  if (!a)
    return canBook(r)
      ? { label: 'Chưa đặt giờ khảo sát', tone: 'danger' }
      : { label: 'Chưa có lịch hẹn', tone: 'neutral' }
  return acceptanceStatusMeta(a.acceptanceStatus)
}

/** Khách đặt giờ được khi yêu cầu chưa có lịch hiệu lực */
export function canBook(r: Pick<CustomerSurveyRequestView, 'status' | 'appointment'>) {
  return !r.appointment && r.status === 'PENDING'
}

/** Yêu cầu đã rút (CANCELLED) hoặc kinh doanh đã đóng (CLOSED): không mở lại được */
export function isClosedCustomerRequest(r: Pick<CustomerSurveyRequestView, 'status'>) {
  return r.status === 'CANCELLED' || r.status === 'CLOSED'
}

/** Rút được khi không còn lịch đang hẹn (chưa đặt hoặc đã khảo sát xong); còn lịch thì huỷ lịch trước */
export function canWithdraw(r: Pick<CustomerSurveyRequestView, 'status' | 'appointment'>) {
  if (isClosedCustomerRequest(r)) return false
  return !r.appointment || r.appointment.acceptanceStatus === 'COMPLETED'
}

export function coverageText(status: string) {
  return COVERAGE_STATUSES[status] ?? null
}

export function ineligibleLabel(code: string | null | undefined) {
  if (!code) return null
  return INELIGIBLE_REASONS[code] ?? code
}

/** Danh sách lịch bị ảnh hưởng trong lỗi 409 TECHNICIAN_HAS_CONFLICTING_APPOINTMENTS */
export function conflictsOf(error: unknown): ConflictingAppointmentView[] {
  if (!isApiError(error) || error.code !== 'TECHNICIAN_HAS_CONFLICTING_APPOINTMENTS') return []
  const details = error.details as { conflictingAppointments?: unknown } | null
  return Array.isArray(details?.conflictingAppointments)
    ? (details.conflictingAppointments as ConflictingAppointmentView[])
    : []
}

/** Câu lỗi khi xếp lịch, 429 thì kèm số giây phải chờ */
export function schedulingErrorMessage(error: unknown) {
  if (isApiError(error) && error.status === 429 && error.retryAfter) {
    return `Bạn thao tác quá nhanh. Thử lại sau ${error.retryAfter} giây.`
  }
  return errorMessage(error)
}

/**
 * Khách chọn giờ trong danh sách backend trả mà backend từ chối 400 INVALID_BOOKING_TIME (giờ đã quá gần bây giờ, backend 97b8329
 * tính theo cả hạn nhận việc): danh sách giờ được tải lại, khách chọn giờ khác. Web không tự tính khoảng đặt trước
 */
export const SLOT_NO_LONGER_AVAILABLE = 'Khung giờ này không còn khả dụng, vui lòng chọn giờ khác'

export const isSlotNoLongerAvailable = (error: unknown) =>
  isApiError(error) && (error.code === 'INVALID_BOOKING_TIME' || error.code === 'SURVEY_SLOT_UNAVAILABLE')

export function weekDayLabel(day: string) {
  return WEEK_DAYS.find((d) => d.value === day)?.label ?? day
}

// Kỹ thuật viên nhận được lịch không. Chưa thuộc khu vực nào thì tô đỏ, tắt nhận lịch / bị khoá thì xám
export function technicianReadiness(t: {
  readyForScheduling: boolean
  isActiveUser: boolean
  isSchedulingActive: boolean
  zones: unknown[]
}): { label: string; tone: Tone } {
  if (t.readyForScheduling) return { label: 'Sẵn sàng nhận lịch', tone: 'ok' }
  if (!t.isActiveUser) return { label: 'Tài khoản không hoạt động', tone: 'neutral' }
  if (t.zones.length === 0) return { label: 'Chưa thuộc khu vực nào', tone: 'danger' }
  return { label: 'Đang tắt nhận lịch', tone: 'neutral' }
}

/** Mã hiển thị của một lịch khảo sát: "#JOB-202611-17A" (tháng hẹn + ba ký tự cuối của mã lịch) */
export function formatJobCode(appointmentId: string, startsAt: string) {
  const datePart = vnDate(startsAt).replace(/-/g, '').slice(0, 6)
  const lastPart = appointmentId.length > 3 ? appointmentId.slice(-3).toUpperCase() : appointmentId
  return `#JOB-${datePart}-${lastPart}`
}
