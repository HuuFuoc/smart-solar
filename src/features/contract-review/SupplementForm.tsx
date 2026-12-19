import { useState } from 'react'
import { toast } from 'sonner'
import { Button, IconButton } from '@/components/common/ui/button'
import { Combobox } from '@/components/common/ui/combobox'
import { Field, Input, fieldMessageId } from '@/components/common/ui/field'
import { FormActions } from '@/components/common/ui/form-actions'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelHeader } from '@/components/common/ui/panel'
import {
  IDENTITY_KEY,
  IDENTITY_NUMBER_LABEL,
  SUPPLEMENT_LIMITS,
  SUPPLEMENT_SUGGESTIONS,
  identityError,
  supplementBody,
  supplementErrors,
  supplementIdentity,
  supplementRows,
  type SupplementRow,
} from '@/features/contract-review/reviewDisplay'
import { FormError } from '@/features/warranty/FormError'
import { useSaveSupplementMutation } from '@/hooks/useContractSigning'
import type { ContractTechnicalReviewView } from '@/types/res/contractSigningRes'

type Row = SupplementRow & { key: number }
let seed = 0
const withKey = (row: SupplementRow): Row => ({ ...row, key: ++seed })
// Số định danh có ô riêng nên không gợi ý trong danh sách mục tự do
const SUGGESTIONS = Object.entries(SUPPLEMENT_SUGGESTIONS)
  .filter(([key]) => key !== IDENTITY_KEY)
  .map(([, text]) => text)

/**
 * Kỹ thuật viên ghi thêm thông tin còn thiếu của hợp đồng: số định danh cá nhân/CCCD của khách (ô riêng, bắt buộc trước khi hoàn
 * tất như ứng dụng điện thoại) và các mục khác. Lưu là thay cả danh sách. Sửa sau khi đã hoàn tất (khách chưa ký) thì hợp
 * đồng về bản đang soạn, phải hoàn tất lại (Business V4)
 */
export function SupplementForm({ review: c }: { review: ContractTechnicalReviewView }) {
  const save = useSaveSupplementMutation(c.contractId)
  const [rows, setRows] = useState<Row[]>(() => supplementRows(c.supplement).map(withKey))
  const [identity, setIdentity] = useState(() => supplementIdentity(c.supplement))
  const [checked, setChecked] = useState(false)
  const errors = checked ? supplementErrors(rows, c.customer) : {}
  // Sai định dạng thì báo khi bấm lưu; để trống vẫn lưu được (backend chỉ bắt buộc lúc hoàn tất, phần Tình trạng hợp đồng nhắc)
  const idError = checked ? identityError(identity) : undefined
  const change = (next: Row[]) => {
    setRows(next)
    if (save.isError) save.reset()
  }
  const patch = (key: number, p: Partial<SupplementRow>) =>
    change(rows.map((r) => (r.key === key ? { ...r, ...p } : r)))

  async function submit() {
    setChecked(true)
    if (save.isPending || identityError(identity) || Object.keys(supplementErrors(rows, c.customer)).length > 0) return
    try {
      await save.mutateAsync({ revision: c.revision, supplement: supplementBody(rows, identity) })
      toast.success('Đã lưu thông tin bổ sung')
    } catch {
      // Lỗi hiện dưới form, giữ nội dung đã nhập
    }
  }

  return (
    <Panel id="contract-supplement" className="scroll-mt-6">
      <PanelHeader
        title="Thông tin bổ sung"
        description="Ghi phần hợp đồng còn thiếu. Giá, số lượng và điều khoản bảo hành không sửa ở đây."
      />
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {c.review.status === 'PENDING_REVIEW' && (
          <Notice tone="warn">
            Hợp đồng đã hoàn tất để ký. Lưu thay đổi thì phải hoàn tất lại rồi khách mới ký được.
          </Notice>
        )}
        <Field
          label={IDENTITY_NUMBER_LABEL}
          htmlFor="supplement-identity"
          error={idError}
          hint="Đúng 12 chữ số trên căn cước của khách, in ở phần bên mua. Bắt buộc trước khi hoàn tất để ký. Họ tên lấy từ tài khoản của khách."
        >
          <Input
            id="supplement-identity"
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            value={identity}
            aria-invalid={Boolean(idError) || undefined}
            aria-describedby={fieldMessageId('supplement-identity')}
            onChange={(e) => {
              setIdentity(e.target.value)
              if (save.isError) save.reset()
            }}
          />
        </Field>
        {rows.length === 0 && <p className="text-body text-fg-2">Chưa có mục khác.</p>}
        {rows.map((row, i) => {
          const id = `supplement-${row.key}`
          return (
            <div key={row.key} className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
              <Field label="Tên mục" htmlFor={id} error={errors[i]}>
                <Combobox
                  id={id}
                  value={row.label}
                  onChange={(label) => patch(row.key, { label })}
                  options={SUGGESTIONS}
                  listLabel="Mục thường gặp"
                  emptyText="Không có gợi ý khớp, giữ chữ đã gõ."
                  invalid={Boolean(errors[i])}
                  describedBy={fieldMessageId(id)}
                />
              </Field>
              <Field label="Nội dung" htmlFor={`${id}-value`}>
                <Input
                  id={`${id}-value`}
                  maxLength={SUPPLEMENT_LIMITS.value}
                  value={row.value}
                  onChange={(e) => patch(row.key, { value: e.target.value })}
                />
              </Field>
              <IconButton
                className="sm:mt-7"
                variant="secondary"
                icon="delete"
                label={`Bỏ mục ${row.label || i + 1}`}
                onClick={() => change(rows.filter((r) => r.key !== row.key))}
              />
            </div>
          )
        })}
        <FormError error={save.error} />
        <FormActions>
          <Button
            icon="add"
            variant="soft"
            disabled={rows.length >= SUPPLEMENT_LIMITS.entries}
            onClick={() => change([...rows, withKey({ label: '', value: '' })])}
          >
            Thêm mục
          </Button>
          <Button icon="save" type="submit" variant="secondary" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu thông tin'}
          </Button>
        </FormActions>
      </form>
    </Panel>
  )
}
