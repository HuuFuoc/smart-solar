import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Select } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { ListPager } from '@/components/common/ui/pagination'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { Segmented } from '@/components/common/ui/segmented'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { formatDurationMonths } from '@/features/after-sales/afterSalesDisplay'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { FormError } from '@/features/warranty/FormError'
import { PolicyDialog } from '@/features/warranty/PolicyDialog'
import { PolicyTerms } from '@/features/warranty/PolicyTerms'
import {
  POLICY_CATEGORIES,
  categoryLabel,
  policyStatusMeta,
  productScope,
  remediesText,
} from '@/features/warranty/warrantyDisplay'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import { useActivatePolicyMutation, usePoliciesQuery, useRetirePolicyMutation } from '@/hooks/useWarrantyConfig'
import type { WarrantyPolicyView } from '@/types/res/warrantyRes'

// Chính sách bảo hành có phiên bản. Quản trị soạn và ngừng áp dụng; chỉ quản lý kích hoạt, từng bản một sau khi đọc điều khoản.
// Bản đã kích hoạt không sửa được: soạn bản tiếp theo. Hợp đồng đã gửi duyệt giữ điều khoản lúc gửi

const PAGE_SIZE = 20
const CATEGORY_OPTIONS = POLICY_CATEGORIES.map(({ value, label }) => ({ value, label }))
type Category = (typeof POLICY_CATEGORIES)[number]['value']

type TermsOpen = { kind: 'view' | 'activate' | 'retire'; policy: WarrantyPolicyView }
type Open = TermsOpen | { kind: 'form'; editing: WarrantyPolicyView | null; copyFrom: WarrantyPolicyView | null }

const faultLines = (p: WarrantyPolicyView, treatment: string) =>
  p.faults.filter((f) => f.treatment === treatment).map((f) => ({ ...f, inactive: !f.faultIsActive }))

/** Xem điều khoản; khi kích hoạt hoặc ngừng thì cùng khung này hỏi xác nhận, để người bấm đọc đúng nội dung sắp đổi */
function PolicyTermsDialog({
  open: { kind, policy: p },
  productName,
  onClose,
}: {
  open: TermsOpen
  productName: string
  onClose: () => void
}) {
  const activate = useActivatePolicyMutation()
  const retire = useRetirePolicyMutation()
  const run = kind === 'activate' ? activate : retire
  const inactive = p.faults.filter((f) => !f.faultIsActive)
  const title = {
    view: `Bản ${p.version}`,
    activate: `Kích hoạt bản ${p.version}?`,
    retire: `Ngừng bản ${p.version}?`,
  }[kind]

  async function confirm() {
    if (run.isPending) return
    try {
      await run.mutateAsync(p)
      toast.success(kind === 'activate' ? 'Đã kích hoạt chính sách' : 'Đã ngừng áp dụng chính sách')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !run.isPending && onClose()}
      dismissible={!run.isPending}
      className="max-w-2xl"
      aria-label={title}
    >
      <DialogTitle>{title}</DialogTitle>
      <p className="mt-1 text-body text-fg-2">
        {categoryLabel(p.category)}
        {p.category === 'MANUFACTURER' && `, ${productName}`}
      </p>
      <div className="mt-4 space-y-4">
        {kind === 'activate' && (
          <Notice>
            Bản này áp dụng cho hợp đồng gửi duyệt từ lúc kích hoạt và thay bản đang áp dụng. Hợp đồng cũ giữ nguyên
            điều khoản. Kích hoạt xong không sửa được nữa.
          </Notice>
        )}
        {kind === 'retire' && (
          <Notice tone="warn">
            Hợp đồng mới sẽ không có bảo hành này cho tới khi có bản khác được kích hoạt. Hợp đồng cũ giữ nguyên điều
            khoản.
          </Notice>
        )}
        {kind === 'activate' && inactive.length > 0 && (
          <Notice tone="danger">
            Bản nháp còn mã lỗi đã ngừng dùng: {inactive.map((f) => f.code).join(', ')}. Quản trị cần bỏ các mã này
            trước.
          </Notice>
        )}
        <PolicyTerms
          terms={{
            ...p,
            covered: faultLines(p, 'COVERED'),
            excluded: faultLines(p, 'EXCLUDED'),
            replaceable: faultLines(p, 'COVERED').filter((f) => f.replacementEligible),
          }}
        />
        <FormError error={run.error} />
      </div>
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={run.isPending} onClick={onClose}>
          Đóng
        </Button>
        {kind !== 'view' && (
          <Button
            icon={kind === 'activate' ? 'verified' : 'block'}
            variant={kind === 'activate' ? 'primary' : 'danger'}
            disabled={run.isPending || (kind === 'activate' && inactive.length > 0)}
            onClick={() => void confirm()}
          >
            {run.isPending ? 'Đang gửi…' : kind === 'activate' ? 'Kích hoạt' : 'Ngừng áp dụng'}
          </Button>
        )}
      </DialogFooter>
    </ModalDialog>
  )
}

