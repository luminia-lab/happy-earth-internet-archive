# 幸福地球｜Earth Internet Culture Archive

《透光者／盧米尼亞》的虛構地球網路環境。它不是冬禾專屬頁面；凝霜、棠原、瑪黑、雅銘及其他地球出訪角色都能在不同篇章中接觸同一批網站。

## 目前包含

- `/`：幸福地球公開生活內容首頁
- `/archive/`：地球網路文化衝擊資料庫
- `/vigor/`：皇家命門研究院，生猛壯陽內容農場頁
- `/lucky/`：桃園幸福生活節，可反覆填寫的假中獎流程
- `/travel/`：雙人紐西蘭幸福之旅，獨立旅遊活動頁
- `/origin/`：星際靈魂來源鑑定所
- `/articles/`：生活與旅遊文章索引
- `/events/`：活動公告與報導索引
- `/news/`：社會報導、聲明與更正索引
- `/backstage/`：幸福地球內容製作中心

## 安全界線

- 完全靜態，沒有後端、資料庫或分析追蹤。
- 表單由瀏覽器前端處理，不會送出或傳輸個人內容；匯率工具可由使用者選擇記住不含付款金額的本機設定（詳見下方）。
- 不連接 LINE、不進行付款、不販售藥品。
- 所有醫師、機構、案例、療效、留言與抽獎均為虛構。
- 壯陽頁使用露骨成人文案，適合作品內的突發文化衝擊場景。

## 直接部署到 GitHub Pages

1. 建立新的 GitHub repository。
2. 把本 ZIP 的所有檔案上傳到 repository 根目錄。
3. 到 repository 的 **Settings → Pages**。
4. Source 選擇 **GitHub Actions**。
5. 推送後，`.github/workflows/deploy-pages.yml` 會自動發布 `site/`。

不需要 Node.js、不需要 build，也沒有 Manus 依賴。

## 本機預覽

在 repository 根目錄執行：

```bash
python -m http.server 8000 --directory site
```

然後開啟：

```text
http://localhost:8000/
```

不要直接雙擊 HTML；透過簡單 HTTP server 預覽，路徑會比較穩定。

## Vigor 圖片

Vigor 的六個語義化圖片位置詳見：

```text
site/assets/images/README.md
```

六張 Vigor 原創生成圖已轉為 WebP 並接入公開頁；語義化檔名與用途請見 `IMAGE_SWAP_GUIDE.md`。

## 文章系統

完整治理 metadata 位於：

```text
content/articles-metadata.json
```

此檔不會部署到 GitHub Pages。公開頁使用 `site/assets/data/content.json`；個別文章路由以 `data-slug` 套用 `site/assets/js/article-page.js` 共用模板。

## 文案修改

這一版採純靜態多頁 HTML，方便直接改字：

- 壯陽頁：`site/vigor/index.html`
- 抽獎頁：`site/lucky/index.html`
- 紐西蘭活動頁：`site/travel/index.html`
- 公開文章資料：`site/assets/data/content.json`
- 內部文章 metadata：`content/articles-metadata.json`
- 靈魂測驗題目：`site/assets/js/origin.js`
- 抽獎流程：`site/assets/js/lucky.js`
- 共用樣式：`site/assets/css/`

## 為什麼改成純靜態網站

原 Manus 專案是 React/Vite，部分圖片與工具依賴 Manus 內部環境。本版重做為 HTML/CSS/JavaScript：

- 可直接放 GitHub。
- 沒有套件安裝與版本問題。
- GitHub Pages 子目錄可以正常運作。
- 每一頁都能單獨編輯。
- 日後換圖片、加假文章或增加其他地球文化衝擊頁面都更簡單。

## 航空條碼解讀器

- 網址：`/tools/boarding-pass-scanner/`，工具首頁：`/tools/`。
- 圖片在瀏覽器本機解碼；不建立帳戶、不傳送圖片、不保留使用紀錄。
- 圖片條碼採 zxing-wasm 3.1.5／ZXing-C++；登機證資料解析採 bcbp 6.0.2（BCBP 版本 6 支援）。程式庫 MIT／Apache-2.0 授權，依上游條款使用。
- GitHub Actions 先安裝鎖定版本，再執行 `node scripts/prepare-barcode-vendor.mjs`；網站正式部署後，JS 和 WASM 均由本站提供，不依賴第三方即時 CDN。
- 本機預覽若要完整掃描，先執行 `npm install --no-save --ignore-scripts --no-audit --no-fund --package-lock=false zxing-wasm@3.1.5 bcbp@6.0.2` 與 `node scripts/prepare-barcode-vendor.mjs`。
- 年份未完整記載時不能當作確認值；標準不解釋的欄位不做推測。勿把帶有真實 PNR、票號及會員號的測試圖上傳至公開儲存庫。

