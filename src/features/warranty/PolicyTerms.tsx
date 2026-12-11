import { KeyValueList } from '@/components/common/ui/lists'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import { remediesText, startRuleLabel } from '@/features/warranty/warrantyDisplay'

// Điều khoản của một chính sách bảo hành: dùng cho bản trong danh mục và bản đã chụp vào hợp đồng

type FaultLine = { code: string; name: string; inactive?: boolean }

export type PolicyTermsData = {
  provider: string | null
  providerName: string | null
  durationMonths: number | null
  startRule: string | null
  conditions: string | null
  exclusions: string | null
  requiredEvidence: string | null
  remedyScope: string[]
  sourceReference?: string | null
  covered: FaultLine[]
  excluded: FaultLine[]
}

function FaultLines({ title, faults, empty }: { title: string; faults: FaultLine[]; empty: string }) {
  return (
    <div>
      <h3 className="text-body font-medium text-fg">
        {title} ({faults.length})
      </h3>
      {faults.length === 0 ? (
        <p className="mt-1 text-body text-fg-2">{empty}</p>
      ) : (
        <ul className="mt-1 space-y-1 text-body text-fg-2">
          {faults.map((f) => (
            <li key={f.code}>
              {f.name} <span className="text-meta break-all text-fg-3">{f.code}</span>
              {f.inactive && <span className="text-meta text-danger"> (mã đã ngừng dùng)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function PolicyTerms({ terms: t }: { terms: PolicyTermsData }) {
  const provider = t.provider === 'MANUFACTURER' ? 'Hãng sản xuất' : t.provider === 'SMARTSOLAR' ? 'Smart Solar' : '—'
  return (
    <div className="space-y-4">
      <KeyValueList
        items={[
          { k: 'Bên bảo hành', v: t.providerName ? `${t.providerName} (${provider})` : provider },
          { k: 'Thời hạn', v: t.durationMonths ? formatDurationMonths(t.durationMonths) : '—' },
          { k: 'Bắt đầu', v: startRuleLabel(t.startRule) },
          { k: 'Được làm miễn phí', v: remediesText(t.remedyScope) },
          { k: 'Điều kiện', v: t.conditions ?? 'Không ghi' },
          { k: 'Trường hợp loại trừ', v: t.exclusions ?? 'Không ghi' },
          { k: 'Bằng chứng cần có', v: t.requiredEvidence ?? 'Không ghi' },
          ...(t.sourceReference ? [{ k: 'Nguồn điều khoản', v: t.sourceReference }] : []),
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FaultLines title="Lỗi được bảo hành" faults={t.covered} empty="Chưa có lỗi nào." />
        <FaultLines title="Lỗi bị loại trừ" faults={t.excluded} empty="Không có." />
      </div>
    </div>
  )
}
