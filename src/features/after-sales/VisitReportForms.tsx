import { useState } from 'react'
import { Button } from '@/components/common/ui/button'
import { FormActions } from '@/components/common/ui/form-actions'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/common/ui/field'
import { Notice } from '@/components/common/ui/lists'
import { FaultFields, withAssets } from '@/features/after-sales/FaultFields'
import { assetName } from '@/features/after-sales/serviceDisplay'
import { assetMatchesProductType } from '@/features/installations/assetForm'
import { useCatalogPickerQuery } from '@/hooks/useProducts'
import {
  approvedReplacements,
  emptyItemDraft,
  faultErrors,
  inspectionBody,
  inspectionError,
  isReplacementItem,
  itemAssetIds,
  ITEM_DESCRIPTION_MAX,
  ITEM_DIAGNOSIS_MAX,
  ITEM_PARTS_MAX,
  REPLACEMENT_FIELD_MAX,
  REPORT_MAX,
  replaceableAssets,
  replacementDeviceRequiredItems,
  replacementDeviceRequiredText,
  replacementDraftErrors,
  replacementsMissing,
  replacementsWithoutWork,
  reportedItemIds,
  replacementsBody,
  replacementsLeft,
  stayOnSiteAfter,
  stayOnSiteBlocked,
  type ItemDraft,
  type WorkReplacementDraft,
} from '@/features/after-sales/technicianVisitRules'
import { ContractConfirmDialog } from '@/features/contracts/ContractConfirmDialog'
import { formatTime } from '@/features/scheduling/schedulingDisplay'
import { useActiveFaultsQuery, useWarrantyContextQuery } from '@/hooks/useStructuredAfterSales'
import { useInspectionReportMutation, useWorkReportMutation } from '@/hooks/useTechnicianAfterSales'
import { errorMessage, isApiError } from '@/services/api/errors'
import type { TechnicianVisitView } from '@/types/res/technicianAfterSalesRes'

// Báo cáo cuối buổi hẹn của kỹ thuật viên. Backend bắt có ít nhất một ảnh của buổi này trước khi nhận báo cáo

function ErrorNotice({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div role="alert">
      <Notice tone="danger">{message}</Notice>
    </div>
  )
}

