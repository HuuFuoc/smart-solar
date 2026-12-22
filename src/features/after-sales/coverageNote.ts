import { warrantyTypeLabel } from '../warranty/warrantyDisplay.ts'

// Ghi chú cách tính chi phí của hạng mục (`coverageReason`). Backend tự xét bảo hành thì ghi câu máy tiếng Anh, mỗi loại bảo hành một
// đoạn "LOẠI: câu giải thích" (AutomaticEntitlement.DecideItemAsync, WarrantyEligibilityEngine, 5774ff4), có mã lỗi và id hạng mục. Ở
// đây rút thành câu tiếng Việt ngắn, gộp các loại bảo hành cùng lý do. Import tương đối để chạy được bằng node --test

const SEGMENT = /(MANUFACTURER|WARRANTY_EXTENSION|INSTALLATION_WORKMANSHIP|REPAIR_WORKMANSHIP|DISASTER_PROTECTION): /

/** Lý do theo từng loại bảo hành, xét từ trên xuống: `names` là tên các loại cùng lý do, đã nối */
const BY_TYPE: [RegExp, (names: string) => string][] = [
  [/outside the warranty period/, (n) => `Ngoài thời hạn ${n}.`],
  [/is excluded by the contractual policy/, (n) => `Lỗi bị loại trừ khỏi ${n}.`],
  [/is not a covered fault/, (n) => `Lỗi không thuộc phạm vi ${n}.`],
  [/establishes a policy exclusion/, (n) => `Kết quả kiểm tra thuộc trường hợp loại trừ của ${n}.`],
  [/policy conditions are not met/, (n) => `Không đạt điều kiện của ${n}.`],
  [/warranty dates unknown/, (n) => `Chưa xác định được ngày bắt đầu ${n}.`],
  [/evidence the policy requires is missing/, (n) => `Thiếu bằng chứng bắt buộc của ${n}.`],
  [/No contractual warranty schedule|no warranty policy existed/, (n) => `Hợp đồng không ghi điều khoản ${n}.`],
  [/not an active installed asset/, (n) => `Thiết bị không ở trạng thái hoạt động nên chưa xét được ${n}.`],
  [/No paid warranty extension/, () => 'Tấm pin không có gia hạn bảo hành.'],
  [/but for a different fault/, () => 'Bảo hành sửa chữa trước đó là cho lỗi khác.'],
  [/disaster-protection claim is /, () => 'Yêu cầu hỗ trợ thiên tai không đủ điều kiện.'],
]

/** Câu máy không theo loại bảo hành */
const GENERAL: [RegExp, string][] = [
  [/No contractual warranty applies/, 'Không có bảo hành nào áp dụng cho lỗi này.'],
  [/Disaster protection supports eligible/, 'Gói thiên tai chỉ hỗ trợ chi phí sửa, không hỗ trợ mua thiết bị mới.'],
]

/** Câu máy của bảo hành được áp dụng: dòng chi phí đã nói ai chi trả nên không ghi lại */
const COVERED =
  /^(The device is |Repair of the same fault under item |Warranty extension term |The \S+ claim is approved)/

const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i

const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} và ${names.at(-1)}`

/**
 * Ghi chú để hiện: câu máy của backend thì rút gọn thành tiếng Việt, đoạn không nhận ra thì bỏ; câu nhân viên tự ghi (tiếng Việt có
 * dấu) giữ nguyên. null khi không có gì để hiện
 */
export function coverageNote(text: string | null | undefined): string | null {
  const note = text?.trim()
  if (!note) return null
  const general = GENERAL.filter(([pattern]) => pattern.test(note)).map(([, sentence]) => sentence)
  // Có nhóm bắt trong SEGMENT nên mảng xen kẽ: [phần đầu, loại, câu, loại, câu…]
  const [head, ...rest] = note.split(SEGMENT)
  if (head || rest.length === 0) {
    if (general.length > 0) return general.join(' ')
    return COVERED.test(note) || !VIETNAMESE.test(note) ? null : note
  }
  const groups = new Map<number, string[]>()
  for (let i = 0; i < rest.length; i += 2) {
    const reason = BY_TYPE.findIndex(([pattern]) => pattern.test(rest[i + 1]!))
    if (reason < 0) continue
    const name = warrantyTypeLabel(rest[i]).toLowerCase()
    groups.set(reason, [...(groups.get(reason) ?? []), name])
  }
  const reasons = [...groups].map(([reason, names]) => BY_TYPE[reason]![1](joinNames(names)))
  return [...reasons, ...general].join(' ') || null
}
