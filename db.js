// 資料庫層：只有這個檔案會直接碰 SQLite
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');

const dataDir = process.env.WEBSITE_SITE_NAME ? '/home/data' : __dirname;
const DB_FILE = process.env.DB_FILE || path.join(dataDir, 'data.db');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
const db = new sqlite3.Database(DB_FILE);

// sqlite3 套件是 callback 寫法，包成 Promise 後就能用 async / await
const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });

const all = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

// 舊版資料表沒有規格欄位：先改名，建立新表後再把資料搬過去
async function migrate() {
  const columns = await all('PRAGMA table_info(prices)');
  if (!columns.length || columns.some((c) => c.name === 'spec')) return false;
  await run('ALTER TABLE prices RENAME TO prices_old');
  return true;
}

// 第一次啟動時建立資料表，並放入有來源的歷史價格
async function init() {
  const hasOldData = await migrate();
  await run(`
    CREATE TABLE IF NOT EXISTS prices (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      date     TEXT    NOT NULL,
      product  TEXT    NOT NULL,
      spec     TEXT    NOT NULL DEFAULT '',
      category TEXT    NOT NULL,
      platform TEXT    NOT NULL,
      price    INTEGER NOT NULL CHECK (price > 0),
      source   TEXT    NOT NULL DEFAULT '手動輸入',
      UNIQUE (date, product, spec, platform)
    )`);

  await loadSeed();
  if (hasOldData) {
    // 只搬使用者自己輸入的；內建資料已由新版 seed.json 取代
    await run(`INSERT INTO prices (date, product, category, platform, price, source)
      SELECT date, product, category, platform, price, source FROM prices_old WHERE source = '手動輸入'`);
    await run('DROP TABLE prices_old');
  }
}

// seed.json 或追蹤範圍有變動時，把這個數字加 1，舊的內建資料就會重建
const SEED_VERSION = 4;

// 放入內建資料；使用者手動輸入的一律保留
async function loadSeed() {
  const [{ user_version: version }] = await all('PRAGMA user_version');
  if (version >= SEED_VERSION) return;
  await run("DELETE FROM prices WHERE source <> '手動輸入'");
  for (const row of require('./seed.json')) {
    // 使用者已經輸入同一天同一筆時，以使用者的為準
    await insertPrice(row).catch((err) => {
      if (err.code !== 'SQLITE_CONSTRAINT') throw err;
    });
  }
  await run(`PRAGMA user_version = ${SEED_VERSION}`);
}

// 用商品名稱判斷類別，使用者就不必多填一欄
function categoryOf(product) {
  if (/iphone/i.test(product)) return '手機';
  if (/ipad/i.test(product)) return '平板';
  if (/macbook/i.test(product)) return '筆電';
  return '其他';
}

// 問號（?）是參數化查詢：輸入值不會被當成 SQL 執行，可防止 SQL injection
function insertPrice({ date, product, spec = '', platform, price, source = '手動輸入' }) {
  return run(
    `INSERT INTO prices (date, product, spec, category, platform, price, source)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [date, product, spec, categoryOf(product), platform, price, source]
  );
}

// 爬蟲同一天重跑時，更新當天那一筆，不重複新增
function savePriceOfDay({ date, product, spec = '', platform, price, source }) {
  return run(
    `INSERT INTO prices (date, product, spec, category, platform, price, source)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (date, product, spec, platform)
     DO UPDATE SET price = excluded.price, source = excluded.source`,
    [date, product, spec, categoryOf(product), platform, price, source]
  );
}

// 今天以前最近一次的價格，用來檢查爬蟲結果是否合理
async function latestPrice({ product, spec = '', platform }) {
  const [row] = await all(
    `SELECT price FROM prices WHERE product = ? AND spec = ? AND platform = ? AND date < date('now', '+8 hours')
     ORDER BY date DESC LIMIT 1`,
    [product, spec, platform]
  );
  return row ? row.price : null;
}

function findPrices({ q = '', category = '', platform = '' } = {}) {
  const where = [];
  const params = [];
  // 用空白切開關鍵字，每一段都要符合。例如「ipad 11 256」會找到 iPad Air 11吋 256GB
  // 比對前去掉空白與連字號，所以 wifi 和 Wi-Fi 視為相同
  for (const word of q.toLowerCase().replaceAll('-', '').split(/\s+/).filter(Boolean)) {
    where.push("instr(replace(replace(lower(product || spec || category), ' ', ''), '-', ''), ?) > 0");
    params.push(word);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  if (platform) {
    where.push('platform = ?');
    params.push(platform);
  }
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return all(`SELECT * FROM prices ${filter} ORDER BY date DESC, id DESC`, params);
}

const deletePrice = (id) => run('DELETE FROM prices WHERE id = ?', [id]);

module.exports = { init, run, insertPrice, savePriceOfDay, latestPrice, findPrices, deletePrice, close: () => db.close() };
