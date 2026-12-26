// 爬蟲：讀取 targets.json 的商品頁，取出最新價格並寫入資料庫
const cheerio = require('cheerio');
const targets = require('./targets.json');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 用台灣時區取日期，否則部署到國外主機時會差一天
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });

const toPrice = (value) => {
  const price = Number(String(value ?? '').replace(/[^\d.]/g, ''));
  return Number.isInteger(price) && price > 0 ? price : null;
};

// 名稱必須含有全部關鍵字，才算是我們要的商品
const nameMatches = (name, words) =>
  words.every((word) => String(name).toLowerCase().includes(word.toLowerCase()));

// JSON-LD 是店家寫給搜尋引擎看的結構化資料；遞迴找出商品節點的價格
function priceFromJsonLd(node, words) {
  if (Array.isArray(node)) {
    for (const item of node) {
      const price = priceFromJsonLd(item, words);
      if (price) return price;
    }
    return null;
  }
  if (!node || typeof node !== 'object') return null;

  if (node.name && nameMatches(node.name, words)) {
    const variant = [].concat(node.hasVariant || [])[0];
    const offer = [].concat(node.offers || variant?.offers || [])[0];
    const price = toPrice(offer?.price ?? offer?.lowPrice);
    if (price) return price;
  }
  return node['@graph'] ? priceFromJsonLd(node['@graph'], words) : null;
}

// Apple 官網會把所有規格的價格都列在頁面上，而且順序不固定，
// 所以要用 pricePattern 指定規格，不能直接拿第一個 NT$。
// 11 吋和 13 吋都有 128GB，11 吋比較便宜，因此取符合的最低價
function priceFromText($, pattern) {
  $('script, style, noscript').remove();
  const text = $('body').text().replace(/\s+/g, ' ');
  const prices = [...text.matchAll(new RegExp(pattern, 'g'))].map((m) => toPrice(m[1])).filter(Boolean);
  return prices.length ? Math.min(...prices) : null;
}

// 選購 Mac 頁：商品卡是一個連到該機型的 <a>，價格就在連結裡面。
// 卡片放在 <noscript>（給沒有 JavaScript 的瀏覽器看的備用內容），
// cheerio 預設把它當成純文字，關掉 scriptingEnabled 才會解析成標籤
function priceFromCard(html, linkPath) {
  const $ = cheerio.load(html, { scriptingEnabled: false });
  for (const link of $(`a[href$="${linkPath}"]`).toArray()) {
    const price = toPrice($(link).text().match(/NT\$([\d,]+)/)?.[1]);
    if (price) return price;
  }
  return null;
}

// 和上次差超過 40% 多半是抓錯規格（2026/6 官網大漲價也只有 25%）
const MAX_CHANGE = 0.4;
const isSuspicious = (price, previous) =>
  Boolean(previous) && Math.abs(price - previous) / previous > MAX_CHANGE;

// 從 HTML 找價格；找不到或商品不符就回傳 null，不用猜的
function parsePrice(html, target) {
  if (target.cardLink) return priceFromCard(html, target.cardLink);
  const $ = cheerio.load(html);
  if (target.pricePattern) return priceFromText($, target.pricePattern);

  for (const el of $('script[type="application/ld+json"]').toArray()) {
    try {
      const price = priceFromJsonLd(JSON.parse($(el).text()), target.mustInclude);
      if (price) return price;
    } catch {
      // 某一段 JSON 壞掉就略過，繼續看下一段
    }
  }

  if (!nameMatches($('title').first().text(), target.mustInclude)) return null;

  // 不比對頁面文字：PChome 售完頁會列出「其他商品」的價格，比對文字會抓錯
  return toPrice($('meta[property="product:price:amount"]').attr('content'));
}

