import { useState, type FormEvent } from 'react'
import { api, ApiError } from '../lib/api'
import { PageHeader, useToast } from '../components/ui'

export default function ChangePassword() {
  const toast = useToast()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới nhập lại không khớp')
      return
    }

    setSubmitting(true)
    try {
      await api.post('/api/auth/change-password', { currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.show('Đã đổi mật khẩu')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đổi mật khẩu thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeader title="Đổi mật khẩu" subtitle="Cập nhật mật khẩu đăng nhập của bạn" />

      <form onSubmit={onSubmit} className="card max-w-md p-6">
        <div className="space-y-3">
          <div>
            <label htmlFor="cp-current" className="mb-1 block text-sm font-medium text-ink">Mật khẩu hiện tại</label>
            <input
              id="cp-current"
              type="password"
              className="input"
              autoFocus
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cp-new" className="mb-1 block text-sm font-medium text-ink">Mật khẩu mới</label>
            <input
              id="cp-new"
              type="password"
              className="input"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="cp-confirm" className="mb-1 block text-sm font-medium text-ink">Nhập lại mật khẩu mới</label>
            <input
              id="cp-confirm"
              type="password"
              className="input"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-3 rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <button type="submit" className="btn-primary mt-5" disabled={submitting}>
          {submitting ? 'Đang lưu…' : 'Đổi mật khẩu'}
        </button>
      </form>

      {toast.node}
    </>
  )
}
