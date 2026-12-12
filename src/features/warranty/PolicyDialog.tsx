import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { normalizeSearch } from '@/components/common/ui/combobox'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, Field, Input, SearchInput, Select, Textarea, WithUnit } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Skeleton } from '@/components/common/ui/states'
import { FormError } from '@/features/warranty/FormError'
import {
  POLICY_LIMITS,
  emptyPolicyDraft,
  faultApplies,
  offersReplacement,
  policyBody,
  policyDraftFrom,
  policyErrors,
  serverFormErrors,
  startRulesOf,
  type PolicyDraft,
  type PolicyFaultDraft,
} from '@/features/warranty/policyForm'
import { REMEDIES, START_RULES, categoryLabel, productScope } from '@/features/warranty/warrantyDisplay'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import { useAllActiveFaultsQuery, useSavePolicyMutation } from '@/hooks/useWarrantyConfig'
import { errorMessage } from '@/services/api/errors'
import type { WarrantyPolicyView } from '@/types/res/warrantyRes'

type Treatment = PolicyFaultDraft['treatment'] | ''
type TextKey =
  | 'providerName'
  | 'conditions'
  | 'exclusions'
  | 'requiredEvidence'
  | 'sourceReference'
  | 'replacementConditions'
  | 'replacementExclusions'

/**
 * Soạn bản nháp chính sách: tạo mới, sửa bản nháp (`editing`), hoặc tạo bản tiếp theo từ một bản có sẵn (`copyFrom`). Không điền sẵn
 * thời hạn hay danh sách lỗi; không lấy số tháng bảo hành trong danh mục sản phẩm làm điều khoản
 */
