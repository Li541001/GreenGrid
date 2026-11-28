# TDD｜GreenGrid 技術實作規格
版本 0.1｜第一關 Vertical Slice

## 1. 技術選型與邊界
採 Vue 3 + TypeScript (strict) + Vite + 原生 Three.js；Pinia 管理 UI/快照，GSAP 管理運鏡及序章轉場，ECharts（或 Canvas/SVG）管理圖表，Howler.js 可供聲音管理，Blender → GLB/glTF 模型，Vitest + Playwright 測試。先檢查 repo 與版本相容性，鎖定依賴 lockfile；不強制指定過時版本。Python + SciPy 用於離線策略最佳化、資料驗證；如需帳號、雲端存檔或教師記錄再增加 FastAPI + SQLite/PostgreSQL。第一關無需 API 才可玩，靜態網站可部署。Docker/Nginx 為可選部署，不是開發前置。採 TypeScript 在瀏覽器進行即時模擬，避免每個 tick 的 HTTP 往返。

## 2. 目錄與架構
```text
src/
  app/                    # routes, boot, lifecycle
  game/
    controller/           # commands, state machine, lifecycle
    clock/                # fixed-step clock
    events/               # scheduled events, notifications
    missions/             # progress, goals, result
    tutorial/             # data-driven cinematic runner
    save/                 # versioned localStorage
  simulation/
    types.ts
    devices/              # definitions & runtime behavior
    topology/             # typed electrical and communication graph
    dispatch/             # load setpoint resolution and balance
    economics/            # tariff, demand meter, billing, profit
    production/           # instant demand and backlog
    scoring/
  engine3d/
    scene/                # scene lifecycle, lights, model registry
    camera/               # camera manager, pan, zoom, tween
    interaction/          # raycast, pointer state
    models/               # GLB or procedural fallbacks
    animation/            # mixers, procedural loops, particle flows
    labels/
  components/
    hud/ panels/ charts/ dialogue/ results/
  stores/                 # readonly snapshots, selection, user settings
  content/
    levels/ devices/ dialogues/ tariffs/ profiles/
  views/
public/assets/models/ audio/ portraits/
tests/unit/ tests/e2e/
tools/                    # offline solver, calibration
```
依賴規則：`simulation` 為純 TS，不 import Vue、Three.js、Pinia、Date.now 或 DOM；`game/controller` 唯一修改權威 simulation state；UI 與場景只透過 command 發送意圖、訂閱同一快照；不得讓每個 Vue component、3D object 各自維護功率/收益。Three.js Object3D 不放 Pinia 深層 reactive，使用 raw refs/Map。事件 bus 有明確事件型別與解除訂閱。動畫不得回寫電量。

