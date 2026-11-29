// Gói tin realtime v1 của backend (RealtimeContracts.cs, nhánh feat/realtime-signalr-notifications 452ca4a)
// Hub chỉ báo "có thay đổi, tải lại": không mang nội dung, số tiền hay trạng thái. REST vẫn là nguồn duy nhất
// File này không import runtime từ '@/' để test chạy thẳng bằng node

export const HUB_METHOD = 'realtime'

export const EVENT_TYPES = ['NotificationCreated', 'NotificationRead'] as const
export const SOURCES = ['IN_APP', 'SCHEDULING', 'DISPATCH'] as const
export const RESOURCE_TYPES = [
  'Notification',
  'ServiceRequest',
  'ServiceSubscription',
  'Appointment',
  'DispatchRequest',
] as const

export type RealtimeEventType = (typeof EVENT_TYPES)[number]
export type RealtimeSource = (typeof SOURCES)[number]
export type RealtimeResourceType = (typeof RESOURCE_TYPES)[number]

export type RealtimeEnvelope = {
  version: 1
  eventId: string
  eventType: RealtimeEventType
  source: RealtimeSource
  /** Mã mở rộng được, không phải enum đóng */
  notificationType: string
  resourceType: RealtimeResourceType
  resourceId: string | null
  occurredAt: string
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// DateTimeOffset UTC của System.Text.Json: "Z" hoặc "+00:00", có thể kèm phần lẻ giây
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,7})?(Z|[+-]\d{2}:\d{2})$/
// Mã lạ vẫn nhận (danh sách thông báo của khách vẫn tải lại), chỉ chặn chuỗi rỗng / quá dài
const NOTIFICATION_TYPE = /^\S{1,100}$/

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

/** Kiểm gói tin nhận từ hub; sai bất kỳ trường nào (kể cả version / loại lạ) thì trả null và để polling lo */
export function parseEnvelope(raw: unknown): RealtimeEnvelope | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  if (v.version !== 1) return null
  if (typeof v.eventId !== 'string' || !GUID.test(v.eventId)) return null
  if (!oneOf(EVENT_TYPES, v.eventType) || !oneOf(SOURCES, v.source) || !oneOf(RESOURCE_TYPES, v.resourceType))
    return null
  if (typeof v.notificationType !== 'string' || !NOTIFICATION_TYPE.test(v.notificationType)) return null
  const resourceId = v.resourceId ?? null
  if (resourceId !== null && (typeof resourceId !== 'string' || !GUID.test(resourceId))) return null
  if (typeof v.occurredAt !== 'string' || !ISO_UTC.test(v.occurredAt) || Number.isNaN(Date.parse(v.occurredAt)))
    return null
  // Chỉ chép trường đã kiểm, trường lạ của phiên bản sau bị bỏ
  return {
    version: 1,
    eventId: v.eventId,
    eventType: v.eventType,
    source: v.source,
    notificationType: v.notificationType,
    resourceType: v.resourceType,
    resourceId,
    occurredAt: v.occurredAt,
  }
}
