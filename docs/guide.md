# 果價觀測站：Apple 商品物價追蹤

- 姓名：【請填寫】
- 班級：【請填寫】
- 網站標題：果價觀測站
- GitHub：https://github.com/Ming2345345/apple-price-tracker
- 線上 demo（選做）：【貼上 Render 網址】

## 1. 商品介紹

我追蹤 Apple 兩款 Air 系列的入門款，也就是各自最便宜的規格：

| 類別 | 商品 | 規格 |
|---|---|---|
| 平板 | iPad Air 11吋 M4 | 128GB、Wi-Fi |
| 筆電 | MacBook Air 13吋 M5 | 16GB 記憶體、512GB 硬碟 |

比價平台是 Apple 官網、momo、PChome。

**為什麼只選最低規格？** 同一台 iPad Air 有不同尺寸、容量和網路版本，11 吋 128GB 官網賣 24,900 元，1TB 賣 45,900 元。規格混在一起比沒有意義，所以固定追蹤一種，價格變化才看得清楚。入門款也是官網廣告上的起售價，最能代表「買這個產品至少要花多少錢」。

這類商品適合用來觀察物價，原因有兩個：

- **規格明確**：同機型、同規格在每個平台都是同一件商品，價差就是通路的價差。
- **今年真的漲價**：Apple 台灣官網在 2026 年 6 月 25 日晚間調漲 iPad 與 Mac。iPad Air（11 吋 128GB）從 19,900 元漲到 24,900 元（+25.1%），MacBook Air（13 吋 512GB）從 35,900 元漲到 42,900 元（+19.5%）。

### 為什麼不用現成的資料集