## 3. 資料契約與單位
下列為建議 TypeScript 介面；實作可擴充但語義必須一致，JSON runtime validation 使用 Zod 或等效 schema。所有功率 kW、能量 kWh、時間 game seconds/minutes、金額 NTD，絕不可將 W/kW 或現實時間混算。
```ts
type DeviceId = string;
type Period = 'peak' | 'semi' | 'satSemi' | 'off';
type Phase = 'loading'|'intro'|'briefing'|'running'|'paused'|'result'|'error';
type PortKind = 'ac'|'dc'|'comm';
type DeviceKind = 'grid'|'boundary'|'meter'|'switch'|'pcc'|'transformer'|'factory'|'fixedLoad'|'flexLoad'|'pv'|'inverter'|'battery'|'pcs'|'bms'|'ems';
interface PortDef { id: string; kind: PortKind; direction: 'in'|'out'|'bidirectional'; anchor: [number,number,number]; }
interface DeviceDef { id: DeviceId; kind: DeviceKind; name: string; ratedKW?: number; ports: PortDef[]; assetId?: string; controllable: boolean; }
interface DeviceState { id: DeviceId; commandRatio: number; actualRatio: number; actualKW: number; status: 'running'|'idle'|'locked'|'off'|'fault'; }
interface LineDef { id: string; deviceId: DeviceId; mode: 'instant'|'backlog'; ratedKW: number; unitsPerHour: number; marginPerUnit: number; startMinute: number; endMinute: number; orderUnits?: number; }
interface Edge { id: string; from: string; to: string; kind: PortKind; enabled: boolean; }
interface FlowState { edgeId: string; signedKW: number; }
interface ProductionState { produced: Record<string,number>; remainingOrder: Record<string,number>; contributionNTD: number; }
interface DemandState { periodMaxKW: Record<Period,number>; currentWindowStartSec: number; currentWindowKWh: number; currentElapsedSec: number; allTimePeakKW: number; peakTimestampSec: number; }
interface BillingState { kWhByPeriod: Record<Period,number>; baseEnergyNTD: number; adjustedEnergyNTD: number; basicMonthlyNTD: number; overageMonthlyNTD: number; estimatedDailyNetNTD: number; }
interface GameState { schemaVersion: number; levelId: string; simSec: number; phase: Phase; speed: number; devices: Record<DeviceId,DeviceState>; flows: FlowState[]; production: ProductionState; demand: DemandState; billing: BillingState; processedEventIds: string[]; }
type Command = {type:'SET_LINE_RATIO'; id:DeviceId; ratio:number} | {type:'SET_SPEED'; ratio:number} | {type:'PAUSE'} | {type:'RESUME'} | {type:'RETRY'};
```
輸入 finite 檢查；指令 ratio 在 [0,1]，NaN/Infinity 直接拒絕，越界拒絕或 clamp 並一致；不可切設備拒絕；結算後拒絕。UI slider 0–100、`step=any`/自訂連續滑桿，直接輸入可接受小數，內部不 round 到整數或 25%。顯示可取1–2位；積分不逐步四捨五入。必要時金額採 decimal 或高精度浮點與容差，最終顯示才按 NTD 到小數2位；真實帳單最後整數/稅額處理需另稽核。生產單位連續化（教學近似），顯示取小數1位但通關依原始值及小容差。

## 4. 時間引擎（MUST）
日期固定 Asia/Taipei 2024-06-03，遊戲以 00:00:00 開始，24:00:00（翌日00:00）結算；不要用客戶端時區或系統日期決定電價。遊戲速度 x1=96 game seconds / real second，即 96 遊戲分鐘/現實分鐘，不是一次跳96分鐘。x0.75=72秒/秒（20分鐘）、x1.5=144秒/秒（10分鐘）、x1.875=180秒/秒（8分鐘）、x3=288秒/秒（5分鐘，極速）、暫停0。純運轉時間不含序章/暫停/結果。

- Render loop `requestAnimationFrame`，目標 60fps，獨立於模擬；UI snapshot 4–10Hz、玩家改值或事件立即推送；ECharts 每秒約2–4次，資料只追加必要點。
- simulation fixed step = 1 game second（第一關一天86400次、最高288次/real sec，計算簡單）；可批次積分等價區間。原先1分鐘步長建議改為1秒以支援連續調整與高倍速；不是更改玩法時長。使用 accumulator，確保邊界與最後一秒不超算。訂單完成在步內按剩餘量拆分能量/產量；事件與電價、班表在時間邊界先更新再積分新區段。所有時段 [start,end)。
- 命令生效在下一個尚未計算的 game-second 邊界；到下一邊界延遲很小，記錄 command replay (simSec, sequence, payload)。同一秒多個同設備指令最後一個生效；不重算已結束區段。UI 可顯示 requested 立即變化與 actual snapshot。所有固定事件只觸發一次，跨多 tick 不跳過。固定事件可設定 autoPause，該事件發生後清理累積時間並停止後續 tick，恢復才繼續。
- 背景分頁自動暫停、提示恢復，不用 wall clock 追補整段；大型 frame delta clamp 或暫停，避免操作被跳過，效能測試要以有效前景真實時間為準。加速不增加或減少同一遊戲時間下的電費。序章 tween 使用獨立 real-time clock。暫停時允許改設定，不累積收益。
- 測試 fake clock：900s→86400、1200s→86400、480s→86400、300s→86400（3×，無暫停、無 frame drop），96 筆15min需量，1440 筆1min圖表樣本，事件各一次。

