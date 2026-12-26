const $ = (selector) => document.querySelector(selector);
const money = (n) => `$${n.toLocaleString('zh-TW')}`;
const signed = (n) => `${n > 0 ? '+' : ''}${n}%`;

// 平台顏色固定，換商品時同一平台仍是同一色
const COLORS = { 'Apple 官網': '#257de0', PChome: '#f47230', momo: '#00b894' };
const colorOf = (platform) => COLORS[platform] || '#6b6b65';

let records = []; // 全部紀錄，供走勢圖與「與前次相比」使用
let groups = [];  // 每個元素是一種商品，內含各平台價格
let current = null; // 目前選到的規格

// 建立元素時用 textContent，使用者輸入的內容不會被當成 HTML 執行（防 XSS）
function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function api(url, options) {
  const res = await fetch(url, options);
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

// ---------- 選擇商品 ----------
const nameOf = (item) => `${item.product} ${item.spec}`.trim();

function select(group) {
  current = group;
  $('#tabs').replaceChildren(...groups.map((g) => {
    const button = el('button', nameOf(g));
    button.type = 'button';
    button.setAttribute('aria-pressed', g === current);
    button.addEventListener('click', () => select(g));
    return button;
  }));
  showResult();
  drawChart();
}

// ---------- 各平台比價 ----------
function outLink(text, href) {
  const link = el('a', text);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function showResult() {
  const { offers, lowest, saving } = current;
  const summary = el('p', '', 'lowest');
  if (lowest !== null) {
    summary.append(el('strong', money(lowest)), saving > 0 ? `目前最低，比最貴的平台省 ${money(saving)}` : '目前查到的價格');
  } else {
    summary.textContent = '沒有近 30 天的價格，請按「抓取最新價格」或手動新增。';
  }

  const list = el('ul', '', 'offers');
  for (const offer of offers) {
    const item = el('li', '', offer.fresh ? '' : 'stale');
    const platform = el('span', offer.platform);
    platform.append(el('small', `${offer.date} 的價格${offer.fresh ? '' : '，可能已變動'}`));
    item.append(platform, el('b', money(offer.price)));
    item.append(/^https?:\/\//.test(offer.source) ? outLink('前往', offer.source) : el('span'));
    list.append(item);
  }

  const query = encodeURIComponent(nameOf(current).replace('/', ' '));
  const others = el('p', '到其他比價網查同規格：', 'others');
  others.append(outLink('BigGo', `https://biggo.com.tw/s/${query}`), '　', outLink('飛比', `https://feebee.com.tw/s/${query}`));
  $('#result').replaceChildren(el('h2', nameOf(current)), summary, list, others);
}

// ---------- 個人通膨率 ----------
function showBasket(basket) {
  if (!basket) {
    $('#basket').textContent = '同一規格在 Apple 官網有兩個以上日期的紀錄時，就會算出通膨率。';
    return;
  }
  const list = el('ul');
  for (const item of basket.items) {
    list.append(el('li', `${nameOf(item)}：${item.firstDate} 起 ${signed(item.changeRate)}`));
  }
  $('#basket').replaceChildren(
    el('strong', signed(basket.changeRate)),
    el('p', `以 Apple 官網價各買一件（共 ${basket.items.length} 件）：從 ${money(basket.firstTotal)} 變成 ${money(basket.lastTotal)}`),
    list
  );
}

// ---------- 走勢圖（用 SVG 自己畫，不使用套件）----------
const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, text = '') {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.textContent = text;
  return node;
}

function drawChart() {
  const rows = records.filter((r) => r.product === current.product && r.spec === current.spec).sort((a, b) => a.date.localeCompare(b.date));
  $('#chart').replaceChildren();
  $('#legend').replaceChildren();
  if (!rows.length) return;

  // 依容器寬度決定座標，手機上文字才不會縮小
  const W = Math.max(300, $('#chart').clientWidth);
  const H = 280;
  const pad = { left: 64, right: 24, top: 20, bottom: 32 };
  const times = rows.map((r) => Date.parse(r.date));
  const prices = rows.map((r) => r.price);
  const step = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000]
    .find((s) => (Math.max(...prices) - Math.min(...prices)) / s <= 4) || 1000000;
  const low = Math.max(0, Math.floor(Math.min(...prices) / step) * step - step);
  const high = Math.ceil(Math.max(...prices) / step) * step + step;
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);

  // 比例尺：把日期換成 x 座標、價格換成 y 座標
  const x = (date) => (t1 === t0 ? W / 2 : pad.left + ((Date.parse(date) - t0) / (t1 - t0)) * (W - pad.left - pad.right));
  const y = (price) => H - pad.bottom - ((price - low) / (high - low)) * (H - pad.top - pad.bottom);

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${nameOf(current)} 價格走勢，數值見下方歷史紀錄` });
  for (let value = low; value <= high; value += step) {
    root.append(
      svg('line', { x1: pad.left, x2: W - pad.right, y1: y(value), y2: y(value), stroke: '#e6e6e2' }),
      svg('text', { x: pad.left - 8, y: y(value) + 4, 'text-anchor': 'end' }, money(value))
    );
  }
  root.append(svg('text', { x: x(rows[0].date), y: H - 8, 'text-anchor': t1 === t0 ? 'middle' : 'start' }, rows[0].date));
  if (t1 !== t0) root.append(svg('text', { x: W - pad.right, y: H - 8, 'text-anchor': 'end' }, rows.at(-1).date));

  const tip = el('div');
  tip.id = 'tip';
  tip.hidden = true;

  const hits = [];
  for (const platform of [...new Set(rows.map((r) => r.platform))]) {
    const points = rows.filter((r) => r.platform === platform);
    const color = colorOf(platform);
    // 階梯線：價格會維持到下一筆紀錄，不是慢慢變化
    const path = points.map((r, i) => (i === 0 ? `M${x(r.date)},${y(r.price)}` : `H${x(r.date)}V${y(r.price)}`)).join('');
    root.append(svg('path', { d: path, fill: 'none', stroke: color, 'stroke-width': 2 }));
    for (const r of points) {
      root.append(svg('circle', { cx: x(r.date), cy: y(r.price), r: 5, fill: color, stroke: '#fcfcfb', 'stroke-width': 2 }));
      const hit = svg('circle', { cx: x(r.date), cy: y(r.price), r: 14, class: 'hit' });
      const show = () => {
        // 價格重疊的平台一起顯示
        const same = rows.filter((o) => o.date === r.date && o.price === r.price).map((o) => o.platform);
        tip.textContent = `${r.date}　${same.join('、')}　${money(r.price)}`;
        tip.style.left = `${Math.min(Math.max(x(r.date), 120), W - 120)}px`;
        tip.style.top = `${y(r.price)}px`;
        tip.hidden = false;
      };
      hit.addEventListener('pointerenter', show);
      hit.addEventListener('click', show);
      hit.addEventListener('pointerleave', () => { tip.hidden = true; });
      hits.push(hit);
    }
    const mark = el('i');
    mark.style.background = color;
    const label = el('span');
    label.append(mark, platform);
    $('#legend').append(label);
  }
  root.append(...hits);
  $('#chart').append(root, tip);
}

// ---------- 歷史紀錄表格 ----------
// 找出同規格、同平台的上一筆，算出漲跌；沒有上一筆就回傳 null
function changeOf(row) {
  const previous = records
    .filter((r) => r.product === row.product && r.spec === row.spec && r.platform === row.platform && r.date < row.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!previous) return null;
  const diff = row.price - previous.price;
  return { diff, percent: (diff / previous.price) * 100 };
}

function changeCell(row) {
  const change = changeOf(row);
  if (!change) return el('td', '首筆', 'num');
  const { diff, percent } = change;
  if (diff === 0) return el('td', '持平', 'num');
  return el('td', `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff).toLocaleString()}（${Math.abs(percent).toFixed(1)}%）`, `num ${diff > 0 ? 'up' : 'down'}`);
}

// 目前的排序方式；預設最新的日期在最上面
let sorting = { key: 'date', direction: -1 };

const COMPARE = {
  price: (a, b) => a.price - b.price,
  change: (a, b) => changeOf(a).percent - changeOf(b).percent,
};

function sortRows(rows) {
  const { key, direction } = sorting;
  const compare = COMPARE[key] || ((a, b) => a[key].localeCompare(b[key], 'zh-TW', { numeric: true }));
  // 「首筆」沒有漲跌可比，不論升冪或降冪都放最後
  const first = key === 'change' ? rows.filter((r) => !changeOf(r)) : [];
  const rest = rows.filter((r) => !first.includes(r));
  return [...rest.sort((a, b) => direction * compare(a, b)), ...first];
}

function sourceCell(source) {
  const cell = el('td');
  if (!/^https?:\/\//.test(source)) {
    cell.textContent = source;
    return cell;
  }
  cell.append(outLink('連結', source));
  return cell;
}

async function showRows() {
  const params = new URLSearchParams({ q: $('#q').value, category: $('#category').value, platform: $('#platform').value });
  const rows = await api(`/api/prices?${params}`);
  for (const th of document.querySelectorAll('th[data-sort]')) {
    if (th.dataset.sort === sorting.key) th.setAttribute('aria-sort', sorting.direction === 1 ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
  }
  $('#rows').replaceChildren(...sortRows(rows).map((row) => {
    const tr = el('tr');
    const button = el('button', '刪除', 'delete');
    button.setAttribute('aria-label', `刪除 ${row.date} ${row.platform} ${nameOf(row)}`);
    button.addEventListener('click', async () => {
      if (!confirm(`確定刪除 ${row.date} ${row.platform} ${nameOf(row)}？`)) return;
      await api(`/api/prices/${row.id}`, { method: 'DELETE' });
      await refresh();
    });
    const action = el('td');
    action.append(button);
    tr.append(el('td', row.date), el('td', row.product), el('td', row.spec || '未標示'), el('td', row.platform),
      el('td', money(row.price), 'num'), changeCell(row), sourceCell(row.source), action);
    return tr;
  }));
  if (!rows.length) {
    const cell = el('td', '沒有符合的紀錄');
    cell.colSpan = 8;
    const tr = el('tr');
    tr.append(cell);
    $('#rows').append(tr);
  }
}

// ---------- 重新載入整頁資料 ----------
function fillOptions(select, values, keep = []) {
  const current = select.value;
  select.replaceChildren(...keep, ...values.map((v) => new Option(v, v)));
  if ([...select.options].some((o) => o.value === current)) select.value = current;
}

async function refresh() {
  const [all, compared, basket] = await Promise.all([api('/api/prices'), api('/api/compare'), api('/api/summary')]);
  records = all;
  groups = compared.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  const unique = (key) => [...new Set(all.map((r) => r[key]).filter(Boolean))];
  fillOptions($('#platform'), unique('platform'), [new Option('全部平台', '')]);
  for (const key of ['product', 'spec', 'platform']) {
    $(`#${key}-list`).replaceChildren(...unique(key).map((value) => new Option(value)));
  }
  showBasket(basket);
  if (groups.length) {
    // 重新載入後，盡量停在原本選的規格
    select(groups.find((g) => current && nameOf(g) === nameOf(current)) || groups[0]);
  }
  await showRows();
}

