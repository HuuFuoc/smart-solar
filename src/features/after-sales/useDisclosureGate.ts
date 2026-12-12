import { useState } from 'react'
import {
  consentValid,
  disclosureBlocks,
  disclosureFromError,
  selectionKey,
  type DisclosureConsent,
} from '@/features/after-sales/packageDisclosureRules'
import { useAcknowledgeDisclosureMutation, usePackageDisclosureQuery } from '@/hooks/useCustomerAfterSales'
import type { PackageDisclosureView } from '@/types/res/customerAfterSalesRes'

/**
 * Công bố tấm pin đang mang đi sửa cho một lần mua / gia hạn gói theo tấm pin (backend eaea35b). `offSiteIds`: các tấm đang mang đi sửa
 * trong lựa chọn. Bản công bố đọc từ backend; lỗi 409 kèm bản mới thì thay bằng bản đó. Khách tự tick đồng ý; đồng ý gắn với đúng token
 * và lựa chọn lúc tick, đổi lựa chọn là mất. Trước khi mua, `acknowledge()` ghi nhận đồng ý (POST …/acknowledgements) và trả token để
 * gửi kèm lệnh mua; lệnh mua dùng đúng lần đồng ý đó. Không bao giờ đồng ý thay khách
 */
export function useDisclosureGate(contractId: string, offSiteIds: string[], enabled: boolean) {
  const key = selectionKey(offSiteIds)
  const query = usePackageDisclosureQuery(contractId, offSiteIds, { enabled })
  const ack = useAcknowledgeDisclosureMutation()
  const [consent, setConsent] = useState<DisclosureConsent>(null)
  const [served, setServed] = useState<{ key: string; view: PackageDisclosureView } | null>(null)

  const needed = enabled && offSiteIds.length > 0
  const fromServer = served?.key === key ? served.view : null
  const disclosure: PackageDisclosureView | null = fromServer ?? (needed ? (query.data ?? null) : null)
  const loading = needed && !fromServer && query.isPending
  const failed = needed && !fromServer && !disclosure && query.isError
  const checked = consentValid(consent, disclosure, key)

  return {
    disclosure,
    loading,
    failed,
    error: query.error,
    retry: () => void query.refetch(),
    checked,
    /** Còn phải đợi tải hoặc chờ khách tick thì chưa mua được */
    blocking: loading || failed || disclosureBlocks(disclosure, consent, key),
    acknowledging: ack.isPending,
    setChecked(on: boolean) {
      setConsent(on && disclosure?.disclosureToken ? { token: disclosure.disclosureToken, key } : null)
    },
    /** Lựa chọn đổi: bỏ đồng ý và bản công bố backend trả kèm lỗi */
    reset() {
      setConsent(null)
      setServed(null)
    },
    /** Lỗi 409 kèm bản công bố mới: hiện bản đó, bỏ đồng ý cũ. true khi đã nhận bản mới */
    take(e: unknown) {
      const fresh = disclosureFromError(e)
      if (!fresh) return false
      setServed({ key, view: fresh })
      setConsent(null)
      return true
    },
    /**
     * Ghi nhận đồng ý của khách cho bản đang hiện, trả token gửi kèm lệnh mua; không cần công bố thì null. Gọi khi `blocking` là false.
     * Lỗi (kể cả 409 token cũ) ném ra cho nơi gọi
     */
    async acknowledge(): Promise<string | null> {
      if (!disclosure?.acknowledgementRequired || !disclosure.disclosureToken) return null
      if (!checked) throw new Error('Đọc thông tin tấm pin đang mang đi sửa và tick ô đồng ý trước khi mua.')
      await ack.mutateAsync({
        contractId,
        body: {
          assetIds: disclosure.devices.map((d) => d.assetId),
          disclosureToken: disclosure.disclosureToken,
          acknowledged: true,
        },
      })
      return disclosure.disclosureToken
    },
  }
}
