import type { FaultRequest, PolicyRequest } from '@/types/req/adminWarrantyReq'
import type { DiagnosticFaultView, WarrantyPolicyView } from '@/types/res/warrantyRes'
import { productScope } from './warrantyDisplay.ts'

// Form mã lỗi và chính sách bảo hành của quản trị. Luật bám WarrantyCatalogHandlers của backend a36a92c để báo lỗi trước khi gửi;
// backend vẫn kiểm lại. Không import giá trị qua "@/" để chạy được bằng node --test

export const FAULT_LIMITS = { code: 60, name: 200, description: 2000, diagnosticConditions: 2000 } as const
export const POLICY_LIMITS = {
  providerName: 200,
  conditions: 2000,
  exclusions: 2000,
  requiredEvidence: 1000,
  sourceReference: 500,
  replacementConditions: 2000,
  replacementExclusions: 2000,
  minMonths: 1,
  maxMonths: 600,
  maxFaults: 300,
} as const

const CODE = /^[A-Z][A-Z0-9_]{2,59}$/
const CATCH_ALL = new Set([
  'OTHER',
  'OTHERS',
  'UNKNOWN',
  'MISC',
  'MISCELLANEOUS',
  'GENERAL',
  'UNSPECIFIED',
  'UNCLASSIFIED',
  'NONE',
  'NA',
  'N_A',
])
const CATCH_ALL_PARTS = ['OTHER', 'OTHERS', 'UNKNOWN', 'MISC', 'UNSPECIFIED']

export const isCatchAllCode = (code: string) =>
  CATCH_ALL.has(code) || code.split('_').some((part) => CATCH_ALL_PARTS.includes(part))

export type FaultDraft = {
  code: string
  name: string
  description: string
  appliesTo: string[]
  diagnosticConditions: string
  isActive: boolean
}

export type Errors = Record<string, string>

const tooLong = (text: string, max: number) => text.trim().length > max

export function faultErrors(d: FaultDraft): Errors {
  const errors: Errors = {}
  const code = d.code.trim().toUpperCase()
  if (!CODE.test(code)) errors.code = '3 đến 60 ký tự: chữ hoa, số, gạch dưới, bắt đầu bằng chữ.'
  else if (isCatchAllCode(code)) errors.code = 'Không dùng mã chung chung. Mỗi mã chỉ một lỗi cụ thể.'
  if (!d.name.trim()) errors.name = 'Ghi tên lỗi.'
  else if (tooLong(d.name, FAULT_LIMITS.name)) errors.name = `Tối đa ${FAULT_LIMITS.name} ký tự.`
  if (d.appliesTo.length === 0) errors.appliesTo = 'Chọn ít nhất một phạm vi.'
  for (const key of ['description', 'diagnosticConditions'] as const)
    if (tooLong(d[key], FAULT_LIMITS[key])) errors[key] = `Tối đa ${FAULT_LIMITS[key]} ký tự.`
  return errors
}

/** Tạo mới gửi đủ ô. Sửa thì bỏ `code` và `appliesTo` (backend không cho đổi) và gửi revision đang xem; ô chữ trống là xoá */
export function faultBody(d: FaultDraft, existing: DiagnosticFaultView | null): FaultRequest {
  const common = {
    name: d.name.trim(),
    description: d.description.trim(),
    diagnosticConditions: d.diagnosticConditions.trim(),
    isActive: d.isActive,
  }
  return existing
    ? { ...common, expectedRevision: existing.revision }
    : { code: d.code.trim().toUpperCase(), appliesTo: d.appliesTo, ...common }
}

export type PolicyFaultDraft = {
  code: string
  name: string
  treatment: 'COVERED' | 'EXCLUDED'
  active: boolean
  /** Chỉ lỗi được bảo hành của chính sách có đổi mới miễn phí */
  replacementEligible: boolean
}

export type PolicyDraft = {
  category: string
  productId: string
  providerName: string
  durationMonths: string
  startRule: string
  conditions: string
  exclusions: string
  requiredEvidence: string
  remedyScope: string[]
  sourceReference: string
  faults: PolicyFaultDraft[]
  replacementDurationMonths: string
  replacementConditions: string
  replacementExclusions: string
}

