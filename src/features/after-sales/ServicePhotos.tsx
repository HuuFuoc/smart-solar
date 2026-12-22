import { useEffect, useState } from 'react'
import { Skeleton } from '@/components/common/ui/states'
import { photoCaption } from '@/features/after-sales/serviceDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { errorMessage } from '@/services/api/errors'
import type { ServiceEvidenceUrlView, ServiceEvidenceView } from '@/types/res/customerAfterSalesRes'

// Ảnh của yêu cầu / buổi hẹn. Kho ảnh riêng tư nên mỗi ảnh xin một link ký sẵn khi hiện; link chỉ giữ trong state

/** Nơi gọi bọc bằng useCallback, nếu không mỗi lần vẽ lại sẽ xin link mới */
export type PhotoUrlFetcher = (evidenceId: string) => Promise<ServiceEvidenceUrlView>

/** Xin link ký sẵn của một ảnh khi ảnh hiện */
function usePhotoUrl(evidenceId: string, getUrl: PhotoUrlFetcher) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    getUrl(evidenceId).then(
      (view) => alive && setUrl(view.url),
      (e: unknown) => alive && setError(errorMessage(e)),
    )
    return () => {
      alive = false
    }
  }, [evidenceId, getUrl])

  return { url, error }
}

function Photo({ photo, getUrl }: { photo: ServiceEvidenceView; getUrl: PhotoUrlFetcher }) {
  const { url, error } = usePhotoUrl(photo.evidenceId, getUrl)
  const caption = photoCaption(photo.caption)

  return (
    <figure className="space-y-1">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="block">
          <img
            src={url}
            alt={caption ?? 'Ảnh hiện trường'}
            className="aspect-4/3 w-full rounded-container border border-line object-cover"
          />
        </a>
      ) : error ? (
        <p className="flex aspect-4/3 items-center justify-center rounded-container border border-line p-3 text-center text-meta text-fg-2">
          {error}
        </p>
      ) : (
        <Skeleton className="aspect-4/3 w-full" />
      )}
      <figcaption className="tnum text-meta text-fg-2">
        {caption ? `${caption}, ` : ''}
        {formatMoment(photo.addedAt)}
      </figcaption>
    </figure>
  )
}

export function ServicePhotos({
  photos,
  getUrl,
  emptyText,
}: {
  photos: ServiceEvidenceView[]
  getUrl: PhotoUrlFetcher
  emptyText: string
}) {
  if (photos.length === 0) return <p className="text-body text-fg-2">{emptyText}</p>
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
      {photos.map((photo) => (
        <Photo key={photo.evidenceId} photo={photo} getUrl={getUrl} />
      ))}
    </div>
  )
}

function PhotoOption({
  photo,
  index,
  getUrl,
  checked,
  disabled,
  onToggle,
}: {
  photo: ServiceEvidenceView
  index: number
  getUrl: PhotoUrlFetcher
  checked: boolean
  disabled: boolean
  onToggle: () => void
}) {
  const { url, error } = usePhotoUrl(photo.evidenceId, getUrl)
  const caption = photoCaption(photo.caption)
  return (
    <label className="relative block cursor-pointer overflow-hidden rounded-container border border-line-2 has-checked:border-accent-line has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-60">
      {url ? (
        <img src={url} alt="" className="aspect-4/3 w-full object-cover" />
      ) : error ? (
        <span className="flex aspect-4/3 items-center justify-center p-3 text-center text-meta text-fg-2">{error}</span>
      ) : (
        <Skeleton className="aspect-4/3 w-full" />
      )}
      <input
        type="checkbox"
        className="absolute top-2 left-2 size-5 accent-accent"
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
      />
      <span className="block p-2 text-meta">
        <span className="block text-fg">{`Ảnh ${index + 1}${caption ? `: ${caption}` : ''}`}</span>
        <span className="tnum block text-fg-2">{formatMoment(photo.addedAt)}</span>
      </span>
    </label>
  )
}

/** Chọn trong các ảnh đã có: bấm vào ảnh để chọn hoặc bỏ. Đủ `max` ảnh thì khoá ảnh chưa chọn */
export function ServicePhotoPicker({
  photos,
  getUrl,
  selected,
  max,
  disabled,
  onChange,
}: {
  photos: ServiceEvidenceView[]
  getUrl: PhotoUrlFetcher
  selected: string[]
  max: number
  disabled: boolean
  onChange: (evidenceIds: string[]) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {photos.map((photo, i) => {
        const checked = selected.includes(photo.evidenceId)
        return (
          <PhotoOption
            key={photo.evidenceId}
            photo={photo}
            index={i}
            getUrl={getUrl}
            checked={checked}
            disabled={disabled || (!checked && selected.length >= max)}
            onToggle={() =>
              onChange(checked ? selected.filter((x) => x !== photo.evidenceId) : [...selected, photo.evidenceId])
            }
          />
        )
      })}
    </div>
  )
}
