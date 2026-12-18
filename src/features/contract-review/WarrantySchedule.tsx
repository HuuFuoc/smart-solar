import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { bundledKindLabel, bundledStatusMeta } from '@/features/after-sales/servicePackageDisplay'
import { isSolarPanelType } from '@/features/products/productDisplay'
import { PolicyTerms } from '@/features/warranty/PolicyTerms'
import { POLICY_CATEGORIES, categoryLabel, contractMonths, startRuleText } from '@/features/warranty/warrantyDisplay'
import type { ContractServicePackageView } from '@/types/res/paymentPlanRes'
import type { ContractWarrantyItemView } from '@/types/res/warrantyRes'

// Bảng bảo hành chụp vào hợp đồng lúc kỹ thuật viên hoàn tất để ký (Business V4), không phải chính sách đang áp dụng hôm nay. Mỗi hạng
// mục một dòng, nhóm theo loại bảo hành; thời hạn đi cùng mốc bắt đầu. Dòng thiếu chính sách ghi rõ là thiếu, không tự suy ra quyền lợi

type Packages = Pick<ContractServicePackageView, 'commitmentId' | 'kind' | 'packageName' | 'quantity' | 'status'>[]

/** Gói dịch vụ đi kèm hợp đồng (tính theo tấm pin) của dòng tấm pin. `null`: trang không có danh sách gói, không ghi gì */
function PanelPackages({ packages, viewer }: { packages: Packages; viewer: 'staff' | 'customer' }) {
  return (
    <section className="space-y-2">
      <h3 className="text-body font-medium text-fg">Gói dịch vụ đã mua</h3>
      <ul className="space-y-1 text-body text-fg-2">
        {packages.map((p) => {
          const status = bundledStatusMeta(p.status, viewer)
          return (
            <li key={p.commitmentId} className="flex flex-wrap items-center gap-2">
              <span className="text-fg">{p.packageName}</span>
              <span>
                {bundledKindLabel(p.kind)}, {p.quantity.toLocaleString('vi-VN')} tấm
              </span>
              <Badge tone={status.tone}>{status.label}</Badge>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Điều khoản của một dòng, mở ra để đọc */
function Item({
  item,
  packages,
  viewer,
  acceptedAt,
}: {
  item: ContractWarrantyItemView
  packages: Packages | null
  viewer: 'staff' | 'customer'
  acceptedAt: string | null
}) {
  const missing = item.status === 'POLICY_MISSING'
  // Gói đi kèm tính theo tấm pin nên chỉ gắn vào dòng tấm pin; gói đã huỷ không tính là đã mua
  const bought =
    isSolarPanelType(item.productType) && packages ? packages.filter((p) => p.status !== 'DISCARDED') : null
  const detail = [item.manufacturer, item.model].filter(Boolean).join(' ')
  const heading = (
    <>
      <span className="min-w-0">
        <span className="font-medium text-fg">{item.name}</span>
        {bought && (
          <Badge tone={bought.length > 0 ? 'ok' : 'neutral'} className="ml-2 align-middle">
            {bought.length > 0 ? 'Đã mua gói dịch vụ' : 'Chưa mua gói dịch vụ'}
          </Badge>
        )}
        <span className="block text-meta text-fg-2">
          {[detail, `Số lượng ${item.quantity.toLocaleString('vi-VN')}`].filter(Boolean).join(', ')}
        </span>
      </span>
      {missing ? (
        <Badge tone="danger">Thiếu chính sách bảo hành</Badge>
      ) : (
        <span className="text-right text-body text-fg">
          <span className="tnum">
            {item.durationMonths ? contractMonths(item.durationMonths) : 'Không ghi thời hạn'}
          </span>
          {item.startRule && (
            <span className="block text-meta text-fg-2">{startRuleText(item.startRule, acceptedAt)}</span>
          )}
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
        <PolicyTerms
          variant="contract"
          terms={{
            ...item,
            covered: item.coveredFaults,
            excluded: item.excludedFaults,
            replaceable: item.replacementEligibleFaults ?? [],
            acceptedAt,
          }}
        />
        {bought && bought.length > 0 && (
          <div className="mt-4">
            <PanelPackages packages={bought} viewer={viewer} />
          </div>
        )}
      </div>
    </details>
  )
}

export function WarrantySchedule({
  items,
  state,
  packages = null,
  viewer = 'staff',
  acceptedAt = null,
}: {
  items: ContractWarrantyItemView[]
  state?: string
  /** Ngày khách nghiệm thu công trình; có thì mốc "kể từ ngày nghiệm thu" ghi thành ngày thật */
  acceptedAt?: string | null
  /** Gói dịch vụ đi kèm hợp đồng; truyền thì dòng tấm pin ghi đã mua hay chưa mua gói */
  packages?: Packages | null
  viewer?: 'staff' | 'customer'
}) {
  if (items.length === 0 || state === 'NOT_RECORDED')
    return (
      <p className="text-body text-fg-2">
        Hợp đồng chưa ghi bảng bảo hành chi tiết (hợp đồng cũ, hoặc kỹ thuật viên chưa hoàn tất để ký).
      </p>
    )
  const missing = items.filter((i) => i.status === 'POLICY_MISSING')
  // Nhóm theo thứ tự loại đã biết; loại lạ (bản backend sau) xếp cuối, vẫn hiện
  const known: string[] = POLICY_CATEGORIES.map((c) => c.value)
  const categories = [...new Set(items.map((i) => i.category))].sort(
    (a, b) => (known.indexOf(a) + 1 || known.length + 1) - (known.indexOf(b) + 1 || known.length + 1),
  )
  return (
    <div className="space-y-4">
      {(state === 'INCOMPLETE' || missing.length > 0) && (
        <Notice tone="warn" title="Bảng bảo hành chưa đủ">
          Chưa có chính sách bảo hành cho: {missing.map((i) => i.name).join(', ') || 'một số hạng mục'}. Hợp đồng chưa
          hoàn tất hay ký được tới khi quản trị lập, quản lý kích hoạt chính sách và kỹ thuật viên hoàn tất lại.
        </Notice>
      )}
      {categories.map((category) => (
        <section key={category}>
          <h4 className="text-meta font-semibold text-fg-2">{categoryLabel(category)}</h4>
          <div className="mt-1 divide-y divide-line border-y border-line">
            {items
              .filter((i) => i.category === category)
              .map((item) => (
                <Item
                  key={item.warrantyItemId}
                  item={item}
                  packages={packages}
                  viewer={viewer}
                  acceptedAt={acceptedAt}
                />
              ))}
          </div>
        </section>
      ))}
      <p className="text-meta text-fg-2">
        Điều khoản ghi theo lúc hoàn tất hợp đồng để ký; hai bên ký đúng bảng này, không đổi theo chính sách về sau.
      </p>
    </div>
  )
}
