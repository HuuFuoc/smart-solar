import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Checkbox, DateField, Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { PhotoPick } from '@/features/after-sales/PhotoPick'
import {
  CONDITION_MAX,
  DESTINATION_NAME_MAX,
  DESTINATIONS,
  FAULT_MAX,
  PICKUP_NOTES_MAX,
  pickupErrors,
  type PickupCandidate,
  type PickupDeviceDraft,
  type PickupDraft,
  type PickupErrors,
} from '@/features/after-sales/pickupRules'
import { assetName } from '@/features/after-sales/serviceDisplay'
import { todayVn } from '@/features/scheduling/schedulingDisplay'
import { useCreatePickupMutation } from '@/hooks/useTechnicianAfterSales'
import { errorMessage } from '@/services/api/errors'

// Kỹ thuật viên lập phiếu nhận các thiết bị mang đi sửa / bảo hành. Mỗi thiết bị cần ảnh thiết bị và ảnh tem serial; khách
// xác nhận phiếu trên máy của họ rồi thiết bị mới tính là đã rời công trình

export function PickupDialog({
  visitId,
  candidates,
  onClose,
}: {
  visitId: string
  candidates: PickupCandidate[]
  onClose: () => void
}) {
  const create = useCreatePickupMutation()
  return (
    <ModalDialog
      open
      onOpenChange={(next) => !next && !create.isPending && onClose()}
      dismissible={!create.isPending}
      aria-label="Mang thiết bị đi sửa"
    >
      <PickupForm visitId={visitId} candidates={candidates} create={create} onClose={onClose} />
    </ModalDialog>
  )
}

const emptyDevice = (c: PickupCandidate): PickupDeviceDraft => ({
  itemId: c.item.itemId,
  assetId: c.devices.length === 1 ? (c.devices[0]?.assetId ?? '') : '',
  physicalCondition: '',
  reportedFault: c.item.diagnosis,
  devicePhoto: null,
  labelPhoto: null,
})

