# GreenGrid 微電網指揮官

從主選單開始遊戲，依序完成或略過 16 幕序章。每次進入第一關或在結算後重玩，都會暫停並顯示完整操作教學。玩家可以查看今日任務、試調產線 C，再透過圖卡認識需量反應及時間電價套利，也可以手動略過教學。按「開始營運」啟動時鐘。一天從 00:00 走到 24:00。每秒現實時間可推進 1 秒、20 秒、1 分鐘、5 分鐘或 15 分鐘的遊戲時間，預設 20 秒。時鐘每 0.1 秒更新一次，開發版另有 30 分鐘檔。08:00 開工、09:00 半尖峰、11:00 冰箱增載、16:00 尖峰與 18:00 下班時會自動暫停，直到按「繼續營運」。結算取得 100 分須同時達成全部事件指標與滿分參考收益。

拖曳可平移鏡頭。桌面用 Ctrl＋滾輪縮放，手機或平板在案場上用單指平移、雙指縮放。點選模型、設備名稱或本時段任務的設備入口可看詳情。產線可在 0–100% 間以 2.5 個百分點為一檔調整。在數字欄輸入後按 Enter 或移開焦點即可套用。點選工廠可同時調整三條產線。開始營運後，今日任務提供推進至開工的按鈕，下班並繼續營運後可推進至結算。期間的事件、用電與電費照常累計。

第一關的玩家體驗檢視、教學改版順序與試玩驗收方式見[教學與玩家體驗計畫](docs/greengrid/PLAYTEST_PLAN.md)。

## 編輯遊戲文案

繁體中文文案集中在 `src/content/text/zh-TW/`。

- `level-01.json` 存放第一關的標題、場景和設備說明、任務、操作教學、事件訊息、結算文字。
- `prologue.json` 存放序章每一幕的標題、對話與提示。
- `common.json` 存放共用按鈕、選單、圖表、電價時段名稱和其他介面文字。

編輯 JSON 的文字值即可。保留既有鍵名，以及 `{gap}`、`{time}` 等會由程式填入的欄位。關卡模擬數值和事件時間仍由 `docs/greengrid/LEVEL01.json` 提供。該規格內的原始文案供規格和參考工具使用，遊戲顯示上方文案檔的版本。

## 專案目錄與檔案用途

### 根目錄與部署設定

```text
GreenGrid/
├── .github/                       GitHub 專案設定
│   └── workflows/                 GitHub Actions 工作流程
│       └── pages.yml              建置遊戲並發布至 GitHub Pages
├── docs/                          關卡規格、資料來源與參考結果
├── public/                        由 Vite 原樣複製至建置產物的靜態素材
├── src/                           遊戲原始碼
├── tests/                         單元測試與瀏覽器測試
├── tools/                         本機開發工具
├── .eslintrc.cjs                   ESLint 規則
├── .gitignore                     排除依賴、建置產物與本機暫存
├── README.md                      遊戲操作、專案結構與建置說明
├── index.html                     網頁入口與 Vue 掛載節點
├── package.json                   套件依賴和 npm 指令
├── package-lock.json              鎖定 npm 安裝所用的套件版本
├── tsconfig.json                  TypeScript 檢查與編譯選項
├── vite.config.ts                 開發伺服器與正式建置設定
└── vitest.config.ts               單元測試執行設定
```

- `node_modules/` 由 `npm ci` 安裝，存放本機套件。
- `dist/` 由 `npm run build` 產生，存放可部署的網站。
- `debug.log` 為本機除錯紀錄。

### 介面、流程入口與文案