/**
 * Đổi mới miễn phí (backend 45e0452): chỉ chính sách của hãng. Chọn "Thay thiết bị" là phải có thời hạn đổi mới và ít nhất một lỗi
 * được bảo hành được đổi; không chọn là không đổi mới miễn phí
 */
export const offersReplacement = (d: Pick<PolicyDraft, 'category' | 'remedyScope'>) =>
  d.category === 'MANUFACTURER' && d.remedyScope.includes('REPLACEMENT')

/** Mốc bắt đầu bảo hành hợp lệ của từng loại chính sách */
export const startRulesOf = (category: string): string[] =>
  category === 'MANUFACTURER'
    ? ['INSTALLATION_ACCEPTANCE', 'MANUFACTURER_ACTIVATION']
    : category === 'INSTALLATION_WORKMANSHIP'
      ? ['HANDOVER']
      : ['REPAIR_COMPLETION']

/** Không điền sẵn số tháng hay danh sách lỗi nào: quản trị nhập theo điều khoản thật */
export const emptyPolicyDraft = (category: string): PolicyDraft => ({
  category,
  productId: '',
  providerName: '',
  durationMonths: '',
  startRule: startRulesOf(category)[0]!,
  conditions: '',
  exclusions: '',
  requiredEvidence: '',
  remedyScope: [],
  sourceReference: '',
  faults: [],
  replacementDurationMonths: '',
  replacementConditions: '',
  replacementExclusions: '',
})

export const policyDraftFrom = (p: WarrantyPolicyView): PolicyDraft => ({
  category: p.category,
  productId: p.productId ?? '',
  providerName: p.providerName ?? '',
  durationMonths: String(p.durationMonths),
  startRule: p.startRule,
  conditions: p.conditions ?? '',
  exclusions: p.exclusions ?? '',
  requiredEvidence: p.requiredEvidence ?? '',
  remedyScope: p.remedyScope,
  sourceReference: p.sourceReference,
  faults: p.faults.map((f) => ({
    code: f.code,
    name: f.name,
    treatment: f.treatment === 'EXCLUDED' ? 'EXCLUDED' : 'COVERED',
    active: f.faultIsActive,
    replacementEligible: f.replacementEligible ?? false,
  })),
  // Bản cũ (LEGACY_REMEDY_SCOPE) không có thời hạn đổi mới: để trống cho quản trị tự ghi, không tự suy ra
  replacementDurationMonths: p.replacementDurationMonths == null ? '' : String(p.replacementDurationMonths),
  replacementConditions: p.replacementConditions ?? '',
  replacementExclusions: p.replacementExclusions ?? '',
})

/** Mã lỗi dùng được: đang hoạt động và đúng phạm vi. Bảo hành sửa chữa nhận mọi phạm vi */
export function faultApplies(
  fault: Pick<DiagnosticFaultView, 'appliesTo' | 'isActive'>,
  category: string,
  productType: string | null,
) {
  if (!fault.isActive) return false
  if (category === 'REPAIR_WORKMANSHIP') return true
  const scope = category === 'INSTALLATION_WORKMANSHIP' ? 'INSTALLATION' : productScope(productType)
  return scope !== null && fault.appliesTo.includes(scope)
}

