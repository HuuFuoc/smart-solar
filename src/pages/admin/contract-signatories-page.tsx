import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Input, Select } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { PageHeader } from '@/components/common/ui/page-header'
import { PagedList } from '@/components/common/ui/pagination'
import { QueryBoundary } from '@/components/common/ui/query-boundary'
import { EmptyState } from '@/components/common/ui/states'
import { Table, Td, Th, Tr } from '@/components/common/ui/table'
import { ReasonDialog } from '@/features/after-sales/ReasonDialog'
import { shortCode } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { FormError } from '@/features/warranty/FormError'
import { useAdminUsersQuery } from '@/hooks/useAdminUsers'
import { isApiError } from '@/services/api/errors'
import {
  useAuthorizeSignatoryMutation,
  useRevokeSignatoryMutation,
  useSignatoriesQuery,
} from '@/hooks/useWarrantyConfig'
import type { SignatoryView } from '@/types/res/warrantyRes'

// Người được uỷ quyền ký xác nhận hợp đồng trên ứng dụng (Business V4, backend 0b95388): chỉ quản lý đang hoạt động, ký sau khi khách
// đã ký. Vai trò thôi thì chưa đủ để ký. Uỷ quyền của quản trị từ trước V4 vẫn hiện nhưng không còn ký được, không nhận thông báo và
// không tính là sẵn sàng: đánh dấu để quản trị thu hồi. Thu hồi chỉ chặn lần ký sau, chữ ký đã có vẫn giữ nguyên

const REASON_MAX = 500

// shortcut: mỗi vai trò đọc 100 tài khoản đầu, quá số đó thì cần ô tìm theo tên
const staffQuery = (role: 'MANAGER' | 'ADMIN') =>
  ({ role, status: 'ACTIVE', pageSize: 100, sort: 'name', direction: 'asc' }) as const

function useStaff() {
  const managers = useAdminUsersQuery(staffQuery('MANAGER'))
  const admins = useAdminUsersQuery(staffQuery('ADMIN'))
  return [
    ...(managers.data?.items ?? []).map((u) => ({ ...u, role: 'MANAGER' as const })),
    ...(admins.data?.items ?? []).map((u) => ({ ...u, role: 'ADMIN' as const })),
  ]
}

/** 409 khi uỷ quyền: người được chọn không còn là quản lý đang hoạt động, hoặc đã có quyền ký đang hiệu lực */
const authorizeError = (error: unknown) =>
  isApiError(error) && error.code === 'CONTRACT_SIGNATORY_NOT_AUTHORIZED'
    ? new Error('Chỉ uỷ quyền được cho quản lý đang hoạt động và chưa có quyền ký. Tải lại danh sách rồi chọn lại.')
    : error

function AuthorizeDialog({ activeUserIds, onClose }: { activeUserIds: string[]; onClose: () => void }) {
  const managers = useStaff().filter((u) => u.role === 'MANAGER' && !activeUserIds.includes(u.id))
  const authorize = useAuthorizeSignatoryMutation()
  const [userId, setUserId] = useState('')
  const [title, setTitle] = useState('')
  const [mandate, setMandate] = useState('')
  const [checked, setChecked] = useState(false)
  const userError = checked && !userId ? 'Chọn tài khoản.' : undefined
  const titleError = checked && !title.trim() ? 'Ghi chức danh in trên hợp đồng.' : undefined

  async function submit() {
    setChecked(true)
    if (authorize.isPending || !userId || !title.trim()) return
    try {
      await authorize.mutateAsync({ userId, title: title.trim(), mandateReference: mandate.trim() || null })
      toast.success('Đã uỷ quyền ký hợp đồng')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại, giữ nội dung đã nhập
    }
  }

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !authorize.isPending && onClose()}
      dismissible={!authorize.isPending}
      aria-label="Uỷ quyền ký hợp đồng"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <DialogTitle>Uỷ quyền ký hợp đồng</DialogTitle>
        <p className="mt-1 text-body text-fg-2">
          Quản lý này sẽ ký xác nhận hợp đồng trên ứng dụng, sau khi khách đã ký. Khách trả 30% khi đủ hai chữ ký.
        </p>
        <div className="mt-4 space-y-4">
          <Field label="Tài khoản" required htmlFor="signatory-user" error={userError}>
            <Select
              id="signatory-user"
              value={userId}
              aria-required
              aria-invalid={userError ? true : undefined}
              onChange={(e) => setUserId(e.target.value)}
            >
              <option value="">Chọn quản lý</option>
              {managers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName || u.email}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Chức danh"
            required
            htmlFor="signatory-title"
            error={titleError}
            hint="In cạnh chữ ký, vd. Giám đốc."
          >
            <Input
              id="signatory-title"
              maxLength={200}
              value={title}
              aria-required
              aria-invalid={titleError ? true : undefined}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field
            label="Văn bản uỷ quyền"
            optional
            htmlFor="signatory-mandate"
            hint="Số và ngày của quyết định hoặc giấy uỷ quyền."
          >
            <Input
              id="signatory-mandate"
              maxLength={300}
              value={mandate}
              onChange={(e) => setMandate(e.target.value)}
            />
          </Field>
          <FormError error={authorizeError(authorize.error)} />
        </div>
        <DialogFooter>
          <Button icon="close" variant="secondary" disabled={authorize.isPending} onClick={onClose}>
            Đóng
          </Button>
          <Button icon="how_to_reg" type="submit" variant="primary" disabled={authorize.isPending}>
            {authorize.isPending ? 'Đang lưu…' : 'Uỷ quyền'}
          </Button>
        </DialogFooter>
      </form>
    </ModalDialog>
  )
}