```text
src/
├── app/                           應用程式入口與全域介面設定
│   ├── App.vue                    載入第一關，關卡讀取失敗時顯示提示
│   ├── format.ts                  時間、數字、電價時段與文案變數格式化
│   ├── main.ts                    建立 Vue 應用並註冊 Pinia
│   └── theme.css                  全域樣式、響應式版面與轉場效果
├── components/                    Vue 介面元件
│   ├── charts/                    用電圖表
│   │   └── OperationsChart.vue    瞬時購電實績、預測與分時電價背景
│   ├── dialogue/                  序章與教學對話
│   │   ├── DialogueCard.vue       共用對話卡框架與角色頭像
│   │   ├── LessonGraphic.vue      教學圖解與用電範例
│   │   ├── OperationsGuide.vue    關卡操作教學卡與步驟按鈕
│   │   └── PrologueDialogue.vue   序章對話、步驟與導覽按鈕
│   ├── hud/                       營運畫面的即時資訊與轉場
│   │   ├── DeviceReadout.vue      台電配電的購電功率與計費電表的即時電價
│   │   ├── EventsFeed.vue         顯示已觸發的營運事件
│   │   ├── LevelHeader.vue        主選單與序章的標題列
│   │   ├── LevelInterlude.vue     進關與結算的粒子轉場
│   │   └── OperationsHud.vue     營運時鐘、估算淨收益、倍速、暫停、點數與選單
│   └── panels/                    選單、設備控制與結果面板
│       ├── DaySummary.vue         營運結算、事件達標與參考排程
│       ├── DeviceDetail.vue       設備說明、負載與產線控制
│       ├── DispatchTimeline.vue   依操作時間說明減載與電價調度
│       ├── LineControl.vue        單條產線的功率滑桿與數字輸入
│       ├── MainMenu.vue           首頁、關卡選擇與遊戲設定
│       ├── SummaryLedger.vue      產量進度與電費佔比
│       └── useRewardCollection.ts  事件點數飛入頁首的動畫
├── content/                       關卡資料、設備定義與繁體中文文案
│   ├── devices/                   案場設備及供電路徑
│   │   └── site.ts                組合設備定義與線路拓樸
│   ├── dialogues/                 序章各幕的場景演出
│   │   └── prologue.ts            組合鏡頭動作、顯示步驟與序章文案
│   ├── levels/                    關卡載入和資料驗證
│   │   ├── level01.ts             合併第一關規格與文案
│   │   └── schema.ts              驗證關卡設定、費率及參考結果
│   └── text/                      依語系整理的遊戲文案
│       └── zh-TW/                 繁體中文
│           ├── common.json        共用按鈕、選單、圖表及介面文字
│           ├── level-01.json      第一關的標題、設備、教學、事件與結算
│           └── prologue.json      序章每一幕的標題、對話與提示
├── stores/                        頁面共用的 Pinia 狀態
│   └── inspection.ts              記錄目前選取的設備
└── views/                         畫面層級的流程與元件組合
    ├── SiteView.vue               串接主選單、序章、營運、結算與 3D 場景
    ├── useOperationsGuide.ts      管理教學步驟、練習數值還原與焦點
    └── useSiteScene.ts            管理畫布、設備標籤與 3D 場景的載入、重試及清理
```

### 3D 引擎、遊戲流程與模擬

```text
src/
├── engine3d/                      Three.js 場景、鏡頭及互動
│   ├── animation/                 場景動畫
│   │   └── energyNetwork.ts       依供電路徑及功率繪製能量流
│   ├── camera/                    鏡頭投影及視角控制
│   │   └── SiteCamera.ts          正交鏡頭、平移、縮放與重設視角
│   ├── interaction/               手勢與指標事件
│   │   └── sitePointer.ts         區分點選、拖曳、滾輪與雙指縮放
│   ├── models/                    3D 模型與素材載入
│   │   ├── ModelRegistry.ts       註冊、載入並管理設備模型
│   │   ├── primitives.ts          模型共用的幾何形體與材質工具
│   │   ├── equipmentDetails.ts    工廠結構與各產線的專用機構
│   │   ├── factoryGround.ts       廠區底座與鏡頭邊界
│   │   ├── landscape.ts           廠區植栽、路燈與環境動畫
│   │   └── siteModels.ts          地形、工廠與設備模型及座標
│   └── scene/                     場景組裝與更新
│       ├── createSiteScene.ts     管理渲染、選取、標籤投影與場景生命週期
│       └── siteLighting.ts       日照方向、動態陰影與廠內燈光
├── game/                          遊戲流程、任務、音效與存檔
│   ├── audio/                     遊戲音效
│   │   └── siteAudio.ts           播放按鈕、警告與完成提示音
│   ├── clock/                     遊戲時間
│   │   └── fixedStepClock.ts      把經過時間換成固定長度的模擬時間步
│   ├── controller/                遊戲指令與狀態協調
│   │   └── gameController.ts      處理啟停與調度，推進模擬並發布快照
│   ├── events/                    關卡事件排程
│   │   └── eventSchedule.ts       按模擬時間取出到期事件
│   ├── missions/                  預測、計分與策略回顧
│   │   ├── dispatchReview.ts      分析減載操作與各電價時段的訂單產量
│   │   ├── forecast.ts            產生基準策略的負載預測
│   │   └── levelResults.ts        計算任務進度、通關條件與收益分數
│   └── save/                      本機遊戲進度
│       └── progress.ts            驗證、讀取及保存設定與最佳成績
└── simulation/                    電力、產量與經濟計算
    ├── dispatch/                  負載調度
    │   └── loadDispatch.ts        計算各設備當下的運轉狀態與需求
    ├── economics/                 費率、需量與電費
    │   ├── billing.ts             累計流動電費並計算基本費與超約費
    │   ├── demandMeter.ts         統計需量時窗及各時段最高需量
    │   ├── index.ts               匯出費率、需量與帳務模組
    │   └── tariff.ts              解析電價時段及適用費率
    ├── production/                產線及訂單計算
    │   └── production.ts          計算各線產量、訂單餘量與生產貢獻
    ├── topology/                  線路功率計算
    │   └── loadFlows.ts           把負載功率對應至供電線路
    ├── simulation.ts              按時間步整合調度、電費、產量與快照
    └── types.ts                   模擬狀態、快照與歷史資料型別
```

