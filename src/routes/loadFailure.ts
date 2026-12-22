// Câu lỗi của Chrome / Edge, Firefox và Safari khi không tải được file của trang (mạng vừa đổi, Wi-Fi chập chờn, vừa có bản web mới)
const LOAD_FAILED = /dynamically imported module|importing a module script failed/i

/** Vừa tự tải lại trong khoảng này mà vẫn lỗi thì hiện trang lỗi, tránh tải lại liên tục */
export const RELOAD_WINDOW_MS = 10_000
/** Chờ mạng ổn định rồi mới tải lại */
export const RELOAD_DELAY_MS = 500
const RELOADED_AT = 'page-load-reloaded-at'

/**
 * Trình duyệt nhớ lần import() hỏng nên gọi lại không tải lại file; chỉ tải lại trang mới được. Mất mạng hẳn thì không tải lại, vì sẽ
 * rơi vào trang lỗi của trình duyệt
 */
export function shouldReload(error: unknown, reloadedAt: number, now: number, online: boolean) {
  return online && error instanceof Error && LOAD_FAILED.test(error.message) && now - reloadedAt > RELOAD_WINDOW_MS
}

/** Không đọc được sessionStorage thì coi như vừa tải lại: thà hiện trang lỗi còn hơn tải lại mãi */
export function canReloadNow(error: unknown) {
  try {
    return shouldReload(error, Number(sessionStorage.getItem(RELOADED_AT) ?? 0), Date.now(), navigator.onLine)
  } catch {
    return false
  }
}

export function reloadPage() {
  sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  window.location.reload()
}
