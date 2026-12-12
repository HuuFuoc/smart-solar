import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { FormActions } from '@/components/common/ui/form-actions'
import { Checkbox, DateField, Field, Input, Select, TimeSelect } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { openVisit, visitPurposeLabel } from '@/features/after-sales/serviceDisplay'
import {
  addDays,
  formatMoment,
  formatTime,
  todayVn,
  vnDate,
  vnTimestamp,
} from '@/features/scheduling/schedulingDisplay'
import { CandidateList } from '@/features/installation-projects/CandidateList'
import { useScheduleVisitMutation } from '@/hooks/useManagerAfterSales'
import { useTechnicianCandidatesQuery } from '@/hooks/useManagerInstallations'
import { useTechniciansQuery } from '@/hooks/useTechnicianAdmin'
import { errorMessage, isApiError, messageForCode } from '@/services/api/errors'
import type { TechnicianProfileView } from '@/types/res/adminTechniciansRes'
import type { ServiceRequestView } from '@/types/res/customerAfterSalesRes'

// Quản lý xếp buổi hẹn (kiểm tra, sửa, bảo trì, làm lại) hoặc đổi buổi đã hẹn mà kỹ thuật viên chưa bắt đầu
// Kỹ thuật viên ngoài khu vực của công trình thì backend bắt đánh dấu ngoài khu vực và ghi lý do
// Giờ chọn được cả ngày: giờ làm của từng kỹ thuật viên khác nhau và backend kiểm tra. "Kiểm tra ai rảnh" hỏi technician-candidates
// của dự án thi công (cùng bộ kiểm tra lịch khảo sát, lịch lắp đặt, giờ làm, ngày nghỉ với lệnh xếp buổi); chỉ gọi khi bấm vì
// backend giới hạn 15 lần / phút. Lịch khảo sát đang chờ người nhận vẫn có thể chặn khi gửi, backend báo lại
// Hẹn ngoài giờ làm (đêm, cuối tuần) cần ghi lý do; backend chỉ bỏ luật giờ làm, các luật khác vẫn giữ

const REASON_MAX = 500

const inZone = (t: TechnicianProfileView, zoneId: string | null) =>
  zoneId !== null && t.zones.some((z) => z.zoneId === zoneId)

/** Backend chỉ nhận buổi bắt đầu sau lúc gửi và kết thúc sau lúc bắt đầu */
function intervalIssue(date: string, from: string, to: string) {
  if (!date) return 'Chọn ngày hẹn.'
  if (to <= from) return 'Giờ kết thúc phải sau giờ bắt đầu.'
  if (new Date(vnTimestamp(date, from)).getTime() <= Date.now()) return 'Giờ bắt đầu đã qua. Chọn giờ sau lúc này.'
  return null
}

/** Lỗi trùng lịch có mã lý do trong `details.reason`, dịch được thì dùng câu đó */
function scheduleError(error: unknown, afterHours: boolean) {
  if (isApiError(error) && error.details && typeof error.details === 'object' && 'reason' in error.details) {
    const reason = (error.details as { reason?: unknown }).reason
    if (reason === 'OUTSIDE_WORKING_HOURS' && !afterHours)
      return 'Khung này ngoài giờ làm của kỹ thuật viên. Đã thống nhất với kỹ thuật viên thì chọn Hẹn ngoài giờ làm và ghi lý do.'
    if (typeof reason === 'string') return messageForCode(reason) ?? error.message
  }
  // Lỗi kiểm tra duy nhất của lệnh xếp buổi là khung giờ (giờ đã qua lúc tới server)
  if (isApiError(error) && error.code === 'AFTER_SALES_VALIDATION_FAILED')
    return 'Giờ bắt đầu đã qua hoặc giờ kết thúc không sau giờ bắt đầu. Chọn lại giờ.'
  return errorMessage(error)
}

