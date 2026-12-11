import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Input, SearchInput, Select, Textarea } from '@/components/common/ui/field'
import { PageHeader } from '@/components/common/ui/page-header'
import { ListPager } from '@/components/common/ui/pagination'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { FormError } from '@/features/warranty/FormError'
import { FAULT_LIMITS, faultBody, faultErrors, serverFormErrors, type FaultDraft } from '@/features/warranty/policyForm'
import { FAULT_SCOPES, scopeLabel } from '@/features/warranty/warrantyDisplay'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useFaultsQuery, useSaveFaultMutation } from '@/hooks/useWarrantyConfig'
import type { DiagnosticFaultView } from '@/types/res/warrantyRes'

// Mã lỗi kỹ thuật viên chọn khi chẩn đoán và chính sách bảo hành liệt kê. Không có mã "khác": lỗi chưa có mã thì kỹ thuật viên báo
// chưa xác định. Mã đã tạo không xoá được, chỉ ngừng dùng. Quản trị sửa, quản lý chỉ xem

const PAGE_SIZE = 20

function FaultDialog({
  existing,
  initialScope,
  onClose,
}: {
  existing: DiagnosticFaultView | null
  initialScope: string
  onClose: () => void
}) {
  const save = useSaveFaultMutation()
  const [checked, setChecked] = useState(false)
  const [draft, setDraft] = useState<FaultDraft>({
    code: existing?.code ?? '',
    name: existing?.name ?? '',
    description: existing?.description ?? '',
    appliesTo: existing?.appliesTo ?? (initialScope ? [initialScope] : []),
    diagnosticConditions: existing?.diagnosticConditions ?? '',
    isActive: existing?.isActive ?? true,
  })
  const local = faultErrors(draft)
  const errors = { ...serverFormErrors(save.error?.fieldErrors ?? {}, local), ...(checked ? local : {}) }
  const set = (patch: Partial<FaultDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    if (save.isError) save.reset()
  }

  async function submit() {
    setChecked(true)
    if (save.isPending || Object.keys(local).length > 0) return
    try {
      await save.mutateAsync({ faultId: existing?.faultId ?? null, body: faultBody(draft, existing) })
      toast.success(existing ? `Đã lưu ${existing.code}` : 'Đã thêm mã lỗi')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại, giữ nội dung đã nhập
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      dismissible={!save.isPending}
      className="max-w-xl"
      aria-label={existing ? 'Sửa mã lỗi' : 'Thêm mã lỗi'}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <DialogTitle>{existing ? `Sửa mã lỗi ${existing.code}` : 'Thêm mã lỗi'}</DialogTitle>
        <div className="mt-4 space-y-4">
          {!existing && (
            <Field
              label="Mã"
              required
              htmlFor="fault-code"
              error={errors.code}
              hint="Không đổi được sau khi tạo. Vd. INVERTER_DC_ISOLATION."
            >
              <Input
                id="fault-code"
                value={draft.code}
                maxLength={FAULT_LIMITS.code}
                aria-required
                aria-invalid={errors.code ? true : undefined}
                onChange={(e) => set({ code: e.target.value.toUpperCase() })}
              />
            </Field>
          )}
          <Field label="Tên lỗi" required htmlFor="fault-name" error={errors.name}>
            <Input
              id="fault-name"
              value={draft.name}
              maxLength={FAULT_LIMITS.name}
              aria-required
              aria-invalid={errors.name ? true : undefined}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          {existing ? (
            <p className="text-body text-fg-2">
              Phạm vi: {existing.appliesTo.map(scopeLabel).join(', ')}. Không đổi được sau khi tạo.
            </p>
          ) : (
            <fieldset>
              <legend className="text-body font-medium text-fg">
                Phạm vi<span className="text-fg-2"> *</span>
              </legend>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
                {FAULT_SCOPES.map((s) => (
                  <Checkbox
                    key={s.value}
                    label={s.label}
                    checked={draft.appliesTo.includes(s.value)}
                    onChange={(e) =>
                      set({
                        appliesTo: e.target.checked
                          ? [...draft.appliesTo, s.value]
                          : draft.appliesTo.filter((v) => v !== s.value),
                      })
                    }
                  />
                ))}
              </div>
              {errors.appliesTo && (
                <p role="alert" className="mt-2 text-meta text-danger">
                  {errors.appliesTo}
                </p>
              )}
            </fieldset>
          )}
          <Field label="Mô tả" optional htmlFor="fault-description" error={errors.description}>
            <Textarea
              id="fault-description"
              rows={2}
              maxLength={FAULT_LIMITS.description}
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </Field>
          <Field
            label="Dấu hiệu để kết luận"
            optional
            htmlFor="fault-conditions"
            error={errors.diagnosticConditions}
            hint="Kỹ thuật viên thấy khi chọn mã này."
          >
            <Textarea
              id="fault-conditions"
              rows={2}
              maxLength={FAULT_LIMITS.diagnosticConditions}
              value={draft.diagnosticConditions}
              onChange={(e) => set({ diagnosticConditions: e.target.value })}
            />
          </Field>
          <Checkbox
            label="Đang dùng"
            description="Bỏ chọn thì kỹ thuật viên không chọn được mã này nữa. Chẩn đoán cũ vẫn giữ mã."
            checked={draft.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          <FormError error={save.error} />
        </div>
        <DialogFooter>
          <Button icon="close" variant="secondary" disabled={save.isPending} onClick={onClose}>
            Đóng
          </Button>
          <Button icon="save" type="submit" variant="primary" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </DialogFooter>
      </form>
    </ModalDialog>
  )
}

function FaultsPage({ role }: { role: 'admin' | 'manager' }) {
  const canEdit = role === 'admin'
  const [params, setParams] = useSearchParams()
  const scope = params.get('pham-vi') ?? ''
  const active = params.get('trang-thai') ?? ''
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const typed = useDebouncedValue(search.trim(), 400)
  // Màn Sẵn sàng vận hành mở thẳng form cho phạm vi còn thiếu
  const [editing, setEditing] = useState<DiagnosticFaultView | 'new' | null>(
    canEdit && params.get('tao') === '1' ? 'new' : null,
  )
  const query = useFaultsQuery(role, {
    scope: scope || undefined,
    active: active === '' ? undefined : active === 'dang-dung',
    search: typed || undefined,
    page,
    pageSize: PAGE_SIZE,
  })

  function setFilter(key: string, value: string) {
    setPage(1)
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('tao')
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  return (
    <>
      <PageHeader
        title="Mã lỗi chẩn đoán"
        description="Danh mục lỗi dùng khi chẩn đoán và xét bảo hành."
        actions={
          canEdit && (
            <Button icon="add" variant="primary" onClick={() => setEditing('new')}>
              Thêm mã lỗi
            </Button>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-full sm:w-72">
          <SearchInput
            aria-label="Tìm mã hoặc tên lỗi"
            placeholder="Tìm mã hoặc tên lỗi"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            onClear={() => setSearch('')}
          />
        </div>
        <Select
          className="w-full sm:w-48"
          aria-label="Phạm vi"
          active={scope !== ''}
          value={scope}
          onChange={(e) => setFilter('pham-vi', e.target.value)}
        >
          <option value="">Mọi phạm vi</option>
          {FAULT_SCOPES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select
          className="w-full sm:w-48"
          aria-label="Trạng thái"
          active={active !== ''}
          value={active}
          onChange={(e) => setFilter('trang-thai', e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          <option value="dang-dung">Đang dùng</option>
          <option value="da-ngung">Đã ngừng</option>
        </Select>
      </div>
      <QueryBoundary query={query}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState title="Không có mã lỗi nào khớp" />
          ) : (
            <>
              <Table stack aria-busy={query.isFetching || undefined}>
                <thead>
                  <tr>
                    <Th>Lỗi</Th>
                    <Th>Phạm vi</Th>
                    <Th>Dấu hiệu để kết luận</Th>
                    <Th>Trạng thái</Th>
                    {canEdit && (
                      <Th>
                        <span className="sr-only">Thao tác</span>
                      </Th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((f) => (
                    <Tr key={f.faultId}>
                      <Td label="Lỗi">
                        <p className="font-medium text-fg">{f.name}</p>
                        <p className="text-meta break-all text-fg-2">{f.code}</p>
                        {f.description && <p className="text-meta text-fg-2">{f.description}</p>}
                      </Td>
                      <Td label="Phạm vi">{f.appliesTo.map(scopeLabel).join(', ')}</Td>
                      <Td label="Dấu hiệu để kết luận">{f.diagnosticConditions ?? 'Chưa ghi'}</Td>
                      <Td label="Trạng thái">
                        <Badge tone={f.isActive ? 'ok' : 'neutral'}>{f.isActive ? 'Đang dùng' : 'Đã ngừng'}</Badge>
                      </Td>
                      {canEdit && (
                        <Td className="lg:text-right">
                          <Button size="sm" variant="soft" icon="edit" onClick={() => setEditing(f)}>
                            Sửa<span className="sr-only"> {f.code}</span>
                          </Button>
                        </Td>
                      )}
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <ListPager
                page={data.page}
                pages={data.totalPages}
                from={(data.page - 1) * data.pageSize + 1}
                to={(data.page - 1) * data.pageSize + data.items.length}
                total={data.totalItems}
                noun="mã lỗi"
                onChange={setPage}
              />
            </>
          )
        }
      </QueryBoundary>
      {editing && (
        <FaultDialog
          existing={editing === 'new' ? null : editing}
          initialScope={FAULT_SCOPES.some((s) => s.value === scope) ? scope : ''}
          onClose={() => {
            setEditing(null)
            if (params.has('tao')) setFilter('tao', '')
          }}
        />
      )}
    </>
  )
}

export const AdminDiagnosticFaultsPage = () => <FaultsPage role="admin" />
export const ManageDiagnosticFaultsPage = () => <FaultsPage role="manager" />