export function policyErrors(d: PolicyDraft): Errors {
  const errors: Errors = {}
  if (d.category === 'MANUFACTURER' && !d.productId) errors.productId = 'Chọn sản phẩm.'
  const months = Number(d.durationMonths.trim())
  if (!/^\d+$/.test(d.durationMonths.trim()) || months < POLICY_LIMITS.minMonths || months > POLICY_LIMITS.maxMonths)
    errors.durationMonths = `Số nguyên từ ${POLICY_LIMITS.minMonths} đến ${POLICY_LIMITS.maxMonths}.`
  if (!startRulesOf(d.category).includes(d.startRule)) errors.startRule = 'Chọn mốc bắt đầu.'
  if (d.remedyScope.length === 0) errors.remedyScope = 'Chọn ít nhất một phần được bảo hành.'
  if (!d.sourceReference.trim())
    errors.sourceReference = 'Ghi nguồn điều khoản thật (phiếu bảo hành, hợp đồng hãng, trang của hãng).'
  for (const key of ['providerName', 'conditions', 'exclusions', 'requiredEvidence', 'sourceReference'] as const)
    if (tooLong(d[key], POLICY_LIMITS[key])) errors[key] = `Tối đa ${POLICY_LIMITS[key]} ký tự.`
  if (d.faults.length === 0) errors.faults = 'Thêm các mã lỗi được bảo hành và loại trừ.'
  else if (d.faults.length > POLICY_LIMITS.maxFaults) errors.faults = `Tối đa ${POLICY_LIMITS.maxFaults} mã lỗi.`
  else if (new Set(d.faults.map((f) => f.code)).size !== d.faults.length) errors.faults = 'Có mã lỗi bị chọn hai lần.'
  else if (d.faults.some((f) => !f.active)) errors.faults = 'Có mã lỗi đã ngừng dùng. Bỏ mã đó ra.'
  else if (!d.faults.some((f) => f.treatment === 'COVERED')) errors.faults = 'Cần ít nhất một mã lỗi được bảo hành.'
  if (offersReplacement(d)) {
    const value = d.replacementDurationMonths.trim()
    const n = Number(value)
    if (!/^\d+$/.test(value) || n < POLICY_LIMITS.minMonths || n > POLICY_LIMITS.maxMonths)
      errors.replacementDurationMonths = `Số nguyên từ ${POLICY_LIMITS.minMonths} đến ${POLICY_LIMITS.maxMonths}.`
    for (const key of ['replacementConditions', 'replacementExclusions'] as const)
      if (tooLong(d[key], POLICY_LIMITS[key])) errors[key] = `Tối đa ${POLICY_LIMITS[key]} ký tự.`
    if (!errors.faults && !d.faults.some((f) => f.treatment === 'COVERED' && f.replacementEligible))
      errors.faults = 'Đánh dấu ít nhất một lỗi được bảo hành là được đổi mới.'
  }
  return errors
}

export function policyBody(d: PolicyDraft, expectedRevision: number | null): PolicyRequest {
  const manufacturer = d.category === 'MANUFACTURER'
  const replace = offersReplacement(d)
  return {
    category: d.category,
    productId: manufacturer ? d.productId : null,
    provider: manufacturer ? 'MANUFACTURER' : 'SMARTSOLAR',
    providerName: d.providerName.trim() || null,
    durationMonths: Number(d.durationMonths.trim()),
    startRule: d.startRule,
    conditions: d.conditions.trim() || null,
    exclusions: d.exclusions.trim() || null,
    requiredEvidence: d.requiredEvidence.trim() || null,
    remedyScope: d.remedyScope,
    sourceReference: d.sourceReference.trim(),
    faults: d.faults.map((f) => ({
      faultCode: f.code,
      treatment: f.treatment,
      replacementEligible: replace && f.treatment === 'COVERED' && f.replacementEligible,
    })),
    expectedRevision,
    // Không đổi mới miễn phí thì bỏ hẳn thời hạn, điều kiện, loại trừ của phần đổi mới
    replacementDurationMonths: replace ? Number(d.replacementDurationMonths.trim()) : null,
    replacementConditions: replace ? d.replacementConditions.trim() || null : null,
    replacementExclusions: replace ? d.replacementExclusions.trim() || null : null,
  }
}

/**
 * Lỗi theo ô của backend về lỗi theo khối của form: `faults[0].faultCode` gom vào `faults`. Giữ câu của form khi có; câu tiếng Anh
 * của backend không hiện
 */
export function serverFormErrors(fieldErrors: Record<string, string>, local: Errors = {}): Errors {
  const errors: Errors = {}
  for (const field of Object.keys(fieldErrors)) {
    const key = field.replace(/[[.].*$/, '')
    errors[key] = local[key] ?? 'Hệ thống không nhận giá trị này. Kiểm tra lại.'
  }
  return errors
}
