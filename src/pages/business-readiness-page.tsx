import { Link } from 'react-router'
import { Badge } from '@/components/common/ui/badge'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { productTypeLabel } from '@/features/products/productDisplay'
import { checkIsVacuous, checkLabel, missingFaultScopes, scopeLabel } from '@/features/warranty/warrantyDisplay'
import { useBusinessReadinessQuery } from '@/hooks/useWarrantyConfig'
import { ROUTES } from '@/routes/paths'
import type { BusinessV3ReadinessView } from '@/types/res/warrantyRes'

// Những gì còn thiếu trước khi dùng quy trình ký hợp đồng trên ứng dụng (khách ký trước, quản lý ký xác nhận sau) và bảo hành theo
// mã lỗi. Chỉ đọc: hệ thống không tự tạo chính sách hay mã lỗi. Quản trị có link tới đúng chỗ để bổ sung, quản lý chỉ có link tới
// chính sách chờ kích hoạt. COMPANY_SIGNATORY chỉ đạt khi có ít nhất một quản lý đang hoạt động được uỷ quyền (Business V4)

const admin = ROUTES.admin
const withParams = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`

/** Chỗ bổ sung của từng mục, theo vai trò. Mục thuộc cấu hình máy chủ thì không có màn nào để sửa */
function fixLink(code: string, portal: 'admin' | 'manage'): { to: string; label: string } | null {
  const category = {
    INSTALLATION_WORKMANSHIP_POLICY: 'INSTALLATION_WORKMANSHIP',
    REPAIR_WORKMANSHIP_POLICY: 'REPAIR_WORKMANSHIP',
  }[code]
  if (category)
    return portal === 'admin'
      ? { to: withParams(admin.warrantyPolicies, { loai: category }), label: 'Soạn chính sách' }
      : { to: withParams(ROUTES.manage.warrantyPolicies, { loai: category }), label: 'Xem bản chờ kích hoạt' }
  if (portal !== 'admin') return null
  if (code === 'COMPANY_SIGNATORY') return { to: admin.contractSignatories, label: 'Uỷ quyền người ký' }
  if (code === 'POLICY_FAULT_DEFINITIONS') return { to: admin.warrantyPolicies, label: 'Xem chính sách' }
  return null
}

function Checks({ view, portal }: { view: BusinessV3ReadinessView; portal: 'admin' | 'manage' }) {
  const scopes = missingFaultScopes(view)
  return (
    <Panel>
      <PanelHeader title="Cấu hình bắt buộc" />
      <Table stack>
        <thead>
          <tr>
            <Th>Mục</Th>
            <Th>Kết quả</Th>
            <Th>Cách bổ sung</Th>
          </tr>
        </thead>
        <tbody>
          {view.checks.map((c) => {
            const vacuous = c.ready && checkIsVacuous(view, c.code)
            const link = c.ready && !vacuous ? null : fixLink(c.code, portal)
            return (
              <Tr key={c.code}>
                <Td label="Mục" className="text-fg">
                  {checkLabel(c.code)}
                </Td>
                <Td label="Kết quả">
                  <Badge tone={vacuous ? 'neutral' : c.ready ? 'ok' : 'danger'}>
                    {vacuous ? 'Chưa có chính sách để kiểm tra' : c.ready ? 'Đạt' : 'Còn thiếu'}
                  </Badge>
                </Td>
                <Td label="Cách bổ sung">
                  {c.code === 'DIAGNOSTIC_FAULTS' && !c.ready && portal === 'admin' ? (
                    <span className="flex flex-wrap gap-x-4 gap-y-1">
                      {scopes.map((s) => (
                        <Link
                          key={s}
                          className="ui-link"
                          to={withParams(admin.diagnosticFaults, { 'pham-vi': s, tao: '1' })}
                        >
                          Thêm mã lỗi {scopeLabel(s).toLowerCase()}
                        </Link>
                      ))}
                    </span>
                  ) : c.code === 'DIAGNOSTIC_FAULTS' && !c.ready ? (
                    <span className="text-fg-2">Thiếu: {scopes.map(scopeLabel).join(', ') || 'chưa rõ'}</span>
                  ) : link ? (
                    <Link className="ui-link" to={link.to}>
                      {link.label}
                    </Link>
                  ) : c.ready && !vacuous ? (
                    '—'
                  ) : (
                    <span className="text-fg-2">
                      {c.code === 'MANUFACTURER_POLICIES'
                        ? 'Xem danh sách sản phẩm bên dưới'
                        : portal === 'admin'
                          ? 'Cấu hình trên máy chủ'
                          : 'Quản trị bổ sung'}
                    </span>
                  )}
                </Td>
              </Tr>
            )
          })}
        </tbody>
      </Table>
    </Panel>
  )
}

function ReadinessPage({ portal }: { portal: 'admin' | 'manage' }) {
  const query = useBusinessReadinessQuery()
  const policies = ROUTES[portal].warrantyPolicies
  return (
    <>
      <PageHeader
        title="Sẵn sàng vận hành"
        description="Điều kiện để hoàn tất và ký hợp đồng trên ứng dụng, và bảo hành theo mã lỗi."
      />
      <QueryBoundary query={query}>
        {(view) => (
          <div className="space-y-6">
            <Notice tone={view.configurationReady ? 'ok' : 'warn'}>
              {view.configurationReady
                ? 'Đã đủ cấu hình bắt buộc.'
                : 'Còn thiếu cấu hình. Hợp đồng và bảo hành theo quy trình mới sẽ bị chặn ở bước liên quan.'}
            </Notice>
            <Checks view={view} portal={portal} />

            {view.productsWithoutActivePolicy.length > 0 && (
              <Panel>
                <PanelHeader
                  title={`Sản phẩm chưa có chính sách bảo hành hãng (${view.productsWithoutActivePolicy.length})`}
                  description="Mỗi sản phẩm cần một chính sách đã kích hoạt, soạn theo phiếu bảo hành thật của hãng."
                />
                <Table stack>
                  <thead>
                    <tr>
                      <Th>Sản phẩm</Th>
                      <Th>Loại</Th>
                      <Th>
                        <span className="sr-only">Thao tác</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.productsWithoutActivePolicy.map((p) => (
                      <Tr key={p.productId}>
                        <Td label="Sản phẩm">
                          <p className="text-fg">{p.name}</p>
                          {p.sku && <p className="text-meta text-fg-2">{p.sku}</p>}
                        </Td>
                        <Td label="Loại">{productTypeLabel(p.productType)}</Td>
                        <Td label="Thao tác" className="lg:text-right">
                          <Link
                            className="ui-link"
                            to={withParams(policies, { loai: 'MANUFACTURER', 'san-pham': p.productId })}
                          >
                            {portal === 'admin' ? 'Soạn chính sách' : 'Xem bản chờ kích hoạt'}
                            <span className="sr-only"> cho {p.name}</span>
                          </Link>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </Panel>
            )}

            {view.policiesWithoutActiveCoveredFault.length > 0 && (
              <Notice tone="warn" title="Chính sách không còn lỗi nào được bảo hành đang dùng">
                {view.policiesWithoutActiveCoveredFault.join(', ')}
              </Notice>
            )}

            <Panel>
              <PanelHeader
                title="Đã chạy thử trên máy chủ"
                description="Tự chuyển sang đạt sau lần ghi tệp và tạo PDF thành công đầu tiên."
              />
              <ul className="space-y-2">
                {view.operational.map((c) => (
                  <li key={c.code} className="flex flex-wrap items-center gap-3 text-body">
                    <span className="text-fg">{checkLabel(c.code)}</span>
                    <Badge tone={c.ready ? 'ok' : 'neutral'}>{c.ready ? 'Đạt' : 'Chưa ghi nhận'}</Badge>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-meta text-fg-2">
                {view.activeSignatories} người ký đang được uỷ quyền, {view.activeFaultCodes} mã lỗi đang dùng (
                {Object.entries(view.activeFaultCodesByScope)
                  .map(([s, n]) => `${scopeLabel(s)}: ${n}`)
                  .join(', ')}
                ).
              </p>
            </Panel>
          </div>
        )}
      </QueryBoundary>
    </>
  )
}

export const AdminBusinessReadinessPage = () => <ReadinessPage portal="admin" />
export const ManageBusinessReadinessPage = () => <ReadinessPage portal="manage" />
