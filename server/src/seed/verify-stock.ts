/**
 * Kiểm chứng việc chia tồn kho cho các tiệc sắp tới theo thứ tự ngày.
 *
 * Lỗi gốc: báo cáo "hoa cần mua" luôn trừ NGUYÊN tồn kho hiện tại, nên xem
 * riêng từng ngày thì cùng 3 bó tồn được trừ cho cả ngày 10 lẫn ngày 11.
 * Đúng ra: khi xem từ ngày D, tồn kho khả dụng = tồn hiện tại − nhu cầu các tiệc
 * chưa xong từ hôm nay đến D−1.
 *
 * Chạy trên một DB TẠM trong thư mục temp, không đụng data/callary.db.
 * Chạy:  npx tsx server/src/seed/verify-stock.ts
 * Thoát mã 1 nếu có bất kỳ assertion nào sai.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// PHẢI đặt env TRƯỚC khi import db.ts: module đó mở kết nối ngay lúc được nạp.
const TMP_DIR = mkdtempSync(join(tmpdir(), 'callary-verify-stock-'))
process.env.CALLARY_DB = join(TMP_DIR, 'test.db')
process.env.CALLARY_DB_MODE = 'local'

const { db, migrate } = await import('../db.ts')
const { computeRequirement } = await import('../services/calc.ts')
const { todayLocal, addDays } = await import('../lib/date.ts')

migrate()

let failed = 0

function check(label: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (ok) console.log(`  ok   ${label}`)
  else {
    console.log(`  FAIL ${label} — nhận ${JSON.stringify(actual)}, cần ${JSON.stringify(expected)}`)
    failed++
  }
}

/* ------------------------------ dữ liệu mẫu ------------------------------- */

const TODAY = todayLocal()
const D1 = addDays(TODAY, 1)
const D2 = addDays(TODAY, 2)
const D3 = addDays(TODAY, 3)
const PAST = addDays(TODAY, -1)

const flowerStmt = db.prepare(
  `INSERT INTO flowers (name, slug, unit, category, price) VALUES (?, ?, 'bó', 'HOA', 1000)`,
)
const pkgStmt = db.prepare(`INSERT INTO packages (name) VALUES (?)`)
const itemStmt = db.prepare(`INSERT INTO package_items (package_id, name) VALUES (?, 'Cổng')`)
const itfStmt = db.prepare(`INSERT INTO item_flowers (package_item_id, flower_id, quantity) VALUES (?, ?, ?)`)
const eventStmt = db.prepare(`INSERT INTO events (event_date, hall, status) VALUES (?, ?, ?)`)
const epStmt = db.prepare(`INSERT INTO event_packages (event_id, package_id) VALUES (?, ?)`)
const epiStmt = db.prepare(
  `INSERT INTO event_package_items (event_package_id, package_item_id, name_snapshot) VALUES (?, ?, 'Cổng')`,
)
const stockStmt = db.prepare(`INSERT INTO inventory (flower_id, quantity) VALUES (?, ?)`)

function flower(name: string, stock: number): number {
  const id = Number(flowerStmt.run(name, name.toLowerCase().replace(/\s+/g, '-')).lastInsertRowid)
  stockStmt.run(id, stock)
  return id
}

/** Tạo một tiệc dùng `qty` bó của một loại hoa (qua một gói một hạng mục riêng). */
function event(date: string, flowerId: number, qty: number, opts: { hall?: string; status?: string } = {}): number {
  const pkg = Number(pkgStmt.run(`Gói ${date} ${flowerId} ${qty}`).lastInsertRowid)
  const item = Number(itemStmt.run(pkg).lastInsertRowid)
  itfStmt.run(item, flowerId, qty)
  const ev = Number(eventStmt.run(date, opts.hall ?? 'Lầu 2', opts.status ?? 'DU_KIEN').lastInsertRowid)
  const ep = Number(epStmt.run(ev, pkg).lastInsertRowid)
  epiStmt.run(ep, item)
  return ev
}

