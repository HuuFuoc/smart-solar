import { Badge } from '@/components/common/ui/badge'
import { receiptStatusMeta } from '@/features/cash-receipts/cashReceiptDisplay'

// Trạng thái phiếu thu bằng chữ có màu (còn mở: vàng, đã xác nhận: xanh, đã yêu cầu bổ sung: đỏ, đã đóng: xám); chữ luôn nói rõ
// trạng thái nên không chỉ dựa vào màu
export function CashReceiptStatusBadge({
  status,
  className,
}: {
  status: string | null | undefined
  className?: string
}) {
  const meta = receiptStatusMeta(status)
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.label}
    </Badge>
  )
}
