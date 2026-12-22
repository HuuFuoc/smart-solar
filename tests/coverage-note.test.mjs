import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { coverageNote } from '../src/features/after-sales/coverageNote.ts'

const within = (months, end) =>
  `The device is within the ${months}-month warranty period (2026-12-21 → ${end} UTC), but PHYSICAL_IMPACT_DAMAGE is excluded by the contractual policy.`
const REPAIR = 'Repair of the same fault under item d9f6f698-3ffb-4317-a3ca-d11ddcb6c958 (hoàn thành). '
const EXCLUDED = [
  `MANUFACTURER: ${within(144, '2038-12-21')}`,
  'WARRANTY_EXTENSION: No paid warranty extension held this panel at the incident.',
  `INSTALLATION_WORKMANSHIP: ${within(24, '2028-12-21')}`,
  `REPAIR_WORKMANSHIP: ${REPAIR}${within(6, '2027-06-21')}`,
].join(' ')

describe('Ghi chú chi phí của hạng mục', () => {
  test('câu máy: tiếng Việt, gộp loại bảo hành cùng lý do, không còn id và mã lỗi', () => {
    assert.equal(
      coverageNote(EXCLUDED),
      'Lỗi bị loại trừ khỏi bảo hành của hãng, bảo hành thi công và bảo hành sửa chữa. Tấm pin không có gia hạn bảo hành.',
    )
  })
  test('hết hạn, ngoài phạm vi, và câu loại trừ của gói thiên tai ở cuối', () => {
    assert.equal(
      coverageNote(
        'MANUFACTURER: The device is outside the warranty period (2020-01-01 → 2022-01-01 UTC); X is a covered fault. ' +
          'INSTALLATION_WORKMANSHIP: The device is within the 24-month warranty period (2026-12-21 → 2028-12-21 UTC), but X is not a covered fault of the contractual policy. ' +
          'Disaster protection supports eligible repair costs only and never subsidizes new replacement equipment: a replacement',
      ),
      'Ngoài thời hạn bảo hành của hãng. Lỗi không thuộc phạm vi bảo hành thi công. Gói thiên tai chỉ hỗ trợ chi phí sửa, không hỗ trợ mua thiết bị mới.',
    )
    assert.equal(
      coverageNote('No contractual warranty applies to this fault on this equipment.'),
      'Không có bảo hành nào áp dụng cho lỗi này.',
    )
  })
  test('được bảo hành: dòng chi phí đã nói, không lộ câu máy kể cả khi có chữ tiếng Việt chèn giữa', () => {
    assert.equal(
      coverageNote(`${REPAIR}The device is within the 6-month warranty period and X is a covered fault.`),
      null,
    )
  })
  test('câu bị cắt ở 1000 ký tự hoặc mẫu lạ: bỏ đoạn đó', () => {
    assert.equal(coverageNote('MANUFACTURER: The device is wit'), null)
    assert.equal(coverageNote('Some new English sentence.'), null)
  })
  test('nhân viên tự ghi thì giữ nguyên', () => {
    assert.equal(coverageNote(' Khách làm rơi vật nặng lên tấm pin '), 'Khách làm rơi vật nặng lên tấm pin')
    assert.equal(coverageNote(null), null)
  })
})
