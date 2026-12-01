import './load-env.ts' // phải đứng trước mọi import khác — xem load-env.ts
import express from 'express'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { getSessionUser, seedAuthFromEnv } from './auth.ts'
import { migrate, db, recoverStuckTransaction, wrapSingleWritesInTx, ROOT_DIR, DB_MODE, DB_TARGET, getSetting } from './db.ts'
import { seedCatalogFromSnapshot } from './seed/seed-snapshot.ts'
import authRouter from './routes/auth.ts'
import flowersRouter from './routes/flowers.ts'
import packagesRouter from './routes/packages.ts'
import eventsRouter from './routes/events.ts'
import inventoryRouter from './routes/inventory.ts'
import reportsRouter from './routes/reports.ts'
import exportRouter from './routes/export.ts'
import searchRouter from './routes/search.ts'
import { ensurePastEventsDone } from './services/event-status.ts'

migrate()
seedCatalogFromSnapshot()
seedAuthFromEnv()
ensurePastEventsDone()
wrapSingleWritesInTx() // sau các bước khởi động — xem chú thích trong db.ts

const app = express()
// PaaS (Render/Railway/...) terminate TLS ở edge rồi forward HTTP vào app —
// cần trust proxy để req.secure đọc đúng header X-Forwarded-Proto, nhờ đó
// cookie đăng nhập được gắn cờ Secure khi thực sự chạy qua HTTPS.
app.set('trust proxy', 1)
app.use(express.json({ limit: '5mb' }))

/**
 * Lưới an toàn cho kết nối libsql bị kẹt trong transaction (xem `tx()` ở db.ts).
 *
 * Ở chế độ replica, kẹt `Txn` làm mọi lần ghi nổ InvalidParserState("Txn"),
 * và khi Turso đã đóng stream thì cả lệnh đọc cũng nổ "stream not found" —
 * toàn bộ API chết tới khi khởi động lại. Nên đầu mỗi request: thử ROLLBACK;
 * không gỡ được thì trả 503 rồi thoát tiến trình để Render tự khởi động lại.
 */
app.use((req, res, next) => {
  const state = recoverStuckTransaction()
  if (state === 'recovered') {
    console.error(`[callary] Đã gỡ transaction bị bỏ mở trước ${req.method} ${req.originalUrl}`)
  } else if (state === 'fatal') {
    console.error('[callary] Không gỡ được transaction kẹt — thoát để nền tảng khởi động lại tiến trình')
    res.on('finish', () => process.exit(1))
    res.status(503).json({ error: 'Máy chủ đang khởi động lại, vui lòng thử lại sau ít phút' })
    return
  }

  const started = Date.now()
  res.on('finish', () => {
    if (db.inTransaction) {
      console.error(
        `[callary] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - started}ms) để lại transaction mở`,
      )
    }
  })
  next()
})

/**
 * Trước mỗi lời gọi API, đảm bảo các sự kiện đã qua ngày được chuyển sang
 * "Đã xong". Hàm tự tiết chế nên chỉ thực sự chạy câu UPDATE một lần mỗi ngày,
 * đủ để bắt kịp lúc server chạy xuyên qua nửa đêm.
 */
app.use('/api', (_req, _res, next) => {
  ensurePastEventsDone()
  next()
})

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, db_mode: DB_MODE, db: DB_TARGET })
})

app.use('/api/auth', authRouter)

app.use('/api', (req, res, next) => {
  if (!getSessionUser(req)) return res.status(401).json({ error: 'Chưa đăng nhập' })
  next()
})

app.get('/api/settings', (_req, res) => {
  res.json({
    halls: getSetting<string[]>('halls', []),
    time_slots: getSetting<string[]>('time_slots', []),
    units: getSetting<string[]>('units', []),
  })
})

app.use('/api/flowers', flowersRouter)
app.use('/api/packages', packagesRouter)
app.use('/api/events', eventsRouter)
app.use('/api/inventory', inventoryRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/export', exportRouter)
app.use('/api/search', searchRouter)

// Khi đã `npm run build`, phục vụ luôn frontend tĩnh từ cùng cổng 3001.
const distDir = resolve(ROOT_DIR, 'dist')
if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get(/^\/(?!api).*/, (_req, res) => {
    res.sendFile(resolve(distDir, 'index.html'))
  })
}

app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err?.status ?? 500
  const message = err?.message ?? 'Lỗi máy chủ'
  if (status >= 500) console.error(`[callary] ${req.method} ${req.originalUrl} (inTransaction=${db.inTransaction})`, err)
  res.status(status).json({ error: message, details: err?.details })
})

const PORT = Number(process.env.PORT ?? 3001)
app.listen(PORT, () => {
  console.log(`[callary] API đang chạy tại http://localhost:${PORT}`)
  console.log(`[callary] Database (${DB_MODE}): ${DB_TARGET}`)
})
