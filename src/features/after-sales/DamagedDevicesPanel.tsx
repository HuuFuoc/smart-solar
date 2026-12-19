import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/common/ui/badge'
import { Button, ButtonLink } from '@/components/common/ui/button'
import { Checkbox, Field, Input, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { ErrorState, Skeleton } from '@/components/common/ui/states'
import {
  CAUSE_MAX,
  CONDITION_MAX,
  DECLINE_REASON_MAX,
  EVIDENCE_MAX,
  PURCHASE_NOTE_MAX,
  SERIAL_MAX,
  blockerText,
  byUrgency,
  splitDamagedDevices,
  canRecordDamage,
  canWorkOnDamage,
  isOwnVisit,
  damageBody,
  damageError,
  damageWriteErrorText,
  declineBody,
  declineError,
  diagnosedForDamage,
  emptyDamage,
  faultLabel,
  hasAppointment,
  isDamaged,
  deviceConditionMeta,
  nextActionInfo,
  nonOperationalReasonText,
  purchaseBody,
  visitEvidence,
  type DamageDraft,
} from '@/features/after-sales/damagedDeviceRules'
import { ReplacementPurchaseFacts } from '@/features/after-sales/ReplacementPurchaseFacts'
import { coverageLabel, itemStatusMeta } from '@/features/after-sales/serviceDisplay'
import { ErrorLine } from '@/features/installation-projects/formParts'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { repairMethodLabel } from '@/features/warranty/warrantyDisplay'
import { useActiveFaultsQuery } from '@/hooks/useStructuredAfterSales'
import {
  useDamagedDevicesQuery,
  useDeclineDevicePurchaseMutation,
  useRecordDamageMutation,
  useStartDevicePurchaseMutation,
} from '@/hooks/useTechnicianAfterSales'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { DamagedDeviceView, TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Thiết bị hư của công trình trong buổi hẹn (backend 9bff5a9, khảo sát rút gọn 75ce204), bản Web của khối "Thiết bị hư hỏng" trên app di động: ghi hư hỏng theo
// serial đọc trên thiết bị, rồi theo việc tiếp theo backend tính. Thiết bị phải thay mà không có bảo hành chịu thiết bị thì mời khách mua
// thiết bị mới theo hợp đồng mới (Flow 2), hoặc ghi khách không mua. Không có phiếu nhận, không tạo yêu cầu báo lỗi mới; lịch khảo sát
// do backend xếp cho chính kỹ thuật viên. Web không tự xét bảo hành hay quyền lợi

const writeError = (e: unknown) => (isApiError(e) ? damageWriteErrorText(e.code) : null) ?? errorMessage(e)

/** Một lệnh ghi một lần: bấm lại khi đang gửi không gửi thêm */
function useOnce() {
  const busy = useRef(false)
  return async (work: () => Promise<void>) => {
    if (busy.current) return
    busy.current = true
    try {
      await work()
    } finally {
      busy.current = false
    }
  }
}

export function DamagedDevicesPanel({
  visit,
  wrapperClassName,
}: {
  visit: TechnicianVisitView
  /** Lớp của khung bọc theo bố cục trang (vd. thẻ của trang buổi hẹn); khối ẩn thì không vẽ khung */
  wrapperClassName?: string
}) {
  // Buổi của mình: đang nhận (ACCEPTED) hoặc đã báo cáo xong (COMPLETED). Sau báo cáo vẫn phải thấy lần mua để mở khảo sát mua thiết bị
  const accepted = isOwnVisit(visit)
  const query = useDamagedDevicesQuery(visit.visitId, accepted)
  const open = canWorkOnDamage(visit)
  const devices = [...(query.data ?? [])].sort(byUrgency)
  const { current, elsewhere } = splitDamagedDevices(devices)
  if (!accepted || (devices.length === 0 && !open && !query.isError)) return null
  return (
    <div className={wrapperClassName}>
      <Panel id="visit-damaged-devices" className="scroll-mt-6">
        <PanelHeader
          title="Thiết bị hư hỏng"
          description={current.length > 0 ? `${current.length} thiết bị của yêu cầu này` : undefined}
        />
        <PanelBody className="space-y-4">
          {query.isPending ? (
            <Skeleton className="h-16" />
          ) : query.isError ? (
            <ErrorState
              title="Không tải được thiết bị hư hỏng."
              message={errorMessage(query.error)}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <>
              {current.length === 0 ? (
                <p className="text-body text-fg-2">
                  Chưa có thiết bị nào được chẩn đoán trong yêu cầu này. Thiết bị hư cần một hạng mục có mã lỗi trước:
                  ghi trong kết quả kiểm tra, hoặc thêm hạng mục phát hiện thêm.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {current.map((d) => (
                    <DeviceRow key={d.assetId} visit={visit} device={d} open={open} />
                  ))}
                </ul>
              )}
              {elsewhere.length > 0 && (
                <details className="rounded-control border border-line px-3 py-2">
                  <summary className="cursor-pointer text-body font-medium text-fg">
                    Thiết bị hư từ yêu cầu khác ({elsewhere.length})
                  </summary>
                  <p className="mt-2 text-meta text-fg-2">
                    Đã ghi hư ở yêu cầu trước và chưa được thay, nên vẫn hiện ở công trình này. Không có việc trong buổi
                    này. Khách báo lại thiết bị nào thì thêm hạng mục phát hiện thêm cho thiết bị đó.
                  </p>
                  <ul className="mt-2 divide-y divide-line">
                    {elsewhere.map((d) => (
                      <DeviceRow key={d.assetId} visit={visit} device={d} open={false} elsewhere />
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </PanelBody>
      </Panel>
    </div>
  )
}

function DeviceRow({
  visit,
  device: d,
  open,
  elsewhere = false,
}: {
  visit: TechnicianVisitView
  device: DamagedDeviceView
  open: boolean
  /** Thiết bị hư từ yêu cầu khác: chỉ xem, không nhắc việc của buổi này */
  elsewhere?: boolean
}) {
  const [recording, setRecording] = useState(false)
  // Tên lỗi tiếng Việt (danh mục mã lỗi đã tải sẵn cho chẩn đoán, dùng chung bộ nhớ đệm)
  const faults = useActiveFaultsQuery().data
  const reasonText = nonOperationalReasonText(d.nonOperationalReason, faults)
  const action = nextActionInfo(d.nextAction)
  const blocker = blockerText(d)
  const lifecycle = deviceConditionMeta(d)
  const needsDiagnosis = d.nextAction === 'RECORD_DAMAGE' && !diagnosedForDamage(d)
  const facts = d.itemId
    ? [
        d.faultCode ? `Lỗi: ${faultLabel(d.faultCode, faults)}` : 'Chưa có mã lỗi',
        d.repairMethod ? repairMethodLabel(d.repairMethod) : null,
        d.coverage ? coverageLabel(d.coverage) : null,
        d.itemStatus ? itemStatusMeta(d.itemStatus).label : null,
      ].filter(Boolean)
    : []
  return (
    <li className="space-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-title font-semibold text-fg">
          {assetTypeLabel(d.assetType)} {d.manufacturer} {d.model}
        </p>
        <Badge tone={lifecycle.tone}>{lifecycle.label}</Badge>
      </div>
      <p className="tnum text-meta text-fg-2">Serial {d.serialNumber ?? 'chưa ghi (lô)'}</p>
      {isDamaged(d) ? (
        <div>
          <p className="text-body text-fg">
            Hư từ <span className="tnum">{formatMoment(d.nonOperationalSince!)}</span>
          </p>
          {reasonText && <p className="text-body text-fg-2">{reasonText}</p>}
        </div>
      ) : (
        <p className="text-meta text-fg-2">Chưa ghi hư hỏng</p>
      )}
      {facts.length > 0 && <p className="text-meta text-fg-2">{facts.join(', ')}</p>}
      {!elsewhere && (
        <div className="space-y-1">
          <Badge tone={action.tone}>{action.label}</Badge>
          <p className="text-meta text-fg-2">{action.detail}</p>
        </div>
      )}
      {!elsewhere && blocker && d.nextAction !== 'OFFER_REPLACEMENT_PURCHASE' && (
        <p className="text-meta text-fg">Chưa mua được: {blocker}</p>
      )}
      {needsDiagnosis && open && (
        <p className="text-meta text-warn">
          Hạng mục của thiết bị chưa có chẩn đoán dùng được (hạng mục cũ hoặc đang chờ sửa chẩn đoán). Chẩn đoán lại,
          hoặc thêm hạng mục phát hiện thêm cho thiết bị này với mã lỗi, rồi ghi hư hỏng.
        </p>
      )}
      {d.replacementPurchase && (
        <>
          <ReplacementPurchaseFacts
            purchase={d.replacementPurchase}
            viewer="staff"
            contractHref={(id) => withId(ROUTES.tech.contract, id)}
          />
          {d.replacementPurchase.appointmentId && hasAppointment(d.replacementPurchase.appointmentId) && (
            <ButtonLink
              icon="assignment"
              size="sm"
              variant="soft"
              to={withId(ROUTES.tech.job, d.replacementPurchase.appointmentId)}
            >
              Mở khảo sát mua thiết bị
            </ButtonLink>
          )}
        </>
      )}
      {open &&
        canRecordDamage(d) &&
        (recording ? (
          <DamageForm visit={visit} device={d} onClose={() => setRecording(false)} />
        ) : (
          <Button
            icon="report"
            size="sm"
            variant={d.nextAction === 'RECORD_DAMAGE' ? 'primary' : 'secondary'}
            onClick={() => setRecording(true)}
          >
            {isDamaged(d) ? 'Cập nhật tình trạng hư hỏng' : 'Ghi hư hỏng'}
          </Button>
        ))}
      {open && d.nextAction === 'OFFER_REPLACEMENT_PURCHASE' && d.itemId && (
        <PurchaseDecision visitId={visit.visitId} device={d} />
      )}
    </li>
  )
}

function DamageForm({
  visit,
  device,
  onClose,
}: {
  visit: TechnicianVisitView
  device: DamagedDeviceView
  onClose: () => void
}) {
  const record = useRecordDamageMutation()
  const once = useOnce()
  const photos = visitEvidence(visit)
  const [draft, setDraft] = useState<DamageDraft>(emptyDamage)
  const [error, setError] = useState<string | null>(null)
  const busy = record.isPending
  const id = `damage-${device.assetId}`
  const update = (patch: Partial<DamageDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setError(null)
  }

  function submit() {
    const problem = damageError(device, draft)
    if (problem) return setError(problem)
    void once(async () => {
      try {
        await record.mutateAsync({ visitId: visit.visitId, body: damageBody(device, draft) })
        toast.success('Đã ghi hư hỏng.')
        onClose()
      } catch (e) {
        setError(writeError(e))
      }
    })
  }

  return (
    <div className="space-y-3 rounded-container border border-line p-3">
      <Field
        label="Serial trên tem thiết bị"
        htmlFor={`${id}-serial`}
        hint="Gõ đúng serial đọc trên thiết bị đang kiểm tra."
      >
        <Input
          id={`${id}-serial`}
          className="tnum"
          maxLength={SERIAL_MAX}
          value={draft.serialNumber}
          disabled={busy}
          onChange={(e) => update({ serialNumber: e.target.value })}
        />
      </Field>
      <Field label="Tình trạng bên ngoài" htmlFor={`${id}-condition`} hint="Ví dụ: kính mặt trước vỡ, khung cong.">
        <Textarea
          id={`${id}-condition`}
          rows={2}
          maxLength={CONDITION_MAX}
          value={draft.physicalCondition}
          disabled={busy}
          onChange={(e) => update({ physicalCondition: e.target.value })}
        />
      </Field>
      <Field label="Vì sao hư" htmlFor={`${id}-reason`} hint="Ví dụ: cành cây rơi trúng trong bão.">
        <Textarea
          id={`${id}-reason`}
          rows={2}
          maxLength={CAUSE_MAX}
          value={draft.reason}
          disabled={busy}
          onChange={(e) => update({ reason: e.target.value })}
        />
      </Field>
      {photos.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="text-body text-fg">
            Ảnh của buổi này (1 đến {EVIDENCE_MAX}, đã chọn {draft.evidenceIds.length})
          </legend>
          {photos.map((e, i) => {
            const picked = draft.evidenceIds.includes(e.evidenceId)
            return (
              <Checkbox
                key={e.evidenceId}
                label={`Ảnh ${i + 1}${e.caption ? `: ${e.caption}` : ''}`}
                description={formatMoment(e.addedAt)}
                checked={picked}
                disabled={busy || (!picked && draft.evidenceIds.length >= EVIDENCE_MAX)}
                onChange={() =>
                  update({
                    evidenceIds: picked
                      ? draft.evidenceIds.filter((x) => x !== e.evidenceId)
                      : [...draft.evidenceIds, e.evidenceId],
                  })
                }
              />
            )
          })}
        </fieldset>
      ) : (
        <p className="text-meta text-warn">
          Buổi này chưa có ảnh. Chụp thiết bị hư ở khối Ảnh hiện trường rồi chọn ở đây.
        </p>
      )}
      <ErrorLine message={error} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={busy} onClick={onClose}>
          Thôi
        </Button>
        <Button size="sm" icon="send" variant="primary" disabled={busy} onClick={submit}>
          {busy ? 'Đang ghi…' : 'Ghi hư hỏng'}
        </Button>
      </div>
    </div>
  )
}

/** Hỏi khách tại chỗ: đồng ý thì mở mua thiết bị mới (hợp đồng mới), không đồng ý thì ghi lý do. Không có lựa chọn mặc định */
function PurchaseDecision({ visitId, device }: { visitId: string; device: DamagedDeviceView }) {
  const start = useStartDevicePurchaseMutation()
  const decline = useDeclineDevicePurchaseMutation()
  const once = useOnce()
  const [mode, setMode] = useState<'agree' | 'confirm' | 'decline' | null>(null)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; appointmentId: string | null } | null>(null)
  const busy = start.isPending || decline.isPending
  const id = `purchase-${device.assetId}`
  const name = `${device.manufacturer} ${device.model}, serial ${device.serialNumber ?? ''}`

  function agree() {
    void once(async () => {
      setError(null)
      try {
        const done = await start.mutateAsync({ visitId, assetId: device.assetId, body: purchaseBody(device, note) })
        setMode(null)
        if (!hasAppointment(done.appointmentId))
          return setNotice({
            text: 'Đã có lần mua đang mở nhưng chưa có lịch khảo sát cho bạn. Liên hệ văn phòng Smart Solar để xếp lịch.',
            appointmentId: null,
          })
        setNotice({
          text: done.created
            ? 'Đã mở mua thiết bị thay thế. Mở khảo sát mua thiết bị để xác nhận thiết bị mới lắp được theo biên bản khảo sát hiện hữu (không đo lại), rồi lập báo giá và hợp đồng mới.'
            : 'Thiết bị đã có lần mua đang mở, không mở thêm. Mở lại khảo sát đã có.',
          appointmentId: done.appointmentId,
        })
        toast.success(done.created ? 'Đã mở mua thiết bị thay thế.' : 'Thiết bị đã có lần mua đang mở.')
      } catch (e) {
        setError(writeError(e))
      }
    })
  }

  function submitDecline() {
    const problem = declineError(reason)
    if (problem) return setError(problem)
    void once(async () => {
      setError(null)
      try {
        await decline.mutateAsync({ visitId, assetId: device.assetId, body: declineBody(device, reason) })
        setMode(null)
        setNotice({
          text: 'Đã ghi khách không mua. Thiết bị vẫn ghi là hư; hạng mục thay thiết bị không làm và không tính tiền.',
          appointmentId: null,
        })
      } catch (e) {
        setError(writeError(e))
      }
    })
  }

  return (
    <div className="space-y-3">
      {mode === null && !notice && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="shopping_cart" variant="primary" onClick={() => setMode('agree')}>
            Khách đồng ý mua
          </Button>
          <Button size="sm" icon="cancel" variant="secondary" onClick={() => setMode('decline')}>
            Khách không mua
          </Button>
        </div>
      )}
      {(mode === 'agree' || mode === 'confirm') && (
        <div className="space-y-3 rounded-container border border-line p-3">
          <p className="text-body text-fg">
            Khách mua thiết bị mới theo hợp đồng mới, trả đủ giá thiết bị: bảo hành và gói thiên tai không hỗ trợ thiết
            bị mới. Hợp đồng hiện tại và bảo hành của thiết bị cũ giữ nguyên, không chuyển sang thiết bị mới. Thiết bị
            cũ chỉ thành Đã thay khi khách nghiệm thu thiết bị mới.
          </p>
          <Field label="Ghi chú" htmlFor={`${id}-note`} optional>
            <Textarea
              id={`${id}-note`}
              rows={2}
              maxLength={PURCHASE_NOTE_MAX}
              value={note}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          {mode === 'confirm' && (
            <Notice tone="warn">Khách đã đồng ý mua thiết bị mới? Mở mua thiết bị thay thế cho {name}.</Notice>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => (mode === 'confirm' ? setMode('agree') : setMode(null))}
            >
              {mode === 'confirm' ? 'Xem lại' : 'Thôi'}
            </Button>
            <Button
              size="sm"
              icon="check_circle"
              variant="primary"
              disabled={busy}
              onClick={() => (mode === 'confirm' ? agree() : setMode('confirm'))}
            >
              {busy ? 'Đang ghi…' : mode === 'confirm' ? 'Khách đồng ý, mở mua' : 'Ghi khách đồng ý'}
            </Button>
          </div>
        </div>
      )}
      {mode === 'decline' && (
        <div className="space-y-3 rounded-container border border-line p-3">
          <Field
            label="Khách nói gì"
            htmlFor={`${id}-decline`}
            hint="Bắt buộc. Thiết bị vẫn ghi là hư; không sửa, không tính tiền hạng mục này."
          >
            <Textarea
              id={`${id}-decline`}
              rows={2}
              maxLength={DECLINE_REASON_MAX}
              value={reason}
              disabled={busy}
              onChange={(e) => {
                setReason(e.target.value)
                setError(null)
              }}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setMode(null)}>
              Thôi
            </Button>
            <Button size="sm" icon="cancel" variant="danger" disabled={busy} onClick={submitDecline}>
              {busy ? 'Đang ghi…' : 'Ghi khách không mua'}
            </Button>
          </div>
        </div>
      )}
      {notice && (
        <Notice tone="ok">
          {notice.text}
          {notice.appointmentId && (
            <span className="mt-2 block">
              <ButtonLink icon="assignment" size="sm" variant="soft" to={withId(ROUTES.tech.job, notice.appointmentId)}>
                Mở khảo sát mua thiết bị
              </ButtonLink>
            </span>
          )}
        </Notice>
      )}
      <ErrorLine message={error} />
    </div>
  )
}
