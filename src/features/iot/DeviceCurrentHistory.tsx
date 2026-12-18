import { Skeleton } from '@/components/common/ui/states'
import { CurrentChart } from '@/features/iot/CurrentChart'
import { formatReadingTime, iotErrorMessage } from '@/features/iot/iotDisplay'
import { chartPoints, mergeHistory } from '@/features/iot/iotRules'
import { useIotHistoryQuery } from '@/hooks/useIot'
import { Button } from '@/components/common/ui/button'
import { Notice } from '@/components/common/ui/lists'

// Số đo theo thời gian của một thiết bị trong chi tiết thiết bị (quản trị). Lịch sử đọc theo công trình đang gắn rồi chỉ giữ số đo của
// chính thiết bị này. Phần cứng chỉ đo dòng điện (A): công suất và điện năng (kWh) backend trả NOT_AVAILABLE nên không vẽ, không tự tính

export function DeviceCurrentHistory({
  projectId,
  deviceId,
}: {
  projectId: string
  /** Mã firmware (vd. ESP32-001) */
  deviceId: string
}) {
  const query = useIotHistoryQuery('staff', projectId, {})
  const readings = mergeHistory(query.data?.pages ?? []).filter((r) => r.deviceId === deviceId)
  const points = chartPoints(readings)

  return (
    <section aria-labelledby="device-current-history" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="device-current-history" className="text-body font-semibold text-fg">
          Dòng điện theo thời gian (A)
        </h3>
        {readings.length > 0 && (
          <p className="tnum text-meta text-fg-2">Mới nhất {formatReadingTime(readings[0]!.receivedAt)}</p>
        )}
      </div>
      {query.isPending ? (
        <Skeleton className="h-56" />
      ) : query.isError && readings.length === 0 ? (
        <Notice tone="warn">{iotErrorMessage(query.error)}</Notice>
      ) : readings.length === 0 ? (
        <p className="text-body text-fg-2">Thiết bị chưa gửi số đo nào tại công trình này.</p>
      ) : (
        <>
          <CurrentChart points={points} height={220} />
          {query.hasNextPage && (
            <Button
              size="sm"
              variant="secondary"
              icon="history"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? 'Đang tải…' : 'Tải số đo cũ hơn'}
            </Button>
          )}
        </>
      )}
      <p className="text-meta text-fg-2">Thiết bị chỉ đo dòng điện; công suất và điện năng chưa đo được.</p>
    </section>
  )
}