export function PolicyDialog({
  category,
  productId,
  editing,
  copyFrom,
  onClose,
}: {
  category: string
  productId: string
  editing: WarrantyPolicyView | null
  copyFrom: WarrantyPolicyView | null
  onClose: () => void
}) {
  const save = useSavePolicyMutation()
  const catalog = useCatalogPickerQuery()
  const faults = useAllActiveFaultsQuery(true)
  const source = editing ?? copyFrom
  const [form, setForm] = useState<PolicyDraft>(() =>
    source ? policyDraftFrom(source) : { ...emptyPolicyDraft(category), productId },
  )
  const [checked, setChecked] = useState(false)
  const [search, setSearch] = useState('')

  const products = (catalog.data?.items ?? []).filter((p) => productScope(p.productType) !== null)
  const productType = products.find((p) => p.id === form.productId)?.productType ?? null
  const manufacturer = form.category === 'MANUFACTURER'
  const loaded = Boolean(faults.data && (!manufacturer || catalog.data))
  const applicable = (faults.data ?? [])
    .filter((f) => faultApplies(f, form.category, productType))
    .map((f) => ({ code: f.code, name: f.name, active: true }))
  // Mã đã chọn mà nay không áp dụng được (ngừng dùng, khác loại sản phẩm) vẫn hiện để quản trị bỏ ra
  const draft = {
    ...form,
    faults: form.faults.map((f) => ({ ...f, active: !loaded || applicable.some((a) => a.code === f.code) })),
  }
  const local = policyErrors(draft)
  const errors = { ...serverFormErrors(save.error?.fieldErrors ?? {}, local), ...(checked ? local : {}) }
  const set = (patch: Partial<PolicyDraft>) => {
    setForm((d) => ({ ...d, ...patch }))
    if (save.isError) save.reset()
  }

  const key = normalizeSearch(search)
  const rows = [...draft.faults.filter((f) => !f.active), ...applicable].filter(
    (f) => !key || normalizeSearch(`${f.name} ${f.code}`).includes(key),
  )
  const countOf = (treatment: Treatment) => draft.faults.filter((f) => f.treatment === treatment).length
  const replace = offersReplacement(draft)

  function setTreatment(row: { code: string; name: string; active: boolean }, treatment: Treatment) {
    const rest = form.faults.filter((f) => f.code !== row.code)
    const old = form.faults.find((f) => f.code === row.code)
    // Lỗi loại trừ không được đổi mới: bỏ đánh dấu khi chuyển sang loại trừ
    const replacementEligible = treatment === 'COVERED' && Boolean(old?.replacementEligible)
    set({
      faults: treatment
        ? [...rest, { code: row.code, name: row.name, active: row.active, treatment, replacementEligible }]
        : rest,
    })
  }

  function setReplaceable(code: string, replacementEligible: boolean) {
    set({ faults: form.faults.map((f) => (f.code === code ? { ...f, replacementEligible } : f)) })
  }

  async function submit() {
    setChecked(true)
    if (save.isPending || Object.keys(local).length > 0) return
    try {
      await save.mutateAsync({
        policyId: editing?.policyId ?? null,
        body: policyBody(draft, editing ? editing.revision : null),
      })
      toast.success('Đã lưu bản nháp. Quản lý kích hoạt thì mới áp dụng')
      onClose()
    } catch {
      // Lỗi hiện trong hộp thoại, giữ nội dung đã nhập
    }
  }

  const text = (name: TextKey, label: string, hint?: string, kind: 'line' | 'area' | 'required' = 'area') => {
    const props = {
      id: `policy-${name}`,
      maxLength: POLICY_LIMITS[name],
      value: draft[name],
      'aria-required': kind === 'required',
      'aria-invalid': errors[name] ? true : undefined,
    }
    return (
      <Field
        label={label}
        required={kind === 'required'}
        optional={kind !== 'required'}
        htmlFor={props.id}
        hint={hint}
        error={errors[name]}
      >
        {kind === 'line' ? (
          <Input {...props} onChange={(e) => set({ [name]: e.target.value })} />
        ) : (
          <Textarea {...props} rows={2} onChange={(e) => set({ [name]: e.target.value })} />
        )}
      </Field>
    )
  }

  const title = editing
    ? `Sửa bản nháp ${editing.version}`
    : copyFrom
      ? `Soạn bản tiếp theo từ bản ${copyFrom.version}`
      : 'Soạn chính sách bảo hành'

  return (
    <ModalDialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      dismissible={!save.isPending}
      className="max-w-3xl"
      aria-label={title}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <DialogTitle>{title}</DialogTitle>
        <p className="mt-1 text-body text-fg-2">{categoryLabel(draft.category)}</p>
        <div className="mt-4 space-y-4">
          {manufacturer && (
            <Field
              label="Sản phẩm"
              required
              htmlFor="policy-product"
              error={errors.productId}
              hint={source ? 'Không đổi được ở các bản sau.' : undefined}
            >
              <Select
                id="policy-product"
                value={draft.productId}
                disabled={source !== null}
                aria-required
                aria-invalid={errors.productId ? true : undefined}
                onChange={(e) => set({ productId: e.target.value, faults: [] })}
              >
                <option value="">{catalog.isPending ? 'Đang tải…' : 'Chọn sản phẩm'}</option>
                {draft.productId && !products.some((p) => p.id === draft.productId) && (
                  <option value={draft.productId}>Sản phẩm không có trong danh mục</option>
                )}
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Thời hạn"
              required
              htmlFor="policy-months"
              error={errors.durationMonths}
              hint="Theo điều khoản thật."
            >
              <WithUnit unit="tháng">
                <Input
                  id="policy-months"
                  inputMode="numeric"
                  className="tnum w-32"
                  value={draft.durationMonths}
                  aria-required
                  aria-invalid={errors.durationMonths ? true : undefined}
                  onChange={(e) => set({ durationMonths: e.target.value })}
                />
              </WithUnit>
            </Field>
            <Field label="Bắt đầu tính" required htmlFor="policy-start" error={errors.startRule}>
              <Select
                id="policy-start"
                value={draft.startRule}
                aria-required
                onChange={(e) => set({ startRule: e.target.value })}
              >
                {startRulesOf(draft.category).map((rule) => (
                  <option key={rule} value={rule}>
                    {START_RULES[rule]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {text('providerName', manufacturer ? 'Tên hãng bảo hành' : 'Tên đơn vị bảo hành', undefined, 'line')}
          <fieldset>
            <legend className="text-body font-medium text-fg">
              Được làm miễn phí<span className="text-fg-2"> *</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
              {REMEDIES.map((r) => (
                <Checkbox
                  key={r.value}
                  label={r.label}
                  checked={draft.remedyScope.includes(r.value)}
                  onChange={(e) =>
                    set({
                      remedyScope: e.target.checked
                        ? [...draft.remedyScope, r.value]
                        : draft.remedyScope.filter((v) => v !== r.value),
                    })
                  }
                />
              ))}
            </div>
            <p className={errors.remedyScope ? 'mt-2 text-meta text-danger' : 'mt-2 text-meta text-fg-3'}>
              {errors.remedyScope ??
                (manufacturer
                  ? 'Phần không chọn thì khách trả tiền khi sửa. Chọn "Thay thiết bị" là hãng đổi mới miễn phí trong một thời hạn riêng.'
                  : 'Phần không chọn thì khách trả tiền khi sửa.')}
            </p>
          </fieldset>
          {replace && (
            <section aria-label="Đổi mới miễn phí" className="space-y-4 rounded-container border border-line p-3">
              <h3 className="text-body font-medium text-fg">Đổi mới miễn phí</h3>
              <Field
                label="Thời hạn đổi mới"
                required
                htmlFor="policy-replacement-months"
                error={errors.replacementDurationMonths}
                hint="Tính từ ngày bắt đầu bảo hành của thiết bị gốc. Đánh dấu lỗi được đổi mới ở danh sách mã lỗi."
              >
                <WithUnit unit="tháng">
                  <Input
                    id="policy-replacement-months"
                    inputMode="numeric"
                    className="tnum w-32"
                    value={draft.replacementDurationMonths}
                    aria-required
                    aria-invalid={errors.replacementDurationMonths ? true : undefined}
                    onChange={(e) => set({ replacementDurationMonths: e.target.value })}
                  />
                </WithUnit>
              </Field>
              {text('replacementConditions', 'Điều kiện đổi mới')}
              {text('replacementExclusions', 'Trường hợp không đổi mới')}
            </section>
          )}
          {text('conditions', 'Điều kiện áp dụng', 'Có ghi thì quản lý phải xác nhận cho từng lần sửa.')}
          {text('exclusions', 'Trường hợp loại trừ')}
          {text('requiredEvidence', 'Bằng chứng cần có')}
          {text(
            'sourceReference',
            'Nguồn điều khoản',
            'Phiếu bảo hành, hợp đồng với hãng hoặc trang của hãng.',
            'required',
          )}

          <section aria-label="Mã lỗi">
            <h3 className="text-body font-medium text-fg">
              Mã lỗi<span className="text-fg-2"> *</span>
            </h3>
            <p className="mt-1 text-meta text-fg-2">
              Đã chọn {countOf('COVERED')} lỗi được bảo hành, {countOf('EXCLUDED')} lỗi loại trừ. Lỗi không ghi thì
              không được bảo hành.
            </p>
            {errors.faults && (
              <p role="alert" className="mt-1 text-meta text-danger">
                {errors.faults}
              </p>
            )}
            {manufacturer && !draft.productId ? (
              <p className="mt-2 text-body text-fg-2">Chọn sản phẩm để thấy các mã lỗi áp dụng được.</p>
            ) : faults.isError ? (
              <Notice tone="danger" className="mt-2">
                {errorMessage(faults.error)}{' '}
                <button type="button" className="tap ui-link font-medium" onClick={() => void faults.refetch()}>
                  Thử lại
                </button>
              </Notice>
            ) : !loaded ? (
              <Skeleton className="mt-2 h-32" />
            ) : applicable.length === 0 && rows.length === 0 ? (
              <Notice tone="warn" className="mt-2">
                Chưa có mã lỗi nào đang dùng cho phạm vi này. Thêm ở màn Mã lỗi chẩn đoán trước.
              </Notice>
            ) : (
              <>
                <div className="mt-2 max-w-xs">
                  <SearchInput
                    aria-label="Tìm mã lỗi"
                    placeholder="Tìm mã lỗi"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onClear={() => setSearch('')}
                  />
                </div>
                <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-container border border-line">
                  {rows.map((f) => (
                    <li key={f.code} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="min-w-0 text-body text-fg">
                        {f.name} <span className="text-meta break-all text-fg-3">{f.code}</span>
                        {!f.active && <span className="block text-meta text-danger">Không còn áp dụng được</span>}
                      </span>
                      <span className="flex flex-wrap items-center gap-3">
                        {replace && draft.faults.find((x) => x.code === f.code)?.treatment === 'COVERED' && (
                          <Checkbox
                            label="Được đổi mới"
                            checked={Boolean(draft.faults.find((x) => x.code === f.code)?.replacementEligible)}
                            onChange={(e) => setReplaceable(f.code, e.target.checked)}
                          />
                        )}
                        <Select
                          size="sm"
                          className="w-40"
                          aria-label={`Xử lý ${f.name}`}
                          value={draft.faults.find((x) => x.code === f.code)?.treatment ?? ''}
                          onChange={(e) => setTreatment(f, e.target.value as Treatment)}
                        >
                          <option value="">Không ghi</option>
                          <option value="COVERED">Được bảo hành</option>
                          <option value="EXCLUDED">Loại trừ</option>
                        </Select>
                      </span>
                    </li>
                  ))}
                  {rows.length === 0 && <li className="px-3 py-2 text-body text-fg-2">Không có mã nào khớp.</li>}
                </ul>
              </>
            )}
          </section>
          <FormError error={save.error} />
        </div>
        <DialogFooter>
          <Button icon="close" variant="secondary" disabled={save.isPending} onClick={onClose}>
            Đóng
          </Button>
          <Button icon="save" type="submit" variant="primary" disabled={save.isPending || !loaded}>
            {save.isPending ? 'Đang lưu…' : 'Lưu bản nháp'}
          </Button>
        </DialogFooter>
      </form>
    </ModalDialog>
  )
}
