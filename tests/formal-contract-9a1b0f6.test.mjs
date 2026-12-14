// Hợp đồng chính thức và điều khoản không giới hạn độ dài (backend 9a1b0f6,
// guides/SMARTSOLAR_FORMAL_CONTRACT_AND_UNBOUNDED_TERMS_WEB_MOBILE_HANDOFF.md). Chạy: npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { paymentDueText } from '../src/features/contract-review/reviewDisplay.ts'
import { contractPrintHtml, isFormalTerms } from '../src/features/contracts/contractPrint.ts'
import { termsError } from '../src/features/contracts/contractRules.ts'
import { parseTerms } from '../src/features/contracts/contractTerms.ts'
import { toApiError } from '../src/services/api/errors.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const TITLES = [
  'ĐỐI TƯỢNG VÀ PHẠM VI HỢP ĐỒNG',
  'KHẢO SÁT KỸ THUẬT VÀ CẤU HÌNH HỆ THỐNG',
  'DANH MỤC THIẾT BỊ, DỊCH VỤ VÀ GIÁ TRỊ HỢP ĐỒNG',
  'PHƯƠNG THỨC VÀ TIẾN ĐỘ THANH TOÁN',
  'THI CÔNG, NGHIỆM THU VÀ BÀN GIAO',
  'CHÍNH SÁCH BẢO HÀNH VÀ ĐỔI MỚI THIẾT BỊ',
  'QUYỀN VÀ NGHĨA VỤ CỦA BÊN A',
  'QUYỀN VÀ NGHĨA VỤ CỦA BÊN B',
  'ĐIỀU KHOẢN CHUNG VÀ GIẢI QUYẾT TRANH CHẤP',
  'HIỆU LỰC HỢP ĐỒNG',
]

/** Văn bản giống ContractTemplate.Terms của backend, kéo dài tới ~20.000 ký tự, có dấu tiếng Việt và xuống dòng */
function formalTerms(minLength = 20_000) {
  const lines = ['CĂN CỨ PHÁP LÝ', 'Bộ luật Dân sự số 91/2015/QH13; và thỏa thuận của các bên.']
  let n = 0
  while (lines.join('\n').length < minLength) {
    const article = (n % 10) + 1
    lines.push(`ĐIỀU ${article}. ${TITLES[article - 1]}`)
    lines.push(
      `${article}.1. Bên A cung cấp và lắp đặt hệ thống điện mặt trời cho Bên B theo báo giá đã đồng ý (đoạn ${n}).`,
    )
    lines.push(`${article}.2. Sau khi hai bên ký kết, thiết bị, số lượng và giá trị đã thỏa thuận không bị thay đổi.`)
    n++
  }
  return lines.join('\n')
}

describe('điều khoản không giới hạn ký tự', () => {
  test('20.000 ký tự hợp đồng lưu được; chỉ chặn khi thân request vượt 1 MiB (byte UTF-8)', () => {
    const terms = formalTerms()
    assert.ok(terms.length >= 20_000)
    assert.equal(termsError(terms), null)
    // Chữ có dấu tốn 2–3 byte: 400.000 chữ "ộ" vượt 1 MiB dù ít hơn 1.048.576 ký tự
    assert.match(termsError('ộ'.repeat(400_000)), /1 MB/)
  })

  test('ô điều khoản không còn maxLength / giới hạn 8000', () => {
    const dialog = read('src/features/contracts/ContractTermsDialog.tsx')
    assert.doesNotMatch(dialog, /maxLength|CONTRACT_TERMS_MAX|8000/)
    assert.doesNotMatch(read('src/common/contract.ts'), /termsLength/)
    assert.doesNotMatch(read('src/features/contracts/contractRules.ts'), /Trim 8000|CONTRACT_TERMS_MAX/)
    assert.doesNotMatch(read('src/common/quotation.ts'), /termsLength/)
  })

  test('413 không kèm ApiResponse vẫn ra câu tiếng Việt', () => {
    const e = toApiError(413, '<html><body>413 Request Entity Too Large</body></html>')
    assert.equal(e.status, 413)
    assert.match(e.message, /quá lớn/)
  })

  test('hiển thị đủ chữ: tách ĐIỀU n. thành tiêu đề, không mất ký tự (hợp đồng 20k, báo giá 12k)', () => {
    for (const text of [formalTerms(20_000), formalTerms(12_000)]) {
      const sections = parseTerms(text)
      const headings = sections.map((s) => s.heading).filter(Boolean)
      assert.ok(headings.includes('ĐIỀU 1. ĐỐI TƯỢNG VÀ PHẠM VI HỢP ĐỒNG'))
      const joined = sections
        .flatMap((s) => [s.heading, ...s.lines.map((l) => (l.kind === 'item' ? `${l.number}. ${l.text}` : l.text))])
        .filter(Boolean)
        .join('\n')
      assert.equal(joined, text)
    }
  })
})

describe('bản in và hạn thanh toán', () => {
  const contract = (terms) => ({
    contractId: 'k1',
    contractNumber: 'HD-9',
    version: 1,
    previousContractId: null,
    quotationVersion: 1,
    totalAmount: 100_000_000,
    pricingSnapshot: { lines: [] },
    customerSnapshot: { customerName: 'Nguyễn Văn B' },
    terms,
    canonicalHash: 'h',
    warrantyMonths: 24,
    paymentPlan: null,
  })

  test('mẫu chính thức: in đúng văn bản máy chủ, không ghép các điều do giao diện soạn, không cắt chữ', () => {
    const terms = formalTerms()
    assert.equal(isFormalTerms(terms), true)
    const html = contractPrintHtml({ contract: contract(terms) })
    assert.doesNotMatch(html, /Điều 12\. Thoả thuận khác|Điều 13\. Hiệu lực và cách ký/)
    assert.match(html, /<h2>ĐIỀU 10\. HIỆU LỰC HỢP ĐỒNG<\/h2>/)
    assert.match(html, /BÊN A: SMART SOLAR/)
    assert.match(html, /BÊN B: KHÁCH HÀNG/)
    // Mọi đoạn của văn bản đều có trong bản in
    for (const line of terms.split('\n').slice(-5)) assert.ok(html.includes(line), line)
    assert.doesNotMatch(html, /\.terms[^{]*\{[^}]*break-inside:\s*avoid/)
  })

  test('hợp đồng cũ (điều khoản ngắn) giữ bản in cũ', () => {
    const html = contractPrintHtml({ contract: contract('Bên A thanh toán theo tiến độ.') })
    assert.match(html, /Điều 12\. Thoả thuận khác/)
  })

  test('hạn trả lấy đúng dueText máy chủ trả, kể cả câu mới', () => {
    assert.equal(
      paymentDueText({ dueText: 'Sau khi hai bên hoàn tất ký kết hợp đồng' }, true),
      'Sau khi hai bên hoàn tất ký kết hợp đồng',
    )
    assert.equal(
      paymentDueText({ dueText: 'Sau khi Bên B xác nhận nghiệm thu hệ thống' }, true),
      'Sau khi Bên B xác nhận nghiệm thu hệ thống',
    )
  })
})
