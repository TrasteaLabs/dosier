import { displayName, remaining } from '../../../core/format'
import type { Attachment } from '../../../core/attachments'
import { ListItem } from '../../../core/ui/components'
import { EntryThumb } from '../../../core/ui/entries'
import { iconFor } from '../../../core/ui/icons'
import { daysBetween } from '../../../core/util'
import { statusLabel, type Category, type Item } from '../repo'

/** Fila de una cosa en una lista: icono de su categoría, marca y modelo, y aviso de garantía. */
export function ItemRow({ item, categories, today, cover }: { item: Item; categories: Category[]; today: string; cover?: Attachment | null }) {
  const category = categories.find((c) => c.id === item.categoryId)
  const left = item.warrantyUntil ? daysBetween(today, item.warrantyUntil) : null
  const subtitle = [item.brand, item.model].filter(Boolean).join(' · ')
  let trailing: string | undefined
  if (item.status !== 'active') trailing = statusLabel(item.status)
  else if (left !== null && left >= 0 && left <= 60) trailing = `Garantía: ${remaining(item.warrantyUntil!, today)}`
  return (
    <ListItem
      to={`/cosa/${item.id}`}
      leading={cover ? <EntryThumb cover={cover} icon={iconFor(category?.icon)} /> : iconFor(category?.icon)}
      leadingTone={left !== null && left >= 0 && left <= 30 ? 'warning' : 'secondary'}
      headline={displayName(item.name, item.createdAt)}
      supporting={subtitle || category?.name}
      trailing={trailing}
      muted={item.status !== 'active'}
    />
  )
}
