import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import type { TypeCoverage } from '@/features/installations/serialRules'
import { cx } from '@/utils/cx'

// Tấm pin / inverter: số hợp đồng cho phép (cộng mọi sản phẩm cùng loại, kể cả sản phẩm thay thế), đã ghi, có serial,
// thiếu serial (lô tạm) và còn được ghi. Chỉ để xem; backend vẫn là nơi chặn ghi vượt và chặn báo hoàn thành

const n = (value: number) => value.toLocaleString('vi-VN')

function Unlimited() {
  return <span className="text-fg-3">Không giới hạn</span>
}

export function SerialSummary({ coverage }: { coverage: readonly TypeCoverage[] }) {
  if (coverage.length === 0) return null
  return (
    <section aria-labelledby="serial-summary" className="space-y-2">
      <h3 id="serial-summary" className="text-body font-semibold text-fg">
        Serial tấm pin, inverter
      </h3>
      <Table stack>
        <thead>
          <tr>
            <Th>Loại</Th>
            <Th className="text-right">Hợp đồng</Th>
            <Th className="text-right">Đã lắp</Th>
            <Th className="text-right">Có serial</Th>
            <Th className="text-right">Thiếu serial</Th>
            <Th className="text-right">Còn được ghi</Th>
          </tr>
        </thead>
        <tbody>
          {coverage.map((c) => (
            <Tr key={c.assetType}>
              <Td label="Loại" className="font-medium text-fg">
                {assetTypeLabel(c.assetType)}
              </Td>
              <Td label="Hợp đồng" className="tnum lg:text-right">
                {c.contracted === null ? <Unlimited /> : n(c.contracted)}
              </Td>
              <Td label="Đã lắp" className="tnum lg:text-right">
                {n(c.registered)}
              </Td>
              <Td label="Có serial" className="tnum lg:text-right">
                {n(c.withSerial)}
              </Td>
              <Td
                label="Thiếu serial"
                className={cx('tnum lg:text-right', c.withoutSerial > 0 && 'font-medium text-warn')}
              >
                {n(c.withoutSerial)}
              </Td>
              <Td label="Còn được ghi" className="tnum lg:text-right">
                {c.over > 0 ? (
                  <span className="font-medium text-danger">Vượt {n(c.over)}</span>
                ) : c.remaining === null ? (
                  <Unlimited />
                ) : (
                  n(c.remaining)
                )}
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      <p className="text-meta text-fg-3">
        Báo hoàn thành cần mỗi tấm pin, inverter có serial riêng và không vượt số của hợp đồng.
      </p>
    </section>
  )
}