// ---------- 事件 ----------
$('#price-form').addEventListener('submit', async (event) => {
  event.preventDefault(); // 不讓瀏覽器換頁，改用 fetch 送出
  const form = event.target;
  try {
    const saved = await api('/api/prices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    $('#form-message').textContent = `已新增：${saved.date} ${nameOf(saved)} ${money(saved.price)}`;
    form.price.value = '';
    await refresh();
  } catch (err) {
    $('#form-message').textContent = `新增失敗：${err.message}`;
  }
});

$('#crawl').addEventListener('click', async (event) => {
  event.target.disabled = true;
  $('#crawl-message').textContent = '抓取中，大約需要 15 秒…';
  try {
    const results = await api('/api/crawl', { method: 'POST' });
    const failed = results.filter((r) => !r.ok);
    $('#crawl-message').textContent = [
      `完成：成功 ${results.length - failed.length} 筆，失敗 ${failed.length} 筆`,
      ...failed.map((r) => `${r.platform} ${r.name}：${r.error}`),
    ].join('\n');
    await refresh();
  } catch (err) {
    $('#crawl-message').textContent = err.message;
  }
  event.target.disabled = false;
});

let timer;
$('#q').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(showRows, 250); // 停止打字 0.25 秒後才查詢
});
// 點欄位標題排序；再點一次同一欄就反過來
for (const th of document.querySelectorAll('th[data-sort]')) {
  th.querySelector('button').addEventListener('click', () => {
    const key = th.dataset.sort;
    // 日期和漲跌第一次點由大到小，其他由小到大
    const start = key === 'date' || key === 'change' ? -1 : 1;
    sorting = { key, direction: sorting.key === key ? -sorting.direction : start };
    showRows();
  });
}
$('#category').addEventListener('change', showRows);
$('#platform').addEventListener('change', showRows);
window.addEventListener('resize', () => { if (current) drawChart(); });

$('#price-form').date.value = new Date().toLocaleDateString('sv-SE'); // 預設今天
refresh();
