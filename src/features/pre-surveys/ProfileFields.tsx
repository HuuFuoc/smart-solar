import { Field, Textarea } from '@/components/common/ui/field'
import type { FormErrors, ProfileForm } from '@/features/pre-surveys/assessmentForm'
import { PROFILE_LIMITS } from '@/features/pre-surveys/assessmentLimits'

type Props = {
  value: ProfileForm
  errors: FormErrors<ProfileForm>
  onChange: (patch: Partial<ProfileForm>) => void
}

// Ô nhập của bước "Thông tin khách hàng". State nằm ở trang cha. Smart Solar chỉ phục vụ khách hàng cá nhân (backend 9b9a1c5):
// không còn chọn cá nhân / doanh nghiệp, tên doanh nghiệp hay mã số thuế
export function ProfileFields({ value, errors, onChange }: Props) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Ghi chú" htmlFor="profileNote" optional className="sm:col-span-2" error={errors.note}>
        <Textarea
          id="profileNote"
          rows={3}
          maxLength={PROFILE_LIMITS.note}
          value={value.note}
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </Field>
    </div>
  )
}
