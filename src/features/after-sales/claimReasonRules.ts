// Lý do xét hỗ trợ thiên tai backend ghi bằng tiếng Anh (backend dc7dc5a): DisasterClaimEvaluation.ResultAsync (tự xét),
// AfterSalesRules.DisasterIneligibility và ServiceCustomerHandlers.NewClaimAsync (gói theo tấm pin). Không nhận ra câu (quyết định cũ
// của quản lý, câu của bản backend sau) thì null để nơi gọi hiện nguyên văn hoặc câu sẵn có

/**
 * `disasterLabel`: tên loại thiên tai tiếng Việt viết hoa đầu (STORM thành "Bão"), câu dịch tự viết thường khi đặt giữa câu
 */
export function claimReasonVi(reason: string | null | undefined, disasterLabel: (code: string) => string): string | null {
  if (!reason) return null
  const r = reason.trim()
  const kind = (code: string | undefined) => disasterLabel(code ?? '').toLowerCase()

  const eligible = /^Eligible automatically: (.+) term in force at the incident, (\w+) covered, waiting period passed\.?$/i.exec(r)
  if (eligible)
    return `Hệ thống tự xét đủ điều kiện: lúc xảy ra sự cố, ${eligible[1]} đang còn hiệu lực, có bảo vệ ${kind(eligible[2])} và đã qua thời gian chờ.`

  const notCovered = /^(\w+) is not covered by the package (.+?)\.?$/i.exec(r)
  if (notCovered) return `${notCovered[2]} không bảo vệ loại thiên tai ${kind(notCovered[1])}.`

  if (/identify the damaged panel/i.test(r))
    return 'Công trình được bảo vệ theo từng tấm pin nhưng yêu cầu chưa chỉ ra tấm pin bị hư hại, nên không xét được hỗ trợ.'
  if (/damaged panel is not covered/i.test(r))
    return 'Tấm pin bị hư hại không nằm trong gói bảo vệ thiên tai nào vào thời điểm xảy ra sự cố.'
  if (/No disaster-protection term (of this customer )?covered the incident/i.test(r))
    return 'Không có gói bảo vệ thiên tai nào còn hiệu lực vào thời điểm xảy ra sự cố.'
  if (/not a paid term that has started/i.test(r)) return 'Gói bảo vệ thiên tai chưa được thanh toán hoặc chưa bắt đầu.'
  if (/protection term has not started/i.test(r)) return 'Gói bảo vệ thiên tai chưa bắt đầu.'
  if (/incident happened before coverage started/i.test(r))
    return 'Sự cố xảy ra trước khi gói bắt đầu bảo vệ (còn trong thời gian chờ hoặc trước kỳ của gói).'
  if (/incident happened after the protection term ended/i.test(r))
    return 'Sự cố xảy ra sau khi gói bảo vệ thiên tai đã hết hạn.'
  if (/claim was submitted after the protection term ended/i.test(r))
    return 'Yêu cầu được gửi sau khi gói bảo vệ thiên tai đã hết hạn.'
  return null
}