export function AdminContractSignatoriesPage() {
  const [includeRevoked, setIncludeRevoked] = useState(false)
  const query = useSignatoriesQuery(includeRevoked)
  const staff = useStaff()
  const revoke = useRevokeSignatoryMutation()
  const [adding, setAdding] = useState(false)
  const [revoking, setRevoking] = useState<SignatoryView | null>(null)
  const nameOf = (userId: string) => {
    const user = staff.find((u) => u.id === userId)
    return user ? user.fullName || user.email : `Tài khoản ${shortCode(userId)}`
  }
  const isAdminHeld = (s: SignatoryView) => staff.some((u) => u.id === s.userId && u.role === 'ADMIN')
  const managerReady = (query.data ?? []).some(
    (s) => !s.revokedAt && staff.some((u) => u.id === s.userId && u.role === 'MANAGER'),
  )

  return (
    <>
      <PageHeader
        title="Người ký hợp đồng"
        description="Quản lý được ký xác nhận hợp đồng trên ứng dụng, sau khi khách đã ký."
        actions={
          <Button icon="add" variant="primary" onClick={() => setAdding(true)}>
            Uỷ quyền
          </Button>
        }
      />
      {query.data && staff.length > 0 && !managerReady && (
        <Notice tone="warn" className="mb-4" title="Chưa có quản lý nào ký xác nhận được">
          Hợp đồng khách đã ký sẽ dừng ở bước ký xác nhận cho tới khi có quản lý được uỷ quyền.
        </Notice>
      )}
      <Checkbox
        className="mb-4"
        label="Hiện cả người đã thu hồi"
        checked={includeRevoked}
        onChange={(e) => setIncludeRevoked(e.target.checked)}
      />
      <QueryBoundary query={query}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              title="Chưa uỷ quyền cho ai"
              description="Hợp đồng khách đã ký chờ ở bước ký xác nhận cho tới khi có quản lý được uỷ quyền."
            />
          ) : (
            <PagedList items={items} noun="người ký">
              {(rows) => (
                <Table stack>
                  <thead>
                    <tr>
                      <Th>Người ký</Th>
                      <Th>Văn bản uỷ quyền</Th>
                      <Th>Uỷ quyền lúc</Th>
                      <Th>Trạng thái</Th>
                      <Th>
                        <span className="sr-only">Thao tác</span>
                      </Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <Tr key={s.signatoryId}>
                        <Td label="Người ký">
                          <p className="text-fg">{nameOf(s.userId)}</p>
                          <p className="text-meta text-fg-2">{s.title}</p>
                        </Td>
                        <Td label="Văn bản uỷ quyền">{s.mandateReference ?? 'Không ghi'}</Td>
                        <Td label="Uỷ quyền lúc" className="tnum">
                          {formatMoment(s.authorizedAt)}
                        </Td>
                        <Td label="Trạng thái">
                          {!s.revokedAt && isAdminHeld(s) ? (
                            <>
                              <Badge tone="warn">Không còn ký được</Badge>
                              <p className="mt-1 text-meta text-fg-2">
                                Quản trị không ký hợp đồng nữa. Thu hồi quyền này.
                              </p>
                            </>
                          ) : (
                            <Badge tone={s.revokedAt ? 'neutral' : 'ok'}>
                              {s.revokedAt ? 'Đã thu hồi' : 'Được ký'}
                            </Badge>
                          )}
                          {s.revokedAt && (
                            <p className="tnum mt-1 text-meta text-fg-2">
                              {formatMoment(s.revokedAt)}
                              {s.revokeReason ? `: ${s.revokeReason}` : ''}
                            </p>
                          )}
                        </Td>
                        <Td className="lg:text-right">
                          {!s.revokedAt && (
                            <Button size="sm" variant="warn" icon="block" onClick={() => setRevoking(s)}>
                              Thu hồi<span className="sr-only"> quyền ký của {nameOf(s.userId)}</span>
                            </Button>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </PagedList>
          )
        }
      </QueryBoundary>

      {adding && (
        <AuthorizeDialog
          activeUserIds={(query.data ?? []).filter((s) => !s.revokedAt).map((s) => s.userId)}
          onClose={() => setAdding(false)}
        />
      )}
      <ReasonDialog
        open={revoking !== null}
        title="Thu hồi quyền ký?"
        description="Người này không ký được hợp đồng nào nữa. Hợp đồng đã ký vẫn giữ nguyên hiệu lực."
        maxLength={REASON_MAX}
        submitLabel="Thu hồi"
        icon="block"
        variant="danger"
        onSubmit={async (reason) => {
          await revoke.mutateAsync({ signatoryId: revoking!.signatoryId, reason })
          toast.success('Đã thu hồi quyền ký')
        }}
        onClose={() => setRevoking(null)}
      />
    </>
  )
}
