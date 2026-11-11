import { useMemo, useState } from 'react'
import { ChevronLeft, ClipboardList, Copy, Leaf, Plus, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { num } from '../lib/format'
import FlowerPicker from '../components/FlowerPicker'
import {
  CategoryBadge,
  ColorSwatchPicker,
  ConfirmButton,
  Empty,
  ErrorBox,
  InlineInput,
  Loading,
  PageHeader,
  useToast,
} from '../components/ui'
import { CATEGORY_ORDER, type DecorPackage, type ItemFlower, type PackageItem } from '@shared/types'

export default function PackageDetail() {
  const { id } = useParams<{ id: string }>()
  const packageId = Number(id)
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [newItemName, setNewItemName] = useState('')

  const query = useQuery({
    queryKey: ['packages', packageId],
    queryFn: () => api.get<DecorPackage>(`/api/packages/${packageId}`),
    enabled: Number.isInteger(packageId),
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['packages'] })
    qc.invalidateQueries({ queryKey: ['reports'] })
  }
  const onError = (e: Error) => toast.show(e.message, 'error')

  const updatePkg = useMutation({
    mutationFn: (patch: Partial<DecorPackage>) => api.put(`/api/packages/${packageId}`, patch),
    onSuccess: invalidate,
    onError,
  })
  const addItem = useMutation({
    mutationFn: (name: string) => api.post(`/api/packages/${packageId}/items`, { name }),
    onSuccess: () => {
      invalidate()
      setNewItemName('')
    },
    onError,
  })
  const removePkg = useMutation({
    mutationFn: () => api.del(`/api/packages/${packageId}`),
    onSuccess: () => {
      invalidate()
      navigate('/packages')
    },
    onError,
  })
  const duplicate = useMutation({
    mutationFn: () => api.post<DecorPackage>(`/api/packages/${packageId}/duplicate`, {}),
    onSuccess: (p) => {
      invalidate()
      navigate(`/packages/${p.id}`)
    },
    onError,
  })

  /**
   * Tổng hợp cả gói. Dòng "theo bàn" không cộng chung được vì chưa biết tiệc nào
   * bao nhiêu bàn, nên gom riêng và hiển thị dạng "1 /bàn".
   */
  const totals = useMemo(() => {
    const items = query.data?.items ?? []
    type Row = { name: string; unit: string; qty: number; category: string; perTable: boolean }
    const map = new Map<string, Row>()
    for (const item of items) {
      for (const f of item.flowers ?? []) {
        if (f.is_optional) continue
        const perTable = f.per_table === 1
        const key = `${f.flower_id}-${perTable ? 'ban' : 'co-dinh'}`
        const cur = map.get(key)
        if (cur) cur.qty += f.quantity
        else
          map.set(key, {
            name: f.flower_name ?? '',
            unit: f.flower_unit ?? '',
            qty: f.quantity,
            category: f.flower_category ?? 'HOA',
            perTable,
          })
      }
    }
    return [...map.values()].sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.category as any) - CATEGORY_ORDER.indexOf(b.category as any) ||
        a.name.localeCompare(b.name, 'vi'),
    )
  }, [query.data])

  if (query.isLoading) return <Loading />
  if (query.error) return <ErrorBox error={query.error} />
  if (!query.data) return null

  const pkg = query.data

  return (
    <>
      <div className="mb-3 text-sm">
        <Link to="/packages" className="link inline-flex items-center gap-1">
          <ChevronLeft className="size-4" aria-hidden="true" />
          Tất cả gói trang trí
        </Link>
      </div>

      <PageHeader
        title={pkg.name}
        subtitle={`${pkg.items?.length ?? 0} hạng mục · ${totals.length} loại hoa`}
        actions={
          <>
            <button className="btn-secondary" onClick={() => duplicate.mutate()}>
              <Copy className="size-4" /> Copy gói
            </button>
            <ConfirmButton
              className="btn-danger"
              message={`Xoá gói "${pkg.name}" cùng toàn bộ hạng mục và định lượng?`}
              onConfirm={() => removePkg.mutate()}
            >
              Xoá gói
            </ConfirmButton>
          </>
        }
      />

      <div className="card mb-5">
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2">
          <div>
            <label className="label">Tên gói</label>
            <InlineInput
              className="input"
              value={pkg.name}
              onCommit={(v) => v.trim() && updatePkg.mutate({ name: v.trim() })}
            />
          </div>
          <div>
            <label className="label">Mô tả</label>
            <InlineInput
              className="input"
              value={pkg.description ?? ''}
              placeholder="Ghi chú ngắn về gói này"
              onCommit={(v) => updatePkg.mutate({ description: v.trim() || null })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Màu thẻ</label>
            <ColorSwatchPicker value={pkg.color} onChange={(color) => updatePkg.mutate({ color })} />
          </div>
        </div>
      </div>

      {/* grid-cols-1 = minmax(0,1fr): bảng định lượng rộng cuộn trong khung riêng, không đẩy tràn trang */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {(pkg.items ?? []).map((item) => (
            <ItemCard key={item.id} item={item} onChanged={invalidate} onError={onError} />
          ))}

          {(pkg.items ?? []).length === 0 && (
            <div className="card">
              <Empty icon={<ClipboardList />}>Gói này chưa có hạng mục nào. Thêm hạng mục đầu tiên bên dưới.</Empty>
            </div>
          )}

          <div className="card">
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <input
                aria-label="Tên hạng mục mới"
                className="input sm:max-w-xs"
                placeholder="Tên hạng mục mới (VD: Cổng hoa)"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newItemName.trim()) addItem.mutate(newItemName.trim())
                }}
              />
              <button
                className="btn-primary"
                disabled={!newItemName.trim() || addItem.isPending}
                onClick={() => addItem.mutate(newItemName.trim())}
              >
                <Plus className="size-4" /> Thêm hạng mục
              </button>
            </div>
          </div>
        </div>

        <aside className="lg:sticky lg:top-5 lg:self-start">
          <div className="card">
            <div className="card-head">
              <h2 className="card-title">Tổng hợp cả gói</h2>
              <span className="card-meta tabular-nums">{totals.length} loại</span>
            </div>
            {totals.length === 0 ? (
              <Empty icon={<Leaf />}>Chưa có định lượng nào.</Empty>
            ) : (
              <div className="max-h-[60vh] overflow-y-auto">
                <table className="table">
                  <tbody>
                    {totals.map((t) => (
                      <tr key={`${t.name}-${t.perTable}`}>
                        <td>
                          {t.name}
                          {t.perTable && (
                            <span className="badge ml-1.5 bg-brand-50 px-1.5 text-brand-700">theo bàn</span>
                          )}
                        </td>
                        <td className="num w-24">
                          <strong className="font-semibold">{num(t.qty)}</strong>{' '}
                          <span className="unit">
                            {t.unit}
                            {t.perTable ? '/bàn' : ''}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="card-foot">
              Các dòng đánh dấu <em>phương án thay thế</em> không được cộng vào tổng. Dòng{' '}
              <em>theo bàn</em> ghi định lượng cho một bàn — số thực tế phụ thuộc số bàn của từng lịch tiệc.
            </p>
          </div>
        </aside>
      </div>

      {toast.node}
    </>
  )
}

/* ------------------------- Một hạng mục trong gói ------------------------ */

function ItemCard({
  item,
  onChanged,
  onError,
}: {
  item: PackageItem
  onChanged: () => void
  onError: (e: Error) => void
}) {
  const [adding, setAdding] = useState(false)

  const updateItem = useMutation({
    mutationFn: (patch: Partial<PackageItem>) => api.put(`/api/packages/items/${item.id}`, patch),
    onSuccess: onChanged,
    onError,
  })
  const removeItem = useMutation({
    mutationFn: () => api.del(`/api/packages/items/${item.id}`),
    onSuccess: onChanged,
    onError,
  })
  const addFlower = useMutation({
    mutationFn: (flowerId: number) =>
      api.post(`/api/packages/items/${item.id}/flowers`, { flower_id: flowerId, quantity: 1 }),
    onSuccess: () => {
      onChanged()
      setAdding(false)
    },
    onError,
  })
  const updateRow = useMutation({
    mutationFn: ({ rowId, patch }: { rowId: number; patch: Partial<ItemFlower> }) =>
      api.put(`/api/packages/flowers/${rowId}`, patch),
    onSuccess: onChanged,
    onError,
  })
  const removeRow = useMutation({
    mutationFn: (rowId: number) => api.del(`/api/packages/flowers/${rowId}`),
    onSuccess: onChanged,
    onError,
  })

  const rows = item.flowers ?? []

  return (
    <div className="card">
      <div className="card-head">
        <InlineInput
          className="input input-sm min-w-0 flex-1 font-semibold sm:max-w-xs"
          value={item.name}
          onCommit={(v) => v.trim() && updateItem.mutate({ name: v.trim() })}
        />
        <div className="flex items-center gap-2">
          <span className="card-meta tabular-nums">{rows.length} dòng</span>
          <ConfirmButton message={`Xoá hạng mục "${item.name}"?`} onConfirm={() => removeItem.mutate()}>
            Xoá hạng mục
          </ConfirmButton>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="table min-w-[640px]">
            <thead>
              <tr>
                <th className="w-28">Số lượng</th>
                <th>Loại hoa</th>
                <th className="w-28">Nhóm</th>
                <th className="w-44">Tuỳ chọn</th>
                <th className="w-16"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={row.is_optional ? 'text-ink-muted italic' : undefined}>
                  <td>
                    <div className="flex items-center gap-1">
                      <InlineInput
                        type="number"
                        min={0}
                        step={0.1}
                        className="input input-sm w-16 text-right"
                        value={row.quantity}
                        onCommit={(v) => updateRow.mutate({ rowId: row.id, patch: { quantity: Number(v) || 0 } })}
                      />
                      <span className="unit whitespace-nowrap">
                        {row.flower_unit}
                        {row.per_table === 1 ? '/bàn' : ''}
                      </span>
                    </div>
                  </td>
                  <td>
                    <FlowerPicker
                      value={row.flower_id}
                      onChange={(fid) => updateRow.mutate({ rowId: row.id, patch: { flower_id: fid } })}
                    />
                  </td>
                  <td>{row.flower_category && <CategoryBadge category={row.flower_category} />}</td>
                  <td>
                    <label className="flex min-h-7 cursor-pointer items-center gap-2 text-xs whitespace-nowrap text-ink-muted pointer-coarse:min-h-11">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={row.per_table === 1}
                        onChange={(e) =>
                          updateRow.mutate({ rowId: row.id, patch: { per_table: e.target.checked } as any })
                        }
                      />
                      <span title="Định lượng cho MỘT bàn tiệc — sẽ nhân với số bàn của lịch tiệc">
                        Theo số bàn
                      </span>
                    </label>
                    <label className="flex min-h-7 cursor-pointer items-center gap-2 text-xs whitespace-nowrap text-ink-muted pointer-coarse:min-h-11">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={row.is_optional === 1}
                        onChange={(e) =>
                          updateRow.mutate({ rowId: row.id, patch: { is_optional: e.target.checked } as any })
                        }
                      />
                      Phương án thay thế
                    </label>
                  </td>
                  <td className="text-right">
                    <button
                      className="btn-ghost btn-sm btn-icon text-danger hover:bg-danger-soft hover:text-danger"
                      onClick={() => removeRow.mutate(row.id)}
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

      <div className="border-t border-line-soft px-4 py-2.5">
        {adding ? (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <FlowerPicker
                value={null}
                autoFocus
                onChange={(fid) => addFlower.mutate(fid)}
                excludeIds={rows.map((r) => r.flower_id)}
                placeholder="Gõ tên hoa rồi Enter…"
              />
            </div>
            <button className="btn-ghost btn-sm" onClick={() => setAdding(false)}>
              Huỷ
            </button>
          </div>
        ) : (
          <button className="btn-ghost btn-sm text-primary-ink" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" aria-hidden="true" /> Thêm dòng định lượng
          </button>
        )}
      </div>
    </div>
  )
}