```ts
// 示意：遊戲資料以 simSec 為主，不以 fps 為主
while (accumulator >= 1 && phase === 'running' && simSec < 86400) {
  applyDueEvents(simSec);  // 可能暫停，先檢查 phase
  if (phase !== 'running') break;
  applyQueuedCommands(simSec);
  integrateOneSecond(simSec); // 跨訂單完工時拆分
  simSec++;
  if (simSec % 900 === 0) closeDemandWindow(simSec);
  if (simSec === 86400) {
    applyDueEvents(simSec); // 24:00 終局事件，只通知不再積分
    finalizeOnce();
  }
  accumulator--;
}
```

## 5. 電力拓樸、負載及未來擴充
第一關預設單一 AC 供電路徑：台電配電饋線 → 台電側開關 → 責任分界（本案假設位於台電開關負荷側）→ 高壓計費電表/受電盤 → 用戶變壓器 → 表後預定微電網介面（PCC/相關開關）→ 工廠 AC bus → 冷藏、基礎、A/B/C 分支。此為示意而非施工單線圖；界面 marker、電表和變壓器不重複算負載。計費點採高壓側量測；MVP 忽略變壓器/線損，視所有負載數值為折算至電表側有功功率。台電供電始終可用，無實際解併網操作。分界與 PCC/計費表是不同概念。

採簡化準穩態有功平衡，`Pgrid=sum(actualLoadKW)`；非可切負載 = 冷凍30+基礎10，11–12冷凍45，基礎固定10。每條 `actualKW=40*uActual`，夜間 actual=0，C 已完成則0；A/B/C 彼此獨立。工廠總模型只彙整，不重複計負載；主線 flow=Pgrid，各分支=各設備功率。拓樸檢查只檢查配置 ID/相容端口/可達，不實作自由拉線 UI。線路容量不等於契約容量；本關假定設備足以承受175kW，超約不切斷。

後續擴充介面：PV→單向光電逆變器→AC bus、電池 DC↔雙向 PCS↔AC bus、BMS↔EMS 通訊；可用配置新增設備及 ports。`Pgrid=Pload-Ppv-Pess`（Pess正放電負充電）；不逆送案場需先限制 PV/儲能指令、計算 actual，再使 grid>=0，不可直接 clamp 掩蓋能量不守恆。儲能 E_next=E+(ηc Pc−Pd/ηd)Δt，SOC上下界、PCS功率及效率；將 command 與 actual 分離。第一關不實作 PV/ESS 模型、潮流、電壓、頻率、無功動態、諧波或孤島。

## 6. 生產與收益引擎
`uActual=commandRatio` 若時段開放且有訂單；C 的有限訂單用剩餘量決定實際工作時間：若本秒可完成量大於剩餘量，先依功率工作 `remaining/(unitsPerHour*uActual)` 小時，餘秒停止，精確積分。不用向上取整造成多生產。A/B 即時生產：未用的產能當下消失，不增加待辦；C backlog 初始600，08–18 可移轉，18後不可補做，最低500；總產量≥2400。

每條產線貢獻 = 本步生產單位×單位貢獻；單位貢獻已扣除非電力變動成本，A 平時5.5元、13–15為6.7元；B4.5元、C2元。非電力固定成本未建模，結果稱「遊戲營運淨收益」而非完整財報利潤。即時電價下產線增加1小時的邊際貢獻 = unitsPerHour×margin×u − ratedKW×u×適用電價；超約增量另估（不可每秒重複計月費）。固定事件依 config，toast 不改玩家指令。

