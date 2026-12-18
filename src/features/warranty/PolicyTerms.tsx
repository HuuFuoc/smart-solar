import { KeyValueList } from '@/components/common/ui/lists'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import {
  contractReplacementRows,
  contractWarrantyRows,
  remediesText,
  startRuleLabel,
} from '@/features/warranty/warrantyDisplay'

// Điều khoản của một chính sách bảo hành. `admin` (mặc định): bản trong danh mục cho quản trị, quản lý, có mã lỗi và nguồn điều khoản.
// `contract`: bản đã chụp vào hợp đồng, cùng bố cục với PDF (backend 97b8329): "Chính sách bảo hành" và "Chính sách đổi mới miễn phí"
// tách riêng, chỉ ghi tên, không in mã lỗi, mã chính sách, phiên bản hay nguồn điều khoản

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
  /** Đổi mới miễn phí (45e0452); bản / hợp đồng cũ không có */
  replacementTermsModel?: string | null
  replacementDurationMonths?: number | null
  replacementConditions?: string | null
  replacementExclusions?: string | null
  replaceable?: FaultLine[]
  /** MANUFACTURER | INSTALLATION_WORKMANSHIP | REPAIR_WORKMANSHIP; có thì dùng để biết dòng nào có đổi mới miễn phí */
  category?: string | null
  /** Ngày khách nghiệm thu công trình (chỉ bản hợp đồng): mốc nghiệm thu ghi thành ngày thật */
  acceptedAt?: string | null
}

/** Phần đổi mới miễn phí: bản cũ theo phạm vi miễn phí cũ, bản mới theo thời hạn và lỗi ghi rõ */
function ReplacementTerms({ terms: t }: { terms: PolicyTermsData }) {
  if (t.provider !== 'MANUFACTURER') return null
  if (t.replacementTermsModel === 'LEGACY_REMEDY_SCOPE' || !t.replacementTermsModel)
    return (
      <p className="text-body text-fg-2">
        Đổi mới miễn phí: theo điều khoản cũ{' '}
        {t.remedyScope.includes('REPLACEMENT')
          ? '(có "Thay thiết bị" trong phần miễn phí), không có thời hạn đổi mới riêng.'
          : '(không có "Thay thiết bị" trong phần miễn phí).'}
      </p>
    )
  if (t.replacementDurationMonths == null) return <p className="text-body text-fg-2">Đổi mới miễn phí: không có.</p>
  return (
    <div className="space-y-2">
      <h3 className="text-body font-medium text-fg">Đổi mới miễn phí</h3>
      <KeyValueList
        items={[
          { k: 'Thời hạn đổi mới', v: formatDurationMonths(t.replacementDurationMonths) },
          { k: 'Điều kiện đổi mới', v: t.replacementConditions ?? 'Không ghi' },
          { k: 'Trường hợp không đổi mới', v: t.replacementExclusions ?? 'Không ghi' },
        ]}
      />
      <FaultLines title="Lỗi được đổi mới" faults={t.replaceable ?? []} empty="Không có." />
    </div>
  )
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

function Rows({ title, rows }: { title: string; rows: { k: string; v: string }[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-body font-medium text-fg">{title}</h3>
      <KeyValueList items={rows.map((r) => ({ k: r.k, v: <span className="whitespace-pre-line">{r.v}</span> }))} />
    </section>
  )
}

/** Bảo hành và đổi mới miễn phí của một dòng hợp đồng, như PDF; dòng thi công không có phần đổi mới */
function ContractPolicyTerms({ terms: t }: { terms: PolicyTermsData }) {
  const replacement = contractReplacementRows(t)
  return (
    <div className="space-y-4">
      <Rows title="Chính sách bảo hành" rows={contractWarrantyRows(t)} />
      {replacement && <Rows title="Chính sách đổi mới miễn phí" rows={replacement} />}
    </div>
  )
}

export function PolicyTerms({
  terms: t,
  variant = 'admin',
}: {
  terms: PolicyTermsData
  variant?: 'admin' | 'contract'
}) {
  if (variant === 'contract') return <ContractPolicyTerms terms={t} />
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
      <ReplacementTerms terms={t} />
    </div>
  )
}
