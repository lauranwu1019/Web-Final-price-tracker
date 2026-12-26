const path = require('path');
const express = require('express');
const db = require('./db');
const { buildGroups, buildBasket } = require('./stats');
const { crawlAll, today } = require('./crawler');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// async 函式出錯時，轉交給最下面的錯誤處理
const wrap = (handler) => (req, res, next) => handler(req, res, next).catch(next);

// 檢查輸入；前端檢查可以被繞過，所以後端一定要再檢查一次
function validate({ date, product, spec, platform, price }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) return '日期格式不正確';
  if (!product || product.length > 100) return '商品名稱必填，最多 100 字';
  if (spec.length > 50) return '規格最多 50 字';
  if (platform.length > 30) return '平台名稱最多 30 字';
  if (!Number.isInteger(price) || price <= 0 || price > 10000000) return '價格必須是正整數';
  return null;
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// 查價比價：同機型同規格為一組，組內依價格由低到高
app.get('/api/compare', wrap(async (req, res) => {
  const rows = await db.findPrices({ q: text(req.query.q), category: text(req.query.category) });
  res.json(buildGroups(rows, today()));
}));

// 查詢歷史紀錄（可加 ?q=關鍵字&category=手機&platform=momo）
app.get('/api/prices', wrap(async (req, res) => {
  const { q, category, platform } = req.query;
  res.json(await db.findPrices({ q: text(q), category: text(category), platform: text(platform) }));
}));

// 新增
app.post('/api/prices', wrap(async (req, res) => {
  const body = req.body || {};
  const record = {
    date: String(body.date ?? ''),
    product: String(body.product ?? '').trim(),
    spec: String(body.spec ?? '').trim(),
    platform: String(body.platform ?? '').trim() || 'Apple 官網',
    price: Number(body.price),
  };
  const error = validate(record);
  if (error) return res.status(400).json({ error });
  try {
    const { id } = await db.insertPrice(record);
    res.status(201).json({ id, ...record });
  } catch (err) {
    if (err.code !== 'SQLITE_CONSTRAINT') throw err;
    res.status(409).json({ error: '同一天、同商品、同規格、同平台已經有紀錄' });
  }
}));

// 刪除
app.delete('/api/prices/:id', wrap(async (req, res) => {
  const { changes } = await db.deletePrice(req.params.id);
  if (changes === 0) return res.status(404).json({ error: '找不到這筆紀錄' });
  res.status(204).end();
}));

// 個人通膨率
app.get('/api/summary', wrap(async (req, res) => {
  res.json(buildBasket(buildGroups(await db.findPrices(), today())));
}));

// 抓取最新價格；10 分鐘內只能執行一次，避免對購物網站送出過多請求
const CRAWL_INTERVAL = 10 * 60 * 1000;
let lastCrawl = 0;
app.post('/api/crawl', wrap(async (req, res) => {
  if (Date.now() - lastCrawl < CRAWL_INTERVAL) {
    return res.status(429).json({ error: '10 分鐘內已抓取過，請稍後再試' });
  }
  lastCrawl = Date.now();
  res.json(await crawlAll(db));
}));

// 錯誤處理：細節留在伺服器紀錄，不回傳給使用者
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON 格式錯誤' });
  console.error(err);
  res.status(500).json({ error: '伺服器發生錯誤' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  db.init().then(() => {
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  });
}

module.exports = app;
