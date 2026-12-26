# 專案交接說明

這是大學網頁課程的期末專題「通貨膨脹－你關心缺蛋嗎？」，主題是 Apple 商品的跨平台價格。
請用台灣繁體中文與使用者溝通。使用者要能自己解釋這個專案，修改程式時請一併說明原因。

- 繳交期限：2026/12/28（一）23:59（台灣時間）
- 題目：https://mcliu.notion.site/43e4d6634bf680fc9dd8d36b8be9b761 （網頁需要執行 JavaScript 才看得到內容，要點與進度整理在下方）

網站定位：Apple 商品的跨平台比價，只追蹤兩種最低規格：iPad Air 11吋 M4 128GB Wi-Fi、MacBook Air 13吋 M5 16GB / 512GB。使用者已決定不做 iPhone 和其他規格，不要主動加回來。

## 作業要求與進度（2026/12/26）

| 編號 | 要求 | 狀態 |
|---|---|---|
| A1 | `npm install`、`npm start` 可啟動且沒有錯誤 | 完成（Linux 與使用者的 Mac 都已啟動） |
| A2 | 有自訂網站標題 | 完成：果價觀測站 |
| A3 | 可輸入日期、商品名稱、商品價格 | 完成 |
| A4 | 重新整理後資料仍在 | 完成 |
| A5 | 以表格或清單呈現歷史紀錄 | 完成，可搜尋、篩選、點欄位標題排序 |
| A6 | 至少 3 筆測試資料 | 完成：`seed.json` 有 15 筆 |
| B1–B4 | 前端不用框架、Express API、SQLite、fetch | 完成 |
| C1–C4 | 公開的 GitHub repo、不含 `node_modules`、完整 `package.json` | 完成 |
| D1 | 文件放在 HackMD、Notion 或 Google Doc，並開啟分享 | 未完成 |
| D2 | 商品介紹與個人選擇理由 | 介紹完成，理由未寫 |
| D3 | localhost 截圖至少 3 張，含啟動、輸入、查詢 | 缺啟動畫面（檔名一律用英文，macOS 的 unzip 解不開中文檔名） |
| D4 | 前端、後端、資料庫程式碼片段與說明 | 完成 |
| D5 | 文件足以當作教學 | 完成 |
| E1 | 加分：爬蟲 | 完成：使用者的 Mac 上 6 筆成功 5 筆；官網 MacBook 修正後待重測 |
| E2 | 加分：部署到 Render 或 Azure | 未完成 |

## 待辦事項（依序）

1. 執行 `npm install`、`npm start`，由使用者截下終端機啟動畫面。
2. 執行 `npm run crawl`，確認 6 個目標（4 個商品頁、2 個 PChome 分類頁）的結果。失敗時依下方「爬蟲」處理。
3. 補完 `docs/guide.md` 裡所有【】的欄位。「我為什麼選這類商品」必須由使用者用自己的經驗寫，不要代為編造，可以提問引導。
4. 把文件貼到 HackMD 或 Notion，圖片在 `docs/images/`，需另外上傳，並開啟分享權限。
5. 到題目頁連結的 Google 試算表「期末專題」分頁，填入商品名稱、資料來源網站、網站標題、GitHub repo、文件連結。
6. 選做：部署到 Render，步驟在 `docs/guide.md` 第 8 節。

## 檔案

| 檔案 | 用途 |
|---|---|
| `server.js` | Express API 與輸入檢查 |
| `db.js` | 唯一直接操作 SQLite 的檔案 |
| `stats.js` | 依商品分組比價、通膨率計算 |
| `crawler.js` | 爬蟲 |
| `targets.json` | 爬蟲目標：`page` 是單一商品頁，`store` 是 PChome 分類頁 |
| `seed.json` | 資料庫為空時放入的初始資料，每筆都有來源 |
| `public/` | 前端 |
| `test/app.test.js` | 自動測試 |

`data.db` 在第一次啟動時自動產生，不上傳 GitHub。

## 設計決定

- 商品分成 `product`（機型與尺寸，例如「iPad Air 11吋 M4」）和 `spec`（例如「128GB Wi-Fi」、「16GB / 512GB」）。規格不同就是不同商品，不可混在一起比價。
- 修改 `seed.json` 或追蹤範圍後，要把 `db.js` 的 `SEED_VERSION` 加 1，使用者更新後才會重建內建資料。手動輸入的資料一律保留。
- 老師要求串接 API：前端用 `fetch` 呼叫自己寫的 Express API，符合要求。說明在 `docs/guide.md` 第 3 節。
- 超過 30 天的價格不列入最低價。
- 通膨率只比較同一規格、同一平台的最早價與最新價。混用平台會把通路折扣誤算成物價下跌。
- 整籃通膨率用 Apple 官網價，兩樣各買一件：55,800 → 67,800，+21.5%。這是從第一筆紀錄起算，不是年增率。
- 同一天、同商品、同規格、同平台只能有一筆。手動重複輸入回傳 409，爬蟲則更新當天那筆。
- 走勢圖用 SVG 自己畫，並使用階梯線，因為價格會維持到下一次變動。
- 前端一律用 `textContent` 顯示資料，避免 XSS。

## 爬蟲

商品頁由 `parsePrice` 處理，解析順序：JSON-LD → `product:price:amount` meta。Apple 官網不走這個順序：MacBook 用 `targets.json` 的 `cardLink` 找商品卡（`priceFromCard`），卡片在 `<noscript>` 裡，要用 `scriptingEnabled: false` 解析；iPad 用 `pricePattern` 比對文字，取最低價。

- 使用者的 Mac 已成功抓到 PChome iPad 價格。Apple 官網曾把 iPad 抓成 13 吋 1TB 的 52,900，已改用 `pricePattern`；MacBook 選購頁的靜態 HTML 沒有價格，所以改讀 `/tw/shop/buy-mac`。2026/12/26 在使用者 Mac 上 6 筆成功 5 筆（momo、PChome 全部成功）；官網 MacBook 已依使用者貼回的真實原始碼改寫，待重測。
- 和上次相差超過 40% 的價格不儲存（`isSuspicious`）。
- 解析規則是依搜尋結果與頁面摘要寫成，尚未用真實網頁的原始碼驗證。若失敗，先看該頁實際回傳的 HTML 再改 `parsePrice`，並補上測試。
- PChome 分類頁由 `parseStore` 處理：跳過配件組合、福利品與缺貨商品，同規格取最低價。機型名稱的規則在 `SPEC_RULES`，新增機型要一起加。
- momo 搜尋頁的商品是用 JavaScript 載入，直接抓 HTML 沒有商品，所以用商品頁。
- 不要使用 Kaggle 的 Apple Products Dataset，已確認是合成資料。
- PChome 售完頁會列出其他商品的價格，所以必須核對商品名稱，不可以直接抓頁面上第一個價格。
- 不要改用 `ecapi.pchome.com.tw` 的 API，該主機的 robots.txt 禁止所有爬蟲。
- 商品下架時，更換 `targets.json` 的網址即可。
- 若網站拒絕連線，回報失敗就好，不要繞過防爬機制。使用者可以改用手動輸入。
- 不要捏造價格。`seed.json` 新增的每一筆都要有來源網址與日期。

## 修改程式後

執行 `npm test`，9 項測試都要通過。
