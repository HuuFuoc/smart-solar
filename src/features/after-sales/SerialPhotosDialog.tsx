import { useState, type ReactNode } from 'react'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Input, Select } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { PhotoPick } from '@/features/after-sales/PhotoPick'
import {
  RETURN_NOTE_MAX,
  SERIAL_MAX,
  serialPhotosError,
  type SerialPhotosDraft,
} from '@/features/after-sales/pickupRules'
import { errorMessage, isApiError } from '@/services/api/errors'

// Kỹ thuật viên gõ serial đọc trên tem kèm ảnh thiết bị và ảnh tem: lắp lại thiết bị mang về, hoặc tách một thiết bị khỏi lô.
// Serial sai thì giữ hộp thoại, không cho sửa serial gốc

type Option = { value: string; label: string }

/** Lỗi serial không khớp có serial mong đợi trong `details` */
function mismatchText(e: unknown) {
  if (!isApiError(e) || e.code !== 'AFTER_SALES_SERIAL_MISMATCH') return null
  const details = (e.details ?? {}) as { expectedSerialNumber?: unknown; returnedSerialNumber?: unknown }
  return typeof details.expectedSerialNumber === 'string'
    ? `Serial không khớp: cần ${details.expectedSerialNumber}, đã gõ ${String(details.returnedSerialNumber ?? '')}. Kiểm tra đúng thiết bị rồi gõ lại.`
    : 'Serial không khớp. Kiểm tra đúng thiết bị rồi gõ lại.'
}

export function SerialPhotosDialog({
  title,
  intro,
  submitLabel,
  icon,
  choices,
  choiceLabel,
  withNote,
  onSubmit,
  onClose,
}: {
  title: string
  intro?: ReactNode
  submitLabel: string
  icon: string
  /** Chọn một dòng trước (vd. lô cần tách) */
  choices?: Option[]
  choiceLabel?: string
  withNote?: boolean
  onSubmit: (draft: SerialPhotosDraft, choice: string) => Promise<unknown>
  onClose: () => void
}) {
  const [pending, setPending] = useState(false)
  const [choice, setChoice] = useState(choices?.length === 1 ? (choices[0]?.value ?? '') : '')
  const [draft, setDraft] = useState<SerialPhotosDraft>({ serial: '', devicePhoto: null, labelPhoto: null, note: '' })
  const [error, setError] = useState<string | null>(null)
  const set = (change: Partial<SerialPhotosDraft>) => setDraft((d) => ({ ...d, ...change }))

  async function submit() {
    const problem = choices && !choice ? `Chọn ${choiceLabel?.toLowerCase() ?? 'một dòng'}.` : serialPhotosError(draft)
    setError(problem)
    if (problem) return
    setPending(true)
    try {
      await onSubmit(draft, choice)
      onClose()
    } catch (e) {
      setError(mismatchText(e) ?? errorMessage(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <ModalDialog open onOpenChange={(next) => !next && !pending && onClose()} dismissible={!pending} aria-label={title}>
      <DialogTitle>{title}</DialogTitle>
      {intro && <div className="mt-2 text-body text-fg-2">{intro}</div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {choices && (
          <Field label={choiceLabel ?? 'Chọn'} htmlFor="serial-choice" required className="sm:col-span-2">
            <Select id="serial-choice" value={choice} disabled={pending} onChange={(e) => setChoice(e.target.value)}>
              <option value="">Chọn</option>
              {choices.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Serial trên tem" htmlFor="serial-typed" required className="sm:col-span-2">
          <Input
            id="serial-typed"
            maxLength={SERIAL_MAX}
            autoComplete="off"
            value={draft.serial}
            disabled={pending}
            onChange={(e) => set({ serial: e.target.value })}
          />
        </Field>
        <PhotoPick
          label="Ảnh thiết bị"
          file={draft.devicePhoto}
          disabled={pending}
          onChange={(file) => set({ devicePhoto: file })}
        />
        <PhotoPick
          label="Ảnh tem serial"
          file={draft.labelPhoto}
          disabled={pending}
          onChange={(file) => set({ labelPhoto: file })}
        />
        {withNote && (
          <Field label="Ghi chú" htmlFor="serial-note" optional className="sm:col-span-2">
            <Input
              id="serial-note"
              maxLength={RETURN_NOTE_MAX}
              value={draft.note}
              disabled={pending}
              onChange={(e) => set({ note: e.target.value })}
            />
          </Field>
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
        <Button icon={icon} variant="primary" disabled={pending} onClick={() => void submit()}>
          {pending ? 'Đang tải ảnh và gửi…' : submitLabel}
        </Button>
      </DialogFooter>
    </ModalDialog>
  )
}
