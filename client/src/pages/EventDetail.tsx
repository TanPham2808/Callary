import { useState } from 'react'
import { ChevronLeft, Copy, Gift, Leaf, Trash2, TriangleAlert } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, qs } from '../lib/api'
import { fmtDateLong, isPast, money, num, signed } from '../lib/format'
import { conflictsWith } from '../lib/conflicts'
import FlowerPicker from '../components/FlowerPicker'
import { ConflictWarning } from '../components/ConflictWarning'
import { DateField } from '../components/DateField'
import { DuplicateEventModal } from '../components/DuplicateEventModal'
import { ItemFlowersModal } from '../components/ItemFlowersModal'
import {
  ConfirmButton,
  Empty,
  ErrorBox,
  InlineInput,
  Loading,
  PageHeader,
  StatusBadge,
  useToast,
} from '../components/ui'
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  eventLabel,
  STATUS_LABEL,
  type DecorEvent,
  type DecorPackage,
  type EventPackageItem,
  type EventStatus,
  type RequirementResult,
} from '@shared/types'

export default function EventDetail() {
  const { id } = useParams<{ id: string }>()
  const eventId = Number(id)
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [duplicating, setDuplicating] = useState<DecorEvent | null>(null)
  // Hạng mục đang mở modal định lượng; giữ id để lấy bản mới nhất sau mỗi lần lưu.
  const [flowersOfItem, setFlowersOfItem] = useState<number | null>(null)

  const query = useQuery({
    queryKey: ['events', eventId],
    queryFn: () => api.get<DecorEvent>(`/api/events/${eventId}`),
    enabled: Number.isInteger(eventId),
  })

  // Các tiệc khác cùng ngày — dùng để phát hiện trùng sảnh / ca.
  const sameDay = useQuery({
    queryKey: ['events', 'day', query.data?.event_date],
    queryFn: () => api.get<DecorEvent[]>('/api/events' + qs({ from: query.data!.event_date, to: query.data!.event_date })),
    enabled: Boolean(query.data?.event_date),
  })

  const requirement = useQuery({
    queryKey: ['events', eventId, 'requirement'],
    queryFn: () => api.get<RequirementResult>(`/api/events/${eventId}/requirement`),
    enabled: Number.isInteger(eventId),
  })

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ halls: string[]; time_slots: string[] }>('/api/settings'),
    staleTime: Infinity,
  })

  const packages = useQuery({
    queryKey: ['packages'],
    queryFn: () => api.get<DecorPackage[]>('/api/packages'),
  })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['events'] })
    qc.invalidateQueries({ queryKey: ['reports'] })
  }
  const onError = (e: Error) => toast.show(e.message, 'error')

  const updateEvent = useMutation({
    mutationFn: (patch: Partial<DecorEvent>) => api.put(`/api/events/${eventId}`, patch),
    onSuccess: refresh,
    onError,
  })
  const removeEvent = useMutation({
    mutationFn: () => api.del(`/api/events/${eventId}`),
    onSuccess: () => {
      refresh()
      navigate('/calendar')
    },
    onError,
  })
  const addPackage = useMutation({
    mutationFn: (packageId: number) => api.post(`/api/events/${eventId}/packages`, { package_id: packageId }),
    onSuccess: refresh,
    onError,
  })
  const removePackage = useMutation({
    mutationFn: (epId: number) => api.del(`/api/events/packages/${epId}`),
    onSuccess: refresh,
    onError,
  })
  const updateItem = useMutation({
    mutationFn: ({ epiId, patch }: { epiId: number; patch: { quantity?: number; is_included?: boolean } }) =>
      api.put(`/api/events/package-items/${epiId}`, patch),
    onSuccess: refresh,
    onError,
  })
  const resync = useMutation({
    mutationFn: (epId: number) => api.post(`/api/events/packages/${epId}/resync`, {}),
    onSuccess: () => {
      refresh()
      toast.show('Đã đồng bộ hạng mục với gói gốc')
    },
    onError,
  })

  if (query.isLoading) return <Loading />
  if (query.error) return <ErrorBox error={query.error} />
  if (!query.data) return null

  const ev = query.data
  const usedPackageIds = (ev.packages ?? []).map((p) => p.package_id)
  const conflicts = conflictsWith(ev, sameDay.data ?? [], ev.id)

  // Tiệc đã diễn ra chỉ còn hai trạng thái hợp lý: Đã xong hoặc Huỷ.
  // Nếu đặt lại về Dự kiến / Đã chốt thì hôm sau hệ thống cũng tự chuyển lại,
  // nên ẩn luôn cho khỏi gây hiểu nhầm.
  const isEventPast = isPast(ev.event_date)
  const allStatuses = Object.keys(STATUS_LABEL) as EventStatus[]
  const statusOptions = isEventPast
    ? allStatuses.filter((s) => s === 'DA_XONG' || s === 'HUY' || s === ev.status)
    : allStatuses

  return (
    <>
      <div className="mb-3 text-sm">
        <Link to="/calendar" className="link inline-flex items-center gap-1">
          <ChevronLeft className="size-4" aria-hidden="true" />
          Lịch tiệc
        </Link>
      </div>

      <PageHeader
        title={eventLabel(ev)}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            {/* Gom phần chữ vào một span để dấu "·" có khoảng trắng hai bên */}
            <span>
              {fmtDateLong(ev.event_date)}
              {ev.hall && <> · {ev.hall}</>}
              {ev.time_slot && <> · {ev.time_slot}</>}
              {ev.table_count ? <> · {ev.table_count} bàn</> : null}
            </span>
            <StatusBadge status={ev.status} />
          </span>
        }
        actions={
          <>
            <button className="btn-secondary" onClick={() => setDuplicating(ev)}>
              <Copy className="size-4" /> Copy
            </button>
            <ConfirmButton
              className="btn-danger"
              message={`Xoá lịch tiệc "${eventLabel(ev)}"?`}
              onConfirm={() => removeEvent.mutate()}
            >
              Xoá lịch tiệc
            </ConfirmButton>
          </>
        }
      />

      {conflicts.length > 0 && (
        <div className="mb-5">
          <ConflictWarning conflicts={conflicts} event={ev} />
        </div>
      )}

      {ev.has_per_table === 1 && !ev.table_count && (
        <div role="alert" className="alert-warn mb-5">
          <TriangleAlert aria-hidden="true" />
          <p>
            Gói đã gắn có định lượng <strong>tính theo số bàn</strong> nhưng lịch tiệc chưa nhập số bàn — các dòng đó
            đang được tính là 0. Nhập số bàn ở phần Thông tin lịch tiệc bên dưới.
          </p>
        </div>
      )}

      {/* min-w-0: cột trái co lại được, bảng/ô dài cuộn trong khung riêng thay vì đẩy tràn trang */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          {/* Thông tin chung */}
          <section className="card">
            <div className="card-head">
              <h2 className="card-title">Thông tin lịch tiệc</h2>
            </div>
            {/* Mỗi ô bọc trong <label> để nhãn gắn với ô nhập (bấm nhãn là focus ô) */}
            <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 xl:grid-cols-3">
              <label className="block">
                <span className="label">Số bàn tiệc</span>
                <InlineInput
                  type="number"
                  min={0}
                  step={1}
                  className="input text-right"
                  value={ev.table_count ?? ''}
                  placeholder="VD: 40"
                  onCommit={(v) =>
                    updateEvent.mutate({ table_count: v.trim() === '' ? null : Number(v) || 0 })
                  }
                />
              </label>
              <div>
                <span className="label">Ngày tổ chức</span>
                <DateField
                  className="input"
                  value={ev.event_date}
                  onChange={(v) => updateEvent.mutate({ event_date: v })}
                  disablePast
                />
                {isEventPast && (
                  <p className="hint">
                    Tiệc đã diễn ra. Muốn xếp lại vào ngày mới thì bấm <strong>Copy</strong>.
                  </p>
                )}
              </div>
              <label className="block">
                <span className="label">Trạng thái</span>
                <select
                  className="input"
                  value={ev.status}
                  onChange={(e) => updateEvent.mutate({ status: e.target.value as EventStatus })}
                >
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Sảnh</span>
                <InlineInput
                  className="input"
                  value={ev.hall ?? ''}
                  placeholder="VD: Lầu 2"
                  onCommit={(v) => updateEvent.mutate({ hall: v.trim() || null })}
                />
              </label>
              <label className="block">
                <span className="label">Tiệc buổi</span>
                <select
                  className="input"
                  value={ev.time_slot ?? ''}
                  onChange={(e) => updateEvent.mutate({ time_slot: e.target.value || null })}
                >
                  <option value="">— Chưa chọn —</option>
                  {(settings.data?.time_slots ?? ['Sáng', 'Chiều']).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2 xl:col-span-1">
                <span className="label">Ghi chú</span>
                <InlineInput
                  className="input"
                  value={ev.note ?? ''}
                  placeholder="Yêu cầu riêng của khách…"
                  onCommit={(v) => updateEvent.mutate({ note: v.trim() || null })}
                />
              </label>
            </div>
            {settings.data && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-line-soft px-4 py-2.5 text-xs">
                <span className="text-ink-faint">Sảnh nhanh:</span>
                {settings.data.halls.map((h) => (
                  <button
                    key={h}
                    aria-pressed={ev.hall === h}
                    className={`min-h-8 rounded-md px-2.5 font-medium transition-colors pointer-coarse:min-h-11 pointer-coarse:px-3 ${
                      ev.hall === h ? 'bg-brand-100 text-brand-800' : 'text-ink-muted hover:bg-subtle hover:text-ink'
                    }`}
                    onClick={() => updateEvent.mutate({ hall: h })}
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Gói trang trí */}
          <section className="card">
            <div className="card-head">
              <h2 className="card-title">Gói trang trí đã gắn</h2>
              <div className="flex flex-wrap items-center gap-2">
                {(ev.packages ?? []).length > 0 && (
                  <span className="text-sm font-semibold text-primary-ink tabular-nums">
                    Tổng: {money((ev.packages ?? []).reduce((s, ep) => s + (ep.estimated_amount ?? 0), 0))}
                  </span>
                )}
                <select
                  aria-label="Thêm gói trang trí"
                  className="input input-sm w-auto max-w-56"
                  value=""
                  onChange={(e) => e.target.value && addPackage.mutate(Number(e.target.value))}
                >
                  <option value="">+ Thêm gói trang trí…</option>
                  {(packages.data ?? [])
                    .filter((p) => !usedPackageIds.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {packages.error && (
              <div className="px-4 pt-3">
                <ErrorBox error={packages.error} />
              </div>
            )}

            {(ev.packages ?? []).length === 0 && (
              <Empty icon={<Gift />}>Chưa gắn gói trang trí nào. Chọn một gói ở ô phía trên.</Empty>
            )}

            <div className="divide-y divide-line-soft">
              {(ev.packages ?? []).map((ep) => (
                <div key={ep.id} className="px-4 py-3">
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="font-semibold text-ink">{ep.package_name}</h3>
                    <span className="text-sm font-medium text-ink-muted tabular-nums">{money(ep.estimated_amount)}</span>
                    <Link className="btn-ghost btn-sm text-primary-ink" to={`/packages/${ep.package_id}`}>
                      Xem định lượng gói
                    </Link>
                    <button
                      className="btn-ghost btn-sm"
                      title="Cập nhật danh sách hạng mục theo gói gốc (nếu gói vừa được thêm/sửa hạng mục)"
                      onClick={() => resync.mutate(ep.id)}
                    >
                      Đồng bộ hạng mục
                    </button>
                    <ConfirmButton
                      className="btn-ghost btn-sm ml-auto text-danger hover:bg-danger-soft hover:text-danger"
                      message={`Gỡ gói "${ep.package_name}" khỏi lịch tiệc?`}
                      onConfirm={() => removePackage.mutate(ep.id)}
                    >
                      Gỡ gói
                    </ConfirmButton>
                  </div>

                  <div className="grid items-start gap-1.5 sm:grid-cols-2 2xl:grid-cols-3">
                    {(ep.items ?? []).map((item) => {
                      const flowers = item.flowers ?? []
                      const kept = flowers.filter((f) => !f.is_excluded).length
                      const badgeTone =
                        kept === flowers.length
                          ? 'bg-subtle text-ink-muted enabled:hover:bg-line'
                          : kept === 0
                            ? 'bg-danger-soft text-danger enabled:hover:bg-danger-line'
                            : 'bg-gold-100 text-gold-800 enabled:hover:bg-gold-200'
                      return (
                        <div
                          key={item.id}
                          className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm transition-colors
                                      ${item.is_included ? 'border-line bg-surface' : 'border-line-soft bg-subtle text-ink-faint'}`}
                        >
                          {/* Bọc ô tick và tên trong label để bấm vào tên cũng tick được — vùng chạm lớn hơn */}
                          <label className="flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 pointer-coarse:min-h-11">
                            <input
                              type="checkbox"
                              className="checkbox"
                              checked={item.is_included === 1}
                              onChange={(e) =>
                                updateItem.mutate({ epiId: item.id, patch: { is_included: e.target.checked } })
                              }
                            />
                            <span className="truncate" title={item.name_snapshot}>
                              {item.name_snapshot}
                            </span>
                          </label>
                          {flowers.length > 0 && (
                            <button
                              className={`min-h-7 shrink-0 rounded-md px-2 text-xs font-semibold tabular-nums transition-colors disabled:cursor-default disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${badgeTone}`}
                              title="Chọn / bỏ từng loại hoa của hạng mục này"
                              disabled={item.is_included === 0}
                              onClick={() => setFlowersOfItem(item.id)}
                            >
                              {kept}/{flowers.length}
                            </button>
                          )}
                          <InlineInput
                            type="number"
                            min={0}
                            step={1}
                            className="input input-sm w-16 shrink-0 text-right"
                            value={item.quantity}
                            disabled={item.is_included === 0}
                            onCommit={(v) => updateItem.mutate({ epiId: item.id, patch: { quantity: Number(v) || 0 } })}
                          />
                        </div>
                      )
                    })}
                    {(ep.items ?? []).length === 0 && (
                      <p className="text-sm text-ink-faint">Gói này chưa có hạng mục nào.</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Điều chỉnh linh động */}
          <AdjustmentsCard event={ev} onChanged={refresh} onError={onError} />
        </div>

        {/* Panel tổng hợp */}
        <aside className="lg:sticky lg:top-5 lg:self-start">
          <RequirementPanel data={requirement.data} loading={requirement.isFetching} error={requirement.error} />
        </aside>
      </div>

      <ItemFlowersModal
        eventId={eventId}
        item={
          ((ev.packages ?? []).flatMap((ep) => ep.items ?? []) as EventPackageItem[]).find(
            (i) => i.id === flowersOfItem,
          ) ?? null
        }
        eventTitle={eventLabel(ev)}
        onClose={() => setFlowersOfItem(null)}
        onChanged={(message) => {
          refresh()
          toast.show(message)
        }}
        onError={onError}
      />

      <DuplicateEventModal
        source={duplicating}
        onClose={() => setDuplicating(null)}
        onDone={() => {
          refresh()
          toast.show('Đã tạo bản sao của lịch tiệc')
        }}
      />
      {toast.node}
    </>
  )
}

/* --------------------------- Điều chỉnh hoa ----------------------------- */

function AdjustmentsCard({
  event,
  onChanged,
  onError,
}: {
  event: DecorEvent
  onChanged: () => void
  onError: (e: Error) => void
}) {
  const [mode, setMode] = useState<'delta' | 'replace' | 'package'>('delta')

  const [flowerId, setFlowerId] = useState<number | null>(null)
  const [delta, setDelta] = useState('')
  const [reason, setReason] = useState('')

  const [fromId, setFromId] = useState<number | null>(null)
  const [toId, setToId] = useState<number | null>(null)
  const [replaceQty, setReplaceQty] = useState('')
  const [replaceReason, setReplaceReason] = useState('')

  const [pkgId, setPkgId] = useState<number | null>(null)
  const [pkgQty, setPkgQty] = useState('1')
  const [pkgReason, setPkgReason] = useState('')
  const [pkgPreview, setPkgPreview] = useState<{ flower_id: number; name: string; unit: string; qty: string }[] | null>(
    null,
  )

  const packages = useQuery({
    queryKey: ['packages'],
    queryFn: () => api.get<DecorPackage[]>('/api/packages'),
  })
  const pkgDetail = useQuery({
    queryKey: ['packages', pkgId],
    queryFn: () => api.get<DecorPackage>(`/api/packages/${pkgId}`),
    enabled: pkgId !== null,
  })

  const add = useMutation({
    mutationFn: () =>
      api.post(`/api/events/${event.id}/adjustments`, {
        flower_id: flowerId,
        delta: Number(delta),
        reason: reason.trim() || null,
      }),
    onSuccess: () => {
      onChanged()
      setFlowerId(null)
      setDelta('')
      setReason('')
    },
    onError,
  })
  const replace = useMutation({
    mutationFn: () =>
      api.post(`/api/events/${event.id}/adjustments/replace`, {
        from_flower_id: fromId,
        to_flower_id: toId,
        quantity: Number(replaceQty),
        reason: replaceReason.trim() || null,
      }),
    onSuccess: () => {
      onChanged()
      setFromId(null)
      setToId(null)
      setReplaceQty('')
      setReplaceReason('')
    },
    onError,
  })
  const update = useMutation({
    mutationFn: ({ adjId, patch }: { adjId: number; patch: { delta?: number; reason?: string | null } }) =>
      api.put(`/api/events/adjustments/${adjId}`, patch),
    onSuccess: onChanged,
    onError,
  })
  const remove = useMutation({
    mutationFn: (adjId: number) => api.del(`/api/events/adjustments/${adjId}`),
    onSuccess: onChanged,
    onError,
  })
  const bulkSubtract = useMutation({
    mutationFn: () =>
      api.post(`/api/events/${event.id}/adjustments/bulk`, {
        items: (pkgPreview ?? [])
          .filter((r) => Number(r.qty) > 0)
          .map((r) => ({ flower_id: r.flower_id, delta: -Math.abs(Number(r.qty)), reason: pkgReason.trim() || null })),
      }),
    onSuccess: () => {
      onChanged()
      setPkgId(null)
      setPkgQty('1')
      setPkgReason('')
      setPkgPreview(null)
    },
    onError,
  })

  /**
   * Gộp định lượng hoa của gói đã chọn thành các dòng preview (bỏ hoa is_optional),
   * sẵn sàng để sửa/xoá trước khi lưu.
   *
   * Dòng tính theo bàn chỉ tính một lần cho cả tiệc (định lượng × số bàn), không
   * cộng dồn giữa các hạng mục và không nhân số lần áp gói — giống hệt cách
   * server tính trong services/calc.ts.
   */
  function buildPackagePreview() {
    const detail = pkgDetail.data
    if (!detail) return
    const applyCount = Number(pkgQty) || 0
    const tables = event.table_count ?? 0
    const map = new Map<number, { flower_id: number; name: string; unit: string; qty: number }>()
    const perTable = new Map<number, number>()
    for (const item of detail.items ?? []) {
      for (const f of item.flowers ?? []) {
        if (f.is_optional) continue
        const entry = map.get(f.flower_id)
        const row =
          entry ??
          { flower_id: f.flower_id, name: f.flower_name ?? '', unit: f.flower_unit ?? '', qty: 0 }
        if (!entry) map.set(f.flower_id, row)
        if (f.per_table) {
          // Giữ định lượng lớn nhất thay vì cộng dồn; catalog đã bắt các hạng
          // mục ghi giống nhau nên bình thường chỉ có một giá trị.
          const prev = perTable.get(f.flower_id) ?? 0
          const qty = f.quantity * tables
          if (qty > prev) {
            perTable.set(f.flower_id, qty)
            row.qty += qty - prev
          }
        } else {
          row.qty += f.quantity * applyCount
        }
      }
    }
    setPkgPreview(
      [...map.values()]
        .filter((r) => r.qty > 0)
        .map((r) => ({ ...r, qty: String(Math.round(r.qty * 100) / 100) })),
    )
  }

  const rows = event.adjustments ?? []
  const canAdd = flowerId !== null && Number(delta) !== 0 && !Number.isNaN(Number(delta))
  const canReplace =
    fromId !== null && toId !== null && fromId !== toId && Number(replaceQty) > 0 && !Number.isNaN(Number(replaceQty))
  const canBulkSubtract = (pkgPreview ?? []).some((r) => Number(r.qty) > 0)

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="card-title">Điều chỉnh linh động</h2>
        <span className="card-meta">Cộng thêm hoặc bớt so với định lượng chuẩn</span>
      </div>

      {rows.length > 0 && (
        <div className="table-scroll">
        <table className="table min-w-[480px]">
          <thead>
            <tr>
              <th>Loại hoa</th>
              <th className="w-32">Điều chỉnh</th>
              <th>Lý do</th>
              <th className="w-12"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="font-medium">{a.flower_name}</td>
                <td>
                  <div className="flex items-center gap-1">
                    <InlineInput
                      type="number"
                      step={0.5}
                      className={`input input-sm w-20 text-right font-semibold ${a.delta >= 0 ? 'text-primary-ink' : 'text-danger'}`}
                      value={a.delta}
                      onCommit={(v) => update.mutate({ adjId: a.id, patch: { delta: Number(v) || 0 } })}
                    />
                    <span className="unit">{a.flower_unit}</span>
                  </div>
                </td>
                <td>
                  <InlineInput
                    className="input input-sm"
                    value={a.reason ?? ''}
                    placeholder="VD: tận dụng hoa dư tiệc trưa"
                    onCommit={(v) => update.mutate({ adjId: a.id, patch: { reason: v.trim() || null } })}
                  />
                </td>
                <td className="text-right">
                  <button
                    className="btn-ghost btn-sm btn-icon text-danger hover:bg-danger-soft hover:text-danger"
                    onClick={() => remove.mutate(a.id)}
                    aria-label="Xóa"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      <div className="border-t border-line-soft px-4 pt-3">
        <div className="inline-flex flex-wrap gap-0.5 rounded-md border border-line bg-subtle p-0.5">
          {(
            [
              ['delta', 'Cộng / Trừ'],
              ['replace', 'Thay thế'],
              ['package', 'Trừ theo gói'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              aria-pressed={mode === m}
              className={`min-h-8 rounded px-3 text-xs font-medium transition-colors pointer-coarse:min-h-11 ${
                mode === m ? 'bg-surface text-ink shadow-raised' : 'text-ink-muted hover:text-ink'
              }`}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'package' ? (
        <>
          <div className="flex flex-wrap items-end gap-2 px-4 py-3">
            <div className="min-w-48 flex-1">
              <label className="label">Gói trang trí</label>
              <select
                className="input input-sm"
                value={pkgId ?? ''}
                onChange={(e) => {
                  setPkgId(e.target.value ? Number(e.target.value) : null)
                  setPkgPreview(null)
                }}
              >
                <option value="">— Chọn gói —</option>
                {(packages.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-32">
              <label className="label">Số lần áp dụng</label>
              <input
                className="input input-sm text-right"
                type="number"
                step={1}
                min={0}
                value={pkgQty}
                onChange={(e) => {
                  setPkgQty(e.target.value)
                  setPkgPreview(null)
                }}
              />
            </div>
            <button
              className="btn-secondary btn-sm"
              disabled={pkgId === null || pkgDetail.isFetching}
              onClick={buildPackagePreview}
            >
              Xem trước
            </button>
            <div className="min-w-48 flex-1">
              <label className="label">Lý do</label>
              <input
                className="input input-sm"
                value={pkgReason}
                onChange={(e) => setPkgReason(e.target.value)}
                placeholder="VD: khách huỷ bớt gói Cổng hoa"
              />
            </div>
          </div>

          {pkgPreview && (
            <div className="px-4 pb-3">
              <div className="table-scroll rounded-md border border-line">
                <table className="table min-w-[420px]">
                  <thead>
                    <tr>
                      <th>Loại hoa</th>
                      <th className="w-32">Số lượng trừ</th>
                      <th className="w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pkgPreview.map((r, i) => (
                      <tr key={r.flower_id}>
                        <td className="font-medium">{r.name}</td>
                        <td>
                          <div className="flex items-center gap-1">
                            <input
                              className="input input-sm w-20 text-right"
                              type="number"
                              step={0.5}
                              min={0}
                              value={r.qty}
                              onChange={(e) => {
                                const v = e.target.value
                                setPkgPreview((prev) => prev!.map((row, idx) => (idx === i ? { ...row, qty: v } : row)))
                              }}
                            />
                            <span className="unit">{r.unit}</span>
                          </div>
                        </td>
                        <td className="text-right">
                          <button
                            className="btn-ghost btn-sm btn-icon text-danger hover:bg-danger-soft hover:text-danger"
                            onClick={() => setPkgPreview((prev) => prev!.filter((_, idx) => idx !== i))}
                            aria-label="Bỏ dòng"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {pkgPreview.length === 0 && (
                      <tr>
                        <td colSpan={3} className="py-3 text-center text-xs text-ink-faint">
                          Không có hoa nào để trừ (đã bỏ hết dòng, hoặc gói không có định lượng phù hợp)
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  className="btn-primary btn-sm"
                  disabled={!canBulkSubtract || bulkSubtract.isPending}
                  onClick={() => bulkSubtract.mutate()}
                >
                  Lưu điều chỉnh
                </button>
              </div>
            </div>
          )}
        </>
      ) : mode === 'delta' ? (
        <div className="flex flex-wrap items-end gap-2 px-4 py-3">
          <div className="min-w-48 flex-1">
            <label className="label">Loại hoa</label>
            <FlowerPicker value={flowerId} onChange={(fid) => setFlowerId(fid)} />
          </div>
          <div className="w-28">
            <label className="label">+ / − số lượng</label>
            <input
              className="input input-sm text-right"
              type="number"
              step={0.5}
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              placeholder="VD: -3"
            />
          </div>
          <div className="min-w-48 flex-1">
            <label className="label">Lý do</label>
            <input
              className="input input-sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: dùng lại hoa dư của tiệc trước"
            />
          </div>
          <button className="btn-primary btn-sm" disabled={!canAdd || add.isPending} onClick={() => add.mutate()}>
            Thêm điều chỉnh
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2 px-4 py-3">
          <div className="min-w-48 flex-1">
            <label className="label">Hoa cũ</label>
            <FlowerPicker value={fromId} onChange={(fid) => setFromId(fid)} />
          </div>
          <div className="min-w-48 flex-1">
            <label className="label">Hoa mới</label>
            <FlowerPicker value={toId} onChange={(fid) => setToId(fid)} excludeIds={fromId ? [fromId] : []} />
          </div>
          <div className="w-28">
            <label className="label">Số lượng</label>
            <input
              className="input input-sm text-right"
              type="number"
              step={0.5}
              min={0}
              value={replaceQty}
              onChange={(e) => setReplaceQty(e.target.value)}
              placeholder="VD: 20"
            />
          </div>
          <div className="min-w-48 flex-1">
            <label className="label">Lý do</label>
            <input
              className="input input-sm"
              value={replaceReason}
              onChange={(e) => setReplaceReason(e.target.value)}
              placeholder="VD: đổi màu theo yêu cầu khách"
            />
          </div>
          <button
            className="btn-primary btn-sm"
            disabled={!canReplace || replace.isPending}
            onClick={() => replace.mutate()}
          >
            Thay thế
          </button>
        </div>
      )}
    </section>
  )
}

/* ------------------------- Panel tổng hợp hoa --------------------------- */

function RequirementPanel({
  data,
  loading,
  error,
}: {
  data?: RequirementResult
  loading: boolean
  error?: unknown
}) {
  if (!data)
    return (
      <div className="card">
        {error ? (
          <div className="p-4">
            <ErrorBox error={error} />
          </div>
        ) : loading ? (
          <Loading />
        ) : null}
      </div>
    )

  // Đơn giá tính theo đơn vị mua nên phải chia hệ số quy đổi (40 cành ÷ 12 × giá bịch).
  const total = data.rows.reduce((s, r) => s + (r.need / r.order_factor) * r.price, 0)

  return (
    <section className="card overflow-hidden">
      <div className="card-head">
        <h2 className="card-title">Tổng hợp hoa của lịch tiệc</h2>
        {loading && (
          <span role="status" className="card-meta">
            đang tính…
          </span>
        )}
      </div>

      {data.rows.length === 0 ? (
        <Empty icon={<Leaf />}>Chưa có hoa nào — hãy gắn gói trang trí cho lịch tiệc.</Empty>
      ) : (
        <div className="max-h-[62vh] overflow-y-auto">
          {CATEGORY_ORDER.map((cat) => {
            const rows = data.rows.filter((r) => r.category === cat)
            if (!rows.length) return null
            return (
              <div key={cat}>
                <div className="group-label">{CATEGORY_LABEL[cat]}</div>
                <table className="table">
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.flower_id}>
                        <td>
                          {r.name}
                          {r.adjustment !== 0 && (
                            <span
                              className={`ml-1.5 text-xs font-medium tabular-nums ${r.adjustment > 0 ? 'text-primary-ink' : 'text-danger'}`}
                            >
                              ({signed(r.adjustment)})
                            </span>
                          )}
                        </td>
                        <td className="num w-28">
                          <div>
                            <strong className="font-semibold">{num(r.need)}</strong> <span className="unit">{r.unit}</span>
                          </div>
                          {r.order_factor > 1 && (
                            <div className="text-xs text-ink-faint">
                              ≈ {num(r.need / r.order_factor)} {r.order_unit}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          })}
        </div>
      )}

      {total > 0 && (
        <div className="flex items-center justify-between gap-3 border-t border-line bg-brand-50 px-4 py-3 text-sm">
          <span className="text-brand-800">Ước tính chi phí hoa</span>
          <strong className="font-bold text-brand-800 tabular-nums">{money(total)}</strong>
        </div>
      )}
      <p className="card-foot">
        Con số ở đây là nhu cầu của riêng lịch tiệc, chưa trừ tồn kho. Xem{' '}
        <Link to="/reports" className="link">
          Báo cáo
        </Link>{' '}
        để biết số cần mua thực tế.
      </p>
    </section>
  )
}
