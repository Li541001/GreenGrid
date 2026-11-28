# GreenGrid 微電網指揮官 — Codex 開發規格包
版本 0.1｜第一關 Vertical Slice｜繁體中文（zh-TW）

## 使用方法
把本資料夾完整放進專案的 `docs/greengrid/`（若為空專案，先建立此路徑），再把以下指令交給 Codex：

> 請先閱讀 docs/greengrid/README.md、GDD.md、TDD.md、LEVEL01.json、SOURCES.md、reference_results.json 與 ui_reference.jpg。以這些文件為唯一開發規格，保留已確認需求，不擅自增加玩法或修改費率。先檢查現有 repo、依賴與模型資產；空 repo 則依 TDD 初始化。先提出簡短實作計畫，接著實作 Phase 1 的可運作版本及測試，逐階段完成第一關。不要只做靜態 UI、假資料動畫或無法結算的展示。每階段執行 lint、typecheck、unit tests、build，適用時執行 E2E；列出完成項目、測試、尚未完成及待確認事項。不要假裝已取得正式美術資產；如無資產先做統一風格的程序式替代模型，保留 GLB 替換介面。

## 檔案與優先順序
- GDD.md：遊戲體驗、關卡、劇情逐幕、畫面、動畫與驗收。
- TDD.md：技術架構、時間、調度、電費、資料契約、測試、階段交付。
- LEVEL01.json：第一關可直接讀入的建議測試設定，非最終平衡數據。
- SOURCES.md：官方費率及規則、來源、法規與尚待核對事項。
- reference_solver.py / reference_results.json：離線 LP 參考策略與數值；非前端依賴。執行 `python -m pip install numpy scipy` 後 `python reference_solver.py` 可重算（修改關卡參數時須同步更新 solver 或改為由 JSON 讀入）。
- ui_reference.jpg：使用者提供的版面草圖，保留其構圖意圖。

## 規格權限
- MUST：使用者已確認的要求，不可自行修改。
- DEFAULT：本文件給的可開發預設（日期、工廠假設、數值、視覺尺寸等），待實測再調校。
- FUTURE：後續關卡，不屬於第一關交付，不先做完整功能。
- 真實費率不可當成平衡參數；若改日期或行業條件須重新核對整組官方費率及係數。
- 若 GDD 與 TDD 有歧義，以使用者 MUST 為先；計算細節以 TDD 與 SOURCES 為準，測試設定以 LEVEL01.json 為準。不得用之前討論的 2/4/6 元假費率。
- 已在 Python 試算初始方案與 LP 最佳參考值；未實作 Vue 遊戲、未執行瀏覽器測試、未取得正式 3D 模型。法規來源有部分 PDF 截圖失敗，發行前要完成來源稽核。