// Buổi kiểm tra: không phát hiện lỗi, hoặc liệt kê từng hạng mục hỏng để hệ thống xét bảo hành. Có hạng mục thì kỹ thuật viên chọn
// ở lại công trình (stayOnSite): buổi và khung giờ còn giữ; hạng mục được bảo hành (hoặc khách trả kịp phần phải trả) thì bấm
// "Bắt đầu làm" ngay trong buổi này, không phải hẹn buổi khác
export function InspectionReportForm({ visit }: { visit: TechnicianVisitView }) {
  const send = useInspectionReportMutation()
  const faults = useActiveFaultsQuery()
  const [report, setReport] = useState('')
  const [noFault, setNoFault] = useState(false)
  const [stayOnSite, setStayOnSite] = useState(false)
  const [items, setItems] = useState<ItemDraft[]>(() => [{ ...emptyItemDraft(), assetIds: [] }])
  const [confirming, setConfirming] = useState(false)
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Đổi hạng mục thì tính lại ô ở lại công trình: chọn sửa tại công trình thì tự đánh dấu, chỉ mang đi sửa / thay thiết bị thì bỏ
  const changeItems = (next: ItemDraft[]) => {
    setItems(next)
    setStayOnSite((stay) => stayOnSiteAfter(items, next, stay))
  }
  const setItem = (index: number, change: Partial<ItemDraft>) =>
    changeItems(items.map((item, i) => (i === index ? { ...item, ...change } : item)))
  const stayBlocked = stayOnSiteBlocked(items)

  const draft = { report, noFault, stayOnSite, items }
  const body = inspectionBody(draft)
  // Thiết bị đã chọn ở hạng mục nào: một thiết bị chỉ ghi ở một hạng mục
  const takenBy = new Map(items.flatMap((item, index) => itemAssetIds(item).map((id) => [id, index] as const)))
  // Bỏ thiết bị có thể bỏ luôn cách sửa cần thiết bị (withAssets), nên cũng đi qua changeItems
  const toggleAsset = (index: number, assetId: string, on: boolean) =>
    changeItems(
      items.map((item, i) => {
        if (i !== index) return item
        const ids = itemAssetIds(item).filter((id) => id !== assetId)
        const chosen = on ? [...ids, assetId] : ids
        return { ...item, ...withAssets(item, chosen, visit.assets, faults.data), assetId: '', assetIds: chosen }
      }),
    )

  function ask() {
    setChecked(true)
    const problem = inspectionError(draft)
    setError(problem)
    if (!problem) setConfirming(true)
  }

  return (
    <div className="space-y-4">
      <Field label="Kết quả kiểm tra" htmlFor="inspection-report" required>
        <Textarea
          id="inspection-report"
          rows={4}
          maxLength={REPORT_MAX}
          value={report}
          onChange={(e) => setReport(e.target.value)}
        />
      </Field>
      <Checkbox
        label="Không phát hiện lỗi"
        description="Hệ thống chạy bình thường, không cần sửa gì."
        checked={noFault}
        onChange={(e) => setNoFault(e.target.checked)}
      />
      {!noFault && (
        <div className="space-y-4">
          <p className="text-body font-medium text-fg">Hạng mục hỏng</p>
          {items.map((item, index) => (
            <div key={index} className="space-y-3 rounded-container border border-line p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-body text-fg-2">Hạng mục {index + 1}</p>
                {items.length > 1 && (
                  <Button
                    size="sm"
                    variant="danger"
                    icon="delete"
                    onClick={() => changeItems(items.filter((_, i) => i !== index))}
                  >
                    Bỏ
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Tên hạng mục" htmlFor={`item-description-${index}`} required>
                  <Input
                    id={`item-description-${index}`}
                    maxLength={ITEM_DESCRIPTION_MAX}
                    placeholder="Vd: Thay quạt tản nhiệt inverter"
                    value={item.description}
                    onChange={(e) => setItem(index, { description: e.target.value })}
                  />
                </Field>
                <Field label="Chẩn đoán" htmlFor={`item-diagnosis-${index}`} required>
                  <Input
                    id={`item-diagnosis-${index}`}
                    maxLength={ITEM_DIAGNOSIS_MAX}
                    value={item.diagnosis}
                    onChange={(e) => setItem(index, { diagnosis: e.target.value })}
                  />
                </Field>
                <Field label="Vật tư cần" htmlFor={`item-parts-${index}`} className="sm:col-span-2">
                  <Input
                    id={`item-parts-${index}`}
                    maxLength={ITEM_PARTS_MAX}
                    value={item.requiredParts}
                    onChange={(e) => setItem(index, { requiredParts: e.target.value })}
                  />
                </Field>
                {visit.assets.length > 0 && (
                  <fieldset className="sm:col-span-2">
                    <legend className="text-body font-medium text-fg">Thiết bị bị lỗi</legend>
                    <p className="tnum mt-1 text-meta text-fg-2">
                      {itemAssetIds(item).length === 0
                        ? 'Chưa chọn thiết bị nào, hạng mục không gắn thiết bị.'
                        : `Đã chọn ${itemAssetIds(item).length} thiết bị, mỗi thiết bị thành một dòng để hệ thống xét bảo hành.`}
                    </p>
                    <ul className="mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-control border border-line px-3">
                      {visit.assets.map((asset) => {
                        const owner = takenBy.get(asset.assetId)
                        const elsewhere = owner !== undefined && owner !== index
                        return (
                          <li key={asset.assetId} className="py-2">
                            <Checkbox
                              label={assetName(asset)}
                              description={
                                elsewhere
                                  ? `Đã chọn ở hạng mục ${owner + 1}`
                                  : asset.positionCode
                                    ? `Vị trí ${asset.positionCode}`
                                    : undefined
                              }
                              checked={owner === index}
                              disabled={elsewhere}
                              onChange={(e) => toggleAsset(index, asset.assetId, e.target.checked)}
                            />
                          </li>
                        )
                      })}
                    </ul>
                  </fieldset>
                )}
              </div>
              <FaultFields
                idPrefix={`item-${index}`}
                visitId={visit.visitId}
                draft={item}
                assetIds={itemAssetIds(item)}
                assets={visit.assets}
                errors={checked ? faultErrors(item) : {}}
                disabled={send.isPending}
                hasParts={Boolean(item.requiredParts.trim())}
                onChange={(change) => setItem(index, change)}
              />
            </div>
          ))}
          <Button
            variant="soft"
            size="sm"
            icon="add"
            onClick={() => setItems((all) => [...all, { ...emptyItemDraft(), assetIds: [] }])}
          >
            Thêm hạng mục
          </Button>
          <Checkbox
            label="Ở lại công trình để bắt đầu làm luôn"
            description={
              stayBlocked
                ? 'Không chọn được: hạng mục mang đi sửa hoặc thay thiết bị không làm xong ngay trong buổi này. Có hạng mục sửa tại công trình thì chọn được.'
                : `Giữ buổi hẹn tới ${formatTime(visit.endsAt)}. Hạng mục được bảo hành, hoặc khách trả kịp phần phải trả, thì bấm Bắt đầu làm ngay trong buổi này.`
            }
            checked={stayOnSite && !stayBlocked}
            disabled={stayBlocked}
            onChange={(e) => setStayOnSite(e.target.checked)}
          />
        </div>
      )}
      <ErrorNotice message={error} />
      <FormActions>
        <Button icon="send" variant="primary" disabled={send.isPending} onClick={ask}>
          Gửi kết quả kiểm tra
        </Button>
      </FormActions>
      {confirming && (
        <ContractConfirmDialog
          title="Gửi kết quả kiểm tra?"
          confirmLabel="Gửi"
          icon="send"
          successText={
            body.stayOnSite
              ? 'Đã gửi kết quả kiểm tra. Chờ tại công trình: hạng mục được phép làm thì bấm Bắt đầu làm.'
              : 'Đã gửi kết quả kiểm tra.'
          }
          formatError={errorMessage}
          run={() => send.mutateAsync({ visitId: visit.visitId, body })}
          onClose={() => setConfirming(false)}
        >
          <p>{noFault ? 'Không phát hiện lỗi.' : `${body.items?.length ?? 0} hạng mục hỏng.`}</p>
        </ContractConfirmDialog>
      )}
    </div>
  )
}

type ResultDraft = { workResult: string; partsUsed: string }

// Khoá vẽ của dòng thiết bị thay thế (không gửi đi)
let replacementKey = 0
const emptyReplacement = (): WorkReplacementDraft => ({
  key: `replacement-${++replacementKey}`,
  replacedAssetId: '',
  choice: '',
  manufacturer: '',
  model: '',
  serialNumber: '',
  specifications: '',
})

/**
 * Buổi sửa, bảo trì, làm lại: việc đã làm và kết quả từng hạng mục được phép làm. Hạng mục có thiết bị đang mang đi sửa
 * báo kết quả ở buổi lắp lại; phiếu nhận còn chờ khách xác nhận thì chưa gửi được. Thiết bị thay thế (không bắt buộc, nhiều
 * thiết bị một lần, backend 5c63168): thiết bị mới chờ khách nghiệm thu, nghiệm thu xong mới hoạt động và thiết bị cũ mới thành
 * đã thay; web không tự đổi trạng thái hay serial nào
 */
export function WorkReportForm({
  visit,
  offSite = new Set(),
  repairedOffSite = new Set(),
  blocked = false,
}: {
  visit: TechnicianVisitView
  offSite?: Set<string>
  /** Hạng mục có thiết bị mang đi sửa được, đã lắp lại: thay thiết bị không cần thiết bị mới */
  repairedOffSite?: Set<string>
  blocked?: boolean
}) {
  const send = useWorkReportMutation()
  const allowed = visit.items.filter((i) => i.status === 'AUTHORIZED')
  const authorized = allowed.filter((i) => !offSite.has(i.itemId))
  const away = allowed.length - authorized.length
  const [report, setReport] = useState('')
  const [results, setResults] = useState<Record<string, ResultDraft>>({})
  // Hạng mục đã làm xong trong buổi này; chưa đánh dấu thì không gửi, hạng mục giữ nguyên chờ buổi sau
  const [done, setDone] = useState<Record<string, boolean>>({})
  const reported = reportedItemIds(
    authorized.map((i) => i.itemId),
    done,
  )
  const unfinished = authorized.length - reported.length
  const [findingNote, setFindingNote] = useState('')
  const [replacements, setReplacements] = useState<WorkReplacementDraft[]>([])
  const [replacementErrors, setReplacementErrors] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Hạng mục backend báo thiếu thiết bị thay thế (409 AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED): đánh dấu ở dòng hạng mục, giữ bản nháp
  const [needsDevice, setNeedsDevice] = useState<Set<string>>(() => new Set())
  // Chỉ thay thiết bị của hạng mục được phép thay (cách sửa thay thiết bị đã chốt, hoặc hạng mục cũ đã được làm); chưa đọc được thì chưa
  // thay được thiết bị nào
  const context = useWarrantyContextQuery(visit.visitId)
  const replaceable = approvedReplacements(replaceableAssets(visit.assets), context.data?.items ?? [])
  // Thay ở báo cáo trước, đang chờ khách nghiệm thu
  const waitingAcceptance = visit.assets.filter((a) => a.status === 'PENDING_ACCEPTANCE' && a.replacesAssetId)
  const setReplacement = (key: string, change: Partial<WorkReplacementDraft>) =>
    setReplacements((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)))
  // Thiết bị mới chọn từ danh mục: sản phẩm đang bán cùng loại với thiết bị cũ, có hãng và mẫu
  const catalog = useCatalogPickerQuery()
  const productsFor = (assetType: string) =>
    (catalog.data?.items ?? []).filter(
      (p): p is typeof p & { id: string; brand: string } =>
        Boolean(p.id && p.brand?.trim() && (p.model?.trim() || p.name?.trim())) &&
        (!p.status || p.status.trim().toUpperCase() === 'ACTIVE') &&
        assetMatchesProductType(assetType, p.productType),
    )
  /** Đổi ô chọn thiết bị mới: chép hãng, mẫu của thiết bị cũ hoặc của sản phẩm danh mục */
  function choose(r: WorkReplacementDraft, choice: string, oldAssetId = r.replacedAssetId) {
    const old = visit.assets.find((a) => a.assetId === oldAssetId)
    if (choice === 'same' && old)
      return setReplacement(r.key, {
        replacedAssetId: oldAssetId,
        choice,
        manufacturer: old.manufacturer,
        model: old.model,
      })
    const product = old ? productsFor(old.assetType).find((p) => p.id === choice) : undefined
    setReplacement(r.key, {
      replacedAssetId: oldAssetId,
      choice: product ? choice : '',
      manufacturer: product?.brand.trim() ?? '',
      model: (product?.model?.trim() || product?.name?.trim()) ?? '',
    })
  }

  const resultOf = (itemId: string) => results[itemId] ?? { workResult: '', partsUsed: '' }
  const setResult = (itemId: string, change: Partial<ResultDraft>) =>
    setResults((all) => ({ ...all, [itemId]: { ...resultOf(itemId), ...change } }))

  function ask() {
    if (!report.trim()) return setError('Ghi việc bạn đã làm.')
    const problems = replacementDraftErrors(replacements, visit.assets)
    for (const key of replacementsWithoutWork(replacements, context.data?.items ?? [], reported))
      problems[key] ??= 'Đánh dấu Đã làm xong ở hạng mục thay thiết bị cũ này trước khi ghi thiết bị thay thế.'
    setReplacementErrors(problems)
    if (Object.keys(problems).length > 0) return setError('Kiểm tra lại các dòng thiết bị thay thế.')
    const missing = replacementsMissing(
      reported,
      context.data?.items ?? [],
      replacements,
      visit.assets,
      repairedOffSite,
    )
    if (missing.length > 0)
      return setError(
        `Hạng mục thay thiết bị cần ghi thiết bị mới: ${missing
          .map((a) => `${a.manufacturer} ${a.model}${a.serialNumber ? ` serial ${a.serialNumber}` : ''}`)
          .join(
            '; ',
          )}. Bấm Thêm thiết bị thay thế, chọn thiết bị cũ này và ghi hãng, mẫu, serial của thiết bị mới. Chưa thay được thì bỏ đánh dấu Đã làm xong: hạng mục giữ chờ buổi sau.`,
      )
    setError(null)
    setNeedsDevice(new Set())
    setConfirming(true)
  }

  // Lỗi thì không mất gì đã nhập: form giữ nguyên, hạng mục thiếu thiết bị được đánh dấu để sửa rồi gửi lại
  const formatSubmitError = (e: unknown) => {
    if (isApiError(e) && e.code === 'AFTER_SALES_REPLACEMENT_DEVICE_REQUIRED') {
      const missing = replacementDeviceRequiredItems(e.details)
      setNeedsDevice(new Set(missing.map((m) => m.itemId)))
      return replacementDeviceRequiredText(missing)
    }
    return errorMessage(e)
  }

  const submit = () =>
    send.mutateAsync({
      visitId: visit.visitId,
      body: {
        report: report.trim(),
        results: authorized
          .filter((item) => reported.includes(item.itemId))
          .map((item) => ({
            itemId: item.itemId,
            workResult: resultOf(item.itemId).workResult.trim() || null,
            partsUsed: resultOf(item.itemId).partsUsed.trim() || null,
          })),
        replacements: replacementsBody(replacements),
        findingNote: findingNote.trim() || null,
      },
    })

  return (
    <div className="space-y-4">
      <Field label="Việc đã làm" htmlFor="work-report" required>
        <Textarea
          id="work-report"
          rows={4}
          maxLength={REPORT_MAX}
          value={report}
          onChange={(e) => setReport(e.target.value)}
        />
      </Field>
      {authorized.length > 0 && (
        <ul className="divide-y divide-line">
          {authorized.map((item) => {
            const diagnosis = context.data?.items.find((i) => i.itemId === item.itemId)
            const swap = diagnosis ? isReplacementItem(diagnosis) && !repairedOffSite.has(item.itemId) : false
            return (
              <li key={item.itemId} className="space-y-3 py-4 first:pt-0">
                <p className="text-title font-semibold text-fg">{item.description}</p>
                <Checkbox
                  label="Đã làm xong hạng mục này"
                  description={swap ? 'Thay thiết bị: chỉ đánh dấu khi đã ghi thiết bị thay thế bên dưới.' : undefined}
                  checked={done[item.itemId] === true}
                  disabled={send.isPending}
                  onChange={(e) => {
                    setDone((all) => ({ ...all, [item.itemId]: e.target.checked }))
                    setNeedsDevice((all) => {
                      const next = new Set(all)
                      next.delete(item.itemId)
                      return next
                    })
                  }}
                />
                {needsDevice.has(item.itemId) && (
                  <p className="text-meta text-danger" role="alert">
                    Chưa có thiết bị thay thế cho hạng mục này. Thêm thiết bị thay thế, hoặc bỏ đánh dấu Đã làm xong.
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Kết quả" htmlFor={`result-${item.itemId}`}>
                    <Input
                      id={`result-${item.itemId}`}
                      maxLength={2000}
                      value={resultOf(item.itemId).workResult}
                      onChange={(e) => setResult(item.itemId, { workResult: e.target.value })}
                    />
                  </Field>
                  <Field label="Vật tư đã dùng" htmlFor={`parts-${item.itemId}`}>
                    <Input
                      id={`parts-${item.itemId}`}
                      maxLength={1000}
                      value={resultOf(item.itemId).partsUsed}
                      onChange={(e) => setResult(item.itemId, { partsUsed: e.target.value })}
                    />
                  </Field>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {away > 0 && (
        <p className="text-body text-fg-2">
          {away} hạng mục có thiết bị đang mang đi sửa: báo kết quả khi lắp lại ở buổi sau.
        </p>
      )}
      {(replaceable.length > 0 || waitingAcceptance.length > 0) && (
        <fieldset className="space-y-3">
          <legend className="text-body font-medium text-fg">
            Thiết bị thay thế <span className="font-normal text-fg-2">(không bắt buộc)</span>
          </legend>
          {waitingAcceptance.length > 0 && (
            <ul className="space-y-1 text-body text-fg-2">
              {waitingAcceptance.map((a) => {
                const old = visit.assets.find((x) => x.assetId === a.replacesAssetId)
                return (
                  <li key={a.assetId} className="tnum">
                    {old ? assetName(old) : 'Thiết bị cũ'} thay bằng {a.manufacturer} {a.model}
                    {a.serialNumber ? `, serial ${a.serialNumber}` : ''}: chờ khách nghiệm thu
                  </li>
                )
              })}
            </ul>
          )}
          {replacements.map((r, row) => (
            <div key={r.key} className="space-y-3 rounded-container border border-line p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-body text-fg-2">Thiết bị thay thế {row + 1}</p>
                <Button
                  size="sm"
                  variant="danger"
                  icon="delete"
                  disabled={send.isPending}
                  onClick={() => setReplacements((all) => all.filter((x) => x.key !== r.key))}
                >
                  Bỏ
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Thiết bị cũ" htmlFor={`${r.key}-old`} required className="sm:col-span-2">
                  <Select
                    id={`${r.key}-old`}
                    value={r.replacedAssetId}
                    disabled={send.isPending}
                    onChange={(e) => choose(r, e.target.value ? 'same' : '', e.target.value)}
                  >
                    <option value="">Chọn thiết bị được thay</option>
                    {replaceable.map((asset) => (
                      <option
                        key={asset.assetId}
                        value={asset.assetId}
                        disabled={
                          asset.assetId !== r.replacedAssetId &&
                          replacementsLeft(visit.assets, replacements, asset.assetId, r.key) < 1
                        }
                      >
                        {assetName(asset)}
                        {asset.positionCode ? `, vị trí ${asset.positionCode}` : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                {(() => {
                  const old = visit.assets.find((a) => a.assetId === r.replacedAssetId)
                  return (
                    <Field
                      label="Thiết bị mới"
                      htmlFor={`${r.key}-new`}
                      required
                      hint="Khách trả tiền thay thì chọn sản phẩm danh mục để thiết bị mới có bảo hành."
                    >
                      <Select
                        id={`${r.key}-new`}
                        value={r.choice}
                        disabled={send.isPending || !old}
                        onChange={(e) => choose(r, e.target.value)}
                      >
                        <option value="">{old ? 'Chọn thiết bị mới' : 'Chọn thiết bị cũ trước'}</option>
                        {old && (
                          <option value="same">
                            Cùng loại thiết bị cũ: {old.manufacturer} {old.model}
                          </option>
                        )}
                        {old &&
                          productsFor(old.assetType).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.brand} {p.model?.trim() || p.name}
                              {p.sku ? ` (${p.sku})` : ''}
                            </option>
                          ))}
                      </Select>
                    </Field>
                  )
                })()}
                <Field label="Serial mới" htmlFor={`${r.key}-serial`} required>
                  <Input
                    id={`${r.key}-serial`}
                    maxLength={REPLACEMENT_FIELD_MAX}
                    value={r.serialNumber}
                    disabled={send.isPending}
                    onChange={(e) => setReplacement(r.key, { serialNumber: e.target.value })}
                  />
                </Field>
              </div>
              {replacementErrors[r.key] && (
                <p className="text-meta text-danger" role="alert">
                  {replacementErrors[r.key]}
                </p>
              )}
            </div>
          ))}
          {replaceable.length > 0 && (
            <Button
              variant="soft"
              size="sm"
              icon="add"
              disabled={send.isPending}
              onClick={() => setReplacements((all) => [...all, emptyReplacement()])}
            >
              Thêm thiết bị thay thế
            </Button>
          )}
        </fieldset>
      )}
      <Field
        label="Phát hiện thêm"
        htmlFor="work-finding"
        optional
        hint="Lỗi khác bạn thấy, khách có thể báo lỗi riêng."
      >
        <Input
          id="work-finding"
          maxLength={2000}
          value={findingNote}
          onChange={(e) => setFindingNote(e.target.value)}
        />
      </Field>
      <ErrorNotice message={error} />
      {blocked && <Notice tone="warn">Khách xác nhận phiếu nhận thiết bị rồi mới gửi được báo cáo.</Notice>}
      <FormActions>
        <Button icon="send" variant="primary" disabled={send.isPending || blocked} onClick={ask}>
          Gửi báo cáo
        </Button>
      </FormActions>
      {confirming && (
        <ContractConfirmDialog
          title="Gửi báo cáo?"
          confirmLabel="Gửi"
          icon="send"
          successText={
            away > 0
              ? 'Đã gửi báo cáo. Quản lý sẽ xếp buổi lắp lại khi thiết bị về.'
              : unfinished > 0
                ? 'Đã gửi báo cáo. Hạng mục chưa xong chờ buổi sau.'
                : 'Đã gửi báo cáo. Khách sẽ nghiệm thu.'
          }
          formatError={formatSubmitError}
          run={submit}
          onClose={() => setConfirming(false)}
        >
          {authorized.length > 0 && (
            <p className="tnum">
              {reported.length} / {authorized.length} hạng mục làm xong
              {unfinished > 0 ? `, ${unfinished} hạng mục chưa xong giữ nguyên chờ buổi sau.` : '.'}
            </p>
          )}
          {replacements.length > 0 && (
            <p>{replacements.length} thiết bị thay thế, chờ khách nghiệm thu mới hoạt động.</p>
          )}
        </ContractConfirmDialog>
      )}
    </div>
  )
}