## 7. 真實台電電價與需量計費（關鍵）
採歷史快照，不抓當日網頁、不隨系統時間自動更新。官方文件、費率及適用性見 SOURCES。所有費率為台電公告稅含價；選用高壓固定尖峰三段式、083 蔬果加工及保藏業，高壓行業調整係數0.885（適用條件見來源，虛構案場假定符合）。此係數已反映公告該行業之調整，不再疊加0.86或其他係數。PF 固定80%，無加減；高壓側電表，不適用低壓電表的變壓器計度補正；無其他優惠、遲繳、備用線路、售電、需量反應獎勵。

| 時段 | 2024-06-03 星期一 | 公告元/kWh | 套係數後有效元/kWh |
|---|---|---:|---:|
| 離峰 | 00–09 | 2.18 | 1.9293 |
| 半尖峰 | 09–16、22–24 | 5.02 | 4.4427 |
| 尖峰 | 16–22 | 8.05 | 7.12425 |

公告週六半尖峰2.27、非夏月半尖峰4.70、週六半尖峰2.10、離峰2.00；週日及離峰日全天離峰；夏月5/16–10/15（含）。週六夏月09–24週六半尖峰，非夏月06–11/14–24，其他離峰；非夏月平日06–11/14–24半尖峰，其餘離峰。MVP只開放固定日期，若日後允許改日期必須加入官方離峰日曆與費率有效期，不可僅用週末推斷節日。

每秒 `deltaKWh=Pgrid/3600`；依 period 積分，`energyRaw=sum(kWh[p]*rate[p])`，最後乘係數。15分鐘需求使用對齊當地時鐘的00、15、30、45固定區間；`D=windowKWh/0.25h`，分時段記錄 max，已完區間不變。即時顯示 `Pgrid`、本區間累積平均、以目前功率持續至區間結束的預估平均，各自命名；避免把瞬時峰值當月需量。超約警告可以用瞬時/預測，但只有已完成窗口更新月最高。每日共96窗口。

本關只有經常契約 K=120kW，其他契約0。夏月每月基本費 = 223.60×120 = 26832 元（調整前）。一般三段式基本費公式留擴充：rRegular*KRegular+rSemi*KSemi+rOff*max(0,KSat+KOff−0.5*(KRegular+KSemi))；本關各時段可用容量均120。非夏月基本費率另存於 JSON。

超約費按時段去重：順序尖峰→半尖峰→週六半尖峰→離峰，各時段原始超約量 e[p]=max(0,Dmax[p]−K)，未出現時段為0。對本關單一契約定義累計 z[p]=max(z[prev],e[p])；10%分界 12kW。G(z)=2*min(z,12)+3*max(z−12,0)。`overageRaw=sum(rateDemand[p]*(G(z[p])−G(z[prev])))`。夏月各時段相應基本電費費率：223.60、166.90、44.70、44.70。這不是每日每次超約罰款，不是用單一最大需量一律按223.60。多契約累計閾值須另驗證，勿直接套本關簡式。

例如尖峰130、半尖峰140、週六不存在、離峰150 kW：超約10/20/0/30，分段新增的加權瓩數為20、(24+3*8)−20=28、0、30；raw=223.6×20+166.9×28+44.7×30=10486.2，係數後=9280.287。每月費率先按規則計算，不重複乘稅，不對每分鐘計超約費。尖峰140而其他均≤120，raw=223.6×48=10732.8。相同超約在後續時段不重複收費。月最高狀態在當日結算前只增加，不因後來減載而回退；不同時段重新分配可能讓費率加權結果變動，需重算全式而非每次固定加一筆。

