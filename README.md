# 果價觀測站

比較 iPad Air 與 MacBook Air 入門款在 Apple 官網、momo、PChome 的價格，並計算自己的通膨率。
使用 HTML / CSS / JavaScript、Express.js、SQLite。

![首頁](docs/images/01-home.png)

## 在一台新的 Mac 上執行

### 1. 安裝 Node.js

到 https://nodejs.org 下載 LTS 版並安裝。打開「終端機」確認版本，需要 v18.17 以上：

```bash
node -v
```

### 2. 下載專案

不需要 GitHub 帳號，兩種方式選一種：

- **下載 ZIP**：在本頁按綠色的 **Code** → **Download ZIP**，解壓縮後在終端機輸入 `cd `（後面有一個空格），把資料夾拖進終端機，按 Enter。
- **用 git**：

```bash
cd ~/Downloads
git clone https://github.com/Ming2345345/apple-price-tracker.git
cd apple-price-tracker
```

### 3. 安裝套件並啟動

```bash
npm install
npm start
```

出現 `Server running on http://localhost:3000` 就是成功，用瀏覽器打開 http://localhost:3000 。
要停止網站，回到終端機按 Control + C。

## 指令

| 指令 | 用途 |
|---|---|
| `npm start` | 啟動網站 |
| `npm run crawl` | 抓取最新價格，每個平台印出一行結果 |
| `npm test` | 執行自動測試 |

## 常見問題

| 狀況 | 解法 |
|---|---|
| `command not found: npm` | 還沒安裝 Node.js，或安裝後要重開終端機 |
| 找不到 `package.json` | 目前不在專案資料夾，先用 `cd` 進入 |
| 安裝時出現 `npm warn deprecated` | 這是警告，可以忽略 |
| `EADDRINUSE` | 3000 已被占用，改用 `PORT=3001 npm start`，再開 http://localhost:3001 |
| 想回到初始資料 | 停止網站，刪除 `data.db`，重新啟動 |

## 用 Claude 接手

`CLAUDE.md` 寫了作業要求、目前進度和待辦事項，換一個 Claude 帳號也能接手。

- **Claude Code**：在專案資料夾執行 `claude`，它會自動讀取 `CLAUDE.md`。
- **Claude 桌面版 App**：開新對話，從「+」選單選「Add folder」加入專案資料夾。

然後貼上這句話：

> 請先讀 CLAUDE.md 和 docs/guide.md，告訴我目前進度，再帶我完成待辦事項的第一項。

## 文件

- [作業說明與教學](docs/guide.md)
- [給 Claude 的交接說明](CLAUDE.md)
