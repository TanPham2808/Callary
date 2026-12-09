import { useMemo, useState } from 'react'
import { CalendarDays, CircleCheck, Download, FileText, Flower2, PackageCheck, Wallet } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, downloadFile, qs } from '../lib/api'
import { addDays, endOfMonth, fmtDate, fmtDateTime, money, num, startOfMonth, startOfWeek, today } from '../lib/format'
import { DateField } from '../components/DateField'
import { Empty, ErrorBox, Loading, PageHeader, Stat, useToast } from '../components/ui'
import { CATEGORY_LABEL, CATEGORY_ORDER, type DailyStat, type OrderBatch, type RequirementResult } from '@shared/types'

type Preset = 'today' | 'week' | 'month' | 'custom'

export default function Reports() {
  const [params, setParams] = useSearchParams()
  const t = today()
  const toast = useToast()

  const [from, setFrom] = useState(params.get('from') ?? t)
  const [to, setTo] = useState(params.get('to') ?? t)
  const [hall, setHall] = useState('')
  const [includeOptional, setIncludeOptional] = useState(false)
  const [search, setSearch] = useState('')
  const [preset, setPreset] = useState<Preset>(params.get('from') ? 'custom' : 'today')

  const applyPreset = (p: Preset) => {
    setPreset(p)
    if (p === 'today') {
      setFrom(t)
      setTo(t)
    } else if (p === 'week') {
      const s = startOfWeek(t)
      setFrom(s)
      setTo(addDays(s, 6))
    } else if (p === 'month') {
      setFrom(startOfMonth(t))
      setTo(endOfMonth(t))
    }
  }

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<{ halls: string[] }>('/api/settings'),
    staleTime: Infinity,
  })

  const args = { from, to, hall: hall || undefined, include_optional: includeOptional ? 1 : undefined }

  const report = useQuery({
    queryKey: ['reports', 'requirement', args],
    queryFn: () => api.get<RequirementResult>('/api/reports/requirement' + qs(args)),
    enabled: Boolean(from && to && from <= to),
  })

  const daily = useQuery({
    queryKey: ['reports', 'daily', args],
    queryFn: () => api.get<DailyStat[]>('/api/reports/daily' + qs(args)),
    enabled: Boolean(from && to && from <= to),
  })

  const history = useQuery({
    queryKey: ['reports', 'order-history'],
    queryFn: () => api.get<OrderBatch[]>('/api/reports/order-status/history'),
  })

  const qc = useQueryClient()
  const requirementKey = ['reports', 'requirement', args]
  const setOrderStatus = useMutation({
    mutationFn: (v: { from: string; to: string; ordered: boolean }) => api.put('/api/reports/order-status', v),
    onMutate: async (v) => {
      if (v.from !== from || v.to !== to) return {}
      await qc.cancelQueries({ queryKey: requirementKey })
      const prev = qc.getQueryData<RequirementResult>(requirementKey)
      qc.setQueryData<RequirementResult>(requirementKey, (old) => (old ? { ...old, ordered: v.ordered } : old))
      return { prev }
    },
    onError: (_err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(requirementKey, ctx.prev)
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'order-history'] })
    },
  })

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (report.data?.rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q))
  }, [report.data, search])

  const exportUrl = '/api/export' + qs(args)
  const exportWordUrl = '/api/export/word' + qs(args)

  const exportExcel = useMutation({
    mutationFn: () => downloadFile(exportUrl, 'BaoCaoHoa.xlsx'),
    onError: (err) => toast.show(err instanceof ApiError ? err.message : 'Xuất file thất bại', 'error'),
  })
  const exportWord = useMutation({
    mutationFn: () => downloadFile(exportWordUrl, 'DonHangHoa.docx'),
    onError: (err) => toast.show(err instanceof ApiError ? err.message : 'Xuất file thất bại', 'error'),
  })

  const totals = useMemo(() => {
    const src = report.data?.rows ?? []
    return {
      toBuy: src.reduce((s, r) => s + r.to_buy, 0),
      stockUsed: src.reduce((s, r) => s + Math.min(r.stock, r.need), 0),
      amount: src.reduce((s, r) => s + r.amount, 0),
    }
  }, [report.data])

  return (
    <>
      <PageHeader
        title="Báo cáo hoa cần mua"
        subtitle={
          report.data
            ? `${report.data.event_count} lịch tiệc · ${report.data.rows.length} loại hoa · ${fmtDate(from)} — ${fmtDate(to)}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {report.data && (
              <button
                type="button"
                aria-pressed={report.data.ordered}
                className={
                  report.data.ordered
                    ? 'btn-secondary border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100'
                    : 'btn-secondary'
                }
                disabled={setOrderStatus.isPending}
                onClick={() => setOrderStatus.mutate({ from, to, ordered: !report.data!.ordered })}
              >
                {report.data.ordered ? (
                  <>
                    <CircleCheck className="size-4" aria-hidden="true" /> Đã Order
                  </>
                ) : (
                  'Đánh dấu Đã Order'
                )}
              </button>
            )}
            <button
              type="button"
              className="btn-primary"
              disabled={exportExcel.isPending}
              onClick={() => {
                setParams({ from, to })
                exportExcel.mutate()
              }}
            >
              <Download className="size-4" /> Xuất file Excel
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={exportWord.isPending}
              onClick={() => {
                setParams({ from, to })
                exportWord.mutate()
              }}
            >
              <Download className="size-4" /> Xuất file Word
            </button>
          </div>
        }
      />

      <div className="card mb-5">
        <div className="flex flex-wrap items-end gap-3 px-4 py-3">
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['today', 'Hôm nay'],
                ['week', 'Tuần này'],
                ['month', 'Tháng này'],
              ] as [Preset, string][]
            ).map(([p, label]) => (
              <button
                key={p}
                aria-pressed={preset === p}
                className={preset === p ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                onClick={() => applyPreset(p)}
              >
                {label}
              </button>
            ))}
          </div>

          <DateField
            label="Từ ngày"
            value={from}
            onChange={(v) => {
              setFrom(v)
              setPreset('custom')
            }}
          />
          <DateField
            label="Đến ngày"
            value={to}
            onChange={(v) => {
              setTo(v)
              setPreset('custom')
            }}
          />
          <label className="block">
            <span className="label">Sảnh</span>
            <select className="input input-sm w-40" value={hall} onChange={(e) => setHall(e.target.value)}>
              <option value="">Tất cả sảnh</option>
              {(settings.data?.halls ?? []).map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Tìm loại hoa</span>
            <input
              className="input input-sm w-44"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc trong bảng…"
            />
          </label>
          <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm text-ink-muted pointer-coarse:min-h-11">
            <input
              type="checkbox"
              className="checkbox"
              checked={includeOptional}
              onChange={(e) => setIncludeOptional(e.target.checked)}
            />
            Tính cả phương án thay thế
          </label>
        </div>
      </div>

      {from > to && (
        <div className="mb-5">
          <ErrorBox error={new Error('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc')} />
        </div>
      )}
      {report.isLoading && <Loading />}
      {report.error && (
        <div className="mb-5">
          <ErrorBox error={report.error} />
        </div>
      )}

      {report.data && (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Lịch tiệc" value={String(report.data.event_count)} icon={CalendarDays} tone="accent" />
            <Stat label="Loại hoa cần" value={String(report.data.rows.length)} icon={Flower2} tone="gold" />
            <Stat label="Tận dụng từ kho" value={num(totals.stockUsed)} icon={PackageCheck} tone="primary" />
            <Stat label="Chi phí cần mua" value={money(totals.amount)} icon={Wallet} tone="brand" />
          </div>

          {report.data.rows.length === 0 ? (
            <div className="card">
              <Empty icon={<FileText />}>
                Không có lịch tiệc nào trong khoảng ngày đã chọn — chưa có hoa nào cần chuẩn bị.
              </Empty>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="card-head">
                <h2 className="card-title">Chi tiết theo loại hoa</h2>
                <span className="card-meta">
                  Cần mua = Nhu cầu − Tồn kho (đã trừ phần dành cho tiệc các ngày trước) · Đặt NCC làm tròn lên nguyên đơn vị mua · {rows.length} dòng
                </span>
              </div>
              <div className="max-h-[65vh] overflow-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-10 text-right">#</th>
                      <th className="sticky left-0 z-20 min-w-48 bg-subtle">Tên hoa</th>
                      <th className="w-16">ĐV dùng</th>
                      <th className="w-28 text-right">Định lượng gói</th>
                      <th className="w-24 text-right">Điều chỉnh</th>
                      <th className="w-24 text-right">Nhu cầu</th>
                      <th className="w-24 text-right">Tồn kho</th>
                      <th className="w-28 text-right">Cần mua</th>
                      <th className="w-32 text-right">Đặt NCC</th>
                      <th className="w-28 text-right">Đơn giá / ĐV mua</th>
                      <th className="w-32 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CATEGORY_ORDER.map((cat) => {
                      const catRows = rows.filter((r) => r.category === cat)
                      if (!catRows.length) return null
                      const subQty = catRows.reduce((s, r) => s + r.to_buy, 0)
                      const subAmount = catRows.reduce((s, r) => s + r.amount, 0)
                      return [
                        <tr key={`h-${cat}`} className="table-group">
                          <td colSpan={11}>
                            {CATEGORY_LABEL[cat]}
                          </td>
                        </tr>,
                        ...catRows.map((r, i) => (
                          <tr key={r.flower_id}>
                            <td className="num text-xs text-ink-faint">{i + 1}</td>
                            <td className="sticky left-0 z-10 bg-surface font-medium">{r.name}</td>
                            <td className="text-xs text-ink-muted">{r.unit}</td>
                            <td className="num text-ink-muted">{num(r.base)}</td>
                            <td
                              className={`num ${
                                r.adjustment > 0 ? 'text-primary-ink' : r.adjustment < 0 ? 'text-danger' : 'text-ink-faint'
                              }`}
                            >
                              {r.adjustment ? (r.adjustment > 0 ? '+' : '') + num(r.adjustment) : '—'}
                            </td>
                            <td className="num font-medium">{num(r.need)}</td>
                            <td className="num text-ink-muted">{r.stock ? num(r.stock) : '—'}</td>
                            <td
                              className={`num font-bold ${r.to_buy === 0 ? 'text-primary-ink' : 'text-ink'}`}
                            >
                              {r.to_buy === 0 ? 'Đủ' : num(r.to_buy)}
                            </td>
                            <td className="num">
                              {r.order_factor > 1 ? (
                                <>
                                  <div className="font-bold">
                                    {num(r.order_qty)} <span className="unit">{r.order_unit}</span>
                                  </div>
                                  {r.leftover > 0 && (
                                    <div className="text-xs text-gold-700">
                                      dư {num(r.leftover)} {r.unit}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-ink-faint">—</span>
                              )}
                            </td>
                            <td className="num text-ink-muted">{r.price ? money(r.price) : '—'}</td>
                            <td className="num font-medium">{r.amount ? money(r.amount) : '—'}</td>
                          </tr>
                        )),
                        <tr key={`s-${cat}`} className="table-subtotal">
                          <td colSpan={7} className="text-right text-xs text-ink-muted">
                            Cộng {CATEGORY_LABEL[cat].toLowerCase()}
                          </td>
                          <td className="num">{num(subQty)}</td>
                          <td></td>
                          <td></td>
                          <td className="num">{subAmount ? money(subAmount) : '—'}</td>
                        </tr>,
                      ]
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-primary font-bold text-white">
                      <td colSpan={7} className="px-3 py-2.5 text-right">
                        TỔNG CỘNG
                      </td>
                      <td className="num px-3 py-2.5">{num(totals.toBuy)}</td>
                      <td></td>
                      <td></td>
                      <td className="num px-3 py-2.5">{money(totals.amount)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {(daily.data ?? []).length > 1 && (
            <div className="card mt-5">
              <div className="card-head">
                <h2 className="card-title">Thống kê theo ngày</h2>
              </div>
              <div className="table-scroll">
                <table className="table min-w-[520px]">
                  <thead>
                    <tr>
                      <th className="w-36">Ngày</th>
                      <th className="w-28 text-right">Số lịch tiệc</th>
                      <th className="w-36 text-right">Tổng lượng hoa</th>
                      <th className="w-40 text-right">Chi phí ước tính</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(daily.data ?? []).map((d) => (
                      <tr key={d.date}>
                        <td className="font-medium tabular-nums">{fmtDate(d.date)}</td>
                        <td className="num">{d.event_count}</td>
                        <td className="num">{num(d.total_qty)}</td>
                        <td className="num">{money(d.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {(daily.error || history.error) && (
        <div className="mt-5">
          <ErrorBox error={daily.error ?? history.error} />
        </div>
      )}

      {(history.data ?? []).length > 0 && (
        <div className="card mt-5">
          <div className="card-head">
            <h2 className="card-title">Lịch sử order hoa</h2>
          </div>
          <div className="table-scroll">
            <table className="table min-w-[520px]">
              <thead>
                <tr>
                  <th className="w-56">Khoảng ngày</th>
                  <th className="w-40">Đã đặt lúc</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {(history.data ?? []).map((b) => (
                  <tr key={`${b.range_from}_${b.range_to}`}>
                    <td className="font-medium whitespace-nowrap tabular-nums">
                      {fmtDate(b.range_from)} — {fmtDate(b.range_to)}
                    </td>
                    <td className="whitespace-nowrap text-ink-muted tabular-nums">{fmtDateTime(b.ordered_at)}</td>
                    <td className="text-right whitespace-nowrap">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => {
                          setFrom(b.range_from)
                          setTo(b.range_to)
                          setPreset('custom')
                        }}
                      >
                        Xem lại
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm ml-2"
                        disabled={setOrderStatus.isPending}
                        onClick={() => setOrderStatus.mutate({ from: b.range_from, to: b.range_to, ordered: false })}
                      >
                        Bỏ đánh dấu
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {toast.node}
    </>
  )
}