### 一天關卡與月帳的關係（重要限制）
實際台電以月計費；遊戲為一天，不可能得知真實整月帳單。本版採6月30天的成本分攤：玩家當天各時段最高需量作為代表月各時段最高（假定其他日沒有更高需量），當天流動電費按真實時段及係數直接算，月基本及超約費除30。不要宣稱這是整月實際帳單、不要複製星期一電價到週末。初始月最高皆0是代表日假設。另可顯示推估月基本/超約原金額和日均費，標明「教學成本分攤」。若使用者日後要求完全模擬月帳，須改為整月時間序列或給定真實其他日資料與月最高，不可把此一天收益冒稱真帳單。使用功率因數80%及其他適用條件，避免額外未建模項目。

`Cenergy=factor*energyRaw; Cbasic=factor*basicRaw/30; Cover=factor*overageRaw/30; Profit=productionContribution−Cenergy−Cbasic−Cover`。UI 遊戲中淨收益是已累積生產與流動電費減當日全額固定分攤及已確認最高需量的超約估算；00:00 可為負（正常）。詳細面板可預估尚未發生的超約追加費但不要計入已確認值。避免金額雙重調整係數。

## 8. 評分與可重現參考策略
`pass = totalUnits>=2400 && CUnits>=500 && criticalSupplyOK`（容差1e-6）。基準 A/B 全班100%，C 自08:00起100%至完成600；參考用 scipy.optimize.linprog 求40個工作15min區間的連續 u（完整96 slots含非工作時段0），生產及電價事件在15min對齊，需求以15min平均。令三個累計超約輔助 zPeak≤zSemi≤zOff，限制該時段功率−120≤z，w≥z−12且w≥0，G=2z+w；費用寫成正權重 (223.6−166.9)*G(zPeak)+(166.9−44.7)*G(zSemi)+44.7*G(zOff)。求解收益最大且符合產量/訂單上限；參考排程 JSON。連續設定與線性模型使15min常值可代表更細的調度平均（事件、電價、時段對齊），在本模型內得到最佳參考；遊戲須 replay 驗證。離線結果不依賴線上求解，玩家可自由操控。版本改動需重算、更新 golden fixtures，禁止硬編參考值與不同規格混用。

評分 formula 見 GDD；若未達生產，顯示實際收益但無通關分數。完成時只結算一次，更新最高分、章節解鎖；下關未實作時顯示「開發中」。

## 9. 3D 引擎實作
- `OrthographicCamera` 初始仰角30°（相對地面）、azimuth DEFAULT 45°；target 為場景中心，camera position = target + distance*(cos(elev)*cos(az), sin(elev), cos(elev)*sin(az))，方位可因構圖調整。保留 near/far、zoom min/max、pan bounds。窗變化重算 frustum aspect 保持比例，不任意裁場景。
- 自訂 `CameraManager` MANUAL/CINEMATIC/TRANSITION；可使用 MapControls/OrbitControls 但 disable rotate，另攔 wheel 實作 Ctrl gating，建議直接自訂 ground-plane pan，指標移動映射至相機水平/地面向量，縮放以游標或中心為 anchor（DEFAULT 游標）。拖動與點擊用 pointer capture、5px threshold；UI `stopPropagation`；失焦清理 pointer。Ctrl+wheel listener passive:false 只在 canvas 阻止頁面 zoom，普通 wheel 不劫持。鏡頭聚焦、恢復、取消 tween，關卡切換 dispose。prefers-reduced-motion 時縮短或略過 tween；玩家點選不必強制拉近。
- `ModelRegistry` 依 id 映射 Object3D、hit proxy、anchor points、animation clips；GLTFLoader 異步載入，載入失敗提供一致替代模型並記 log。模型 Y-up、米制相對比例（藝術比例）、root 原點在底部中心，具名 `port_*`, `label`, `focus`, `anim_*` anchors；匯出前 apply scale，約定 GLB clip 名 `idle/run` 等。資產來源與授權附表，不下載未授權 Dorfromantik 模型。
- Renderer alpha/antialias 適度、DPR cap 1.5–2、shadow map 1024/2048 可調、重複模型/圓點 instancing、frustum culling；粒子與圖表不得每幀 new mesh 或無限制新增 DOM。3D 點擊 raycast 使用 hit meshes，非設備地景不攔互動；label 用 CSS2DRenderer 或投影至 DOM、可見性/遮擋/hover 控制，裝置關鍵標籤顯示 kW（工廠總/分線可依 zoom 避免重疊）；不要顯示不存在的功率。
- 能量線 `Line`/thin tube + Curve arc length，InstancedMesh 小球/sprite 圓點沿曲線 `t` 更新；可用 normalized flow 影響速度/密度，方向由 signedKW 決定，0不顯示，反向支援留待未來。流線在序章由0→全長 drawRange，電表前後方向一致；動畫速度視覺化，與真實電子漂移不同；選擇可辨識的配色。主線流量根據總負載而非固定假粒子。
- 生產動畫 AnimationMixer timeScale=actualRatio（或原創 procedural 模組），冷藏依實際狀態；停止時 freeze/idle、不能生成產品；pause 停止電力與產線，不影響 UI 點擊。對 model spawn、focus、showChart 使用 GSAP timelines 或 Promise-based adapter；動畫完成與取消都有清理，不讓對話卡死。
- 卸載關卡 dispose geometry/material/texture/mixer、動畫、事件、resize observers、RAF，避免重玩記憶體洩漏；共享資產 reference counting 避免過早 dispose。失去 WebGL context 顯示恢復/重載提示。

