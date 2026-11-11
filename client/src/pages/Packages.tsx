import { useState } from 'react'
import { Copy, Gift, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import {
  ColorSwatchPicker,
  ConfirmButton,
  Empty,
  ErrorBox,
  hexToRgba,
  Loading,
  Modal,
  PageHeader,
  useToast,
} from '../components/ui'
import type { DecorPackage } from '@shared/types'

export default function Packages() {
  const qc = useQueryClient()
  const toast = useToast()
  const [creating, setCreating] = useState(false)

  const query = useQuery({
    queryKey: ['packages'],
    queryFn: () => api.get<DecorPackage[]>('/api/packages'),
  })

  const invalidate = () => qc.invalidateQueries({ queryKey: ['packages'] })

  const duplicate = useMutation({
    mutationFn: (id: number) => api.post(`/api/packages/${id}/duplicate`, {}),
    onSuccess: () => {
      invalidate()
      toast.show('Đã copy gói')
    },
    onError: (e: Error) => toast.show(e.message, 'error'),
  })

  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/api/packages/${id}`),
    onSuccess: () => {
      invalidate()
      toast.show('Đã xoá gói trang trí')
    },
    onError: (e: Error) => toast.show(e.message, 'error'),
  })

  return (
    <>
      <PageHeader
        title="Gói trang trí"
        subtitle={query.data ? `${query.data.length} gói` : undefined}
        actions={
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Tạo gói mới
          </button>
        }
      />

      {query.isLoading && <Loading />}
      {query.error && (
        <div className="mb-4">
          <ErrorBox error={query.error} />
        </div>
      )}

      {query.data && query.data.length === 0 && (
        <div className="card">
          <Empty icon={<Gift />}>
            Chưa có gói trang trí nào. Bấm <strong>Tạo gói mới</strong> để bắt đầu, hoặc chạy lệnh{' '}
            <code className="rounded bg-subtle px-1 text-ink">npm run seed</code> để nạp dữ liệu từ file Excel.
          </Empty>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(query.data ?? []).map((p) => (
          <div
            key={p.id}
            className="card card-interactive flex min-w-0 flex-col"
            style={
              p.color
                ? { borderLeft: `4px solid ${p.color}`, backgroundColor: hexToRgba(p.color, 0.06) }
                : undefined
            }
          >
            <Link to={`/packages/${p.id}`} className="flex-1 rounded-t-lg px-4 py-4 focus-visible:-outline-offset-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 text-base font-bold break-words text-ink">{p.name}</h3>
                {p.is_active === 0 && <span className="badge shrink-0 bg-subtle text-ink-muted">Ngưng dùng</span>}
              </div>
              {p.description && <p className="mt-1 text-sm text-ink-muted">{p.description}</p>}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
                <span>
                  <strong className="font-semibold text-ink tabular-nums">{p.item_count ?? 0}</strong> hạng mục
                </span>
                <span>
                  <strong className="font-semibold text-ink tabular-nums">{p.flower_count ?? 0}</strong> dòng định lượng
                </span>
              </div>
            </Link>
            <div className="flex flex-wrap items-center justify-end gap-1 border-t border-line-soft px-3 py-2">
              <Link to={`/packages/${p.id}`} className="btn-ghost btn-sm">
                Xem chi tiết
              </Link>
              <button className="btn-ghost btn-sm" onClick={() => duplicate.mutate(p.id)}>
                <Copy className="size-3.5" aria-hidden="true" /> Copy
              </button>
              <ConfirmButton
                message={`Xoá gói "${p.name}" cùng toàn bộ hạng mục và định lượng?`}
                onConfirm={() => remove.mutate(p.id)}
              >
                Xoá
              </ConfirmButton>
            </div>
          </div>
        ))}
      </div>

      <CreatePackageModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          invalidate()
          toast.show('Đã tạo gói trang trí')
        }}
      />
      {toast.node}
    </>
  )
}

function CreatePackageModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: () => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: () =>
      api.post('/api/packages', { name: name.trim(), description: description.trim() || null, color }),
    onSuccess: () => {
      onCreated()
      setName('')
      setDescription('')
      setColor(null)
      onClose()
    },
    onError: (e: Error) => setError(e.message),
  })

  return (
    <Modal
      open={open}
      title="Tạo gói trang trí mới"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Huỷ
          </button>
          <button className="btn-primary" disabled={!name.trim() || create.isPending} onClick={() => create.mutate()}>
            Tạo gói
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {error && (
          <div role="alert" className="rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}
        <div>
          <label className="label">Tên gói</label>
          <input
            className="input"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: PREMIUM"
          />
        </div>
        <div>
          <label className="label">Mô tả (không bắt buộc)</label>
          <textarea
            className="input"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ghi chú ngắn về gói này"
          />
        </div>
        <div>
          <label className="label">Màu thẻ</label>
          <ColorSwatchPicker value={color} onChange={setColor} />
        </div>
        <p className="text-xs text-ink-muted">
          Sau khi tạo, mở gói để thêm các hạng mục (Cổng hoa, Lối đi, Bàn gallery…) và định lượng hoa.
        </p>
      </div>
    </Modal>
  )
}
