import { useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/stitch-ui/Icon'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Field, Textarea } from '@/components/common/ui/field'
import { missingAssetsText, missingAssetTypes, missingFromDetails } from '@/features/installations/assetForm'
import { assetTypeLabel } from '@/features/installations/installationDisplay'
import {
  contractDifferencesText,
  quantityExceededText,
  unidentifiedAssets,
  unidentifiedFromDetails,
  unidentifiedText,
  type TypeCoverage,
} from '@/features/installations/serialRules'
import { equipmentMismatch, roundEvidenceCount } from '@/features/installations/technicianInstallationDisplay'
import { useReportCompletionMutation } from '@/hooks/useTechnicianInstallations'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { InstallationTechnicianView } from '@/types/res/technicianInstallationsRes'

/** Giới hạn của backend sau khi bỏ khoảng trắng đầu cuối */
const REPORT_MAX = 8000

/** "Đã ghi 15 tấm pin, hợp đồng cho phép 12"; null khi không loại nào vượt */
function overCountText(coverage: readonly TypeCoverage[]) {
  const over = coverage.filter((c) => c.over > 0)
  if (over.length === 0) return null
  return `${over
    .map(
      (c) => `đã ghi ${c.registered} ${assetTypeLabel(c.assetType).toLowerCase()}, hợp đồng cho phép ${c.contracted}`,
    )
    .join('; ')}. Xoá hoặc sửa giảm dòng ghi nhầm trước khi gửi.`.replace(/^./, (c) => c.toUpperCase())
}

// Báo cáo hoàn thành gửi để khách nghiệm thu trong ứng dụng. Backend (0ff75df) bắt buộc: ảnh của lượt hiện tại; khi công trình
// yêu cầu, có tấm pin và inverter; thiết bị khác hợp đồng đã được quản lý duyệt; không vượt số tấm pin / inverter của hợp đồng;
// mọi tấm pin, inverter có serial riêng (lô đếm theo số lượng chỉ là tạm). Thiếu gì thì khoá nút và ghi rõ; backend vẫn kiểm lại.
// Gửi xong công trình chờ khách nghiệm thu; kỹ thuật viên không tự đánh dấu hoàn tất, không nghiệm thu thay khách
export function CompletionReportForm({
  view,
  coverage = [],
  signedEquipment = false,
  onSerialsRequired,
}: {
  view: InstallationTechnicianView
  /** Hợp đồng có thiết bị đã ký: không bắt có tấm pin + inverter, chỉ kiểm lắp đúng thiết bị đã ký (backend 75ce204) */
  signedEquipment?: boolean
  /** Số tấm pin / inverter theo hợp đồng so với đã ghi */
  coverage?: readonly TypeCoverage[]
  /** Backend báo các dòng còn thiếu serial: trang đánh dấu các dòng đó ở bảng thiết bị */
  onSerialsRequired?: (assetIds: string[]) => void
}) {
  const report = useReportCompletionMutation()
  const [text, setText] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const photos = roundEvidenceCount(view)
  const missing = missingAssetTypes(view, signedEquipment)
  const blocked = equipmentMismatch(view)
  const unidentified = unidentifiedText(unidentifiedAssets(view.assets), assetTypeLabel)
  const overCount = overCountText(coverage)
  const length = text.trim().length

  function review() {
    if (!length) {
      setError('Ghi nội dung báo cáo: đã lắp những gì, đã vận hành thử chưa, còn lưu ý gì cho khách.')
      return
    }
    setError(null)
    setConfirming(true)
  }

  async function send() {
    if (report.isPending) return
    try {
      await report.mutateAsync({ id: view.projectId, report: text.trim(), revision: view.revision })
      setConfirming(false)
      toast.success('Đã gửi báo cáo. Công trình chờ khách nghiệm thu trong ứng dụng.')
    } catch (e) {
      setConfirming(false)
      if (isApiError(e) && e.code === 'INSTALLATION_SERIALS_REQUIRED') {
        const entries = unidentifiedFromDetails(e.details)
        onSerialsRequired?.(entries.map((u) => u.assetId))
        const what = unidentifiedText(entries, assetTypeLabel)
        return setError(
          what ? `${what}. Đổi các lô được đánh dấu ở bảng thiết bị sang serial rồi gửi lại.` : errorMessage(e),
        )
      }
      if (isApiError(e) && e.code === 'INSTALLATION_ASSET_QUANTITY_EXCEEDED')
        return setError(quantityExceededText(e.details, assetTypeLabel) ?? errorMessage(e))
      if (isApiError(e) && e.code === 'INSTALLATION_CONTRACTED_EQUIPMENT_MISMATCH')
        return setError(contractDifferencesText(e.details, assetTypeLabel) ?? errorMessage(e))
      const lacking = isApiError(e) && e.code === 'INSTALLATION_ASSETS_REQUIRED' ? missingFromDetails(e.details) : []
      setError(missingAssetsText(lacking) ?? errorMessage(e))
    }
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-1 text-body text-fg-2">
        <li>
          {photos > 0
            ? `Đã có ${photos} ảnh của lượt ${view.currentRound}.`
            : `Chưa có ảnh nào của lượt ${view.currentRound} trên hệ thống. Ở khối "Ảnh lắp đặt", chọn ảnh rồi bấm "Tải lên" mới gửi được báo cáo.`}
        </li>
        {view.requiresPanelAndInverterAssets !== false && !signedEquipment && (
          <li>{missingAssetsText(missing) ?? 'Đã ghi tấm pin và inverter.'}</li>
        )}
        {unidentified ? (
          <li className="font-medium text-warn">
            {unidentified}.{' '}
            <a className="ui-link" href="#installed-devices">
              Đổi lô sang serial
            </a>
          </li>
        ) : (
          view.assets.some((a) => a.assetType === 'PANEL' || a.assetType === 'INVERTER') && (
            <li>Mọi tấm pin, inverter đã có serial.</li>
          )
        )}
        {overCount && <li className="font-medium text-warn">{overCount}</li>}
        {blocked && (
          <li>
            Thiết bị đã ghi chưa khớp hợp đồng đã ký. Thiết bị đã ký không đổi được: sửa hoặc xoá dòng khác hợp đồng,
            ghi đúng sản phẩm và số lượng rồi gửi báo cáo.
          </li>
        )}
      </ul>
      <Field
        label="Nội dung báo cáo"
        htmlFor="completion-report"
        hint={`${length.toLocaleString('vi-VN')}/${REPORT_MAX.toLocaleString('vi-VN')} ký tự`}
        required
      >
        <Textarea
          id="completion-report"
          rows={5}
          maxLength={REPORT_MAX}
          aria-required
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
        />
      </Field>
      <span className="flex flex-wrap items-center gap-3">
        <Button
          icon="send"
          variant="primary"
          disabled={
            photos === 0 ||
            missing.length > 0 ||
            blocked ||
            Boolean(unidentified) ||
            Boolean(overCount) ||
            report.isPending
          }
          onClick={review}
        >
          Gửi báo cáo hoàn thành
        </Button>
        {error && (
          <span className="flex items-center gap-1.5 text-body font-medium text-danger" role="alert">
            <Icon name="error" className="shrink-0 text-[20px]" />
            {error}
          </span>
        )}
      </span>

      <ModalDialog open={confirming} onOpenChange={setConfirming} dismissible={!report.isPending}>
        <DialogTitle>Gửi báo cáo hoàn thành?</DialogTitle>
        <p className="mt-2 text-body text-fg-2">
          Sau khi gửi, bạn không thêm ảnh hay thiết bị được nữa, trừ khi quản lý trả về làm lại.
        </p>
        <DialogFooter>
          <Button icon="close" variant="secondary" disabled={report.isPending} onClick={() => setConfirming(false)}>
            Huỷ
          </Button>
          <Button icon="send" variant="primary" disabled={report.isPending} onClick={() => void send()}>
            {report.isPending ? 'Đang gửi…' : 'Gửi báo cáo'}
          </Button>
        </DialogFooter>
      </ModalDialog>
    </div>
  )
}