function rowOf(from: string, to: string, flowerId: number, hall?: string) {
  const r = computeRequirement(from, to, { useStock: true, hall })
  const row = r.rows.find((x) => x.flower_id === flowerId)
  return row ? { stock: row.stock, to_buy: row.to_buy } : null
}

/* -------------------------------- kịch bản -------------------------------- */


// Đúng tình huống báo lỗi: tồn 3, ngày 1 cần 3, ngày 2 cần 4.
const bachHop = flower('Bach hop do', 3)
event(D1, bachHop, 3)
event(D2, bachHop, 4)

console.log('Tồn kho dùng hết ở ngày trước')
check('xem riêng ngày 1: tồn 3, đủ', rowOf(D1, D1, bachHop), { stock: 3, to_buy: 0 })
check('xem riêng ngày 2: tồn đã dùng hết, mua 4', rowOf(D2, D2, bachHop), { stock: 0, to_buy: 4 })
check('xem gộp ngày 1–2: tồn 3, mua 4', rowOf(D1, D2, bachHop), { stock: 3, to_buy: 4 })

// Ngày trước chỉ dùng một phần tồn kho.
const hong = flower('Hong', 3)
event(D1, hong, 2)
event(D2, hong, 4)
console.log('Tồn kho dùng một phần ở ngày trước')
check('xem riêng ngày 2: còn 1, mua 3', rowOf(D2, D2, hong), { stock: 1, to_buy: 3 })

// Tiệc huỷ và tiệc đã xong không giữ tồn kho.
const cuc = flower('Cuc', 3)
event(TODAY, cuc, 3, { status: 'DA_XONG' })
event(D1, cuc, 3, { status: 'HUY' })
event(D2, cuc, 4)
console.log('Tiệc huỷ / đã xong không giữ tồn kho')
check('xem riêng ngày 2: vẫn còn 3, mua 1', rowOf(D2, D2, cuc), { stock: 3, to_buy: 1 })

// Tiệc hôm nay chưa xong vẫn giữ tồn kho.
const lan = flower('Lan', 5)
event(TODAY, lan, 2)
event(D1, lan, 4)
console.log('Tiệc hôm nay chưa xong vẫn giữ tồn kho')
check('xem riêng ngày 1: còn 3, mua 1', rowOf(D1, D1, lan), { stock: 3, to_buy: 1 })

// Kho dùng chung mọi sảnh: tiệc sảnh khác ngày trước vẫn dùng tồn kho.
const cam = flower('Cam chuong', 3)
event(D1, cam, 3, { hall: 'Lầu 2' })
event(D2, cam, 2, { hall: 'Lầu 3' })
console.log('Kho dùng chung mọi sảnh')
check('lọc Lầu 3, ngày 2: tồn đã dùng hết, mua 2', rowOf(D2, D2, cam, 'Lầu 3'), { stock: 0, to_buy: 2 })

// Xem một ngày đã qua: không trừ gì thêm, tồn kho hiện tại đã là số sau khi dùng.
const ly = flower('Ly', 3)
event(PAST, ly, 2, { status: 'DA_XONG' })
console.log('Xem ngày đã qua')
check('ngày hôm qua: tồn hiện tại 3', rowOf(PAST, PAST, ly), { stock: 3, to_buy: 0 })

// Không có tiệc nào trước ngày đầu khoảng: giữ nguyên tồn kho.
const tulip = flower('Tulip', 3)
event(D3, tulip, 5)
console.log('Không có tiệc trước')
check('ngày 3: tồn 3, mua 2', rowOf(D3, D3, tulip), { stock: 3, to_buy: 2 })

// Windows có thể còn giữ file WAL vài nhịp sau close — xoá không được thì chỉ ghi log.
try {
  ;(db as unknown as { close?: () => void }).close?.()
  rmSync(TMP_DIR, { recursive: true, force: true })
} catch (e) {
  console.log(`  (không xoá được ${TMP_DIR}: ${(e as Error).message})`)
}

if (failed > 0) {
  console.log(`\n${failed} assertion sai`)
  process.exit(1)
}
console.log('\nTất cả đều đúng')