function PickupForm({
  visitId,
  candidates,
  create,
  onClose,
}: {
  visitId: string
  candidates: PickupCandidate[]
  create: ReturnType<typeof useCreatePickupMutation>
  onClose: () => void
}) {
  const [destinationType, setDestinationType] = useState('MANUFACTURER')
  const [destinationName, setDestinationName] = useState('')
  const [expectedReturnDate, setExpectedReturnDate] = useState('')
  const [notes, setNotes] = useState('')
  const [acknowledged, setAcknowledged] = useState(false)
  // Một thiết bị cho mỗi hạng mục được chọn, theo itemId
  const [chosen, setChosen] = useState<Record<string, PickupDeviceDraft>>({})
  const [errors, setErrors] = useState<PickupErrors>({})
  const [error, setError] = useState<string | null>(null)
  const pending = create.isPending

  const devices = candidates.map((c) => chosen[c.item.itemId]).filter((d): d is PickupDeviceDraft => Boolean(d))
  const draft: PickupDraft = { destinationType, destinationName, expectedReturnDate, notes, acknowledged, devices }
  const setDevice = (itemId: string, change: Partial<PickupDeviceDraft>) =>
    setChosen((all) => {
      const current = all[itemId]
      return current ? { ...all, [itemId]: { ...current, ...change } } : all
    })
  const toggle = (c: PickupCandidate, on: boolean) =>
    setChosen((all) => {
      const next = { ...all }
      if (on) next[c.item.itemId] = emptyDevice(c)
      else delete next[c.item.itemId]
      return next
    })

  async function submit() {
    setError(null)
    const found = pickupErrors(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    try {
      await create.mutateAsync({ visitId, draft })
      toast.success('Đã lập phiếu nhận. Nhờ khách xác nhận phiếu trên điện thoại hoặc web của họ.')
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const deviceError = (itemId: string) => {
    const index = devices.findIndex((d) => d.itemId === itemId)
    return index >= 0 ? errors.device?.[index] : undefined
  }

  return (
    <>
      <DialogTitle>Mang thiết bị đi sửa</DialogTitle>
      <div className="mt-4 space-y-4">
        <ul className="space-y-3">
          {candidates.map((c) => {
            const device = chosen[c.item.itemId]
            const problem = deviceError(c.item.itemId)
            return (
              <li key={c.item.itemId} className="space-y-3 rounded-container border border-line p-3">
                <Checkbox
                  label={c.item.description}
                  description={
                    c.devices.length === 0 ? 'Chưa có thiết bị có serial: tách thiết bị khỏi lô trước.' : undefined
                  }
                  checked={Boolean(device)}
                  disabled={pending || c.devices.length === 0}
                  onChange={(e) => toggle(c, e.target.checked)}
                />
                {device && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Thiết bị"
                      htmlFor={`pickup-asset-${c.item.itemId}`}
                      required
                      className="sm:col-span-2"
                    >
                      <Select
                        id={`pickup-asset-${c.item.itemId}`}
                        value={device.assetId}
                        disabled={pending}
                        onChange={(e) => setDevice(c.item.itemId, { assetId: e.target.value })}
                      >
                        <option value="">Chọn thiết bị</option>
                        {c.devices.map((a) => (
                          <option key={a.assetId} value={a.assetId}>
                            {assetName(a)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Tình trạng bên ngoài" htmlFor={`pickup-condition-${c.item.itemId}`} required>
                      <Input
                        id={`pickup-condition-${c.item.itemId}`}
                        maxLength={CONDITION_MAX}
                        placeholder="Vd: kính nguyên, khung xước"
                        value={device.physicalCondition}
                        disabled={pending}
                        onChange={(e) => setDevice(c.item.itemId, { physicalCondition: e.target.value })}
                      />
                    </Field>
                    <Field label="Lỗi" htmlFor={`pickup-fault-${c.item.itemId}`} required>
                      <Input
                        id={`pickup-fault-${c.item.itemId}`}
                        maxLength={FAULT_MAX}
                        value={device.reportedFault}
                        disabled={pending}
                        onChange={(e) => setDevice(c.item.itemId, { reportedFault: e.target.value })}
                      />
                    </Field>
                    <PhotoPick
                      label="Ảnh thiết bị"
                      file={device.devicePhoto}
                      disabled={pending}
                      onChange={(file) => setDevice(c.item.itemId, { devicePhoto: file })}
                    />
                    <PhotoPick
                      label="Ảnh tem serial"
                      file={device.labelPhoto}
                      disabled={pending}
                      onChange={(file) => setDevice(c.item.itemId, { labelPhoto: file })}
                    />
                  </div>
                )}
                {problem && (
                  <p role="alert" className="text-meta text-danger">
                    {problem}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
        {errors.devices && <Notice tone="danger">{errors.devices}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Gửi tới" htmlFor="pickup-destination-type" required error={errors.destinationType}>
            <Select
              id="pickup-destination-type"
              value={destinationType}
              disabled={pending}
              onChange={(e) => setDestinationType(e.target.value)}
            >
              {Object.entries(DESTINATIONS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tên nơi sửa" htmlFor="pickup-destination-name" required error={errors.destinationName}>
            <Input
              id="pickup-destination-name"
              maxLength={DESTINATION_NAME_MAX}
              placeholder="Vd: Trung tâm bảo hành Jinko"
              value={destinationName}
              disabled={pending}
              onChange={(e) => setDestinationName(e.target.value)}
            />
          </Field>
          <Field label="Dự kiến trả" htmlFor="pickup-return" optional>
            <DateField
              id="pickup-return"
              value={expectedReturnDate}
              min={todayVn()}
              disabled={pending}
              onChange={setExpectedReturnDate}
            />
          </Field>
          <Field label="Ghi chú" htmlFor="pickup-notes" optional>
            <Textarea
              id="pickup-notes"
              rows={2}
              maxLength={PICKUP_NOTES_MAX}
              value={notes}
              disabled={pending}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>
        <Checkbox
          label="Tôi đã nhận các thiết bị trong phiếu"
          checked={acknowledged}
          disabled={pending}
          onChange={(e) => setAcknowledged(e.target.checked)}
        />
        {errors.acknowledged && (
          <p role="alert" className="text-meta text-danger">
            {errors.acknowledged}
          </p>
        )}
      </div>
      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={pending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="local_shipping" variant="primary" disabled={pending} onClick={() => void submit()}>
          {pending ? 'Đang tải ảnh và gửi…' : 'Lập phiếu nhận'}
        </Button>
      </DialogFooter>
    </>
  )
}
