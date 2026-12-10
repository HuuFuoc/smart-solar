// Luật điều phối dùng chung, không import giá trị qua "@/" để chạy được bằng node --test

/**
 * Khách chưa từng nhờ xếp kỹ thuật viên cho yêu cầu khảo sát này: 404 kèm mã DISPATCH_REQUEST_NOT_FOUND. 404 không mã (sai
 * đường dẫn), mã khác và mọi lỗi còn lại vẫn là lỗi, không coi là "chưa có"
 */
export function isMissingDispatch(error: unknown) {
  const e = error as { status?: unknown; code?: unknown } | null
  return e?.status === 404 && e.code === 'DISPATCH_REQUEST_NOT_FOUND'
}
