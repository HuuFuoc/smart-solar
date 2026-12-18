// Đợt chỉnh giao diện 18/12/2026: tên mẫu cảm biến, câu bảo hành không lộ tiếng Anh / mã, ngày nghiệm thu thật
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { missingConditionText, missingInformationText } from '../src/features/after-sales/structuredRules.ts'
import { sensorModelLabel } from '../src/features/iot/iotRules.ts'
import { reasonLabel, startRuleText, warrantyTypeLabel } from '../src/features/warranty/warrantyDisplay.ts'

describe('tên mẫu cảm biến IoT', () => {
  test('chỉ còn tên mẫu, bỏ phần mô tả dải đo', () => {
    assert.equal(sensorModelLabel('ACS712-30A'), 'ACS712-30A')
    assert.equal(sensorModelLabel('ACS712 20A (dải ±20A, 100mV/A)'), 'ACS712-20A')
    assert.equal(sensorModelLabel('  '), 'Không ghi')
    assert.equal(sensorModelLabel(null), 'Không ghi')
    assert.equal(sensorModelLabel('SCT-013'), 'SCT-013')
  })
})

describe('giải thích bảo hành', () => {
  test('câu tiếng Anh chưa dịch thay bằng câu chung, câu tiếng Việt giữ nguyên', () => {
    assert.equal(missingConditionText('Some new backend sentence'), 'Còn thiếu thông tin để xét bảo hành')
    assert.equal(
      missingInformationText('MANUFACTURER: Unknown english text'),
      'Bảo hành của hãng: Còn thiếu thông tin để xét bảo hành',
    )
    assert.equal(
      missingInformationText('MANUFACTURER: EVIDENCE: Ảnh tem serial'),
      'Bảo hành của hãng, bằng chứng: Ảnh tem serial',
    )
  })
  test('mã lạ không in ra', () => {
    assert.equal(reasonLabel('SOME_NEW_CODE'), null)
    assert.equal(warrantyTypeLabel('SOME_NEW_TYPE'), 'Bảo hành khác')
  })
  test('mốc nghiệm thu ghi ngày thật khi đã nghiệm thu', () => {
    assert.equal(startRuleText('INSTALLATION_ACCEPTANCE', '2026-12-17T20:00:00Z'), 'Từ ngày 18/12/2026')
    assert.equal(startRuleText('INSTALLATION_ACCEPTANCE', null), 'Kể từ ngày nghiệm thu công trình')
    assert.equal(startRuleText('HANDOVER', '2026-12-17T20:00:00Z'), 'Kể từ ngày bàn giao công trình')
  })
})
