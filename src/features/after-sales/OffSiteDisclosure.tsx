import { Checkbox } from '@/components/common/ui/field'
import { KeyValueList, Notice, type KV } from '@/components/common/ui/lists'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { offSiteRepairStatusLabel } from '@/features/after-sales/packageDisclosureRules'
import { destinationLabel } from '@/features/after-sales/pickupRules'
import { panelPurchaseErrorMessage } from '@/features/after-sales/servicePackageDisplay'
import type { useDisclosureGate } from '@/features/after-sales/useDisclosureGate'
import { formatDateVn } from '@/features/scheduling/schedulingDisplay'
import type { OffSiteDisclosure, PackageDisclosureView } from '@/types/res/customerAfterSalesRes'

// Tấm pin đang mang đi sửa trong lựa chọn mua gói (backend eaea35b): tình trạng thật do backend ghi và câu cảnh báo backend soạn, hiện
// nguyên văn. Ô đồng ý không bao giờ tick sẵn

const deviceName = (d: OffSiteDisclosure) =>
  d.productName || [d.manufacturer, d.model].filter(Boolean).join(' ') || 'Tấm pin'

/** Tình trạng một tấm đang mang đi sửa, gọn một dòng: dùng dưới tên tấm ở danh sách chọn tấm pin */
export function offSiteSummary(d: OffSiteDisclosure) {
  const where = d.destinationName || (d.destinationType ? destinationLabel(d.destinationType) : null)
  return [
    offSiteRepairStatusLabel(d.repairStatus),
    where ? `tại ${where}` : null,
    d.expectedReturnAt ? `dự kiến trả ${formatDateVn(d.expectedReturnAt)}` : null,
  ]
    .filter(Boolean)
    .join(', ')
}

function deviceFacts(d: OffSiteDisclosure): KV[] {
  const facts: KV[] = [{ k: 'Tình trạng', v: offSiteRepairStatusLabel(d.repairStatus) }]
  if (d.destinationType || d.destinationName)
    facts.push({
      k: 'Nơi sửa',
      v: [d.destinationType ? destinationLabel(d.destinationType) : null, d.destinationName].filter(Boolean).join(': '),
    })
  facts.push({ k: 'Ngày tiếp nhận', v: formatDateVn(d.collectedAt) })
  if (d.expectedReturnAt) facts.push({ k: 'Dự kiến trả', v: formatDateVn(d.expectedReturnAt) })
  if (d.receiptNumber) facts.push({ k: 'Phiếu nhận', v: <span className="tnum">{d.receiptNumber}</span> })
  return facts
}

/**
 * Bản công bố của lựa chọn: từng tấm đang mang đi sửa, câu cảnh báo, lời cam kết và ô đồng ý. `checked` là đồng ý còn hiệu lực cho
 * đúng bản này (token và lựa chọn hiện tại)
 */
export function OffSiteDisclosurePanel({
  disclosure,
  checked,
  disabled,
  onChange,
}: {
  disclosure: PackageDisclosureView
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <section aria-labelledby="offsite-disclosure-title" className="space-y-3 border-t border-line pt-4">
      <h3 id="offsite-disclosure-title" className="text-body font-semibold text-fg">
        Tấm pin đang mang đi sửa
      </h3>
      <ul className="space-y-3">
        {disclosure.devices.map((d) => (
          <li key={d.assetId} className="space-y-2">
            <p className="text-body font-medium text-fg">
              {deviceName(d)}
              {d.serialNumber && (
                <>
                  , serial <span className="tnum">{d.serialNumber}</span>
                </>
              )}
            </p>
            <KeyValueList items={deviceFacts(d)} columns={2} />
            {d.message && <Notice tone="warn">{d.message}</Notice>}
          </li>
        ))}
      </ul>
      {disclosure.acknowledgementRequired && (
        <Checkbox
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          label={
            disclosure.acknowledgementStatement ??
            'Tôi đã đọc, hiểu tình trạng hiện tại của thiết bị và các rủi ro được thông báo.'
          }
        />
      )}
    </section>
  )
}

/** Phần công bố trong hộp mua / gia hạn: đang tải, lỗi tải (thử lại) hoặc bản công bố kèm ô đồng ý */
export function DisclosureBlock({
  gate,
  disabled,
  onChange,
}: {
  gate: ReturnType<typeof useDisclosureGate>
  disabled: boolean
  onChange?: () => void
}) {
  if (gate.loading) return <Skeleton className="h-24" />
  if (gate.failed)
    return (
      <ErrorState
        title="Không tải được thông tin tấm pin đang mang đi sửa."
        message={panelPurchaseErrorMessage(gate.error)}
        onRetry={gate.retry}
      />
    )
  if (!gate.disclosure || gate.disclosure.devices.length === 0) return null
  return (
    <OffSiteDisclosurePanel
      disclosure={gate.disclosure}
      checked={gate.checked}
      disabled={disabled}
      onChange={(on) => {
        gate.setChecked(on)
        onChange?.()
      }}
    />
  )
}
