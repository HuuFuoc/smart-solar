import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Field, Textarea } from '@/components/common/ui/field'
import { Panel, PanelBody, PanelFooter, PanelHeader } from '@/components/common/ui/panel'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { SlotPicker } from '@/features/scheduling/SlotPicker'
import {
  SLOT_NO_LONGER_AVAILABLE,
  formatAppointment,
  initialBookingDate,
  isSlotNoLongerAvailable,
  vnDate,
} from '@/features/scheduling/schedulingDisplay'
import { useBookAppointmentMutation, useRescheduleAppointmentMutation } from '@/hooks/useBooking'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { CustomerAppointmentView } from '@/types/res/customerSurveyRequestsRes'
import type { SurveySlot } from '@/types/res/surveySlotsRes'

const NOTE_MAX = 500

// Đặt / đổi giờ khảo sát của khách
// 201 là đặt mới, 200 + created=false là lần trước đã thành công
// 409 SURVEY_SLOT_UNAVAILABLE (giờ vừa bị lấy) hoặc 400 INVALID_BOOKING_TIME (giờ đã quá gần): bỏ chọn, danh sách giờ tải lại
// (mutation làm mới giờ trống khi xong) để khách chọn giờ khác
export function BookingPanel({
  surveyRequestId,
  propertySiteId,
  current,
  onDone,
  onCancel,
  onRequestDispatch,
}: {
  surveyRequestId: string
  propertySiteId: string
  /** Lịch đang có khi khách đổi giờ; không có là đặt mới. */
  current?: CustomerAppointmentView | null
  onDone?: () => void
  onCancel?: () => void
  /** Chỉ khi đặt mới: khu vực không có người nhận thì chuyển sang nhờ Smart Solar xếp kỹ thuật viên */
  onRequestDispatch?: (coverageStatus: string | null, date: string) => void
}) {
  const rescheduling = Boolean(current)
  const [date, setDate] = useState(() => (current ? vnDate(current.startsAt) : initialBookingDate()))
  const [slot, setSlot] = useState<SurveySlot | null>(null)
  const [note, setNote] = useState(current?.customerNote ?? '')
  const [error, setError] = useState<string | null>(null)
  // Đặt giờ bị từ chối vì khu vực không có người nhận (details.dispatchAvailable): mời khách nhờ xếp kỹ thuật viên
  const [dispatchCoverage, setDispatchCoverage] = useState<string | null | undefined>(undefined)
  const book = useBookAppointmentMutation()
  const reschedule = useRescheduleAppointmentMutation()
  const busy = book.isPending || reschedule.isPending

  async function confirm() {
    if (!slot || busy) return
    setError(null)
    setDispatchCoverage(undefined)
    const body = { startsAt: slot.startsAt, note: note.trim() || null }
    try {
      const result = rescheduling
        ? await reschedule.mutateAsync({ id: surveyRequestId, body })
        : await book.mutateAsync({ id: surveyRequestId, body })
      const when = formatAppointment(result.startsAt, result.endsAt)
      if (rescheduling) toast.success(`Đã đổi lịch khảo sát sang ${when}.`)
      else if (result.created) toast.success(`Đã đặt lịch khảo sát ${when}. Đang chờ kỹ thuật viên trong khu vực nhận.`)
      else toast.success(`Lịch khảo sát ${when} đã được đặt trước đó.`)
      onDone?.()
    } catch (e) {
      const slotGone = isApiError(e) && e.code === 'INVALID_BOOKING_TIME'
      if (isSlotNoLongerAvailable(e)) setSlot(null)
      const details = isApiError(e)
        ? (e.details as { dispatchAvailable?: unknown; coverageStatus?: unknown } | null)
        : null
      if (details?.dispatchAvailable === true && !rescheduling) {
        setSlot(null)
        setDispatchCoverage(typeof details.coverageStatus === 'string' ? details.coverageStatus : null)
      }
      if (isApiError(e) && e.status === 429 && e.retryAfter)
        setError(`Bạn thao tác quá nhanh. Thử lại sau ${e.retryAfter} giây.`)
      else setError(slotGone ? SLOT_NO_LONGER_AVAILABLE : errorMessage(e))
    }
  }

  return (
    <Panel raised>
      <PanelHeader
        title={rescheduling ? 'Chọn giờ mới' : 'Chọn giờ khảo sát'}
        description={rescheduling ? 'Lịch hiện tại giữ nguyên cho tới khi bạn xác nhận giờ mới.' : undefined}
      />
      <PanelBody className="space-y-6">
        <SlotPicker
          propertySiteId={propertySiteId}
          date={date}
          onDateChange={setDate}
          value={slot?.startsAt ?? null}
          onChange={(next) => {
            setSlot(next)
            setError(null)
          }}
          currentStartsAt={current?.startsAt}
          onRequestDispatch={
            !rescheduling && onRequestDispatch ? (coverage) => onRequestDispatch(coverage, date) : undefined
          }
        />
        <Field label="Ghi chú cho kỹ thuật viên" htmlFor="booking-note" optional>
          <Textarea
            id="booking-note"
            rows={3}
            placeholder="Ví dụ: gọi trước khi đến, lối lên mái, có người ở nhà sau 17:00…"
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </PanelBody>
      <PanelFooter className="mt-6 border-t border-line pt-4">
        <p className="min-w-0 flex-1 basis-64 text-body text-fg-2" aria-live="polite">
          {slot ? (
            <>
              Giờ đã chọn:{' '}
              <span className="font-semibold text-fg">{formatAppointment(slot.startsAt, slot.endsAt)}</span>
            </>
          ) : (
            'Chưa chọn giờ.'
          )}
        </p>
        {error && (
          <span
            className="flex basis-full items-center gap-1.5 text-body font-medium text-danger sm:order-last"
            role="alert"
          >
            <Icon name="error" className="shrink-0 text-[20px]" />
            {error}
          </span>
        )}
        {dispatchCoverage !== undefined && onRequestDispatch && (
          <Button
            icon="support_agent"
            variant="info"
            className="sm:order-last"
            onClick={() => onRequestDispatch(dispatchCoverage, date)}
          >
            Nhờ xếp kỹ thuật viên
          </Button>
        )}
        {onCancel && (
          <Button icon="close" variant="secondary" disabled={busy} onClick={onCancel}>
            Thôi
          </Button>
        )}
        <Button
          icon="edit_calendar"
          variant="primary"
          disabled={!slot || busy}
          onClick={() => void confirm()}
          className="w-full sm:w-auto"
        >
          {busy ? 'Đang giữ chỗ…' : rescheduling ? 'Đổi sang giờ này' : 'Đặt lịch khảo sát'}
        </Button>
      </PanelFooter>
    </Panel>
  )
}