function PoliciesPage({ role }: { role: 'admin' | 'manager' }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('loai')
  const category: Category = POLICY_CATEGORIES.find((c) => c.value === requested)?.value ?? 'MANUFACTURER'
  const productId = category === 'MANUFACTURER' ? (params.get('san-pham') ?? '') : ''
  const status = params.get('trang-thai') ?? ''
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Open | null>(null)
  const catalog = useCatalogPickerQuery()
  const products = (catalog.data?.items ?? []).filter((p) => productScope(p.productType) !== null)
  const query = usePoliciesQuery(role, {
    category,
    productId: productId || undefined,
    status: status || undefined,
    page,
    pageSize: PAGE_SIZE,
  })
  const productName = (id: string | null) =>
    id ? (products.find((p) => p.id === id)?.name ?? `Sản phẩm ${shortCode(id)}`) : 'Mọi công trình'

  function setFilter(key: string, value: string) {
    setPage(1)
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const actions = (p: WarrantyPolicyView) => {
    const draft = p.status === 'DRAFT'
    return (
      <div className="flex flex-wrap gap-1 lg:justify-end">
        <Button size="sm" variant="info" icon="visibility" onClick={() => setOpen({ kind: 'view', policy: p })}>
          Xem
        </Button>
        {role === 'manager' && draft && (
          <Button size="sm" variant="primary" icon="verified" onClick={() => setOpen({ kind: 'activate', policy: p })}>
            Kích hoạt
          </Button>
        )}
        {role === 'admin' && (
          <Button
            size="sm"
            variant="soft"
            icon={draft ? 'edit' : 'content_copy'}
            onClick={() => setOpen({ kind: 'form', editing: draft ? p : null, copyFrom: draft ? null : p })}
          >
            {draft ? 'Sửa' : 'Soạn bản mới'}
          </Button>
        )}
        {role === 'admin' && p.status === 'ACTIVE' && (
          <Button size="sm" variant="warn" icon="block" onClick={() => setOpen({ kind: 'retire', policy: p })}>
            Ngừng
          </Button>
        )}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Chính sách bảo hành"
        description={
          role === 'admin'
            ? 'Soạn theo điều khoản thật. Quản lý kích hoạt thì mới áp dụng.'
            : 'Đọc điều khoản rồi kích hoạt từng bản. Quản trị soạn và sửa bản nháp.'
        }
        actions={
          role === 'admin' && (
            <Button
              icon="add"
              variant="primary"
              onClick={() => setOpen({ kind: 'form', editing: null, copyFrom: null })}
            >
              Soạn chính sách
            </Button>
          )
        }
      />
      <Segmented
        label="Loại bảo hành"
        options={CATEGORY_OPTIONS}
        value={category}
        onChange={(value) => setFilter('loai', value)}
        className="mb-4 sm:w-fit"
      />
      <div className="mb-4 flex flex-wrap gap-3">
        {category === 'MANUFACTURER' && (
          <Select
            className="w-full sm:w-80"
            aria-label="Sản phẩm"
            active={productId !== ''}
            value={productId}
            onChange={(e) => setFilter('san-pham', e.target.value)}
          >
            <option value="">Mọi sản phẩm</option>
            {productId && !products.some((p) => p.id === productId) && (
              <option value={productId}>{productName(productId)}</option>
            )}
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </Select>
        )}
        <Select
          className="w-full sm:w-48"
          aria-label="Trạng thái"
          active={status !== ''}
          value={status}
          onChange={(e) => setFilter('trang-thai', e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          {['DRAFT', 'ACTIVE', 'RETIRED'].map((s) => (
            <option key={s} value={s}>
              {policyStatusMeta(s).label}
            </option>
          ))}
        </Select>
      </div>
      <QueryBoundary query={query}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              title="Chưa có chính sách nào khớp"
              description={role === 'admin' ? undefined : 'Quản trị soạn bản nháp, sau đó bạn kích hoạt ở đây.'}
            />
          ) : (
            <>
              <Table stack aria-busy={query.isFetching || undefined}>
                <thead>
                  <tr>
                    <Th>Áp dụng cho</Th>
                    <Th>Bản</Th>
                    <Th>Thời hạn</Th>
                    <Th>Được làm miễn phí</Th>
                    <Th>Trạng thái</Th>
                    <Th>
                      <span className="sr-only">Thao tác</span>
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => {
                    const meta = policyStatusMeta(p.status)
                    return (
                      <Tr key={p.policyId}>
                        <Td label="Áp dụng cho" className="text-fg">
                          {productName(p.productId)}
                        </Td>
                        <Td label="Bản" className="tnum">
                          {p.version}
                          {p.category === 'MANUFACTURER' && p.replacementTermsModel === 'LEGACY_REMEDY_SCOPE' && (
                            <p className="text-meta text-fg-2">Điều khoản đổi mới cũ</p>
                          )}
                        </Td>
                        <Td label="Thời hạn" className="tnum">
                          {formatDurationMonths(p.durationMonths)}
                        </Td>
                        <Td label="Được làm miễn phí">
                          {remediesText(p.remedyScope)}
                          <p className="text-meta text-fg-2">{faultLines(p, 'COVERED').length} lỗi được bảo hành</p>
                          {p.replacementDurationMonths != null && (
                            <p className="tnum text-meta text-fg-2">
                              Đổi mới trong {formatDurationMonths(p.replacementDurationMonths)}
                            </p>
                          )}
                        </Td>
                        <Td label="Trạng thái">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <p className="tnum mt-1 text-meta text-fg-2">
                            {formatMoment(p.retiredAt ?? p.activatedAt ?? p.updatedAt)}
                          </p>
                        </Td>
                        <Td>{actions(p)}</Td>
                      </Tr>
                    )
                  })}
                </tbody>
              </Table>
              <ListPager
                page={data.page}
                pages={data.totalPages}
                from={(data.page - 1) * data.pageSize + 1}
                to={(data.page - 1) * data.pageSize + data.items.length}
                total={data.totalItems}
                noun="chính sách"
                onChange={setPage}
              />
            </>
          )
        }
      </QueryBoundary>
      {open?.kind === 'form' && (
        <PolicyDialog
          category={open.editing?.category ?? open.copyFrom?.category ?? category}
          productId={productId}
          editing={open.editing}
          copyFrom={open.copyFrom}
          onClose={() => setOpen(null)}
        />
      )}
      {open && open.kind !== 'form' && (
        <PolicyTermsDialog open={open} productName={productName(open.policy.productId)} onClose={() => setOpen(null)} />
      )}
    </>
  )
}

export const AdminWarrantyPoliciesPage = () => <PoliciesPage role="admin" />
export const ManageWarrantyPoliciesPage = () => <PoliciesPage role="manager" />
