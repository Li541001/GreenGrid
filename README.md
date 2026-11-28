# GreenGrid 微電網指揮官

從主選單開始遊戲，依序完成或略過 16 幕序章。每次進入第一關或在結算後重玩，都會暫停並顯示完整操作教學。玩家可以查看今日任務、試調產線 C，再透過圖卡認識需量反應及時間電價套利，也可以手動略過教學。按「開始營運」啟動時鐘。一天從 00:00 走到 24:00，1× 的有效運轉時間為 15 分鐘，3× 為 5 分鐘。08:00 開工與 18:00 下班會另行提示。首次到 08:00 會自動暫停，方便在開工時調度。

拖曳可平移鏡頭。桌面用 Ctrl＋滾輪縮放，手機或平板在案場上用單指平移、雙指縮放。點選模型或場景上的設備名稱可看詳情。產線滑桿和數字欄接受 0–100% 的連續設定，在數字欄輸入後按 Enter 或移開焦點即可套用。點選工廠可同時調整三條產線。Esc 可收起詳情或暫停。結算可看產量、需量、費用、基準與最佳參考差距，以及策略回顧。

## 編輯遊戲文案

繁體中文文案集中在 `src/content/text/zh-TW/`。

- `level-01.json` 存放第一關的標題、場景和設備說明、任務、操作教學、事件訊息、結算文字。
- `prologue.json` 存放序章每一幕的標題、對話與提示。
- `common.json` 存放共用按鈕、選單、圖表、電價時段名稱和其他介面文字。

編輯 JSON 的文字值即可。保留既有鍵名，以及 `{gap}`、`{time}` 等會由程式填入的欄位。關卡模擬數值和事件時間仍由 `docs/greengrid/LEVEL01.json` 提供。該規格內的原始文案供規格和參考工具使用，遊戲顯示上方文案檔的版本。

## 執行與建置

需要 Node.js 22.13 以上的 22.x，或 Node.js 24 以上。

~~~sh
npm ci
npm run dev
~~~

用來源建置時執行 `npm run build`。已建置的試玩包包含 dist，可用任一 HTTP 靜態伺服器提供 dist。例如在解壓根目錄執行以下指令，瀏覽 [http://localhost:4173/](http://localhost:4173/)。

~~~sh
python -m http.server 4173 --bind 127.0.0.1 --directory dist
~~~

### GitHub Pages

在儲存庫的 **Settings → Pages → Build and deployment**，將 **Source** 設為 **GitHub Actions**。此後推送到 `main`，或在 **Actions** 手動執行 **Deploy GreenGrid to GitHub Pages**，工作流程會以 Pages 提供的路徑建置並部署 `dist/`。在 `Li541001/GreenGrid` 部署成功後，預設網址為 [li541001.github.io/GreenGrid/](https://li541001.github.io/GreenGrid/)。

若工作流程在 `configure-pages` 回報 `Get Pages site failed / Not Found`，請先在儲存庫的 [Pages 設定](https://github.com/Li541001/GreenGrid/settings/pages) 確認發佈來源，再重跑失敗的工作。

## 測試

~~~sh
npm run lint
npm run typecheck
npm test
npm run build
python -m pip install playwright==1.61.0
python -m playwright install chromium
npm run test:e2e
~~~

E2E 使用 Chromium 驗證建置產物，並在測試模式用可注入的時鐘重播完整一天。

## 試玩版內容

- 剖面工廠及設備循環、線路圓點、功率標籤來自同一份模擬快照。PCC 和責任分界用虛線與點標示，名稱在序章說明時顯示。計費電表為專案自製的 GLB，載入失敗時用程序式模型備援。
- 逐秒模擬從 [LEVEL01.json](docs/greengrid/LEVEL01.json) 讀取關卡與歷史費率，計算電量、產量和收益，整合 15 分鐘需量窗和超約費。本日作為代表日，基本費與超約費按關卡設定分攤。歷史費率及適用假設見 [SOURCES.md](docs/greengrid/SOURCES.md)。
- [reference_results.json](docs/greengrid/reference_results.json) 的基準和離線參考排程均已逐秒重播。淨收益分別為 NT$1,076.92 和 NT$1,438.41，並核對電量、分時需量、各項費用及各線產量。
- 用電觀測用底色與圖例顯示電價時段。灰色線為全開基準預測，實績線只畫已跑過的時間。瞬時購電超過契約容量時，頂部數字會變紅。營運畫面左上角列出每一則已觸發的事件，滑鼠移入或聚焦可在圖表上方展開並捲動。
- 結算動畫後可回看高負載時的減載操作、各電價時段的 C 產量及高價時段的 C 減載，最後查看最佳參考排程與收益。
- 達成生產門檻後依收益計分。主選單可重看序章，本機存檔保存設定、序章完成與第一關最佳結果。

## 資產與發布

3D 幾何、工程師頭像和介面音效均為 GreenGrid 自製素材。計費電表可用 `node tools/export-meter.mjs` 重新產生。能量流參考同一工作區的 EMS 專案樣式，由 GreenGrid 的 Three.js 引擎繪製。第三方執行依賴及其授權隨 npm 套件與 lockfile 管理。

此版可用靜態部署進行試玩。課堂玩家測試、正式教育發布前的歷史條文與實際帳單取整稽核另需確認。詳見 [TDD](docs/greengrid/TDD.md) 與 [SOURCES](docs/greengrid/SOURCES.md)。

Chromium 驗收涵蓋 1024×768、1440×900、1920×1080。SwiftShader 純軟體渲染下，試玩畫面於 1024×768 與 1440×900 以 3× 營運時分別量到約 20 與 14 FPS。軟體渲染自動使用較輕量的材質及較低畫布解析度，實體 GPU 的幀率需在試玩設備上量測。