// 從 PChome 的商品名稱判斷機型與規格；認不出來就回傳 null
const SPEC_RULES = [
  {
    pattern: /iPad Air (11|13)吋 M4 (128G|256G|512G|1TB) (WiFi|LTE)/gi,
    build: (m) => ({
      product: `iPad Air ${m[1]}吋 M4`,
      spec: `${m[2].replace(/G$/, 'GB')} ${/lte/i.test(m[3]) ? '行動網路' : 'Wi-Fi'}`,
    }),
  },
  {
    pattern: /MacBook Air (13|15) M5 [^$]*?(\d+)GB 記憶體 (512GB|1TB|2TB) SSD/gi,
    build: (m) => ({ product: `MacBook Air ${m[1]}吋 M5`, spec: `${m[2]}GB / ${m[3]}` }),
  },
];

// 配件組合、福利品、沒有現貨的商品，不能拿來和單機比價
const NOT_COMPARABLE = /\+|組|殼|搭配|充電器|福利品|訂閱|到貨通知我|即將開賣|已售完/;

// PChome 分類頁一次列出所有規格；每張商品卡是一個連到 /prod/ 的連結
function parseStore(html) {
  const $ = cheerio.load(html);
  const cheapest = new Map();
  $('a[href*="/prod/"]').each((_, link) => {
    const text = $(link).text().replace(/\s+/g, ' ');
    if (NOT_COMPARABLE.test(text)) return;
    for (const { pattern, build } of SPEC_RULES) {
      const match = [...text.matchAll(pattern)].at(-1);
      if (!match) continue;
      // 名稱後面的第一個 $ 是目前售價，第二個是劃掉的原價
      const price = toPrice(text.slice(match.index + match[0].length).match(/\$ ?([\d,]+)/)?.[1]);
      if (!price) return;
      const item = { ...build(match), price, source: new URL($(link).attr('href'), 'https://24h.pchome.com.tw').href.split('?')[0] };
      const key = `${item.product} ${item.spec}`;
      // 同規格有好幾個賣場時，留最便宜的
      if (!cheapest.has(key) || price < cheapest.get(key).price) cheapest.set(key, item);
      return;
    }
  });
  return [...cheapest.values()];
}

async function fetchHtml(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; ApplePriceTracker/1.0; student project)',
      'Accept-Language': 'zh-TW',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`網站回應 ${response.status}`);
  return response.text();
}

async function crawlOne(target) {
  const html = await fetchHtml(target.url);
  if (target.type === 'store') {
    // 分類頁有很多規格，只留下要追蹤的那一種
    const items = parseStore(html).filter((i) => i.product === target.product && i.spec === target.spec);
    if (!items.length) throw new Error('找不到商品（可能已售完或網頁改版）');
    return items;
  }
  const price = parsePrice(html, target);
  if (!price) throw new Error('找不到價格（可能已售完、下架或網頁改版）');
  return [{ product: target.product, spec: target.spec, price, source: target.url }];
}

// 某一個網站失敗時，其他網站照常進行；db 由呼叫端傳入
async function crawlAll(db, delay = 1500) {
  const results = [];
  for (const [index, target] of targets.entries()) {
    const { platform } = target;
    if (index > 0) await sleep(delay); // 每次間隔 1.5 秒，不造成對方負擔
    try {
      for (const item of await crawlOne(target)) {
        const previous = await db.latestPrice({ platform, ...item });
        if (isSuspicious(item.price, previous)) {
          throw new Error(`抓到 ${item.price} 元，和上次的 ${previous} 元差太多，沒有儲存`);
        }
        await db.savePriceOfDay({ date: today(), platform, ...item });
        results.push({ platform, name: `${item.product} ${item.spec}`, ok: true, price: item.price });
      }
    } catch (err) {
      results.push({ platform, name: `${target.product} ${target.spec}`, ok: false, error: err.message });
    }
  }
  return results;
}

module.exports = { parsePrice, parseStore, isSuspicious, crawlAll, today };

// 直接執行 npm run crawl 時才會跑這一段
if (require.main === module) {
  const db = require('./db');
  db.init()
    .then(() => crawlAll(db))
    .then((results) => {
      for (const r of results) {
        console.log(`${r.ok ? '成功' : '失敗'}  ${r.platform}  ${r.name}  ${r.ok ? r.price : r.error}`);
      }
    })
    .finally(() => db.close());
}