- 掃描修復：自動執行分區裁切、解析度保留、對比增強與小角度校正（非 AI/OCR），並逐次更新進度；多張票同框會再掃描分區以減少遺漏。解碼失敗不假造條碼。

- 辨識校正第二輪：使用 3×3 重疊九宮格與 4×4 小區域，確保裁切後不先縮小細密 PDF417 條碼；保留多條碼同框辨識。影像恢復未經同批原始照片真實回歸驗證，仍須手機實測。

- 多張登機證同框修復：4×4 精細搜尋在找到第一個條碼後仍會執行，避免只發現其中一張。掃描到非標準 M 開頭字串時，顯示拒絕 BCBP 解析的具體理由，不從影像猜測資料。

- CLAHE 增強：針對傳統掃描失敗的紙本條碼新增瀏覽器本機 8×8 限制對比直方圖均衡化，並在直式照片用 3×8 重疊局部搜尋；原始照片只在使用者裝置處理，沒有加入真實旅客資料測試檔。

- 欄位解釋階段：加入本機靜態 IATA BCBP 代碼註解表（旅客狀態、文件類型、電子機票、報到來源、艙等常見對應、行李、安檢）；原碼顯示在前，淡灰字標準解釋／慣例／名稱對照。未知不推測；掃描結果不向外查詢或上傳。

## 農民曆・月相與潮汐

- 網址：`/tools/calendar/`；首頁及工具列表均有入口。
- 本機計算支援 1901–2099 年，以臺灣標準時間 UTC+8 顯示日期與月相，使用固定版本 lunar-javascript 1.7.9、Astronomy Engine 2.1.19，原始 MIT 授權檔在 `site/assets/vendor/calendar/`。未引入執行階段外部請求。
- 農曆、干支、節氣、傳統宜忌與沖煞使用開源曆法規則；月相、月面照明比例及四大月相時刻使用天文計算。宜忌並非科學預測。未列臺灣國定假日調整資訊。
- 大小潮僅為 22.5° 示意分區的月相天文潮差趨勢；現階段沒有直接接入需要登入的中央氣象署潮汐資料 API，因此只提供官方實際預報入口，不推算任何港口的漲退潮時間或魚況。
- `node scripts/test-calendar.mjs` 驗證日期邊界、閏月、節日、時區、月相、瀏覽器全域匯出與控制項互動；月相抽樣對照 USNO（https://aa.usno.navy.mil/calculated/moon/phases?date=2026-12-01&format=p&nump=8&submit=Get+Data），容許誤差 2 分鐘。網頁在不同日子中午的照明比例為近似計算。

## 多幣別匯率計算機與條碼匯出

- `/tools/currency/` 預設 TWD、USD、NZD、AUD、EUR、JPY；前兩列固定，其他列可替換、刪除、增加至 12。任一金額輸入均可作為基準。混合付款支援多筆不同幣別，顯示已收與未收／應找金額。
- 匯率資料先直接從 Frankfurter v2 USD 參考匯率端點取得，缺少基礎幣別或失敗則備援 ExchangeRate-API（Open Access，頁面具歸屬連結）。僅請求匯率，不傳遞輸入金額、掃碼內容或識別資料。匯率工具僅在使用者勾選「記住設定」時，將幣別、基準鎖定、手動匯率與參考快照儲存在該瀏覽器的單一設定鍵；不保存金額或付款記錄，其餘工具仍無持久儲存。來源日期明示、不同幣別的資料日可能不同，連線失敗不捏造匯率，已取得的本頁匯率仍可使用。此為估算非銀行現鈔或刷卡成交價格。
- 掃碼結果卡提供一鍵複製可讀文字、原生分享，批次辨識另有全部複製與分享；未解析條碼保留原文。即時掃碼測試頁提供目前航班摘要匯出。分享由使用者點按及選擇對象；不支援原生分享時改為複製，剪貼簿受限則顯示可手動選取文字。原始條碼原文按鈕仍保留。

- 匯率工具新增獨立的「鎖定基準貨幣」及「使用鎖定匯率」。前者限制其他幣別金額為唯讀、可在選單明確切換基準；後者凍結參考匯率快照，可手動覆蓋個別幣別相對 1 單位自訂基準的匯率。即使按「更新匯率」，快照與手動覆蓋保持不變；按「套用最新未自訂匯率」才會換快照，自訂值仍有效。換算及混合付款共用相同有效匯率，自訂值無效時停用該幣別的換算。鎖定匯率以一個自訂基準為一組設定，每組可分別保存；沒有快照時只能計算有手動資料的幣別。

- 金額列支援有界四則算式（數字、括號、加減乘除、等號），不執行程式碼；完整算式立即同步換算，等號將基準欄整理成計算結果。加收 1.5%、回饋 1/2/3%、定金 10/15/20% 快捷鍵以原金額比較，顯示相應金額，回饋／定金可以切換至扣除後／餘款，亦可還原。混合付款沿用當前換算金額；金額及算式不持久化。
