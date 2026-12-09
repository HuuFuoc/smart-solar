import { CUSTOMER_TYPES, DIRECTIONS, SURFACE_TYPES, SURVEY_REQUEST_STATUSES } from '@/common/preSurvey'
import type { Tone } from '@/components/common/ui/badge'
import type { SurveyRequestStatus } from '@/types/res/surveyRequestsRes'

/** Ví dụ 185 độ là "Nam" */
export function directionLabel(degree: number | null | undefined) {
  if (degree == null) return '—'
  const normalized = ((degree % 360) + 360) % 360
  return DIRECTIONS[Math.round(normalized / 45) % 8]!
}

/** Giá trị chưa có trong bảng nhãn thì in nguyên văn, không đoán nghĩa */
function unknownTypeLabel(value: number | string | null | undefined) {
  if (value == null || value === '') return '—'
  return typeof value === 'number' ? `Loại ${value}` : value
}

// Nhận cả số của form lẫn tên enum backend trả (INDIVIDUAL, ROOFTOP; bản cũ viết Rooftop)
function byValueOrName<T extends { value: number; name: string }>(list: readonly T[], value: number | string) {
  if (typeof value === 'number') return list.find((item) => item.value === value)
  return list.find((item) => item.name === value.toUpperCase())
}

export function customerTypeLabel(value: number | string | null | undefined) {
  const known = value == null ? undefined : byValueOrName(CUSTOMER_TYPES, value)
  return known ? known.label : unknownTypeLabel(value)
}

export function surfaceTypeLabel(value: number | string | null | undefined) {
  const known = value == null ? undefined : byValueOrName(SURFACE_TYPES, value)
  return known ? known.label : unknownTypeLabel(value)
}

/** (0, 0) là giá trị mặc định khi bỏ trống, không phải vị trí thật */
export function hasCoordinates(latitude: number | null | undefined, longitude: number | null | undefined) {
  return latitude != null && longitude != null && !(latitude === 0 && longitude === 0)
}

// Khung toạ độ gần đúng của TP.HCM (gồm đất liền và Côn Đảo), chỉ dùng để cảnh báo nhập nhầm
const HCM_BOXES = [
  { latMin: 10.3, latMax: 11.6, lonMin: 106.3, lonMax: 107.65 },
  { latMin: 8.5, latMax: 8.9, lonMin: 106.4, lonMax: 106.8 },
]

/** Kiểm tra gần đúng bằng khung chữ nhật, chỉ để nhắc; backend mới quyết định địa điểm có thuộc TP.HCM không */
export function isInHcm(latitude: number, longitude: number) {
  return HCM_BOXES.some((box) => {
    const latitudeInside = latitude >= box.latMin && latitude <= box.latMax
    const longitudeInside = longitude >= box.lonMin && longitude <= box.lonMax
    return latitudeInside && longitudeInside
  })
}

/** Dùng dấu chấm như Google Maps, tránh nhầm với dấu phẩy ngăn cách */
export function formatCoordinates(latitude: number, longitude: number) {
  // Tối đa 5 chữ số lẻ (chính xác tới khoảng 1 m), bỏ số 0 thừa ở cuối
  const shorten = (value: number) => String(Number(value.toFixed(5)))
  return `${shorten(latitude)}, ${shorten(longitude)}`
}

export function mapsUrl(latitude: number, longitude: number) {
  return `https://www.google.com/maps?q=${latitude},${longitude}`
}

/** Tìm công trình trên Google Maps theo địa chỉ. Toạ độ đã lưu chỉ là điểm giữa phường, xã nên không dùng để chỉ đường */
export function addressMapUrl(address: string) {
  return address === '—' ? null : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

export function isPendingStatus(status: unknown): boolean {
  return status === 'PENDING' || status === 1 || status === '1'
}

export function isScheduledStatus(status: unknown): boolean {
  return status === 'SCHEDULED' || status === 4 || status === '4'
}

export function isCompletedStatus(status: unknown): boolean {
  return status === 'COMPLETED' || status === 5 || status === '5'
}

export function isCancelledStatus(status: unknown): boolean {
  return status === 'CANCELLED' || status === 6 || status === '6'
}

export function normalizeSurveyStatus(status: unknown): SurveyRequestStatus {
  if (isPendingStatus(status)) return 'PENDING'
  if (isScheduledStatus(status)) return 'SCHEDULED'
  if (isCompletedStatus(status)) return 'COMPLETED'
  if (isCancelledStatus(status)) return 'CANCELLED'
  if (status === 'CLOSED') return 'CLOSED'
  return String(status ?? '') as SurveyRequestStatus
}

/** Chưa có kỹ thuật viên xác nhận lịch khảo sát */
export function needsScheduling(status: unknown) {
  return isPendingStatus(status)
}

/** Khách đã rút hoặc sales đã đóng: không mở lại, mọi thao tác đều ẩn */
export function isClosedRequest(status: unknown) {
  return status === 'CLOSED' || isCancelledStatus(status)
}

export function surveyStatusMeta(status: unknown): { label: string; tone: Tone } {
  const normalized = normalizeSurveyStatus(status)
  const known = SURVEY_REQUEST_STATUSES[normalized]
  if (known) return known
  // Trạng thái lạ thì in nguyên văn
  return { label: String(status || '—'), tone: 'neutral' }
}

const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })
// Luôn hiển thị theo giờ Việt Nam
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatArea(value: number | null | undefined) {
  return value == null ? '—' : `${decimal.format(value)} m²`
}

/** "38 / 45 m²": diện tích dùng được trên tổng, một đơn vị cho gọn trong cột hẹp */
export function formatAreaPair(usable: number | null | undefined, total: number | null | undefined) {
  if (usable == null || total == null) return `${formatArea(usable)} / ${formatArea(total)}`
  return `${decimal.format(usable)} / ${decimal.format(total)} m²`
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '—' : dateTime.format(date)
}

const relative = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "vừa xong", "35 phút trước", "hôm qua", "3 tháng trước": luôn là khoảng cách, cho cột thời gian cần dò theo một kiểu */
export function formatAge(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return '—'
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return '—'
  const diff = time - now
  const distance = Math.abs(diff)
  if (distance < MINUTE) return 'vừa xong'

  let text: string
  if (distance < HOUR) text = relative.format(Math.round(diff / MINUTE), 'minute')
  else if (distance < DAY) text = relative.format(Math.round(diff / HOUR), 'hour')
  else if (distance < 60 * DAY) text = relative.format(Math.round(diff / DAY), 'day')
  else text = relative.format(Math.round(diff / (30 * DAY)), 'month')
  // Intl viết hoa "Hôm qua", đổi về chữ thường vì câu hiển thị luôn đặt nó sau một động từ
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** Như formatAge nhưng quá 30 ngày thì in ngày giờ, cho câu văn ("khách gửi 20/10/2026 08:00") */
export function formatRelative(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return '—'
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return '—'
  if (Math.abs(time - now) >= 30 * DAY) return formatDateTime(iso)
  return formatAge(iso, now)
}

export function isOverdue(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return false
  const time = new Date(iso).getTime()
  return !Number.isNaN(time) && now - time > DAY
}

export function formatAddress(parts: {
  streetLine?: string | null
  ward?: string | null
  district?: string | null
  province?: string | null
}) {
  const text = [parts.streetLine, parts.ward, parts.district, parts.province]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ')
  return text || '—'
}

/** 8 ký tự đầu của GUID, dễ đọc qua điện thoại */
export function shortCode(id: string | null | undefined) {
  return id ? id.slice(0, 8).toUpperCase() : '—'
}
