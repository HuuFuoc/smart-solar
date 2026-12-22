import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { DISASTER_TYPES } from '@/common/afterSales'
import { Button } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { DateField, Field, Input, Select, Textarea, TimeSelect } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import {
  activeDisasterTerms,
  disasterTypesOf,
  FAULT_DESCRIPTION_MAX,
  faultDescriptionError,
  fullContractTerm,
  incidentTimeError,
  needsDamagedPanel,
  parseTimeText,
  termCoveringPanel,
  TIME_TEXT_ERROR,
} from '@/features/after-sales/customerServiceRules'
import { assetName, equipmentWarrantyText } from '@/features/after-sales/serviceDisplay'
import { formatMoment, todayVn, vnTimestamp } from '@/features/scheduling/schedulingDisplay'
import { useCreateFaultMutation } from '@/hooks/useCustomerServiceRequests'
import { ROUTES, withId } from '@/routes/paths'
import { errorMessage } from '@/services/api/errors'
import type { InstalledAssetView, SubscriptionView } from '@/types/res/customerAfterSalesRes'

// Khách báo lỗi trên công trình đã bàn giao. Gửi xong mở trang yêu cầu để theo dõi. Lỗi do thiên tai không bắt chọn tấm pin bị hư
// hại: kỹ thuật viên xác định thiết bị khi kiểm tra; thiết bị nghi bị lỗi (nếu khách chọn) gửi làm `suspectedAssetId`. Backend xét hỗ
// trợ: gói cả công trình và gói bảo vệ toàn bộ tấm pin (1cc8805) không cần tấm pin; gói cũ chỉ bảo vệ một số tấm mà không có tấm thì
// yêu cầu hỗ trợ là không đủ điều kiện. Hệ thống tự xét hỗ trợ sau khi kỹ thuật viên kiểm tra; gửi báo lỗi không phải là đã được hỗ trợ

export function ReportFaultDialog({
  open,
  projectId,
  assets,
  subscriptions,
  onClose,
}: {
  open: boolean
  projectId: string
  assets: InstalledAssetView[]
  subscriptions: SubscriptionView[]
  onClose: () => void
}) {
  const create = useCreateFaultMutation()
  return (
    <ModalDialog
      open={open}
      onOpenChange={(next) => !next && !create.isPending && onClose()}
      dismissible={!create.isPending}
      aria-label="Báo lỗi"
      className="max-w-lg"
    >
      <FaultForm
        projectId={projectId}
        assets={assets}
        disasterTerms={activeDisasterTerms(subscriptions)}
        create={create}
        onClose={onClose}
      />
    </ModalDialog>
  )
}

