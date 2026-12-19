import { useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { Checkbox, Field, Radio, Textarea } from '@/components/common/ui/field'
import { FileButton } from '@/components/common/ui/file-button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { acceptFor, fileProblem, fileTypesText, maxSizeText } from '@/features/files/fileDisplay'
import { ErrorLine } from '@/features/installation-projects/formParts'
import {
  amendmentFieldLabel,
  feasibilityLabel,
  feasibilityTone,
  obstacleKindLabel,
  roofConditionLabel,
  suitabilityLabel,
} from '@/features/onsite-survey/onSiteSurveyDisplay'
import {
  CHANGE_KINDS,
  COMPATIBILITY_NOTES_MAX,
  CRITERIA,
  FEASIBILITY_REASONS_MAX,
  compatibilityBody,
  compatibilityError,
  compatibilityFailure,
  compatibilityResult,
  emptyCompatibility,
  reassessmentReasonsText,
  replacementSurveyPath,
  type ChangeKind,
  type CompatibilityDraft,
  type Suitability,
} from '@/features/onsite-survey/replacementSurveyRules'
import { Facts } from '@/features/pre-surveys/Facts'
import { directionLabel } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import {
  useConfirmReplacementCompatibilityMutation,
  useReplacementBasisQuery,
  useUploadSurveyEvidenceMutation,
} from '@/hooks/useOnSiteSurvey'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { OnSiteSurveyView, ReplacementSurveyBasisView } from '@/types/res/technicianOnSiteSurveyRes'

// Lịch khảo sát của lần mua thiết bị thay thế (backend 75ce204). Mở lại đúng chỗ đang dừng theo cơ sở backend trả: đã xác nhận thì
// sang báo giá; biên bản của lần mua đã hoàn thành bằng khảo sát đầy đủ thì mở lại biên bản đó; biên bản gốc không dùng lại được thì
// ghi lý do và khảo sát đầy đủ trên cùng lịch; còn lại thì xác nhận tương thích. Số đo gốc chỉ để đọc; không chép bảng vật tư, giỏ hay giá

const PURPOSE = 'ONSITE_SURVEY_EVIDENCE'
const num = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const n = (value: number | null | undefined, unit: string) => (value == null ? '—' : `${num.format(value)} ${unit}`)
const t = (value: string | null | undefined) => (value?.trim() ? value : '—')

type Props = {
  appointmentId: string
  /** Biên bản riêng của lần mua (null khi chưa có) */
  survey: OnSiteSurveyView | null | undefined
  /** Khối khảo sát đầy đủ có sẵn của trang (Bắt đầu khảo sát / biên bản), dùng trên cùng lịch hẹn */
  fullSurvey: ReactNode
}

export function ReplacementSurveySection({ appointmentId, survey, fullSurvey }: Props) {
  const basis = useReplacementBasisQuery(appointmentId)
  // Kỹ thuật viên chọn khảo sát đầy đủ, hoặc backend trả 409 cần khảo sát lại (kèm lý do; không có gì được ghi)
  const [forced, setForced] = useState<{ reasons: string[]; missing: string[] } | null>(null)
  const [backToConfirm, setBackToConfirm] = useState(false)

  if (basis.isPending)
    return (
      <Panel raised id="survey-section">
        <PanelHeader title="Khảo sát mua thiết bị thay thế" />
        <PanelBody>
          <Skeleton className="h-24" />
        </PanelBody>
      </Panel>
    )
  if (basis.isError) {
    // Lịch không phải mua thiết bị thay thế: khảo sát như bình thường
    if (isApiError(basis.error) && basis.error.code === 'ONSITE_SURVEY_NOT_REPLACEMENT_PURCHASE')
      return <>{fullSurvey}</>
    return (
      <Panel raised id="survey-section">
        <PanelHeader title="Khảo sát mua thiết bị thay thế" />
        <PanelBody>
          <ErrorState
            title="Không tải được biên bản khảo sát gốc."
            message={errorMessage(basis.error)}
            onRetry={() => void basis.refetch()}
          />
        </PanelBody>
      </Panel>
    )
  }

  const b = basis.data
  const serverPath = replacementSurveyPath(b)
  const path =
    serverPath === 'confirm' && forced
      ? 'full'
      : serverPath === 'full' && backToConfirm && b.canConfirm
        ? 'confirm'
        : serverPath

  if (path === 'confirmed') return <ConfirmedNotice basis={b} survey={survey} />

  if (path === 'full-completed')
    return (
      <div className="space-y-6">
        <Notice tone="info" title="Đã khảo sát đầy đủ cho lần mua này">
          Biên bản của lần mua đã hoàn thành bằng khảo sát tại công trình, không xác nhận tương thích đè lên được. Muốn
          sửa thì gửi bổ sung biên bản.
        </Notice>
        {fullSurvey}
      </div>
    )

  if (path === 'full') {
    const reasons = forced?.reasons.length ? forced.reasons : b.reassessmentReasons
    return (
      <div className="space-y-6">
        <Notice tone="warn" title="Khảo sát đầy đủ trên lịch này">
          {reasons.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {reassessmentReasonsText(reasons).map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          ) : (
            'Đo và đánh giá lại tại công trình như một khảo sát bình thường.'
          )}
          {forced && forced.missing.length > 0 && (
            <span className="mt-2 block">
              Biên bản gốc còn thiếu: {forced.missing.map(amendmentFieldLabel).join(', ')}.
            </span>
          )}
          <span className="mt-2 block">
            Báo giá của lần mua chỉ gồm thiết bị thay thế, công lắp và chi phí liên quan; không lấy lại thiết bị của hợp
            đồng cũ.
          </span>
        </Notice>
        {b.canConfirm && serverPath === 'full' && b.purchaseSurveyStatus === 'IN_PROGRESS' && (
          <Button size="sm" variant="soft" icon="fact_check" onClick={() => setBackToConfirm(true)}>
            Xác nhận tương thích thay vì đo lại
          </Button>
        )}
        {fullSurvey}
      </div>
    )
  }

  return (
    <div className="space-y-6" id="survey-section">
      <OriginalSurvey basis={b} />
      <CompatibilityForm
        appointmentId={appointmentId}
        basis={b}
        survey={survey}
        onFullSurvey={(reasons, missing) => {
          setBackToConfirm(false)
          setForced({ reasons, missing })
        }}
      />
    </div>
  )
}

function ConfirmedNotice({
  basis: b,
  survey,
}: {
  basis: ReplacementSurveyBasisView
  survey: OnSiteSurveyView | null | undefined
}) {
  const feasibility = survey?.data.installationFeasibility ?? null
  return (
    <Panel raised id="survey-section">
      <PanelHeader
        title="Đã xác nhận thiết bị thay thế lắp được"
        action={feasibility && <Badge tone={feasibilityTone(feasibility)}>{feasibilityLabel(feasibility)}</Badge>}
      />
      <PanelBody className="space-y-3">
        <p className="text-body text-fg-2">
          Số đo kế thừa biên bản khảo sát lần {b.originalVersion ?? '—'} của công trình hiện hữu
          {b.originalCompletedAt ? ` (hoàn tất ${formatMoment(b.originalCompletedAt)})` : ''}, không đo lại. Thiết bị cũ
          serial {b.originalSerialNumber ?? '—'}.
          {survey?.completedAt ? ` Xác nhận lúc ${formatMoment(survey.completedAt)}.` : ''}
        </p>
        {feasibility === 'NOT_FEASIBLE' && (
          <Notice tone="warn" title="Kết luận không lắp được">
            {survey?.data.feasibilityReasons ?? 'Có tiêu chí không phù hợp.'} Không lập báo giá cho lần mua này.
          </Notice>
        )}
      </PanelBody>
    </Panel>
  )
}

function OriginalSurvey({ basis: b }: { basis: ReplacementSurveyBasisView }) {
  const d = b.originalData
  return (
    <Panel raised>
      <PanelHeader
        title="Biên bản khảo sát của công trình hiện hữu"
        description={`Lần ${b.originalVersion ?? '—'}${b.originalCompletedAt ? `, hoàn tất ${formatMoment(b.originalCompletedAt)}` : ''}. Chỉ để đọc, không sửa ở đây.`}
      />
      <PanelBody className="space-y-4">
        <p className="tnum text-meta text-fg-2">Thiết bị cần thay: serial {b.originalSerialNumber ?? '—'}</p>
        {d ? (
          <>
            <Facts
              items={[
                { k: 'Loại mái', v: t(d.roofType) },
                { k: 'Vật liệu', v: t(d.roofMaterial) },
                {
                  k: 'Dài × rộng',
                  v: d.roofLengthM == null ? '—' : `${num.format(d.roofLengthM)} × ${n(d.roofWidthM, 'm')}`,
                },
                { k: 'Diện tích lắp được', v: n(d.usableAreaM2, 'm²') },
                { k: 'Độ dốc', v: n(d.tiltDegree, 'độ') },
                {
                  k: 'Hướng mái',
                  v:
                    d.azimuthDegree == null
                      ? '—'
                      : `${num.format(d.azimuthDegree)} độ (${directionLabel(d.azimuthDegree)})`,
                },
                { k: 'Tình trạng mái', v: roofConditionLabel(d.roofCondition) },
                { k: 'Kết cấu mái', v: d.structuralSuitability ? suitabilityLabel(d.structuralSuitability) : '—' },
                { k: 'An toàn PCCC', v: d.fireSafetySuitability ? suitabilityLabel(d.fireSafetySuitability) : '—' },
                { k: 'Hệ thống điện', v: d.electricalSuitability ? suitabilityLabel(d.electricalSuitability) : '—' },
              ]}
            />
            <Facts
              column
              className="[&_dd]:whitespace-pre-line"
              items={[
                { k: 'Tủ điện', v: d.electricalCabinetNotes },
                { k: 'Đấu nối điện', v: d.electricalConnectionNotes },
                { k: 'Vị trí đặt inverter', v: d.proposedInverterLocation },
                { k: 'Bố trí tấm pin', v: d.proposedPanelLayoutNotes },
                { k: 'Yêu cầu an toàn', v: d.safetyRequirements },
              ].flatMap((x) => (x.v?.trim() ? [{ k: x.k, v: x.v }] : []))}
            />
            {b.originalObstacles.length > 0 && (
              <p className="text-body text-fg-2">
                Vật cản:{' '}
                {b.originalObstacles
                  .map((o) => `${obstacleKindLabel(o.kind)}${o.description ? ` (${o.description})` : ''}`)
                  .join(', ')}
              </p>
            )}
          </>
        ) : (
          <p className="text-body text-fg-2">Không có số đo của biên bản gốc.</p>
        )}
      </PanelBody>
    </Panel>
  )
}

function CompatibilityForm({
  appointmentId,
  basis: b,
  survey,
  onFullSurvey,
}: {
  appointmentId: string
  basis: ReplacementSurveyBasisView
  survey: OnSiteSurveyView | null | undefined
  onFullSurvey: (reasons: string[], missing: string[]) => void
}) {
  const confirm = useConfirmReplacementCompatibilityMutation(appointmentId)
  const upload = useUploadSurveyEvidenceMutation()
  const [draft, setDraft] = useState<CompatibilityDraft>(emptyCompatibility)
  const [photo, setPhoto] = useState<{ fileId: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const sending = useRef(false)
  const busy = confirm.isPending || upload.isPending
  // Bản nháp của lần mua đã có ảnh thì không bắt chụp thêm; có bản nháp thì gửi kèm revision
  const draftSurvey = survey && survey.status !== 'COMPLETED' ? survey : null
  const hasPhoto = Boolean(photo) || (draftSurvey?.attachments.length ?? 0) > 0
  const result = compatibilityResult(draft)
  const update = (patch: Partial<CompatibilityDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError(null)
  }

  async function pickPhoto(files: File[]) {
    const file = files[0]
    if (!file) return
    const problem = fileProblem(file, PURPOSE)
    if (problem) return setError(`${file.name}: ${problem}`)
    setError(null)
    try {
      setPhoto(await upload.mutateAsync(file))
    } catch (e) {
      setError(`${file.name}: ${errorMessage(e)}`)
    }
  }

  async function submit() {
    const problem = compatibilityError(draft, hasPhoto)
    if (problem) return setError(problem)
    if (sending.current) return
    sending.current = true
    try {
      const view = await confirm.mutateAsync(
        compatibilityBody(draft, photo?.fileId ?? null, draftSurvey ? draftSurvey.revision : null),
      )
      toast.success(
        view.data.installationFeasibility === 'NOT_FEASIBLE'
          ? 'Đã ghi kết luận không lắp được. Không lập báo giá cho lần mua này.'
          : 'Đã xác nhận thiết bị thay thế lắp được. Lập báo giá ở khối Báo giá.',
      )
    } catch (e) {
      const failure = isApiError(e) ? compatibilityFailure(e.code, e.details) : compatibilityFailure(null, null)
      if (failure.kind === 'reassess') {
        toast.warning('Cần khảo sát đầy đủ. Không có gì được ghi.')
        onFullSurvey(failure.reasons, failure.missing)
      } else if (failure.kind === 'not-purchase') {
        onFullSurvey([], [])
        toast.warning(failure.message)
      } else {
        // Ảnh đã gắn vào biên bản không dùng lại được nữa: chụp lại nếu backend báo lỗi tệp
        if (isApiError(e) && e.code?.startsWith('FILE_')) setPhoto(null)
        setError(failure.message ?? errorMessage(e))
      }
    } finally {
      sending.current = false
    }
  }

  return (
    <Panel raised>
      <PanelHeader title="Xác nhận thiết bị thay thế lắp được" />
      <PanelBody className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-body font-semibold text-fg">
            Thiết bị thay thế có cần thay đổi kết cấu, đấu nối điện hay cấu hình hệ thống không?
          </legend>
          <Radio
            name="replacement-changes"
            label="Không cần thay đổi gì"
            description="Cùng vị trí, cùng giá đỡ và cách đấu nối như thiết bị cũ."
            checked={draft.changes === 'none'}
            disabled={busy}
            onChange={() => update({ changes: 'none', changeKinds: [] })}
          />
          <Radio
            name="replacement-changes"
            label="Có thay đổi"
            checked={draft.changes === 'some'}
            disabled={busy}
            onChange={() => update({ changes: 'some' })}
          />
          {draft.changes === 'some' && (
            <div className="space-y-2 pl-7">
              {CHANGE_KINDS.map((c) => (
                <Checkbox
                  key={c.value}
                  label={c.label}
                  checked={draft.changeKinds.includes(c.value)}
                  disabled={busy}
                  onChange={() =>
                    update({
                      changeKinds: draft.changeKinds.includes(c.value)
                        ? draft.changeKinds.filter((k) => k !== c.value)
                        : [...draft.changeKinds, c.value as ChangeKind],
                    })
                  }
                />
              ))}
              <Notice tone="warn">
                Có thay đổi thì không dùng lại biên bản gốc được: khảo sát đầy đủ trên lịch này.
              </Notice>
            </div>
          )}
        </fieldset>

        {draft.changes === 'none' && (
          <>
            <div className="space-y-4">
              <p className="text-body font-semibold text-fg">Đánh giá lại tại chỗ</p>
              {CRITERIA.map(([key, label]) => (
                <fieldset key={key} className="space-y-1">
                  <legend className="text-body text-fg">{label}</legend>
                  <div className="flex flex-wrap gap-x-6 gap-y-1">
                    {(['SUITABLE', 'NOT_SUITABLE'] as Suitability[]).map((value) => (
                      <Radio
                        key={value}
                        name={`replacement-${key}`}
                        label={suitabilityLabel(value)}
                        checked={draft[key] === value}
                        disabled={busy}
                        onChange={() => update({ [key]: value })}
                      />
                    ))}
                  </div>
                </fieldset>
              ))}
              {result === 'NOT_FEASIBLE' && (
                <Field
                  label="Lý do không lắp được"
                  htmlFor="replacement-feasibility-reasons"
                  hint="Bắt buộc khi có tiêu chí không phù hợp. Kết luận không lắp được thì không lập báo giá."
                >
                  <Textarea
                    id="replacement-feasibility-reasons"
                    rows={3}
                    maxLength={FEASIBILITY_REASONS_MAX}
                    value={draft.feasibilityReasons}
                    disabled={busy}
                    onChange={(e) => update({ feasibilityReasons: e.target.value })}
                  />
                </Field>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-body font-semibold text-fg">Ảnh vị trí lắp thiết bị thay thế</p>
              <div className="flex flex-wrap items-center gap-3">
                <FileButton
                  variant="soft"
                  icon="add_a_photo"
                  accept={acceptFor(PURPOSE)}
                  disabled={busy}
                  onFiles={(files) => void pickPhoto(files)}
                >
                  {photo ? 'Chụp lại' : 'Chụp ảnh'}
                </FileButton>
                <span className="text-meta text-fg-2">
                  {upload.isPending
                    ? 'Đang tải ảnh…'
                    : photo
                      ? `Đã tải ${photo.name}`
                      : draftSurvey && draftSurvey.attachments.length > 0
                        ? `Biên bản đã có ${draftSurvey.attachments.length} ảnh; chụp thêm nếu cần.`
                        : `Một ảnh, ${fileTypesText(PURPOSE)}, tối đa ${maxSizeText(PURPOSE)}.`}
                </span>
              </div>
            </div>

            <Field label="Ghi chú" htmlFor="replacement-notes" optional>
              <Textarea
                id="replacement-notes"
                rows={2}
                maxLength={COMPATIBILITY_NOTES_MAX}
                placeholder="Ví dụ: cùng thanh ray và cách đấu chuỗi"
                value={draft.notes}
                disabled={busy}
                onChange={(e) => update({ notes: e.target.value })}
              />
            </Field>
          </>
        )}

        <ErrorLine message={error} />
        <div className="flex flex-wrap gap-3">
          {draft.changes === 'some' ? (
            <Button
              variant="primary"
              icon="straighten"
              disabled={busy}
              onClick={() =>
                onFullSurvey(
                  draft.changeKinds.map((k) => `${k}_CHANGE_REQUIRED`),
                  [],
                )
              }
            >
              Khảo sát đầy đủ
            </Button>
          ) : (
            <>
              <Button
                variant="primary"
                icon="fact_check"
                disabled={busy || draft.changes === null}
                onClick={() => void submit()}
              >
                {confirm.isPending ? 'Đang gửi…' : 'Xác nhận tương thích'}
              </Button>
              <Button variant="secondary" icon="straighten" disabled={busy} onClick={() => onFullSurvey([], [])}>
                Khảo sát đầy đủ
              </Button>
            </>
          )}
        </div>
        {b.purchaseSurveyStatus === 'IN_PROGRESS' && (
          <p className="text-meta text-fg-2">
            Đã có bản nháp khảo sát đầy đủ; xác nhận thì bản nháp được hoàn thành theo biên bản gốc.
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}
