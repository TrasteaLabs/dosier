import type { ListItemProps } from './components'
import { Icon, type IconName } from './symbols/Icon'
import { useSeen, useThumbnailUrl, type ThumbFile } from './thumbnails'
import './papers.css'

/** Un papel en una lista: la miniatura de su primera página o, si no la hay, el icono de su tipo. */
export function PaperThumb({ file, icon, tone = 'secondary' }: { file: ThumbFile | null | undefined; icon: IconName; tone?: ListItemProps['leadingTone'] }) {
  const [ref, seen] = useSeen<HTMLSpanElement>()
  const url = useThumbnailUrl(file, seen)
  return (
    <span ref={ref} className={url ? 'paper-thumb' : `list-item__lead tone--${tone}`} aria-hidden>
      {url ? <img src={url} alt="" decoding="async" /> : <Icon name={icon} size="l" />}
    </span>
  )
}
