import { ButtonLink } from '@/components/common/ui/button'
import { Checkbox, Radio } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import {
  CHANGE_KINDS,
  NO_CHANGE_CONFIRMATION,
  type ChangeKind,
  type ChangesDraft,
  type PurchaseNext,
} from '@/features/after-sales/damagedDeviceRules'
import { amendmentFieldLabel } from '@/features/onsite-survey/onSiteSurveyDisplay'
import { ROUTES, replacementPurchasePath, withId } from '@/routes/paths'

// Phần dùng chung của hai lệnh mở mua thiết bị thay thế (tại công trình và từ buổi trả thiết bị), backend dc7dc5a: xác nhận rõ thiết bị
// thay thế có cần thay đổi không (`changesRequired`), đường sang báo giá của lần mua, và lý do phải khảo sát mới khi backend từ chối

/** Hai lựa chọn, không chọn sẵn. Có thay đổi thì chọn loại thay đổi; backend không mở lần mua và báo cần khảo sát mới */
export function ChangesField({
  name,
  value,
  disabled,
  onChange,
}: {
  name: string
  value: ChangesDraft
  disabled?: boolean
  onChange: (next: ChangesDraft) => void
}) {
  const toggle = (kind: ChangeKind) =>
    onChange({
      ...value,
      kinds: value.kinds.includes(kind) ? value.kinds.filter((k) => k !== kind) : [...value.kinds, kind],
    })
  return (
    <fieldset className="space-y-2">
      <legend className="text-body font-semibold text-fg">Thiết bị thay thế có cần thay đổi gì không?</legend>
      <Radio
        name={name}
        label={NO_CHANGE_CONFIRMATION}
        description="Cùng vị trí, cùng giá đỡ và cách đấu nối như thiết bị cũ. Báo giá dùng biên bản khảo sát gốc."
        checked={value.answer === 'none'}
        disabled={disabled}
        onChange={() => onChange({ answer: 'none', kinds: [] })}
      />
      <Radio
        name={name}
        label="Có thay đổi"
        checked={value.answer === 'some'}
        disabled={disabled}
        onChange={() => onChange({ ...value, answer: 'some' })}
      />
      {value.answer === 'some' && (
        <div className="space-y-2 pl-7">
          {CHANGE_KINDS.map((c) => (
            <Checkbox
              key={c.value}
              label={c.label}
              checked={value.kinds.includes(c.value)}
              disabled={disabled}
              onChange={() => toggle(c.value)}
            />
          ))}
          <p className="text-meta text-warn">
            Có thay đổi thì không dùng lại được biên bản khảo sát gốc: lần mua chưa mở, cần khảo sát mới.
          </p>
        </div>
      )}
    </fieldset>
  )
}

/** Việc tiếp theo của lần mua đang mở: sang báo giá, hoặc (lần mua cũ) mở lịch khảo sát cũ để dùng biên bản gốc */
export function PurchaseNextLink({ next, visitId }: { next: PurchaseNext | null; visitId?: string | null }) {
  if (!next) return null
  return next.kind === 'quotation' ? (
    <ButtonLink
      icon="request_quote"
      size="sm"
      variant="soft"
      to={replacementPurchasePath(next.surveyRequestId, visitId)}
    >
      Lập báo giá thiết bị thay thế
    </ButtonLink>
  ) : (
    <ButtonLink icon="fact_check" size="sm" variant="soft" to={withId(ROUTES.tech.job, next.appointmentId)}>
      Dùng biên bản khảo sát gốc
    </ButtonLink>
  )
}

/** 409 AFTER_SALES_REPLACEMENT_SURVEY_REQUIRED: không có gì được mở, thiết bị vẫn ghi là hư */
export function SurveyRequiredNotice({ reasons, missing }: { reasons: string[]; missing: string[] }) {
  return (
    <Notice tone="warn" title="Cần khảo sát mới, chưa mở mua">
      {reasons.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <span className="mt-2 block">Biên bản gốc còn thiếu: {missing.map(amendmentFieldLabel).join(', ')}.</span>
      )}
      <span className="mt-2 block">
        Thiết bị vẫn ghi là hư. Khách gửi yêu cầu khảo sát cho công trình như bình thường để khảo sát thiết bị thay thế.
      </span>
    </Notice>
  )
}
