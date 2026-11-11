import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Check, CircleAlert, CircleCheck, CircleX, Clock, Inbox, Trash2, X, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CATEGORY_LABEL, STATUS_LABEL, type EventStatus, type FlowerCategory } from '@shared/types'

/* ------------------------------- Page head ------------------------------- */

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h1>
        {subtitle && <div className="mt-1 text-sm text-ink-muted">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/* --------------------------------- Stat ----------------------------------- */

export const STAT_TONE = {
  /** Thẻ nổi bật nhất — số quan trọng cần thấy đầu tiên (VD chi phí). Card tự đổi hẳn sang nền primary. */
  brand: 'bg-white/15 text-white',
  /** Đào — lịch tiệc / thời gian. */
  accent: 'bg-accent-50 text-accent-700',
  /** Bạc Hà nhạt — số liệu tích cực (gói trang trí, tận dụng tồn kho…). */
  primary: 'bg-brand-50 text-brand-700',
  /** Vàng Bơ — số lượng danh mục / vật tư. */
  gold: 'bg-gold-50 text-gold-700',
} as const

/** Ô số liệu nổi bật: khung icon màu riêng + nhãn + giá trị. `to` biến nó thành link có thể bấm.
 *  tone="brand" là ô quan trọng nhất trên trang (VD chi phí) nên tự đổi sang thẻ nền primary. */
export function Stat({
  to,
  label,
  value,
  icon: Icon,
  tone = 'brand',
}: {
  to?: string
  label: string
  value: string
  icon?: LucideIcon
  tone?: keyof typeof STAT_TONE
}) {
  const hero = tone === 'brand'
  const content = (
    <>
      {Icon && (
        <span className={`icon-badge ${STAT_TONE[tone]}`} aria-hidden="true">
          <Icon />
        </span>
      )}
      <div className="min-w-0">
        <div
          className={`truncate text-xs font-semibold tracking-wide uppercase ${hero ? 'text-brand-50' : 'text-ink-muted'}`}
        >
          {label}
        </div>
        <div className={`mt-0.5 truncate text-2xl font-bold tabular-nums ${hero ? 'text-white' : 'text-ink'}`}>
          {value}
        </div>
      </div>
    </>
  )
  const className = `card flex items-center gap-3 px-4 py-3 ${
    hero
      ? `border-transparent bg-primary ${to ? 'transition-colors hover:bg-primary-hover' : ''}`
      : to
        ? 'card-interactive'
        : ''
  }`
  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  )
}

/* -------------------------------- States --------------------------------- */

export function Loading({ label = 'Đang tải…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-sm text-ink-muted">
      <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-primary" />
      {label}
    </div>
  )
}

export function ErrorBox({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : 'Đã có lỗi xảy ra'
  return (
    <div role="alert" className="alert-danger">
      <CircleAlert aria-hidden="true" />
      <p>
        <strong className="font-semibold">Lỗi: </strong>
        {message}
      </p>
    </div>
  )
}

export function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-14 text-center">
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-subtle text-ink-faint [&>svg]:size-6"
      >
        {icon ?? <Inbox />}
      </span>
      <p className="max-w-sm text-sm text-ink-muted">{children}</p>
    </div>
  )
}

/* ------------------------------- Màu sắc ---------------------------------- */

/** Bảng màu cố định để gán cho card (gói trang trí, …) — đủ tương phản trên nền trắng.
 *  Đây là dữ liệu (lưu vào DB theo từng gói) nên giữ dạng hex, không phải design token. */
export const SWATCH_COLORS = [
  { name: 'Đỏ', value: '#ef4444' },
  { name: 'Cam', value: '#f97316' },
  { name: 'Vàng', value: '#eab308' },
  { name: 'Lục', value: '#22c55e' },
  { name: 'Ngọc', value: '#14b8a6' },
  { name: 'Lam', value: '#3b82f6' },
  { name: 'Chàm', value: '#6366f1' },
  { name: 'Tím', value: '#a855f7' },
  { name: 'Hồng', value: '#ec4899' },
  { name: 'Xám', value: '#71717a' },
] as const

