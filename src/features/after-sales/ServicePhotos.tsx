import { useCallback, useEffect, useState } from 'react'
import { Button, buttonClass } from '@/components/common/ui/button'
import { DialogFooter, DialogTitle, ModalDialog } from '@/components/common/ui/dialog'
import { Skeleton } from '@/components/common/ui/states'
import { photoCaption } from '@/features/after-sales/serviceDisplay'
import { formatMoment } from '@/features/scheduling/schedulingDisplay'
import { errorMessage } from '@/services/api/errors'
import type { ServiceEvidenceUrlView, ServiceEvidenceView } from '@/types/res/customerAfterSalesRes'

// Ảnh của yêu cầu / buổi hẹn. Kho ảnh riêng tư nên mỗi ảnh xin một link ký sẵn khi hiện; link chỉ giữ trong state. Bấm ảnh thì xem
// lớn ngay trong trang (dùng lại link của ảnh nhỏ, link hết hạn thì xin lại một lần), không mở tab mới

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

/** Link ký sẵn của một ảnh, hoặc câu lỗi khi không xin được */
type PhotoLink = { url: string } | { error: string }

function Photo({
  photo,
  getUrl,
  onLink,
  onOpen,
}: {
  photo: ServiceEvidenceView
  getUrl: PhotoUrlFetcher
  /** Báo link (hoặc lỗi) lên để khung xem lớn dùng lại, không xin link mới */
  onLink: (evidenceId: string, link: PhotoLink) => void
  onOpen: () => void
}) {
  const { url, error } = usePhotoUrl(photo.evidenceId, getUrl)
  const caption = photoCaption(photo.caption)

  useEffect(() => {
    if (url) onLink(photo.evidenceId, { url })
    else if (error) onLink(photo.evidenceId, { error })
  }, [photo.evidenceId, url, error, onLink])

  return (
    <figure className="space-y-1">
      {url ? (
        <button
          type="button"
          aria-haspopup="dialog"
          className="block w-full cursor-zoom-in rounded-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onClick={onOpen}
        >
          <img
            src={url}
            alt={caption ?? 'Ảnh hiện trường'}
            className="aspect-4/3 w-full rounded-container border border-line object-cover"
          />
        </button>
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
  const [links, setLinks] = useState<Record<string, PhotoLink>>({})
  const [open, setOpen] = useState<number | null>(null)
  const remember = useCallback((evidenceId: string, link: PhotoLink) => {
    setLinks((all) => ({ ...all, [evidenceId]: link }))
  }, [])

  if (photos.length === 0) return <p className="text-body text-fg-2">{emptyText}</p>
  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {photos.map((photo, i) => (
          <Photo key={photo.evidenceId} photo={photo} getUrl={getUrl} onLink={remember} onOpen={() => setOpen(i)} />
        ))}
      </div>
      {open !== null && photos[open] && (
        <PhotoViewer
          photos={photos}
          index={open}
          links={links}
          getUrl={getUrl}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}

/** Xem lớn trong hộp thoại; nhiều ảnh thì có Ảnh trước / Ảnh sau và phím mũi tên trái phải, Esc để đóng */
function PhotoViewer({
  photos,
  index,
  links,
  getUrl,
  onIndex,
  onClose,
}: {
  photos: ServiceEvidenceView[]
  index: number
  links: Record<string, PhotoLink>
  getUrl: PhotoUrlFetcher
  onIndex: (index: number) => void
  onClose: () => void
}) {
  // Link xin lại khi ảnh lớn không hiện (thường do link của ảnh nhỏ đã hết hạn); mỗi ảnh chỉ xin lại một lần
  const [fresh, setFresh] = useState<Record<string, PhotoLink>>({})
  const [retried, setRetried] = useState<string[]>([])
  const photo = photos[index]!
  const count = photos.length
  const caption = photoCaption(photo.caption)
  const link = fresh[photo.evidenceId] ?? links[photo.evidenceId]
  const url = link && 'url' in link ? link.url : null
  const error = link && 'error' in link ? link.error : null
  const go = (step: number) => onIndex((index + step + count) % count)

  function broken() {
    const id = photo.evidenceId
    if (retried.includes(id)) {
      setFresh((all) => ({ ...all, [id]: { error: 'Không hiển thị được ảnh.' } }))
      return
    }
    setRetried((all) => [...all, id])
    getUrl(id).then(
      (view) => setFresh((all) => ({ ...all, [id]: { url: view.url } })),
      (e: unknown) => setFresh((all) => ({ ...all, [id]: { error: errorMessage(e) } })),
    )
  }

  return (
    <ModalDialog
      open
      onOpenChange={(o) => !o && onClose()}
      className="max-h-[calc(100dvh-2rem)] w-full max-w-5xl overflow-y-auto"
      aria-label={count > 1 ? `Ảnh ${index + 1} trong ${count} ảnh` : 'Ảnh'}
      onKeyDown={(e) => {
        if (count < 2) return
        if (e.key === 'ArrowLeft') go(-1)
        else if (e.key === 'ArrowRight') go(1)
      }}
    >
      <DialogTitle>{count > 1 ? `Ảnh ${index + 1}/${count}` : 'Ảnh'}</DialogTitle>
      <p className="tnum mt-1 text-meta text-fg-2">
        {caption ? `${caption}, ` : ''}
        {formatMoment(photo.addedAt)}
      </p>
      <div className="mt-4">
        {url ? (
          <img
            key={url}
            src={url}
            alt={caption ?? 'Ảnh hiện trường'}
            className="mx-auto max-h-[calc(100dvh-14rem)] w-auto max-w-full rounded-control border border-line object-contain"
            onError={broken}
          />
        ) : error ? (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        ) : (
          <Skeleton className="h-96" />
        )}
      </div>
      <DialogFooter className="flex-wrap">
        {count > 1 && (
          <>
            <Button variant="secondary" icon="chevron_left" onClick={() => go(-1)}>
              Ảnh trước
            </Button>
            <Button variant="secondary" icon="chevron_right" onClick={() => go(1)}>
              Ảnh sau
            </Button>
          </>
        )}
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary')}>
            Mở tab mới
          </a>
        )}
        <Button icon="close" variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      </DialogFooter>
    </ModalDialog>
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
