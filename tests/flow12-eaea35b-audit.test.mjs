// Đối chiếu Flow 1 / Flow 2 với backend eaea35b: nghiệm thu không còn cổng giấy tờ, báo giá chỉ lập khi khảo sát FEASIBLE, các thao tác
// phân công / huỷ / lịch thi công chỉ quản trị, trả về làm lại chỉ quản lý (InstallationControllers, InstallationScheduleControllers),
// số liệu mô phỏng luôn ghi là ước tính. Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { customerAcceptanceBlockers } from '../src/features/installation-projects/acceptanceRules.ts'
import {
  canCreateCart,
  canReviseCart,
  cartIssueBlockers,
  surveyBlocksQuotation,
} from '../src/features/quotations/quotationRules.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('nghiệm thu của khách (InstallationCustomerAcceptance.cs: "No paperwork gate")', () => {
  test('checklist giấy tờ cũ chưa xong không chặn; chỉ thiết bị khác hợp đồng đã ký (CONTRACT_MISMATCH) mới chặn', () => {
    const open = [{ isRequired: true, status: 'PENDING' }]
    assert.deepEqual(customerAcceptanceBlockers({ checklist: open, equipment: { status: 'MATCHES' } }), [])
    assert.equal(customerAcceptanceBlockers({ equipment: { status: 'CONTRACT_MISMATCH' } }).length, 1)
  })

  test('không còn câu báo hồ sơ điện lực / PCCC / kết cấu chặn nghiệm thu, không còn mã lỗi checklist đã bỏ', () => {
    assert.doesNotMatch(
      read('src/features/installations/CustomerAcceptancePanel.tsx'),
      /CHECKLIST_INCOMPLETE|hồ sơ bắt buộc/,
    )
    const errors = read('src/services/api/errors.ts')
    for (const code of [
      'INSTALLATION_CHECKLIST_INCOMPLETE',
      'INSTALLATION_CHECKLIST_ITEM_NOT_FOUND',
      'INSTALLATION_CHECKLIST_WAIVER_REASON_REQUIRED',
      'INSTALLATION_PREREQUISITE_MANDATORY',
      'INSTALLATION_PREREQUISITE_EXEMPTION_NOT_AUTHORIZED',
      'INSTALLATION_EXEMPTION_EVIDENCE_REQUIRED',
    ])
      assert.doesNotMatch(errors, new RegExp(`\\b${code}:`), code)
  })
})

describe('báo giá chỉ khi khảo sát FEASIBLE (QuotationTechnicianCart.AssignedSurveyAsync)', () => {
  test('kết luận có điều kiện của biên bản cũ và chưa có kết luận đều chặn như NOT_FEASIBLE', () => {
    for (const f of ['NOT_FEASIBLE', 'FEASIBLE_WITH_CONDITIONS', null]) {
      assert.equal(surveyBlocksQuotation(f), true, String(f))
      assert.equal(canCreateCart([], f), false, String(f))
    }
    assert.equal(surveyBlocksQuotation('FEASIBLE'), false)
    assert.equal(surveyBlocksQuotation(undefined), false, 'chưa đọc được biên bản: backend kiểm lại')
  })

  test('bản sửa và gửi khách cũng theo cùng luật', () => {
    const issued = { quotationId: 'q1', status: 'ISSUED', origin: 'TECHNICIAN', version: 1, previousQuotationId: null }
    assert.equal(canReviseCart(issued, [issued], 'FEASIBLE_WITH_CONDITIONS'), false)
    assert.equal(canReviseCart(issued, [issued], 'FEASIBLE'), true)
    const draft = { status: 'DRAFT', origin: 'TECHNICIAN', lines: [{}], totalAmount: 1 }
    assert.equal(cartIssueBlockers(draft, 'FEASIBLE_WITH_CONDITIONS').length, 1)
    assert.deepEqual(cartIssueBlockers(draft, 'FEASIBLE'), [])
  })
})

describe('quyền theo vai trò của backend', () => {
  const page = read('src/pages/installation-project-page.tsx')

  test('phân công, đổi lịch, huỷ dự án: chỉ quản trị; trả về làm lại: chỉ quản lý; không còn duyệt thay thiết bị (9b9a1c5)', () => {
    assert.match(page, /<AssignmentPanel project=\{p\} canAssign=\{isAdmin\} \/>/)
    assert.match(page, /isAdmin && canCancel\(p\.status\)/)
    assert.match(page, /<CompletionPanel project=\{p\} canReturn=\{isManager\} \/>/)
    assert.match(page, /<EquipmentPanel project=\{p\} \/>/)
    assert.doesNotMatch(read('src/services/api/endpoints.ts'), /equipment-substitution/)
  })

  test('lịch thi công: quản lý chỉ xem, quản trị ghi / xác nhận lại / huỷ', () => {
    const list = read('src/pages/installation-schedules-page.tsx')
    assert.match(list, /ROUTES\.manage\.contract\} canEdit=\{false\}/)
    assert.match(list, /ROUTES\.admin\.contract\} canEdit \/>/)
    const panel = read('src/features/installation-schedules/StaffContractSchedulePanel.tsx')
    for (const guard of [
      'canEdit && !locked',
      'canEdit && live && canRetryConfirm',
      'canEdit && live && canCancelSchedule',
    ])
      assert.ok(panel.includes(guard), guard)
  })
})

describe('số liệu mô phỏng ghi là ước tính', () => {
  test('không còn nhãn sản lượng không kèm chữ ước tính / dự kiến', () => {
    for (const file of [
      'src/features/pre-surveys/SimulationResult.tsx',
      'src/features/pre-surveys/ReviewStep.tsx',
      'src/features/contract-review/PreSurveyEstimate.tsx',
      'src/features/installations/EnergyEstimatePanel.tsx',
    ]) {
      const src = read(file)
      assert.doesNotMatch(src, /Ước lượng điện có thể thu được|'Sản lượng một năm'/, file)
    }
    assert.match(read('src/features/pre-surveys/SimulationResult.tsx'), /label="Sản lượng điện ước tính"/)
    assert.match(read('src/features/installations/EnergyEstimatePanel.tsx'), /Điện năng dự kiến/)
  })
})