## 10. 劇情、任務與 UI 實作
`CinematicRunner` 讀資料，每個 step 定義 `id`, `actions[]`, `dialogue[]`, `advance:'click'`, `finalStatePatch`；actions whitelist spawn/focus/wide/extendLine/highlight/clearHighlight/showChart/dockChart/showMarker/briefing。串行或明示 parallel，await tween；按略過時 abort current actions、套用全部最終場景狀態（idempotent，無重複模型/線），完成教學後才開啟時鐘。台詞資料不散落 Vue component；可回上一步時重新套該幕畫面，但不重複計數。使用 GDD S01–S13，來源 tooltip；重玩預設略過，主選單可重看。

`MissionEngine` 從快照算達標、剩餘產量、可用時間；`EventEngine` 讀 LEVEL01 的 sorted minute list，固定順序，必要時先更新物理參數再通知。`HUD` 與 `DeviceDetail` 訂閱選取/快照、以 `SET_LINE_RATIO` 提交命令，所有 chart tooltip 顯示時間與單位；分開瞬時 kW vs15min平均及預測，契約線固定。圖表保留最多1440/96筆；15min demand max獨立，不用 chart 降採樣資料計費。預測預設按無調度基準與已知事件；可以顯示依目前指令延伸的估計（清楚標記），不能用未來真實結果當預測。收益面板展示當下變化與未來估算區別。設定提供音量、減少動態；重要數據用文字與色彩雙編碼；focus visible、滑桿 ARIA label/units、ESC 行為可預期。

## 11. 存檔與安全
MVP localStorage 僅存設定、序章完成、關卡最佳結果、解鎖狀態（schemaVersion+levelConfigVersion+tariffVersion），不必存完整進行中遊戲；「繼續」指回到已解鎖關卡，UI 說明。若後續要中途存檔，需序列化完整 simSec、demand window、events、commands、history；不可用已過時間倒推。parse/版本失敗提供清除/重新開始，捕捉 quota/storage denied。第一關不需帳號、不收集個資，不接真實工廠控制設備；所有命令只改模擬。後續伺服器如用於正式學習評分，前端結果不可信，應由 server replay 驗證；目前單人本機分數無需防作弊。

