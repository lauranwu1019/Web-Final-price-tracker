# 果價觀測站

比較 iPad Air 與 MacBook Air 入門款在 Apple 官網及其他線上購物通路的價格，並計算自己的通膨率。
使用 HTML / CSS / JavaScript、Express.js、SQLite。

![首頁](docs/images/01-home.png)

## 在一台新的 Mac 上執行

### 1. 安裝 Node.js

到 https://nodejs.org 下載 LTS 版並安裝。打開「終端機」確認版本，需要 v20 以上：

```bash
node -v
```

### 2. 下載專案

不需要 GitHub 帳號，兩種方式選一種：

- **下載 ZIP**：在本頁按綠色的 **Code** → **Download ZIP**，解壓縮後在終端機輸入 `cd `（後面有一個空格），把資料夾拖進終端機，按 Enter。
- **用 git**：

```bash
cd ~/Downloads
git clone https://github.com/lauranwu1019/Web-Final-price-tracker.git
cd Web-Final-price-tracker
```

### 3. 安裝套件並啟動

```bash
npm install
npm start
```

出現 `Server running on http://localhost:3000` 就是成功，用瀏覽器打開 http://localhost:3000 。
要停止網站，回到終端機按 Control + C。

## 部署到 Azure

1. 將專案推送到自己的 GitHub repository，確認根目錄有 `package.json`、`server.js` 和 `db.js`；不要推送 `node_modules/`。
2. 在 Azure 建立 **App Service**，選擇 **Linux** 與 **Node 20 LTS**，部署來源選 GitHub 並連結 repository 和分支。
3. 啟動命令設為 `npm start`。程式會使用 Azure 指派的 `PORT`，不需要手動指定連接埠。
4. 部署完成後開啟 App Service 的預設網址。第一次啟動會建立 `/home/data/data.db` 並載入初始資料。

Azure App Service 的 `/home` 是持久化目錄。程式透過 `WEBSITE_SITE_NAME` 判斷 Azure 環境，將 SQLite 資料寫入 `/home/data`，避免重新啟動或部署後遺失。本機執行時，資料仍存放在專案的 `data.db`。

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