function FaultForm({
  projectId,
  assets,
  disasterTerms,
  create,
  onClose,
}: {
  projectId: string
  assets: InstalledAssetView[]
  disasterTerms: SubscriptionView[]
  create: ReturnType<typeof useCreateFaultMutation>
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [description, setDescription] = useState('')
  const [assetId, setAssetId] = useState('')
  const [disasterType, setDisasterType] = useState('')
  const [incidentDate, setIncidentDate] = useState('')
  const [incidentTime, setIncidentTime] = useState('')
  // Chữ trong ô tự nhập giờ; giờ gửi đi luôn là incidentTime, chung với ô chọn giờ
  const [timeText, setTimeText] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [incidentError, setIncidentError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Kỳ gói có thể hết khi form đang mở (dữ liệu tải lại khi quay về trang): lúc đó gửi như lỗi thường
  const disasterTerm = disasterTerms[0]
  const disaster = disasterTerm ? disasterType : ''
  // Mốc bảo vệ để báo trước: kỳ cả công trình; với kỳ theo tấm pin là kỳ đang bảo vệ thiết bị đã chọn, hoặc kỳ bảo vệ toàn bộ tấm
  // pin (không xác định được kỳ thì để backend xét)
  const covering = assetId ? termCoveringPanel(disasterTerms, assetId) : null
  const coverageStartsAt = needsDamagedPanel(disasterTerms)
    ? (covering?.coverageStartsAt ?? fullContractTerm(disasterTerms, assets)?.coverageStartsAt ?? null)
    : (disasterTerm?.coverageStartsAt ?? null)

  /**
   * Gõ xong thì đọc giờ và viết lại cho đúng dạng; gõ sai thì bỏ giờ cũ để không gửi nhầm giờ khách không thấy. Lỗi báo lúc gửi, không
   * báo ở đây: thêm bớt dòng lỗi lúc rời ô làm nút Gửi nhảy chỗ, hụt cú bấm
   */
  function commitTimeText() {
    const time = parseTimeText(timeText)
    setIncidentTime(time ?? '')
    if (time) setTimeText(time)
  }

  async function submit() {
    const incidentAt = incidentDate && incidentTime ? vnTimestamp(incidentDate, incidentTime) : ''
    const descriptionProblem = faultDescriptionError(description, null)
    const timeProblem = timeText.trim() && !incidentTime ? TIME_TEXT_ERROR : null
    const incidentProblem = disaster ? (timeProblem ?? incidentTimeError(incidentAt, coverageStartsAt)) : null
    setFieldError(descriptionProblem)
    setIncidentError(incidentProblem)
    if (descriptionProblem || incidentProblem) return
    setError(null)
    try {
      const request = await create.mutateAsync({
        projectId,
        description: description.trim(),
        suspectedAssetId: assetId || null,
        disasterType: disaster || null,
        incidentOccurredAt: disaster ? incidentAt : null,
      })
      toast.success('Đã gửi báo lỗi. Smart Solar sẽ xếp kỹ thuật viên tới kiểm tra.')
      onClose()
      void navigate(withId(ROUTES.customer.afterSalesRequest, request.requestId))
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <>
      <DialogTitle>Báo lỗi</DialogTitle>
      <p className="mt-2 text-body text-fg-2">
        Kỹ thuật viên sẽ tới kiểm tra. Lỗi trong bảo hành không tính tiền; phần tính tiền có báo giá để bạn duyệt trước.
      </p>
      <div className="mt-4 space-y-4">
        <Field
          label="Mô tả lỗi"
          htmlFor="fault-description"
          hint="Bạn thấy gì, từ khi nào, đèn báo hay mã lỗi trên inverter nếu có."
          error={fieldError ?? undefined}
          required
        >
          <Textarea
            id="fault-description"
            rows={4}
            maxLength={FAULT_DESCRIPTION_MAX}
            aria-required
            aria-invalid={fieldError ? true : undefined}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        {assets.length > 0 && (
          <Field
            label="Thiết bị nghi bị lỗi"
            htmlFor="fault-asset"
            optional
            hint={(() => {
              const picked = assets.find((asset) => asset.assetId === assetId)
              return picked ? `${equipmentWarrantyText(picked)}.` : undefined
            })()}
          >
            <Select id="fault-asset" value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">Không rõ</option>
              {assets.map((asset) => (
                <option key={asset.assetId} value={asset.assetId}>
                  {assetName(asset)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {disasterTerm && (
          <Field
            label="Lỗi do thiên tai"
            htmlFor="fault-disaster"
            hint={
              !needsDamagedPanel(disasterTerms) && disasterTerm.coverageStartsAt
                ? `Bảo vệ từ ${formatMoment(disasterTerm.coverageStartsAt)}.`
                : undefined
            }
          >
            <Select id="fault-disaster" value={disasterType} onChange={(e) => setDisasterType(e.target.value)}>
              <option value="">Không</option>
              {disasterTypesOf(disasterTerms).map((type) => (
                <option key={type} value={type}>
                  {DISASTER_TYPES[type] ?? type}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {disaster && (
          <Field
            label="Xảy ra lúc"
            htmlFor="fault-incident-date"
            required
            error={incidentError ?? undefined}
            hint="Chọn giờ có sẵn hoặc tự gõ giờ, vd 14:35. Hệ thống tự xét hỗ trợ theo gói sau khi kỹ thuật viên kiểm tra; gửi báo lỗi chưa phải là đã được hỗ trợ."
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
              <DateField
                className="col-span-2 sm:col-span-1"
                id="fault-incident-date"
                label="Ngày xảy ra"
                value={incidentDate}
                max={todayVn()}
                aria-required
                aria-invalid={incidentError ? true : undefined}
                onChange={setIncidentDate}
              />
              <TimeSelect
                aria-label="Giờ xảy ra"
                aria-required
                aria-invalid={incidentError ? true : undefined}
                emptyLabel="Giờ"
                value={incidentTime}
                onChange={(time) => {
                  setIncidentTime(time)
                  setTimeText(time)
                  setIncidentError(null)
                }}
              />
              <Input
                aria-label="Tự nhập giờ xảy ra"
                aria-invalid={incidentError ? true : undefined}
                autoComplete="off"
                maxLength={7}
                placeholder="vd 14:35"
                value={timeText}
                onChange={(e) => {
                  setTimeText(e.target.value)
                  setIncidentError(null)
                }}
                onBlur={commitTimeText}
              />
            </div>
          </Field>
        )}
      </div>
      {error && (
        <div role="alert" className="mt-4">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <DialogFooter>
        <Button icon="close" variant="secondary" disabled={create.isPending} onClick={onClose}>
          Đóng
        </Button>
        <Button icon="report" variant="danger-solid" disabled={create.isPending} onClick={() => void submit()}>
          {create.isPending ? 'Đang gửi…' : 'Gửi báo lỗi'}
        </Button>
      </DialogFooter>
    </>
  )
}
