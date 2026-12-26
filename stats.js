const OFFICIAL = 'Apple 官網';
const FRESH_DAYS = 30; // 超過 30 天的價格可能已變動，不列入最低價

// 把紀錄依「商品 + 規格」分組，每個平台只留最早與最新價
// 規格不同就是不同商品：128GB 和 1TB 的價格不能放在一起比
function buildGroups(rows, today) {
  const groups = new Map();
  for (const row of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
    const key = JSON.stringify([row.product, row.spec]);
    if (!groups.has(key)) {
      groups.set(key, { product: row.product, spec: row.spec, category: row.category, offers: new Map() });
    }
    const { offers } = groups.get(key);
    if (!offers.has(row.platform)) {
      offers.set(row.platform, { platform: row.platform, firstDate: row.date, firstPrice: row.price });
    }
    Object.assign(offers.get(row.platform), { date: row.date, price: row.price, source: row.source });
  }

  return [...groups.values()].map((group) => {
    const offers = [...group.offers.values()].map((o) => ({
      ...o,
      fresh: (Date.parse(today) - Date.parse(o.date)) / 86400000 <= FRESH_DAYS,
      changeRate: o.firstDate === o.date ? null : rate(o.firstPrice, o.price),
    }));
    // 較新的價格排前面，再依價格由低到高
    offers.sort((a, b) => b.fresh - a.fresh || a.price - b.price);
    const fresh = offers.filter((o) => o.fresh);
    return {
      ...group,
      offers,
      lowest: fresh.length ? fresh[0].price : null,
      // 價差：可以比較的平台中，最貴減最便宜
      saving: fresh.length > 1 ? fresh[fresh.length - 1].price - fresh[0].price : 0,
    };
  });
}

// 整籃通膨率：官網有兩個以上日期的商品各買一件
// 只用官網價，不混用平台，避免把「通路折扣」誤算成「物價下跌」
function buildBasket(groups) {
  const items = groups
    .map((g) => ({ product: g.product, spec: g.spec, ...g.offers.find((o) => o.platform === OFFICIAL) }))
    .filter((item) => item.changeRate !== undefined && item.changeRate !== null);
  if (!items.length) return null;
  const firstTotal = items.reduce((sum, item) => sum + item.firstPrice, 0);
  const lastTotal = items.reduce((sum, item) => sum + item.price, 0);
  return { items, firstTotal, lastTotal, changeRate: rate(firstTotal, lastTotal) };
}

// (新價 - 舊價) / 舊價，換算成百分比並取到小數第 1 位
const rate = (from, to) => Math.round(((to - from) / from) * 1000) / 10;

module.exports = { buildGroups, buildBasket };