我查過 Kaggle 的 [Apple Products Dataset](https://www.kaggle.com/datasets/rohiteng/apple-products-dataset-100k-rows-and-20-features)（10 萬筆），檢查後發現是合成資料，所以沒有採用：

- AirPods 和 MacBook 的平均價格幾乎相同，都是約 1,900。
- iPad 的 32GB 和 2TB 平均價格幾乎沒差。
- 有 24,997 筆在 2020 年以前就使用 M1 到 M3 晶片，但 M1 是 2020 年才推出。

網站內建的價格都是從官網、商品頁與新聞查到的，每筆都附來源與日期。

資料來源：[聯合新聞網 2026/6/25 報導](https://tech.udn.com/tech/amp/story/123152/9588999)、各平台商品頁。

## 2. 我為什麼選這類商品

【請用自己的話寫 3 到 5 句。可以想：你手上有哪些 Apple 產品？最近想換哪一台？6 月漲價有沒有影響你的決定？你平常怎麼比價？】

## 3. 系統架構

```
瀏覽器（HTML / CSS / JavaScript）
   │  fetch 呼叫 API，資料格式為 JSON
   ▼
Express.js（server.js）
   │  SQL
   ▼
SQLite（data.db）
```

| 檔案 | 用途 |
|---|---|
| `public/` | 前端網頁：`index.html`、`style.css`、`app.js` |
| `server.js` | 後端 Web API |
| `db.js` | 資料庫：建立資料表、新增、查詢、刪除 |
| `stats.js` | 依商品分組比價、計算通膨率 |
| `crawler.js`、`targets.json` | 爬蟲程式、要抓的網址 |
| `seed.json` | 第一次啟動時放入的 15 筆真實價格，每筆都附來源 |

### 有串接 API 嗎？

有。這個網站由前端和自己寫的後端 API 組成：

1. 後端用 Express 提供 6 支 Web API，負責讀寫 SQLite。
2. 前端不直接碰資料庫，而是用 `fetch` 呼叫 API，拿到 JSON 後畫出畫面。

驗證方式有兩種：

- 瀏覽器直接打開 http://localhost:3000/api/compare ，會看到後端回傳的 JSON。
- 在網站按 F12（Mac 是 Command + Option + I）→ Network → Fetch/XHR，重新整理頁面，就能看到前端呼叫了 `prices`、`compare`、`summary`。

爬蟲則是讀取購物網站的網頁，不是串接對方的 API，因為 momo 和 PChome 沒有提供給一般人使用的公開價格 API。

API 一覽：

| 方法 | 路徑 | 功能 |
|---|---|---|
| GET | `/api/compare` | 兩種商品的平台比價 |
| GET | `/api/prices?q=&category=&platform=` | 查詢紀錄 |
| POST | `/api/prices` | 新增一筆 |
| DELETE | `/api/prices/:id` | 刪除一筆 |
| GET | `/api/summary` | 通膨率 |
| POST | `/api/crawl` | 抓取最新價格 |

## 4. 執行流程

### 步驟一：安裝與啟動

需要 Node.js 18.17 以上。

```bash
git clone https://github.com/Ming2345345/apple-price-tracker.git
cd apple-price-tracker
npm install
npm start
```

終端機出現 `Server running on http://localhost:3000` 就是成功。

【請貼上你自己電腦的終端機啟動截圖】

### 步驟二：看比價

瀏覽器開啟 http://localhost:3000 ，點選 iPad Air 或 MacBook Air，就會列出各平台價格，最便宜的排第一。

![首頁](images/01-home.png)

### 步驟三：看價格走勢

將滑鼠移到圓點上，會顯示日期、平台與價格。

![走勢圖](images/02-chart.png)

### 步驟四：輸入價格

填入日期、商品名稱、規格、商品價格與平台，按「新增」。

![輸入畫面](images/03-input.png)

重新整理頁面，資料仍然存在，表示已寫入 SQLite。

![新增後的清單](images/04-list.png)

### 步驟五：查詢歷史紀錄

輸入關鍵字，用空白隔開可以縮小範圍，例如「ipad 128」。

點欄位標題可以排序，再點一次就反過來。例如點「價格」由低到高排列。

![查詢畫面](images/05-search.png)

## 5. 關鍵程式碼

### 前端：用 fetch 送出表單（`public/app.js`）

```js
event.preventDefault(); // 不讓瀏覽器換頁，改用 fetch 送出
const saved = await api('/api/prices', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(Object.fromEntries(new FormData(form))),
});
```

`FormData` 讀出表單的每個欄位，轉成 JSON 後送到後端。成功後呼叫 `refresh()` 重新取得資料，畫面不必整頁重新載入。

### 後端：新增價格的 API（`server.js`）

```js
const error = validate(record);
if (error) return res.status(400).json({ error });
try {
  const { id } = await db.insertPrice(record);
  res.status(201).json({ id, ...record });
} catch (err) {
  if (err.code !== 'SQLITE_CONSTRAINT') throw err;
  res.status(409).json({ error: '同一天、同商品、同規格、同平台已經有紀錄' });
}
```

前端的檢查可以被繞過，所以後端要再檢查一次。狀態碼代表不同結果：201 新增成功、400 輸入錯誤、409 資料重複。

### 資料庫：參數化查詢（`db.js`）

```js
return run(
  `INSERT INTO prices (date, product, spec, category, platform, price, source)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
  [date, product, spec, categoryOf(product), platform, price, source]
);
```

用 `?` 代入資料，不直接把字串接進 SQL。這樣使用者輸入的內容不會被當成指令執行，可以防止 SQL injection。

資料表另外設定 `UNIQUE (date, product, spec, platform)`，由資料庫保證同一天、同商品、同規格、同平台只有一筆。

## 6. 比價與通膨率怎麼算

比價時，超過 30 天的價格會標示「可能已變動」，也不列入最低價，避免用過期的價格誤導使用者。

通膨率的公式和 CPI 年增率相同：

```
(新價 - 舊價) / 舊價
```

兩樣商品以官網價各買一件，從 55,800 元變成 67,800 元，所以是 +21.5%。

- 只比較同一平台的價格。如果拿官網舊價和 momo 新價相比，會把通路折扣誤算成物價下跌。
- 這個數字是「從 2026 年 6 月 24 日到現在」的漲幅，不是年增率。

## 7. 加分：爬蟲

按下「抓取最新價格」，或執行 `npm run crawl`，程式會讀取 `targets.json` 的網址並更新價格。

- **PChome**：讀取分類頁，再挑出要追蹤的規格。
- **Apple 官網、momo**：逐一讀取商品頁。

讀取商品頁時的順序：

1. 先找 JSON-LD。這是店家寫給搜尋引擎看的結構化資料，比畫面上的 HTML 穩定。
2. 找不到就看 `product:price:amount` 這個 meta 標籤。
3. Apple 官網沒有前兩種資料，改用規則比對文字，例如「128GB、Wi-Fi、不是行動網路」後面的價格。MacBook 則先找到連往 MacBook Air 的商品卡，再讀卡片裡的價格。

開發時遇到五個問題：

- **官網抓成最高規格**：原本抓頁面上第一個 NT$，實際執行卻把 iPad Air 存成 52,900 元，那是 13 吋 1TB 的價格。原因是官網會列出所有規格，而且順序不固定。解法是指定規格，並加上檢查：和上次相差超過 40% 就不儲存。
- **官網 MacBook 抓不到價格**：畫面上看得到「NT$42,900 起」，程式卻找不到。印出原始碼才發現，商品卡放在 `<noscript>` 裡，那是給沒有 JavaScript 的瀏覽器看的備用內容。cheerio 預設把它當成純文字，所以找不到裡面的連結。解法是加上 `scriptingEnabled: false`，讓它解析成一般標籤，再從連往 MacBook Air 的商品卡讀價格。學到的是：爬蟲拿到的是原始碼，不是畫面，出錯時要先看原始碼。
- **售完頁會誤導爬蟲**：PChome 商品售完後，頁面會改列其他商品的價格。所以程式會先核對商品名稱，不符就回報失敗，不會存入錯的價格。
- **配件組合會混進來**：同一頁有「加保護殼」「加充電器」的組合，也有缺貨商品。程式會跳過這些，只比較單機；同規格有多個賣場時取最低價。
- **要遵守網站規則**：PChome 有一個直接回傳價格的 API，但該主機的 robots.txt 禁止所有爬蟲，所以改讀允許存取的商品頁。每次請求間隔 1.5 秒，網頁按鈕 10 分鐘只能執行一次。

商品頁下架時，只要更換 `targets.json` 的網址，不必改程式。

## 8. 加分：部署到 Render

1. 用 GitHub 登入 [Render](https://render.com)，建立 Web Service 並選擇這個 repo。
2. Build Command 填 `npm install`，Start Command 填 `npm start`，方案選 Free。
3. 看到 `Server running` 後，開啟 Render 提供的網址。

免費方案不會永久保存檔案，重新部署後會回到 `seed.json` 的初始資料。
