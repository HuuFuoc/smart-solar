import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { PolicyTerms } from '@/features/warranty/PolicyTerms'
import { categoryLabel } from '@/features/warranty/warrantyDisplay'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import type { ContractWarrantyItemView } from '@/types/res/warrantyRes'

// Bảng bảo hành chụp vào hợp đồng lúc gửi duyệt kỹ thuật, không phải chính sách đang áp dụng hôm nay. Dòng thiếu chính sách ghi rõ là
// thiếu, không tự suy ra quyền lợi

/** Điều khoản của một dòng, mở ra để đọc */
function Item({ item }: { item: ContractWarrantyItemView }) {
  const missing = item.status === 'POLICY_MISSING'
  const detail = [item.manufacturer, item.model].filter(Boolean).join(' ')
  const heading = (
    <>
      <span className="min-w-0">
        <span className="font-medium text-fg">{item.name}</span>
        <span className="block text-meta text-fg-2">
          {[detail, `Số lượng ${item.quantity.toLocaleString('vi-VN')}`, categoryLabel(item.category)]
            .filter(Boolean)
            .join(', ')}
        </span>
      </span>
      {missing ? (
        <Badge tone="danger">Thiếu chính sách bảo hành</Badge>
      ) : (
        <span className="tnum text-body text-fg">
          {item.durationMonths ? formatDurationMonths(item.durationMonths) : 'Không ghi thời hạn'}
        </span>
      )}
    </>
  )
  if (missing) return <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-body">{heading}</div>
  return (
    <details className="py-3">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 text-body">
        {heading}
      </summary>
      <div className="mt-3 rounded-container bg-surface-2 p-4">
        <PolicyTerms terms={{ ...item, covered: item.coveredFaults, excluded: item.excludedFaults }} />
      </div>
    </details>
  )
}

export function WarrantySchedule({ items, state }: { items: ContractWarrantyItemView[]; state?: string }) {
  if (items.length === 0 || state === 'NOT_RECORDED')
    return (
      <p className="text-body text-fg-2">
        Hợp đồng chưa ghi bảng bảo hành chi tiết (hợp đồng cũ, hoặc chưa gửi duyệt kỹ thuật).
      </p>
    )
  const missing = items.filter((i) => i.status === 'POLICY_MISSING').length
  return (
    <div className="space-y-3">
      {missing > 0 && (
        <Notice tone="warn">
          {missing} dòng chưa có chính sách bảo hành. Quản trị soạn, quản lý kích hoạt, rồi kỹ thuật viên gửi duyệt lại.
        </Notice>
      )}
      <div className="divide-y divide-line border-y border-line">
        {items.map((item) => (
          <Item key={item.warrantyItemId} item={item} />
        ))}
      </div>
      <p className="text-meta text-fg-2">
        Điều khoản ghi theo lúc gửi duyệt hợp đồng, không đổi theo chính sách về sau.
      </p>
    </div>
  )
}