/** "#3b82f6" + 0.08 -> "rgba(59,130,246,0.08)". Trả về undefined nếu hex không hợp lệ. */
export function hexToRgba(hex: string | null | undefined, alpha: number): string | undefined {
  if (!hex) return undefined
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return undefined
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/** Dãy chấm tròn để chọn 1 màu trong SWATCH_COLORS, kèm tuỳ chọn "không màu". */
export function ColorSwatchPicker({
  value,
  onChange,
}: {
  value: string | null
  onChange: (color: string | null) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        title="Không màu"
        aria-label="Không màu"
        aria-pressed={!value}
        onClick={() => onChange(null)}
        className={`flex size-8 items-center justify-center rounded-full border-2 bg-surface text-ink-faint transition-colors pointer-coarse:size-11 ${
          value ? 'border-line hover:border-line-strong' : 'border-primary'
        }`}
      >
        <X className="size-3.5" />
      </button>
      {SWATCH_COLORS.map((c) => (
        <button
          key={c.value}
          type="button"
          title={c.name}
          aria-label={c.name}
          aria-pressed={value === c.value}
          onClick={() => onChange(c.value)}
          className={`size-8 rounded-full pointer-coarse:size-11 ${
            value === c.value
              ? 'ring-2 ring-ink-muted ring-offset-2'
              : 'hover:ring-2 hover:ring-line-strong hover:ring-offset-1'
          }`}
          style={{ backgroundColor: c.value }}
        />
      ))}
    </div>
  )
}

/* -------------------------------- Badges --------------------------------- */

const CATEGORY_STYLE: Record<FlowerCategory, string> = {
  HOA: 'bg-accent-50 text-accent-700',
  LA: 'bg-brand-50 text-brand-700',
  VAT_TU: 'bg-subtle text-ink-muted',
}

export function CategoryBadge({ category }: { category: FlowerCategory }) {
  return <span className={`badge ${CATEGORY_STYLE[category]}`}>{CATEGORY_LABEL[category]}</span>
}

/** Màu trạng thái — dùng chung cho badge, chip trên lịch và chú giải. Mọi cặp chữ/nền ≥ 6:1. */
export const STATUS_STYLE: Record<EventStatus, string> = {
  DU_KIEN: 'bg-gold-50 text-gold-700 ring-gold-200',
  DA_CHOT: 'bg-brand-50 text-brand-700 ring-brand-200',
  DA_XONG: 'bg-subtle text-ink-muted ring-line',
  HUY: 'bg-danger-soft text-danger ring-danger-line',
}

/** Icon đi kèm để trạng thái không chỉ phân biệt bằng màu. */
export const STATUS_ICON: Record<EventStatus, LucideIcon> = {
  DU_KIEN: Clock,
  DA_CHOT: CircleCheck,
  DA_XONG: Check,
  HUY: CircleX,
}

export function StatusBadge({ status }: { status: EventStatus }) {
  const Icon = STATUS_ICON[status]
  return (
    <span className={`badge ring-1 ring-inset ${STATUS_STYLE[status]}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  )
}

/* -------------------------------- Modal ---------------------------------- */

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`my-4 flex max-h-[90vh] w-full flex-col rounded-lg border border-line bg-surface shadow-overlay ${
          wide ? 'max-w-3xl' : 'max-w-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-head shrink-0">
          <h2 id={titleId} className="text-base font-semibold text-ink">
            {title}
          </h2>
          <button className="btn-ghost btn-icon shrink-0" onClick={onClose} aria-label="Đóng">
            <X className="size-[18px]" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>
        )}
      </div>
    </div>
  )
}

export function ConfirmButton({
  onConfirm,
  message,
  children,
  className = 'btn-danger btn-sm',
}: {
  onConfirm: () => void
  message: string
  children: ReactNode
  className?: string
}) {
  return (
    <button
      className={className}
      onClick={() => {
        if (window.confirm(message)) onConfirm()
      }}
    >
      <Trash2 className="size-3.5" aria-hidden="true" />
      {children}
    </button>
  )
}

/* ------------------------- Ô nhập lưu khi rời focus ---------------------- */

/**
 * Input chỉnh sửa tại chỗ: gõ thoải mái, chỉ gọi onCommit khi blur hoặc Enter.
 * Tránh gửi request mỗi lần gõ phím.
 */
export function InlineInput({
  value,
  onCommit,
  type = 'text',
  className = 'input input-sm',
  placeholder,
  min,
  step,
  disabled,
}: {
  value: string | number
  onCommit: (value: string) => void
  type?: 'text' | 'number'
  className?: string
  placeholder?: string
  min?: number
  step?: number
  disabled?: boolean
}) {
  const [draft, setDraft] = useState(String(value ?? ''))
  const dirty = useRef(false)

  useEffect(() => {
    if (!dirty.current) setDraft(String(value ?? ''))
  }, [value])

  const commit = () => {
    dirty.current = false
    if (draft !== String(value ?? '')) onCommit(draft)
  }

  return (
    <input
      type={type}
      className={className}
      value={draft}
      placeholder={placeholder}
      min={min}
      step={step}
      disabled={disabled}
      onChange={(e) => {
        dirty.current = true
        setDraft(e.target.value)
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          dirty.current = false
          setDraft(String(value ?? ''))
          ;(e.target as HTMLInputElement).blur()
        }
      }}
    />
  )
}

/* ------------------------------ Thông báo -------------------------------- */

export function Toast({ message, tone = 'ok' }: { message: string | null; tone?: 'ok' | 'error' }) {
  if (!message) return null
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`fixed bottom-5 left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-md px-4 py-2.5 text-sm text-white shadow-overlay ${
        tone === 'ok' ? 'bg-ink' : 'bg-danger'
      }`}
    >
      {message}
    </div>
  )
}

/** Hook toast đơn giản: gọi show('...') để hiện 3 giây. */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null)
  const [tone, setTone] = useState<'ok' | 'error'>('ok')
  const timer = useRef<number>()

  const show = (msg: string, t: 'ok' | 'error' = 'ok') => {
    setMessage(msg)
    setTone(t)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(null), 3000)
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return { message, tone, show, node: <Toast message={message} tone={tone} /> }
}
