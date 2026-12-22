import { Link } from 'react-router'
import { CONTRACT_STATUSES } from '@/common/contract'
import { SURVEY_REQUEST_STATUSES } from '@/common/preSurvey'
import { QUOTATION_STATUSES } from '@/common/quotation'
import { Badge, type Tone } from '@/components/common/ui/badge'
import { KeyValueList, type KV } from '@/components/common/ui/lists'
import { appointmentStatusMeta, formatMoment } from '@/features/scheduling/schedulingDisplay'
import type { AssetReplacementPurchaseView } from '@/types/res/customerAfterSalesRes'
import type { ReplacementPurchaseFact } from '@/types/res/equipmentPickupRes'

// Theo dõi mua thiết bị thay thế (backend eaea35b, `replacementPurchase` của thiết bị mang đi sửa). Chỉ đọc, không có nút: kỹ thuật
// viên mở ở buổi trả thiết bị không sửa được và đi theo quy trình hợp đồng lắp đặt mới. Thiết bị cũ ở lại hợp đồng gốc; thiết bị
// mua mới thuộc hợp đồng mới với báo giá, thanh toán và bảo hành riêng, không tính vào tiền sửa chữa. Bước chưa tới thì ghi chưa có.
// Backend 9bff5a9: cũng nhận lần mua gần nhất của một thiết bị (`replacementPurchase` của thiết bị, mở tại công trình hoặc từ xưởng).
// Mã phiếu nhận có thể null (mở tại công trình): không dùng làm khoá. Backend dc7dc5a: lần mua mới không có lịch khảo sát, biên bản gốc
// được dùng lại ngay khi mở; lần mua cũ dùng lại trên lịch cũ thì lịch đó đóng (CANCELLED, không phải lần mua bị huỷ)

type Viewer = 'staff' | 'customer'
type Meta = { label: string; tone: Tone }

const UNKNOWN: Meta = { label: 'Không xác định', tone: 'neutral' }

// Backend trả trạng thái yêu cầu khảo sát dạng "Scheduled"; bảng nhãn dùng chữ in hoa
const surveyMeta = (status: string) =>
  SURVEY_REQUEST_STATUSES[status.toUpperCase() as keyof typeof SURVEY_REQUEST_STATUSES] ?? UNKNOWN

function quotationMeta(status: string, viewer: Viewer): Meta {
  const meta = QUOTATION_STATUSES[status]
  return meta ? { label: meta[viewer], tone: meta.tone } : UNKNOWN
}

function contractMeta(status: string, viewer: Viewer): Meta {
  const meta = CONTRACT_STATUSES[status]
  return meta ? { label: meta[viewer], tone: meta.tone } : UNKNOWN
}

function appointmentMeta(status: string, viewer: Viewer): Meta {
  const meta = appointmentStatusMeta(status, viewer)
  return meta.label === status ? UNKNOWN : meta
}

const ORIGINS: Record<string, string> = {
  ON_SITE: 'Tại công trình, trong buổi kiểm tra hoặc sửa chữa',
  OFF_SITE: 'Buổi trả thiết bị không sửa được',
}
const originLabel = (origin: string | null | undefined) => (origin ? (ORIGINS[origin] ?? null) : null)

const badge = (meta: Meta) => <Badge tone={meta.tone}>{meta.label}</Badge>
const none = (text: string) => <span className="text-fg-3">{text}</span>

export function ReplacementPurchaseFacts({
  purchase: p,
  viewer,
  contractHref,
}: {
  purchase: ReplacementPurchaseFact | AssetReplacementPurchaseView
  viewer: Viewer
  /** Link tới chi tiết hợp đồng mới theo vai trò đang xem; không truyền thì chỉ hiện số hợp đồng */
  contractHref?: (contractId: string) => string
}) {
  const surveyStatus = 'surveyRequestStatus' in p ? p.surveyRequestStatus : p.status
  // Lần mua của thiết bị (AssetReplacementPurchaseView) ghi nơi mở: tại công trình, hoặc từ buổi trả thiết bị không sửa được
  const origin = 'origin' in p ? originLabel(p.origin) : null
  // Khảo sát đã xong mà không có lịch, hoặc lịch đã đóng: biên bản kế thừa biên bản gốc, không phải lịch bị huỷ
  const reused =
    surveyStatus?.toUpperCase() === 'COMPLETED' && (!p.appointmentId || p.appointmentStatus === 'CANCELLED')
  const facts: KV[] = [
    ...(origin ? [{ k: 'Mở từ', v: origin }] : []),
    { k: 'Mở yêu cầu lúc', v: <span className="tnum">{formatMoment(p.openedAt)}</span> },
    { k: 'Trạng thái khảo sát', v: surveyStatus ? badge(surveyMeta(surveyStatus)) : none('Chưa có') },
    reused
      ? { k: 'Biên bản khảo sát', v: 'Kế thừa biên bản khảo sát gốc, không khảo sát lại' }
      : {
          k: 'Lịch khảo sát',
          v: p.appointmentStatus ? badge(appointmentMeta(p.appointmentStatus, viewer)) : none('Chưa có lịch'),
        },
    {
      k: 'Trạng thái báo giá',
      v: p.quotationStatus ? badge(quotationMeta(p.quotationStatus, viewer)) : none('Chưa lập báo giá'),
    },
    {
      k: 'Số hợp đồng mới',
      v:
        p.contractId && p.contractNumber ? (
          contractHref ? (
            <Link to={contractHref(p.contractId)} className="tnum ui-link">
              {p.contractNumber}
            </Link>
          ) : (
            <span className="tnum">{p.contractNumber}</span>
          )
        ) : (
          none('Chưa tạo hợp đồng')
        ),
    },
    {
      k: 'Trạng thái hợp đồng mới',
      v: p.contractStatus ? badge(contractMeta(p.contractStatus, viewer)) : none('Chưa có'),
    },
  ]
  return (
    <section aria-label="Thông tin mua thiết bị thay thế" className="space-y-2 border-t border-line pt-3">
      <h4 className="text-body font-semibold text-fg">Thông tin mua thiết bị thay thế</h4>
      <p className="text-meta text-fg-2">
        {viewer === 'customer'
          ? 'Thiết bị cũ vẫn thuộc hợp đồng ban đầu. Thiết bị mua mới thuộc một hợp đồng riêng, có báo giá, thanh toán và bảo hành riêng.'
          : 'Thiết bị cũ ở lại hợp đồng gốc. Thiết bị mua mới thuộc hợp đồng mới, có báo giá, thanh toán và bảo hành riêng, không tính vào tiền sửa chữa.'}
      </p>
      <KeyValueList items={facts} columns={2} />
    </section>
  )
}