export function ScheduleVisitForm({
  request,
  purpose,
  zoneId,
  onDone,
}: {
  request: ServiceRequestView
  purpose: string
  /** Khu vực của công trình; null khi chưa biết */
  zoneId: string | null
  /** Lưu xong (để nơi gọi đóng form đổi lịch) */
  onDone?: () => void
}) {
  const technicians = useTechniciansQuery()
  const schedule = useScheduleVisitMutation()
  const moving = openVisit(request)
  // Đổi lịch thì mở sẵn lịch cũ; hẹn mới thì lấy giờ khách muốn, không có thì sáng mai
  const start = moving?.startsAt ?? request.preferredStartsAt
  const [technicianId, setTechnicianId] = useState(moving?.technicianUserId ?? '')
  const [date, setDate] = useState(start ? vnDate(start) : addDays(todayVn(), 1))
  const [from, setFrom] = useState(start ? formatTime(start) : '08:00')
  const [to, setTo] = useState(moving ? formatTime(moving.endsAt) : '10:00')
  const [reason, setReason] = useState('')
  const [afterHours, setAfterHours] = useState(false)
  const [issue, setIssue] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [checked, setChecked] = useState<{ startsAt: string; endsAt: string } | null>(null)
  const candidates = useTechnicianCandidatesQuery(request.projectId, checked)
  // Thiết bị khách đã hẹn nhận lại: một buổi trả cho cả nhóm, kể cả khi thiết bị khác của yêu cầu còn chờ quyết định
  const bookedReturns = (request.equipmentPickups ?? []).flatMap((r) =>
    r.items.filter((i) => i.returnBookedAt && i.status === 'UNDER_REPAIR'),
  )
  const interval = { startsAt: vnTimestamp(date, from), endsAt: vnTimestamp(date, to) }
  // Kết quả chỉ đúng cho khung đã kiểm tra; đổi ngày / giờ thì ẩn để không chọn theo kết quả cũ
  const checkedCurrent = checked?.startsAt === interval.startsAt && checked.endsAt === interval.endsAt
  const shownCandidates = (candidates.data ?? []).filter((c) => c.reason !== 'TECHNICIAN_INACTIVE')

  function checkFree() {
    const problem = intervalIssue(date, from, to)
    setIssue(problem)
    if (!problem) setChecked(interval)
  }

  const list = [...(technicians.data ?? [])]
    .filter((t) => t.isActiveUser)
    .sort((a, b) => Number(inZone(b, zoneId)) - Number(inZone(a, zoneId)) || a.fullName.localeCompare(b.fullName))
  const picked = list.find((t) => t.technicianUserId === technicianId)
  const outside = Boolean(picked && zoneId && !inZone(picked, zoneId))
  const reasonRequired = Boolean(moving) || outside || afterHours

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!technicianId) return setIssue('Chọn kỹ thuật viên.')
    const problem = intervalIssue(date, from, to)
    if (problem) return setIssue(problem)
    if (reasonRequired && !reason.trim())
      return setIssue(
        moving
          ? 'Ghi lý do đổi lịch.'
          : outside
            ? 'Ghi lý do giao cho kỹ thuật viên ngoài khu vực.'
            : 'Ghi lý do hẹn ngoài giờ làm.',
      )
    setIssue(null)
    try {
      await schedule.mutateAsync({
        requestId: request.requestId,
        body: {
          technicianUserId: technicianId,
          startsAt: vnTimestamp(date, from),
          endsAt: vnTimestamp(date, to),
          reason: reason.trim() || null,
          expectedRevision: request.revision,
          crossZoneAuthorized: outside,
          afterHoursAuthorized: afterHours,
        },
      })
      toast.success(moving ? 'Đã đổi lịch hẹn.' : 'Đã xếp lịch. Chờ kỹ thuật viên nhận việc.')
      setReason('')
      setAfterHours(false)
      onDone?.()
    } catch (err) {
      setError(scheduleError(err, afterHours))
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <p className="text-body text-fg-2">
        {moving
          ? `Đổi buổi ${visitPurposeLabel(purpose).toLowerCase()} đã hẹn. Kỹ thuật viên phải nhận lại lịch mới.`
          : `Hẹn buổi ${visitPurposeLabel(purpose).toLowerCase()}. Kỹ thuật viên nhận việc rồi mới tới.`}
      </p>
      {bookedReturns.length > 0 && (
        <Notice tone="info">
          Khách hẹn nhận lại {bookedReturns.length} thiết bị
          {request.preferredStartsAt ? `, muốn lúc ${formatMoment(request.preferredStartsAt)}` : ''}:
          <ul className="mt-1 list-disc pl-5">
            {bookedReturns.map((i) => (
              <li key={i.pickupItemId} className="tnum">
                {i.manufacturer} {i.model}, serial {i.replacement?.serialNumber ?? i.originalSerialNumber}
                {i.returnKind === 'REPLACEMENT'
                  ? ' (thiết bị thay thế)'
                  : i.returnKind === 'UNREPAIRED_ORIGINAL'
                    ? ' (trả nguyên trạng)'
                    : ' (đã sửa)'}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Kỹ thuật viên" htmlFor="visit-technician" required className="sm:col-span-2 xl:col-span-1">
          <Select id="visit-technician" value={technicianId} onChange={(e) => setTechnicianId(e.target.value)}>
            <option value="">{technicians.isPending ? 'Đang tải…' : 'Chọn kỹ thuật viên'}</option>
            {list.map((t) => (
              <option key={t.technicianUserId} value={t.technicianUserId}>
                {t.fullName}
                {zoneId && !inZone(t, zoneId) ? ' (ngoài khu vực)' : ''}
                {!t.isSchedulingActive ? ' (đang tắt nhận lịch)' : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ngày" htmlFor="visit-date" required>
          <DateField id="visit-date" value={date} min={todayVn()} onChange={setDate} />
        </Field>
        <Field label="Từ" htmlFor="visit-from" required>
          <TimeSelect id="visit-from" value={from} onChange={setFrom} />
        </Field>
        <Field label="Đến" htmlFor="visit-to" required>
          <TimeSelect id="visit-to" value={to} onChange={setTo} />
        </Field>
      </div>
      <div className="space-y-3">
        <Button type="button" icon="person_search" variant="info" disabled={candidates.isFetching} onClick={checkFree}>
          {candidates.isFetching ? 'Đang kiểm tra…' : 'Kiểm tra ai rảnh khung này'}
        </Button>
        {checked && !checkedCurrent && <p className="text-meta text-fg-2">Đã đổi ngày hoặc giờ. Bấm kiểm tra lại.</p>}
        {checked && checkedCurrent && candidates.isError && (
          <Notice tone="danger">{errorMessage(candidates.error)}</Notice>
        )}
        {checked &&
          checkedCurrent &&
          candidates.data &&
          (shownCandidates.some((c) => c.isEligible) ? (
            <CandidateList
              candidates={shownCandidates}
              zoneName={null}
              currentId={moving?.technicianUserId ?? null}
              value={technicianId || null}
              onChange={setTechnicianId}
            />
          ) : (
            <Notice tone="warn">Không ai rảnh trong khung này. Đổi ngày hoặc giờ rồi kiểm tra lại.</Notice>
          ))}
      </div>
      {outside && (
        <Notice tone="warn">
          Kỹ thuật viên này không thuộc khu vực của công trình. Ghi lý do để giao ngoài khu vực.
        </Notice>
      )}
      <Checkbox
        label="Hẹn ngoài giờ làm của kỹ thuật viên"
        checked={afterHours}
        onChange={(e) => setAfterHours(e.target.checked)}
      />
      <Field
        label="Lý do"
        htmlFor="visit-reason"
        hint={reasonRequired ? `Tối đa ${REASON_MAX} ký tự.` : undefined}
        required={reasonRequired}
        optional={!reasonRequired}
      >
        <Input id="visit-reason" maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {(issue ?? error) && (
        <div role="alert">
          <Notice tone="danger">{issue ?? error}</Notice>
        </div>
      )}
      <FormActions>
        <Button
          icon={moving ? 'edit_calendar' : 'event_available'}
          type="submit"
          variant="primary"
          disabled={schedule.isPending}
        >
          {schedule.isPending ? 'Đang lưu…' : moving ? 'Đổi lịch' : 'Xếp lịch'}
        </Button>
      </FormActions>
    </form>
  )
}
