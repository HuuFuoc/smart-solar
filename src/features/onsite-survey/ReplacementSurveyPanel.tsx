import { useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import { ChangesField } from '@/features/after-sales/ReplacementPurchaseParts'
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
  changeReasons,
  compatibilityBody,
  compatibilityError,
  compatibilityFailure,
  emptyCompatibility,
  reassessmentReasonsText,
  replacementSurveyPath,
  type CompatibilityDraft,
} from '@/features/onsite-survey/replacementSurveyRules'
import { Facts } from '@/features/pre-surveys/Facts'
import { directionLabel } from '@/features/pre-surveys/preSurveyDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { useConfirmReplacementCompatibilityMutation, useReplacementBasisQuery } from '@/hooks/useOnSiteSurvey'
import { replacementPurchasePath } from '@/routes/paths'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { OnSiteSurveyView, ReplacementSurveyBasisView } from '@/types/res/technicianOnSiteSurveyRes'

// Lịch khảo sát của lần mua thiết bị thay thế mở trước backend dc7dc5a (lần mua mới không có lịch này). Mở lại đúng chỗ đang dừng theo
// cơ sở backend trả: đã dùng biên bản gốc thì sang báo giá; biên bản của lần mua đã hoàn thành bằng khảo sát đầy đủ thì mở lại biên bản
// đó; biên bản gốc không dùng lại được thì ghi lý do và khảo sát đầy đủ trên cùng lịch; còn lại thì một nút dùng biên bản gốc. Số đo gốc
// chỉ để đọc; không chép bảng vật tư, giỏ hay giá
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
          Biên bản của lần mua đã hoàn thành bằng khảo sát tại công trình, không dùng biên bản gốc đè lên được. Muốn sửa
          thì gửi bổ sung biên bản.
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
            Dùng biên bản khảo sát gốc thay vì đo lại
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
        title="Dùng biên bản khảo sát gốc"
        action={feasibility && <Badge tone={feasibilityTone(feasibility)}>{feasibilityLabel(feasibility)}</Badge>}
      />
      <PanelBody className="space-y-3">
        <p className="text-body text-fg-2">
          Kế thừa biên bản khảo sát lần {survey?.reusedFromVersion ?? b.originalVersion ?? '—'} của công trình hiện hữu
          {b.originalCompletedAt ? ` (hoàn tất ${formatMoment(b.originalCompletedAt)})` : ''}, không khảo sát lại. Thiết
          bị cũ serial {b.originalSerialNumber ?? '—'}.
          {survey?.completedAt ? ` Hoàn thành lúc ${formatMoment(survey.completedAt)}.` : ''}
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

/**
 * Lần mua mở trước backend dc7dc5a, còn chờ lịch này: bấm một lần để dùng biên bản khảo sát gốc (`changesRequired: []`). Không còn ba
 * tiêu chí, ảnh mới hay ghi chú. Thành công thì lịch này đóng (lý do SURVEY_REUSED, không phải huỷ lần mua) và lần mua sang báo giá.
 * Bấm lại sau khi thành công backend trả lại đúng biên bản đã hoàn thành
 */
function CompatibilityForm({
  appointmentId,
  basis: b,
  onFullSurvey,
}: {
  appointmentId: string
  basis: ReplacementSurveyBasisView
  onFullSurvey: (reasons: string[], missing: string[]) => void
}) {
  const confirm = useConfirmReplacementCompatibilityMutation(appointmentId)
  const navigate = useNavigate()
  const [draft, setDraft] = useState<CompatibilityDraft>(emptyCompatibility)
  const [error, setError] = useState<string | null>(null)
  const sending = useRef(false)
  const busy = confirm.isPending

  async function submit() {
    const problem = compatibilityError(draft)
    if (problem) return setError(problem)
    if (sending.current) return
    sending.current = true
    try {
      await confirm.mutateAsync(compatibilityBody())
      toast.success('Đã dùng biên bản khảo sát gốc, không khảo sát lại. Lập báo giá thiết bị thay thế.')
      navigate(replacementPurchasePath(b.surveyRequestId))
    } catch (e) {
      const failure = isApiError(e) ? compatibilityFailure(e.code, e.details) : compatibilityFailure(null, null)
      if (failure.kind === 'reassess') {
        toast.warning('Cần khảo sát đầy đủ. Không có gì được ghi.')
        onFullSurvey(failure.reasons, failure.missing)
      } else if (failure.kind === 'not-purchase') {
        onFullSurvey([], [])
        toast.warning(failure.message)
      } else {
        setError(failure.message ?? errorMessage(e))
      }
    } finally {
      sending.current = false
    }
  }

  return (
    <Panel raised>
      <PanelHeader title="Dùng biên bản khảo sát gốc" />
      <PanelBody className="space-y-5">
        <ChangesField
          name="replacement-changes"
          value={draft}
          disabled={busy}
          onChange={(next) => {
            setDraft(next)
            setError(null)
          }}
        />
        <ErrorLine message={error} />
        <div className="flex flex-wrap gap-3">
          {draft.answer === 'some' ? (
            <Button
              variant="primary"
              icon="straighten"
              disabled={busy || draft.kinds.length === 0}
              onClick={() => onFullSurvey(changeReasons(draft.kinds), [])}
            >
              Khảo sát đầy đủ
            </Button>
          ) : (
            <>
              <Button
                variant="primary"
                icon="fact_check"
                disabled={busy || draft.answer === null}
                onClick={() => void submit()}
              >
                {confirm.isPending ? 'Đang gửi…' : 'Dùng biên bản khảo sát gốc'}
              </Button>
              <Button variant="secondary" icon="straighten" disabled={busy} onClick={() => onFullSurvey([], [])}>
                Khảo sát đầy đủ
              </Button>
            </>
          )}
        </div>
        {b.purchaseSurveyStatus === 'IN_PROGRESS' && (
          <p className="text-meta text-fg-2">
            Đã có bản nháp khảo sát đầy đủ; dùng biên bản gốc thì bản nháp được hoàn thành theo biên bản gốc.
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}
