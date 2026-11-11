import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fmtDate } from '../lib/format'
import { slotLabel } from '../lib/conflicts'
import { eventLabel, type DecorEvent } from '@shared/types'

/**
 * Cảnh báo hai tiệc bị xếp trùng chỗ (cùng ngày, cùng sảnh, cùng ca).
 * Chỉ cảnh báo chứ không chặn — đôi khi xếp trùng là cố ý.
 */
export function ConflictWarning({
  conflicts,
  event,
  linkToConflicts = true,
}: {
  conflicts: DecorEvent[]
  /** Tiệc đang xét — dùng để hiển thị đúng chỗ bị trùng */
  event: Pick<DecorEvent, 'event_date' | 'hall' | 'time_slot'>
  linkToConflicts?: boolean
}) {
  if (conflicts.length === 0) return null

  return (
    <div role="alert" className="rounded-lg border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger">
      <div className="flex items-start gap-1.5 font-semibold">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Trùng chỗ — {slotLabel(event)} ngày {fmtDate(event.event_date)} đã có{' '}
        {conflicts.length === 1 ? 'một tiệc khác' : `${conflicts.length} tiệc khác`}
      </div>
      <ul className="mt-1 space-y-0.5 pl-5">
        {conflicts.map((c) => (
          <li key={c.id} className="list-disc">
            {linkToConflicts ? (
              <Link to={`/events/${c.id}`} className="font-medium underline underline-offset-2 hover:no-underline">
                {eventLabel(c)}
              </Link>
            ) : (
              <span className="font-medium">{eventLabel(c)}</span>
            )}
            {c.package_names && <span className="text-ink-muted"> — {c.package_names}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Banner tổng hợp cho trang Lịch: liệt kê tất cả các nhóm tiệc trùng chỗ
 * trong khoảng ngày đang xem.
 */
export function ConflictSummary({ events, conflicts }: { events: DecorEvent[]; conflicts: Map<number, DecorEvent[]> }) {
  if (conflicts.size === 0) return null

  // Mỗi nhóm trùng chỉ hiện một dòng — lấy tiệc có id nhỏ nhất làm đại diện.
  const groups = events
    .filter((e) => {
      const others = conflicts.get(e.id)
      return others && others.every((o) => o.id > e.id)
    })
    .map((e) => ({ lead: e, others: conflicts.get(e.id)! }))

  if (!groups.length) return null

  return (
    <div role="alert" className="mb-4 rounded-lg border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger">
      <div className="flex items-start gap-1.5 font-semibold">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Có {groups.length} chỗ bị xếp trùng trong khoảng đang xem
      </div>
      <ul className="mt-1 space-y-0.5 pl-5">
        {groups.map(({ lead, others }) => (
          <li key={lead.id} className="list-disc">
            <span className="font-medium">
              {fmtDate(lead.event_date)} · {slotLabel(lead)}
            </span>
            {' — '}
            {[lead, ...others].map((e, i) => (
              <span key={e.id}>
                {i > 0 && ' · '}
                <Link to={`/events/${e.id}`} className="underline underline-offset-2 hover:no-underline">
                  {e.title}
                </Link>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
