import { CalendarDays, CircleCheck, Flower2, Gift, TriangleAlert, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, qs } from '../lib/api'
import { fmtDate, fmtDateLong, fmtDateTime, money, num, today } from '../lib/format'
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge } from '../components/ui'
import {
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  eventLabel,
  type DecorEvent,
  type OrderBatch,
  type RequirementResult,
} from '@shared/types'

interface DashboardData {
  today: string
  until: string
  upcoming: DecorEvent[]
  week: RequirementResult
  counts: { packages: number; flowers: number; events: number; needs_review: number }
  stock: { flower_id: number; name: string; unit: string; quantity: number; updated_at: string }[]
}

export default function Dashboard() {
  const t = today()
  const query = useQuery({
    queryKey: ['reports', 'dashboard', t],
    queryFn: () => api.get<DashboardData>('/api/reports/dashboard' + qs({ today: t })),
  })

  const orderHistory = useQuery({
    queryKey: ['reports', 'order-history'],
    queryFn: () => api.get<OrderBatch[]>('/api/reports/order-status/history'),
  })

  if (query.isLoading) return <Loading />
  if (query.error) return <ErrorBox error={query.error} />
  if (!query.data) return null

  const d = query.data
  const buyRows = d.week.rows.filter((r) => r.to_buy > 0)
  const totalAmount = d.week.rows.reduce((s, r) => s + r.amount, 0)

  return (
    <>
      <PageHeader
        title="Tổng quan"
        subtitle={fmtDateLong(d.today)}
        actions={
          <>
            <Link className="btn-secondary" to="/calendar">
              Mở lịch
            </Link>
            <Link className="btn-primary" to={`/reports?from=${d.today}&to=${d.until}`}>
              Báo cáo 7 ngày tới
            </Link>
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          to="/calendar"
          label="Lịch tiệc 7 ngày tới"
          value={String(d.upcoming.length)}
          icon={CalendarDays}
          tone="accent"
        />
        <Stat to="/packages" label="Gói trang trí" value={String(d.counts.packages)} icon={Gift} tone="primary" />
        <Stat
          to="/flowers"
          label="Loại hoa / vật tư"
          value={String(d.counts.flowers)}
          icon={Flower2}
          tone="gold"
        />
        <Stat
          to={`/reports?from=${d.today}&to=${d.until}`}
          label="Chi phí hoa tuần này"
          value={totalAmount ? money(totalAmount) : '—'}
          icon={Wallet}
          tone="brand"
        />
      </div>

      {d.counts.needs_review > 0 && (
        <Link to="/flowers" className="alert-warn mb-5 flex-wrap justify-between transition-colors hover:bg-gold-100">
          <span className="flex min-w-0 items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>{d.counts.needs_review}</strong> loại hoa nhập từ Excel có tên chưa rõ ràng — nên kiểm tra lại.
            </span>
          </span>
          <span className="shrink-0 font-semibold underline underline-offset-2">Kiểm tra ngay →</span>
        </Link>
      )}

      {/* min-w-0 cho từng ô lưới để nội dung dài (tên gói) cắt bằng "…" thay vì đẩy tràn trang */}
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        {/* Lịch tiệc sắp tới */}
        <section className="card">
          <div className="card-head">
            <h2 className="card-title">Lịch tiệc sắp tới</h2>
            <span className="card-meta tabular-nums">
              {fmtDate(d.today)} — {fmtDate(d.until)}
            </span>
          </div>
          {d.upcoming.length === 0 ? (
            <Empty icon={<CalendarDays />}>
              Không có lịch tiệc nào trong 7 ngày tới.{' '}
              <Link to="/calendar" className="link">
                Thêm lịch tiệc
              </Link>
            </Empty>
          ) : (
            <ul className="divide-y divide-line-soft">
              {d.upcoming.map((e) => (
                <li key={e.id}>
                  <Link
                    to={`/events/${e.id}`}
                    className="block px-4 py-3 transition-colors hover:bg-brand-50/50 focus-visible:-outline-offset-2"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-ink">{eventLabel(e)}</span>
                      <StatusBadge status={e.status} />
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
                      {fmtDate(e.event_date)}
                      {e.hall && ` · ${e.hall}`}
                      {e.time_slot && ` · ${e.time_slot}`}
                    </div>
                    {e.package_names && (
                      <p className="mt-1 flex min-w-0 items-center gap-1 text-xs text-ink-faint">
                        <Gift className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{e.package_names}</span>
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Hoa cần mua tuần này */}
        <section className="card overflow-hidden">
          <div className="card-head">
            <h2 className="card-title">Hoa cần mua trong 7 ngày tới</h2>
            <Link className="link text-xs" to={`/reports?from=${d.today}&to=${d.until}`}>
              Xem đầy đủ →
            </Link>
          </div>
          {buyRows.length === 0 ? (
            <Empty icon={<CircleCheck />}>Không cần mua thêm hoa nào — tồn kho đã đủ hoặc chưa có lịch tiệc.</Empty>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Loại hoa</th>
                    <th>
                      <span className="sr-only">Tồn kho</span>
                    </th>
                    <th className="w-32 text-right">Cần mua</th>
                  </tr>
                </thead>
                <tbody>
                  {CATEGORY_ORDER.map((cat) => {
                    const rows = buyRows.filter((r) => r.category === cat)
                    if (!rows.length) return null
                    return [
                      <tr key={`h-${cat}`} className="table-group">
                        <td colSpan={3}>{CATEGORY_LABEL[cat]}</td>
                      </tr>,
                      ...rows.map((r) => (
                        <tr key={r.flower_id}>
                          <td>{r.name}</td>
                          <td className="num text-xs text-ink-faint">{r.stock > 0 && `tồn ${num(r.stock)}`}</td>
                          {/* Đây là danh sách đi chợ nên ghi theo đơn vị mua, kèm số theo đơn vị dùng. */}
                          <td className="num">
                            <strong className="font-semibold">{num(r.order_qty)}</strong>{' '}
                            <span className="unit">{r.order_unit}</span>
                            {r.order_factor > 1 && (
                              <div className="text-xs text-ink-faint">
                                = {num(r.to_buy)} {r.unit}
                              </div>
                            )}
                          </td>
                        </tr>
                      )),
                    ]
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {d.stock.length > 0 && (
        <section className="card mt-5">
          <div className="card-head">
            <h2 className="card-title">Hoa đang tồn trong kho</h2>
            <Link className="link text-xs" to="/inventory">
              Quản lý kho →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 px-4 py-3">
            {d.stock.map((s) => (
              <span
                key={s.flower_id}
                className="badge bg-brand-50 text-brand-800 ring-1 ring-brand-200 ring-inset"
                title={`Cập nhật ${s.updated_at}`}
              >
                {s.name}
                <strong className="ml-0.5 font-semibold tabular-nums">
                  {num(s.quantity)} {s.unit}
                </strong>
              </span>
            ))}
          </div>
        </section>
      )}

      {orderHistory.error && (
        <div className="mt-5">
          <ErrorBox error={orderHistory.error} />
        </div>
      )}

      {(orderHistory.data ?? []).length > 0 && (
        <section className="card mt-5">
          <div className="card-head">
            <h2 className="card-title">Danh sách đã order gần đây</h2>
            <Link className="link text-xs" to="/reports">
              Xem báo cáo →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 px-4 py-3">
            {(orderHistory.data ?? []).slice(0, 12).map((b) => (
              <Link
                key={`${b.range_from}_${b.range_to}`}
                to={`/reports?from=${b.range_from}&to=${b.range_to}`}
                className="badge min-h-8 bg-surface text-ink-muted tabular-nums ring-1 ring-line-strong ring-inset transition-colors hover:bg-brand-50 hover:text-brand-800 hover:ring-brand-200 pointer-coarse:min-h-11"
                title={`Đã đặt lúc ${fmtDateTime(b.ordered_at)}`}
              >
                {fmtDate(b.range_from)}
                {b.range_from !== b.range_to && ` — ${fmtDate(b.range_to)}`}
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