### 規格、素材、測試與工具

```text
├── docs/                          設計規格及驗收依據
│   └── greengrid/                 第一關規格與參考資料
│       ├── GDD.md                 遊戲規則、教學目標與體驗設計
│       ├── LEVEL01.json           第一關的費率、設備、任務與事件時間
│       ├── README.md              規格目錄與閱讀順序
│       ├── SOURCES.md             歷史費率來源及模擬假設
│       ├── TDD.md                 技術設計與驗收要求
│       ├── reference_results.json 基準結果、參考排程與對照數值
│       ├── PLAYTEST_PLAN.md       第一關體驗檢視與學生試玩計畫
│       ├── dispatch-preview.webm  冰箱增載、恢復營運與產線近景實錄
│       ├── site-desktop.jpg       第一關工廠近景的桌機實機畫面
│       ├── site-mobile.jpg        手機上的事件、時段目標與場景
│       ├── site-night.jpg         夜間廠內照明與路燈畫面
│       ├── reference_solver.py    計算第一關參考排程和結果
│       └── ui_reference.jpg       介面設計參考圖
├── public/                        網站可直接讀取的素材
│   ├── assets/                    遊戲美術資產
│   │   └── models/                3D 模型檔
│   │       └── meter.glb          計費電表模型
│   └── favicon.svg                網頁分頁圖示
├── tests/                         自動測試
│   ├── e2e/                       Chromium 端對端測試
│   │   └── test_site.py           驗證教學、調度、觸控及結算流程
│   └── unit/                      Vitest 單元測試
│       ├── camera.test.ts         鏡頭縮放、平移及重設
│       ├── economics.test.ts      時間電價、需量與電費計算
│       ├── gameController.test.ts 遊戲指令、時間步及營運流程
│       ├── level.test.ts          關卡設定和資料驗證
│       ├── levelRelease.test.ts   第一關基準與參考排程的發版驗證
│       ├── simulation.test.ts     負載、產量與模擬結果
│       └── siteAnimation.test.ts  場景模型及設備動畫
└── tools/                         開發用資產工具
    └── export-meter.mjs           產生計費電表 GLB
```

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
- [reference_results.json](docs/greengrid/reference_results.json) 的基準和離線參考排程均已逐秒重播。淨收益分別為 NT$1,076.92 和 NT$1,314.67，並核對電量、分時需量、各項費用及各線產量。
- 台電配電標籤顯示瞬時購電與契約容量，計費電表標籤顯示當前電價時段與每度電價。用電觀測保留全天曲線，灰色線為全開基準預測，實績線只畫已跑過的時間。營運操作列在桌面右上角，窄螢幕則移到畫面下方。點擊時鐘可展開或收起營運控制，左上角可展開事件紀錄。
- 結算動畫後可回看高負載時的減載操作、各電價時段的 C 產量及高價時段的 C 減載，最後查看最佳參考排程與收益。
- 達成生產門檻後依收益計分。主選單可重看序章，本機存檔保存設定、序章完成與第一關最佳結果。

## 資產與發布

3D 幾何、工程師頭像和介面音效均為 GreenGrid 自製素材。計費電表可用 `node tools/export-meter.mjs` 重新產生。能量流參考同一工作區的 EMS 專案樣式，由 GreenGrid 的 Three.js 引擎繪製。第三方執行依賴及其授權隨 npm 套件與 lockfile 管理。

此版可用靜態部署進行試玩。課堂玩家測試、正式教育發布前的歷史條文與實際帳單取整稽核另需確認。詳見 [TDD](docs/greengrid/TDD.md) 與 [SOURCES](docs/greengrid/SOURCES.md)。

Chromium 驗收涵蓋 1024×768、1440×900、1920×1080。SwiftShader 純軟體渲染下，試玩畫面於 1024×768 與 1440×900 以 3× 營運時分別量到約 20 與 14 FPS。軟體渲染自動使用較輕量的材質及較低畫布解析度，實體 GPU 的幀率需在試玩設備上量測。