## 12. 測試計畫與 Definition of Done
| ID | 測試與預期 |
|---|---|
| T01 | 00:00/09:00/16:00/22:00/24:00費率邊界正確；夏月5/16、10/15，非夏月；週六/週日費率分支與固定日期時區；假日待官方日曆才開放其他日期 |
| T02 | 40kW×1h=40kWh；100kW×15min=25kWh，需求100kW；120kW半個窗口+80kW半窗口=100kW，瞬時超過不必然超約 |
| T03 | 各時段超約分層、去重及10%分界；尖峰140時raw10732.8；跨時段範例10486.2；契約內0；同一窗口結束只計一次，最大值不回退 |
| T04 | 120kW基本費26832/月未調整；係數後日均791.544；0.885只乘一次；PF80無調整；官方500kW帳單範例 raw322550 |
| T05 | 08–18可生產、夜間0；任意12.345%接受且功率4.938kW；C600不超產、步內完工按實際秒數積分；固定冷藏拒絕關閉；11–12負載+15 |
| T06 | 全天96需求窗、24:00關卡結束、時段與固定事件不漏不重複；速度0.75/1/1.5/1.875/3相同操作紀錄重播相同結果；pause與背景無積分 |
| T07 | 重播基準與LP排程，誤差收益≤0.01元、電量≤1e-5kWh、產量≤1e-5單位；用 reference_results.json 核對分項；最低生產/訂單門檻達成；全停不通關 |
| T08 | pointer click/drag 不誤判、Ctrl+wheel才縮放；面板 X、空白取消；狀態/動畫/標籤同源；功率0粒子停止；剖面產線可見 |
| T09 | 首次序章逐幕/略過/重看/暫停，最終場景一致；圖表 dock；完成結算及重玩、分數持久化；失敗有原因 |
| T10 | 1024×768、1440×900、1920×1080；面板與圖表不擋主要操作，鍵盤及減動態；WebGL不可用有提示；模型缺失 fallback |
| T11 | 連續重玩5次不重複 RAF、事件、GPU 資產；目標一般桌機60fps、低階至少可操作30fps（實測記錄，不保證所有硬體）；速度不因 FPS 改變計費 |

E2E 用可注入測試時鐘快速完成一整天，不真的等15分鐘；測試 API 僅 dev/test，不在正式 UI 提供跳時間作弊。每階段提供 `npm run dev/build/test/typecheck/lint` 等可用指令與 README。T07 為核心驗收，沒有完整數學驗證不能宣稱真實費率已完成。

## 13. 實作階段（Codex 工作包）
1. Repo audit + 初始化：Vue/Vite/TS，資料 schema，畫面 shell，靜態 procedural 場景、30°相機、選取、平移縮放、右詳情、UI tokens；交付可啟動，不需等 GLB。
2. Pure simulation：負載、命令、固定步長、時間電價、分時需量、超約及產量/收益；先 Vitest 和 reference replay，然後接 HUD；嚴禁暫用2/4/6假費率。
3. 遊戲互動：真實 power tags、流動圓點、產線循環、即時 slider、事件 toast、用電/電價/契約圖、任務及評分、結果及重試。整天跑通。
4. Cinematic：S01–S13、NPC 頭像、模型從地板生成、線路延伸、鏡頭拉近遠、圖表 dock、略過；重看與跳過驗收。
5. Polish：GLB替換、光影、材質、設備動畫、聲音、可讀性及場景構圖；真實玩家操作測試與關卡平衡，不能改台電公告費率，只能調虛構產量/收益/契約條件。
6. Release candidate：E2E、效能、來源/適用條件核對、資產授權與設定存檔；部署靜態站；提供測試結果與缺漏。未通過不得宣稱正式上線。

## 14. 待確認而非阻塞項
正式美術資產/頭像、遊戲名稱、實際工廠行業別/電壓/契約/帳單、採歷史日期還是另一年度、是否需要中途存檔、後續關卡詳細需求、開發人力與期限皆未定。以本包 DEFAULT 開發，後續再經使用者確認。第一關雖使用官方費率及規則，日均分攤不是實際帳單；正式教育發布前需再核對歷史詳細電價條文、適用係數與官方帳單最終取整，不能聲稱對所有用戶精準。
