import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  CircleUserRound,
  FileText,
  Flower2,
  Gift,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/AuthContext'
import { CommandPalette, useCommandPalette } from './CommandPalette'

const NAV = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/calendar', label: 'Lịch tiệc', icon: CalendarDays },
  { to: '/packages', label: 'Gói trang trí', icon: Gift },
  { to: '/flowers', label: 'Danh mục hoa', icon: Flower2 },
  { to: '/inventory', label: 'Kho hoa dư', icon: Package },
  { to: '/reports', label: 'Order hoa & Báo cáo', icon: FileText },
]

export default function Layout() {
  const [open, setOpen] = useState(false)
  const palette = useCommandPalette()
  const { username, logout } = useAuth()
  const navigate = useNavigate()

  const onLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen lg:flex">
      {/* Thanh trên cùng — chỉ hiện ở màn hình nhỏ */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-2 lg:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          <button className="btn-ghost btn-icon" onClick={() => palette.setOpen(true)} aria-label="Tìm nhanh">
            <Search className="size-[18px]" />
          </button>
          <button
            className="btn-ghost btn-icon"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={open}
          >
            {open ? <X className="size-[22px]" /> : <Menu className="size-[22px]" />}
          </button>
        </div>
      </header>

      {open && <div className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Sidebar dạng cột: menu cuộn được, phần tài khoản luôn nằm dưới cùng — không đè lên menu khi màn hình thấp */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-line bg-surface
                    transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0
                    ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="hidden px-5 py-5 lg:block">
          <Brand />
        </div>
        <div className="px-3 pt-4 pb-1 lg:pt-0">
          <button
            className="flex min-h-9 w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-3 py-1.5
                       text-sm text-ink-muted transition-colors hover:border-brand-300 hover:text-ink pointer-coarse:min-h-11"
            onClick={() => palette.setOpen(true)}
          >
            <Search className="size-4" aria-hidden="true" />
            <span className="flex-1 text-left">Tìm nhanh…</span>
            <kbd className="kbd">Ctrl K</kbd>
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors pointer-coarse:min-h-11 ${
                  isActive
                    ? 'bg-brand-50 font-semibold text-brand-800'
                    : 'font-medium text-ink-muted hover:bg-subtle hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={`size-[18px] shrink-0 ${isActive ? 'text-primary' : ''}`}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-2 border-t border-line px-4 py-3 text-xs leading-relaxed text-ink-faint">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-ink-muted">
              <CircleUserRound className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{username}</span>
            </span>
            <div className="flex shrink-0 items-center gap-0.5">
              <Link
                to="/change-password"
                className="btn-ghost btn-sm btn-icon"
                onClick={() => setOpen(false)}
                aria-label="Đổi mật khẩu"
                title="Đổi mật khẩu"
              >
                <KeyRound className="size-4" />
              </Link>
              <button className="btn-ghost btn-sm btn-icon" onClick={onLogout} aria-label="Đăng xuất" title="Đăng xuất">
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
          <div>
            Nhà hàng Callary
            <br />
            Quản lý định lượng hoa
          </div>
          <div className="border-t border-line-soft pt-2">
            <span>© {new Date().getFullYear()}</span>{' '}
            <span className="font-semibold text-primary-ink">Tan Pham</span>
            <br />
            <span className="font-medium text-ink-muted">Head of Developer</span>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <div className="mx-auto max-w-[1600px]">
          <Outlet />
        </div>
      </main>

      <CommandPalette open={palette.open} onClose={() => palette.setOpen(false)} />
    </div>
  )
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-md bg-primary text-white" aria-hidden="true">
        <Flower2 className="size-[18px]" />
      </span>
      <div className="leading-tight">
        <div className="text-sm font-bold text-ink">Callary</div>
        <div className="text-xs text-ink-muted">Định lượng hoa</div>
      </div>
    </div>
  )
}
