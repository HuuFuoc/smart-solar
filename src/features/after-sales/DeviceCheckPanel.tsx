import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/common/ui/button'
import { Field, Input } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { Panel, PanelBody, PanelHeader } from '@/components/common/ui/panel'
import { SerialPhotosDialog } from '@/features/after-sales/SerialPhotosDialog'
import { identifiableLots, SERIAL_MAX } from '@/features/after-sales/pickupRules'
import { assetName } from '@/features/after-sales/serviceDisplay'
import { useCheckSerialMutation, useIdentifyDeviceMutation } from '@/hooks/useTechnicianAfterSales'
import { errorMessage } from '@/services/api/errors'
import type { SerialCheckView } from '@/types/res/equipmentPickupRes'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Tại công trình: so serial trên tem với thiết bị đã ghi của công trình, tách một thiết bị khỏi lô ghi theo số lượng

function checkResult(view: SerialCheckView): { tone: 'ok' | 'warn' | 'danger'; text: string } {
  if (view.result === 'MATCH' && view.asset)
    return {
      tone: 'ok',
      text: `Khớp: ${assetName(view.asset)}${view.asset.offSiteLabel ? `, ${view.asset.offSiteLabel.toLowerCase()}` : ''}.`,
    }
  if (view.result === 'OTHER_INSTALLATION')
    return {
      tone: 'danger',
      text: `Serial ${view.serialNumber} thuộc công trình khác. Không xử lý thiết bị này ở đây.`,
    }
  return {
    tone: 'warn',
    text: `Serial ${view.serialNumber} chưa có trong hệ thống. Thiết bị trong lô ghi theo số lượng thì tách khỏi lô.`,
  }
}

export function DeviceCheckPanel({ visit }: { visit: TechnicianVisitView }) {
  const check = useCheckSerialMutation()
  const identify = useIdentifyDeviceMutation()
  const [serial, setSerial] = useState('')
  const [splitting, setSplitting] = useState(false)
  const lots = identifiableLots(visit.assets)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!serial.trim()) return
    check.mutate({ visitId: visit.visitId, serialNumber: serial.trim() })
  }

  const result = check.data ? checkResult(check.data) : null
  return (
    <Panel>
      <PanelHeader
        title="Kiểm serial thiết bị"
        action={
          lots.length > 0 && (
            <Button icon="call_split" size="sm" variant="soft" onClick={() => setSplitting(true)}>
              Tách thiết bị khỏi lô
            </Button>
          )
        }
      />
      <PanelBody className="space-y-3">
        <form noValidate onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <Field label="Serial trên tem" htmlFor="serial-check" className="min-w-0 grow sm:max-w-sm">
            <Input
              id="serial-check"
              maxLength={SERIAL_MAX}
              autoComplete="off"
              value={serial}
              onChange={(e) => setSerial(e.target.value)}
            />
          </Field>
          <Button type="submit" icon="search" variant="info" disabled={check.isPending || !serial.trim()}>
            {check.isPending ? 'Đang kiểm…' : 'Kiểm'}
          </Button>
        </form>
        {check.isError && <Notice tone="danger">{errorMessage(check.error)}</Notice>}
        {result && <Notice tone={result.tone}>{result.text}</Notice>}
      </PanelBody>
      {splitting && (
        <SerialPhotosDialog
          title="Tách thiết bị khỏi lô"
          intro="Ghi serial thật của một thiết bị trong lô. Số thiết bị của công trình không đổi."
          choices={lots.map((lot) => ({ value: lot.assetId, label: assetName(lot) }))}
          choiceLabel="Lô"
          submitLabel="Ghi serial"
          icon="call_split"
          onSubmit={async (draft, lotAssetId) => {
            const done = await identify.mutateAsync({ visitId: visit.visitId, lotAssetId, draft })
            toast.success(`Đã tách thiết bị serial ${done.device.serialNumber ?? draft.serial.trim()} khỏi lô.`)
          }}
          onClose={() => setSplitting(false)}
        />
      )}
    </Panel>
  )
}
