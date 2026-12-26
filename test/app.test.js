process.env.DB_FILE = ':memory:';
const test = require('node:test');
const assert = require('node:assert');
const db = require('../db');
const app = require('../server');
const { parsePrice, parseStore, isSuspicious } = require('../crawler');
const targets = require('../targets.json');
const { buildGroups } = require('../stats');

let server, base;
test.before(async () => {
  await db.init();
  server = app.listen(0);
  base = `http://localhost:${server.address().port}`;
});
test.after(() => { server.close(); db.close(); });

const post = (body) => fetch(`${base}/api/prices`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('新增後查得到，重複會被擋下，刪除後消失', async () => {
  const body = { date: '2026-12-25', product: 'iPhone 測試機', platform: 'momo', price: 100 };
  const res = await post(body);
  assert.equal(res.status, 201);
  const { id } = await res.json();
  assert.equal((await post(body)).status, 409);
  const find = async () => (await fetch(`${base}/api/prices?q=${encodeURIComponent('iphone 測試')}`)).json();
  assert.equal((await find())[0].category, '手機');
  assert.equal((await fetch(`${base}/api/prices/${id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await find()).length, 0);
});

test('不合法的輸入回傳 400', async () => {
  const ok = { date: '2026-12-25', product: 'x', price: 1 };
  for (const bad of [{ price: -1 }, { price: 'abc' }, { price: 1.5 }, { date: '2026-02-30' }, { product: ' ' }]) {
    assert.equal((await post({ ...ok, ...bad })).status, 400, JSON.stringify(bad));
  }
});

test('整籃通膨率：55,800 → 67,800 為 +21.5%', async () => {
  const basket = await (await fetch(`${base}/api/summary`)).json();
  assert.equal(basket.items.length, 2);
  assert.equal(basket.firstTotal, 55800);
  assert.equal(basket.lastTotal, 67800);
  assert.equal(basket.changeRate, 21.5);
});

test('比價只有兩種商品，各有三個平台', async () => {
  const groups = await (await fetch(`${base}/api/compare`)).json();
  assert.equal(groups.length, 2);
  for (const group of groups) {
    assert.deepEqual(group.offers.map((o) => o.platform).sort(), ['Apple 官網', 'PChome', 'momo']);
  }
});

test('升級時重建內建資料、清掉抓錯的價格，保留手動輸入', async () => {
  const ipad = { product: 'iPad Air 11吋 M4', spec: '128GB Wi-Fi', platform: 'Apple 官網' };
  const wrong = await db.insertPrice({ ...ipad, date: '2026-12-26', price: 52900, source: 'https://www.apple.com' });
  const manual = await db.insertPrice({ ...ipad, date: '2026-12-25', price: 24900 });
  await db.run('PRAGMA user_version = 0');
  await db.init();
  const ids = (await db.findPrices()).map((r) => r.id);
  assert.ok(!ids.includes(wrong.id));
  assert.ok(ids.includes(manual.id));
  assert.equal(ids.length, 16);
  await db.deletePrice(manual.id);
});

test('爬蟲：和上次差超過 40% 視為抓錯', () => {
  assert.equal(isSuspicious(52900, 24900), true);
  assert.equal(isSuspicious(390, 42900), true);
  assert.equal(isSuspicious(24900, 19900), false);
  assert.equal(isSuspicious(24900, null), false);
});

test('超過 30 天的價格不列入最低價', () => {
  const row = (platform, date, price) => ({ id: 1, product: 'A', spec: '', category: '其他', platform, date, price, source: '' });
  const [group] = buildGroups([row('舊', '2026-01-01', 1), row('新', '2026-12-20', 9)], '2026-12-26');
  assert.equal(group.lowest, 9);
  assert.equal(group.offers[0].platform, '新');
});

test('爬蟲：分類頁只取單機，跳過組合與缺貨，留最低價', () => {
  const card = (id, text) => `<a href="/prod/${id}?fq=/S/X"><img alt="x"><div>${text}</div></a>`;
  const html = [
    card('A', '任選1件折1000 熱銷品 Apple 蘋果 iPad Air 11吋 M4 128G WiFi (86) $23,900 (售價已折) $24,900'),
    card('B', '熱銷品 Apple 蘋果 iPad Air 11吋 M4 128G WiFi $24,500'),
    card('C', '防摔殼+保護貼組合 Apple 蘋果 iPad Air 11吋 M4 256G WiFi $27,890'),
    card('D', '到貨通知我 Apple 蘋果 iPad Air 11吋 M4 1TB LTE $1'),
    card('F', '16GB/1TB Apple 蘋果 MacBook Air 13 M5 晶片配備 10 核心 CPU、10 核心 GPU、16 核心神經網路引擎 16GB 記憶體 1TB SSD $50,196 $53,400'),
  ].join('');
  const url = (id) => `https://24h.pchome.com.tw/prod/${id}`;
  assert.deepEqual(parseStore(html), [
    { product: 'iPad Air 11吋 M4', spec: '128GB Wi-Fi', price: 23900, source: url('A') },
    { product: 'MacBook Air 13吋 M5', spec: '16GB / 1TB', price: 50196, source: url('F') },
  ]);
});

test('爬蟲：各種頁面格式與售完頁', () => {
  const pchome = { platform: 'PChome', mustInclude: ['iPad Air 11吋', '128G'] };
  const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
  assert.equal(parsePrice(ld({ name: 'Apple iPad Air 11吋 M4 128G WiFi', offers: { price: '23900' } }), pchome), 23900);
  assert.equal(parsePrice(ld({ name: 'iPad Air 11吋 128G', hasVariant: [{ offers: { price: '100' } }] }), pchome), 100);
  assert.equal(parsePrice('<title>iPad Air 11吋 128G</title><meta property="product:price:amount" content="22900">', pchome), 22900);
  // 售完頁只剩其他商品的價格，必須回傳 null
  assert.equal(parsePrice('<title>iPad Air 11吋 128G</title><p>已熱銷一空</p><p>$11,600</p>', pchome), null);
  assert.equal(parsePrice(ld({ name: 'iPad Air 5 福利品', offers: { price: 11600 } }), pchome), null);
  // 官網：規格順序不固定，還有 13 吋、行動網路和月付金額
  const [ipad, mac] = ['iPad', 'MacBook'].map((name) => targets.find((t) => t.platform === 'Apple 官網' && t.product.includes(name)));
  const wifi = 'Wi-Fi 每部 iPad 都可連接到 Wi-Fi 網路，使你能保持連線。';
  const ipadPage = `<body>換購可享 NT$1,600 - NT$34,600 折抵 <a>1TB 註腳 2 紫色 ${wifi} NT$52,900</a> 最低月付 NT$4,408
    <a>128GB 註腳 2 藍色 Wi-Fi + 行動網路 NT$29,900</a> <a>128GB 註腳 2 藍色 ${wifi} NT$31,900</a> 最低月付 NT$2,658
    <a>128GB 註腳 2 紫色 ${wifi} NT$24,900</a> 最低月付 NT$2,075</body>`;
  assert.equal(parsePrice(ipadPage, ipad), 24900);
  // 官網 MacBook：商品卡在 noscript 裡（結構取自 2026/12/26 的真實原始碼），導覽列有同樣的連結但沒有價格
  const card = (name, path, price) => `<div class="rf-hcard"><a href="/tw/shop/buy-mac/${path}"><div class="rf-hcard-content-title"> ${name} </div>
    <span> 深入了解 </span><div class="rf-hcard-scrim-price price"> <span>NT$${price}</span> 起 </div><span> 購買 </span></a></div>`;
  const page = (cards) => `<body><nav><a href="/tw/shop/buy-mac/macbook-air">MacBook Air</a></nav><noscript>${cards}</noscript>
    <script>{"priceString":"NT$390"}</script></body>`;
  const [neo, air, pro] = [card('MacBook Neo', 'macbook-neo', '23,900'), card('MacBook Air', 'macbook-air', '42,900'), card('MacBook Pro', 'macbook-pro', '64,900')];
  assert.equal(parsePrice(page(neo + air + pro), mac), 42900);
  assert.equal(parsePrice(page(neo + pro), mac), null); // 沒有 Air 就不能拿別台的價格
});
