# 織圖設計工具第一版 Implementation Plan

> **歷史紀錄**：第一版已照這份計畫完成，之後不再更新。內容可能和現在的程式不同，現況見 [architecture.md](../../architecture.md)，待辦見 [todo.md](../../todo.md)。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做出手機與電腦共用的網頁，把圖片轉成多個尺寸的織圖，算出針數、行數與用線量，並能照著織。

**Architecture:** `src/core/` 是純計算，不碰 DOM；`src/platform/` 放儲存與離線介面；`src/ui/` 是 React 畫面，經由 `src/main.tsx` 傳入 platform 實作。織圖不存成結果，而是每次由原圖、設定和手動修改重新算出。

**Tech Stack:** TypeScript（strict）、React、Vite、Vitest、Testing Library、fake-indexeddb、Playwright（使用已安裝的 Chrome）

**Spec:** `docs/superpowers/specs/2026-12-22-knitting-chart-designer-design.md`

## Global Constraints

- 介面文字一律繁體中文；電腦與手機共用同一份程式。
- 圖片全程在裝置上處理，不上傳；執行時不連外部網站。
- `core/` 不得 import `platform/`、`ui/`、React，也不得使用 DOM API。
- 離線功能只有 `VoidOfflineSupport`；`available` 為 false 時畫面不出現離線字樣。
- 一格等於一針；織片只有長方形；單張上限 500 × 800 格。
- 必須能在區域網路 HTTP 下使用：不得用 `crypto.randomUUID`、Wake Lock、Service Worker。
- 套件安裝當時的穩定版，由 `package-lock.json` 鎖定。
- 在分支 `feature/v1` 上實作，不直接改 `main`。

## Review Focus

1. 手機直拍照片帶 EXIF 方向：匯入後應是正的，不是躺著（Task 7）。
2. 輸入到一半的數字，如空白、`0`、`2.`：織圖維持上一次有效結果，不閃爍、不崩潰（Task 8）。
3. 圖案極小，換算後不到一針：至少保留 1 × 1 格，不出現空圖或除以零（Task 2）。
4. 刪除仍被手動修改使用的線色：那些格子改為底色，其他索引不錯位（Task 4）。
5. 改尺寸後行數變少，而進度已超過最後一行：進度停在最後一行（Task 5）。

## 共用型別（`src/core/types.ts`，Task 1 建立）

```ts
export interface Gauge { stitchesPer10cm: number; rowsPer10cm: number }
export interface Size { id: string; name: string; widthCm: number; heightCm: number }
/** cells 以列為主，row 0 在最上方；值是 yarns 的索引 */
export interface Grid { cols: number; rows: number; cells: Uint8Array }
export interface RgbaImage { width: number; height: number; data: Uint8ClampedArray }
export type Rgb = [number, number, number];            // sRGB 0–255
export interface Yarn {
  id: string; name: string;
  color: Rgb;        // 顯示的線色
  matchColor: Rgb;   // 圖片對色時用；改 color 不會打亂格子
  symbol: string; ballLengthM: number | null; ballsOwned: number | null;
}
export type MotifMode = 'scale' | 'fixed';             // A | B
export interface Motif { baseSizeId: string; widthCm: number; topCm: number; offsetXCm: number }
/** key 是 "col,row"，以圖案左上角為原點，可為負 */
export interface EditLayer { motifCols: number; motifRows: number; cells: Record<string, number> }
export interface Design {
  imageDataUrl: string; imageAspect: number;           // 裁切後的高 ÷ 寬
  gauge: Gauge; sizes: Size[]; mode: MotifMode; motif: Motif;
  yarns: Yarn[]; backgroundIndex: number; removeIsolated: boolean;
  technique: 'stranded' | 'intarsia'; maxFloatCm: number;
  stitchLengthCm: number | null;                       // null 表示粗估
  construction: 'flat' | 'round';
  edits: Record<string, EditLayer>;                    // key：A 用 size.id，B 用 "shared"
}
export interface Project {
  formatVersion: 1; id: string; name: string; updatedAt: string;
  design: Design; previousDesign: Design | null;
  progress: Record<string, number>;                    // size.id → 已完成行數
}
```

`matchColor` 是為了滿足「只改線色時修改保留」：改 `color` 只換顯示；按「依線色重新對色」才把 `matchColor` 設成 `color`。

---

### Task 1: 專案骨架與針數計算

**Files:** Create `package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`.gitignore`、`.gitattributes`、`src/main.tsx`、`src/core/types.ts`、`src/core/gauge.ts`；Test `src/core/gauge.test.ts`

**Interfaces — Produces:**
- `gridSize(size: Size, gauge: Gauge): { cols: number; rows: number; actualWidthCm: number; actualHeightCm: number }`
- `validateSize(size: Size, gauge: Gauge): 'invalid-number' | 'too-large' | null`

- [x] **Step 1:** 建立 `feature/v1` 分支與 React + TypeScript 的 Vite 專案。scripts：`dev`（`vite --host`）、`build`、`typecheck`、`test`（`vitest run`）、`e2e`。`.gitattributes` 設 `* text=auto eol=lf`。
- [x] **Step 2:** 寫測試：

```ts
const s = (w: number, h: number): Size => ({ id: 's', name: 'S', widthCm: w, heightCm: h });
const fine = { stitchesPer10cm: 20, rowsPer10cm: 28 }, thick = { stitchesPer10cm: 14, rowsPer10cm: 20 };
expect(gridSize(s(40, 40), fine)).toMatchObject({ cols: 80, rows: 112 });
expect(gridSize(s(40, 40), thick)).toMatchObject({ cols: 56, rows: 80 });
expect(gridSize(s(40.2, 40), fine).actualWidthCm).toBeCloseTo(40);
for (const bad of [0, -1, NaN, Infinity]) expect(validateSize(s(bad, 40), fine)).toBe('invalid-number');
expect(validateSize(s(40, 40), { ...fine, rowsPer10cm: 0 })).toBe('invalid-number');
expect(validateSize(s(250, 40), fine)).toBeNull();        // 剛好 500 針
expect(validateSize(s(251, 40), fine)).toBe('too-large');
```

- [x] **Step 3:** `npm test`，預期因找不到 `gridSize` 而失敗。
- [x] **Step 4:** 實作兩個函式，針數和行數最少為 1。
- [x] **Step 5:** `npm test`、`npm run typecheck`、`npm run build` 全過後提交：`feat: scaffold app and gauge math`。

### Task 2: A／B 排版

**Files:** Create `src/core/layout.ts`；Test `src/core/layout.test.ts`

**Interfaces**
- Consumes：`gridSize`
- Produces：`layoutMotif(design: Design, sizeId: string): Layout`，其中 `Layout = { cols; rows; motifCols; motifRows; originCol; originRow; oddMargin: boolean; overflow: boolean }`（前六項為 number）；`editKey(design: Design, sizeId: string): string`；測試輔助 `makeDesign(overrides?: Partial<Design>): Design`，放在 `src/core/testing.ts`

`makeDesign` 預設：密度 20 × 28；S 40×40、M 50×50、L 60×60；基準 S；圖案寬 24、topCm 8、offsetXCm 0、imageAspect 1；兩色線，底色索引 0；stranded、flat、maxFloatCm 2.5。

- [x] **Step 1:** 寫測試：

```ts
const at = (mode: MotifMode, id: string) => layoutMotif(makeDesign({ mode }), id);
expect(at('scale', 's')).toMatchObject({ motifCols: 48, motifRows: 67, originCol: 16, originRow: 22 });
expect(at('scale', 'm')).toMatchObject({ motifCols: 60, motifRows: 84, originCol: 20, originRow: 28 });
expect(at('scale', 'l')).toMatchObject({ motifCols: 72, motifRows: 101 });
expect(at('fixed', 'l')).toMatchObject({ motifCols: 48, motifRows: 67, originCol: 36, originRow: 22 });
```

  另測：織片 81 針、圖案 48 針時 `originCol` 為 16、`oddMargin` 為 true；圖案寬 50 cm 放在 S 時 `overflow` 為 true；圖案寬 0.01 cm 時得到 1 × 1；`editKey` 在 A 回傳 size.id，在 B 回傳 `"shared"`。
- [x] **Step 2:** 執行，預期失敗。
- [x] **Step 3:** 實作。倍率 k 在 A 為「該尺寸寬 ÷ 基準尺寸寬」，B 為 1；`widthCm`、`topCm`、`offsetXCm` 都乘 k。`originCol = floor((cols − motifCols) / 2) + round(offsetXCm·k·針密度 / 10)`。
- [x] **Step 4:** 測試通過後提交：`feat: add motif layout modes`。

### Task 3: 顏色與光柵化

**Files:** Create `src/core/color.ts`、`src/core/rasterize.ts`、`src/core/palette.ts`；Test 同名 `.test.ts`

**Interfaces — Produces:**
- `srgbToLinear(v: number): number`（輸入 0–255，輸出 0–1）、`linearToOklab(rgb: Rgb): Rgb`、`nearestColorIndex(linear: Rgb, palette: Rgb[]): number`
- `rasterize(image: RgbaImage, cols: number, rows: number, palette: Rgb[], backgroundIndex: number): Grid`
- `removeIsolated(grid: Grid): Grid`
- `extractPalette(image: RgbaImage, count: number): Rgb[]`

- [x] **Step 1:** 寫測試，每項一個案例：
  - 白色轉 OKLab 約為 `[1, 0, 0]`；同距離或重複線色時取索引較小者。
  - 2 × 1 黑白圖縮成 1 格，平均線性值 0.5，在 `[黑, 白, rgb(188,188,188)]` 中選到索引 2。
  - 3 × 1 圖（黑、白、白）縮成 2 × 1：邊界像素按面積比例計入，兩格的線性值為 1/3 和 1。
  - 平均 alpha 小於 0.5 的格子為 `backgroundIndex`；半透明像素的顏色按 alpha 加權。
  - 圖片比格子小時（1 × 1 → 3 × 3）九格同色。
  - `removeIsolated`：上下左右都不同色的單格，改成四鄰中最多的顏色，同數取索引較小者；依原圖一次判斷，不連鎖；輸入不被改動。
  - `extractPalette`：純紅、純藍各半，count 2，得到這兩色；同一輸入兩次結果相同；圖中只有一色時只回傳一色；count 限制在 1–12。
- [x] **Step 2:** 執行，預期失敗。
- [x] **Step 3:** 實作。`rasterize` 用面積加權平均，sRGB 轉線性用 256 格查表；`extractPalette` 在 OKLab 做 k-means，最多取樣 10,000 像素，初始中心用最遠點法，不用亂數。
- [x] **Step 4:** 加效能測試：2000 × 2000 轉 500 × 800 在 2 秒內完成。
- [x] **Step 5:** 測試通過後提交：`feat: rasterize images to yarn palette`。

### Task 4: 織圖合成與手動修格

**Files:** Create `src/core/chart.ts`；Test `src/core/chart.test.ts`

**Interfaces**
- Consumes：`layoutMotif`、`editKey`、`rasterize`、`removeIsolated`
- Produces：
  - `buildChart(design: Design, image: RgbaImage, sizeId: string): { grid: Grid; layout: Layout }`
  - `setCells(design: Design, sizeId: string, cells: { col: number; row: number }[], yarnIndex: number): Design`（座標以整張織圖為準）
  - `floodCells(grid: Grid, col: number, row: number): { col: number; row: number }[]`（四方向）
  - `staleEditKeys(before: Design, after: Design): string[]`
  - `dropEdits(design: Design, keys: string[]): Design`
  - `removeYarn(design: Design, index: number): Design`

- [x] **Step 1:** 寫測試：
  - 圖案外的格子為底色；修改蓋在自動結果上；超出織片的修改被略過。
  - B：在 S 修一格，L 的同一圖案位置也改變。A：在 S 修格，M 不變。
  - 改 `yarns[1].color` 後 `grid.cells` 完全相同。
  - A 改密度後，`staleEditKeys` 列出有修改且圖案格數改變的 key；沒有修改的不列；換圖或裁切（`imageDataUrl` 改變）時列出所有非空的 key。
  - 切換 A／B 不列任何 key，切回後原本的修改仍在。
  - 三色中刪除索引 1：使用它的修改變為底色，原索引 2 變為 1，`backgroundIndex` 同步調整；刪除底色或最後一色時丟出錯誤。
- [x] **Step 2:** 執行，預期失敗；實作；再執行至通過。
- [x] **Step 3:** 提交：`feat: compose charts with manual edits`。

### Task 5: 用線、渡線、逐行說明與進度

**Files:** Create `src/core/yarn.ts`、`src/core/rows.ts`；Test 同名 `.test.ts`

**Interfaces — Produces:**
- `estimateYarn(grid: Grid, design: Design): { yarnIndex: number; stitches: number; lengthM: number; shortageM: number; rough: boolean }[]`
- `findLongFloats(grid: Grid, design: Design): { row: number; startCol: number; endCol: number; yarnIndex: number }[]`（row 為陣列列號，範圍是渡線經過的格子，含兩端）
- `rowInstruction(grid: Grid, rowNumber: number, construction: 'flat' | 'round'): { direction: 'rtl' | 'ltr'; runs: { yarnIndex: number; count: number }[] }`（rowNumber 從 1 起，1 在最下方）
- `setProgress(project: Project, sizeId: string, completed: number, totalRows: number): Project`、`clampProgress(completed: number, totalRows: number): number`

- [x] **Step 1:** 寫測試：
  - 密度 20、100 針單色、無實測：0.5 × 3 × 100 × 1.1 = 1.65 m，`rough` 為 true。實測 1.6 cm：1.76 m，`rough` 為 false。
  - 每球 1 m、1 球時缺 0.65 m；線長或球數為 null 時 `shortageM` 為 0。
  - 一行 `0 1 1 1 1 1 0`：間隔 5 針＝2.5 cm，不標；間隔 6 針則標出 startCol 1、endCol 6。嵌花回傳空陣列。
  - 渡線只加在被帶過的顏色上：間隔 5 針加 2.5 cm，再乘 1.1；嵌花不加。
  - 最下列 `0 0 1`：第 1 行 `rtl`，runs 為 1 色 1 針、0 色 2 針。第 2 行片織為 `ltr`，圈織為 `rtl`。
  - 進度限制在 0 到總行數；112 行改成 80 行時，100 變為 80。
- [x] **Step 2:** 執行，預期失敗；實作（渡線門檻比較加 1e-9 容差；圈織接縫處的渡線不計）；再執行至通過。
- [x] **Step 3:** 提交：`feat: add yarn estimates and row instructions`。

### Task 6: 作品檔、儲存與離線空實作

**Files:** Create `src/core/projectFile.ts`、`src/platform/types.ts`、`src/platform/indexedDbStore.ts`、`src/platform/voidOfflineSupport.ts`、`src/platform/id.ts`；Modify `src/main.tsx`；Test `projectFile.test.ts`、`indexedDbStore.test.ts`、`platform.test.ts`

**Interfaces — Produces:**
- `serializeProject(p: Project): string`、`parseProject(text: string): { ok: true; project: Project } | { ok: false; reason: 'not-json' | 'unsupported-version' | 'invalid' }`
- `ProjectSummary = { id: string; name: string; updatedAt: string }`；`ProjectStore`、`OfflineSupport`、`VoidOfflineSupport` 照設計文件第 8 節逐字定義
- `Platform = { store: ProjectStore; offline: OfflineSupport }`；`createIndexedDbStore(dbName?: string): ProjectStore`；`newId(): string`（32 個十六進位字元）

- [x] **Step 1:** 寫測試：
  - 含修改、進度、`previousDesign` 的作品，序列化再讀回後完全相等。
  - `"{"` 回傳 `not-json`；版本 2 回傳 `unsupported-version`；缺 `gauge`、修改索引超出線色、`imageDataUrl` 不以 `data:image/` 開頭，都回傳 `invalid`。
  - store 可存、讀、列、刪；`list` 依 `updatedAt` 新到舊；讀不存在的 ID 得 null；交易失敗時 `save` 拒絕，不吞錯。
  - `VoidOfflineSupport.available` 為 false，兩個方法都正常完成。
  - `newId` 在 `crypto.randomUUID` 不存在時仍可用。
- [x] **Step 2:** 執行，預期失敗；實作；在 `main.tsx` 唯一一處建立 `Platform` 並傳給 `<App platform={platform} />`；再執行至通過。
- [x] **Step 3:** 提交：`feat: add project storage and offline stub`。

### Task 7: 作品列表、圖片匯入與裁切

**Files:** Create `src/ui/App.tsx`、`src/ui/ProjectList.tsx`、`src/ui/ImageImport.tsx`、`src/ui/image.ts`、`src/ui/styles.css`；Test `ProjectList.test.tsx`、`e2e/import.spec.ts`、`playwright.config.ts`

**Interfaces**
- Consumes：`Platform`、`parseProject`、`serializeProject`、`extractPalette`、`newId`
- Produces：`decodeImage(source: Blob | string): Promise<ImageBitmap>`（`imageOrientation: 'from-image'`）；`cropToDataUrl(bitmap: ImageBitmap, crop: { x: number; y: number; width: number; height: number }): Promise<string>`（長邊上限 2000 px，輸出 PNG 以保留透明）；`toRgba(bitmap: ImageBitmap): RgbaImage`；`newProject(name: string, imageDataUrl: string, image: RgbaImage): Project`

新作品預設：S 40×40、M 50×50、L 60×60；密度 20 × 28；A 模式；圖案寬 24、topCm 8；自動 4 色，最多像素的顏色為底色。

- [x] **Step 1:** 寫元件測試：列表顯示作品與「請定期匯出備份」；刪除需在頁面內確認；匯入重複 ID 時出現「覆蓋」「另存」「取消」，另存會換新 ID；壞檔顯示對應的中文原因且不改動列表。
- [x] **Step 2:** 寫 e2e（Playwright `channel: 'chrome'`，不下載瀏覽器）：匯入 PNG、裁切、進入編輯；帶 EXIF 方向 6 的 JPEG 匯入後寬高對調；文字檔顯示「無法讀取圖片，請使用 JPG、PNG 或 WebP」。
- [x] **Step 3:** 執行，預期失敗；實作；裁切框可拖曳，手機可觸控，另有數字欄位；再執行至通過。
- [x] **Step 4:** 提交：`feat: add project list and image import`。

### Task 8: 編輯狀態與設定面板

**Files:** Create `src/ui/editorState.ts`、`src/ui/useAutosave.ts`、`src/ui/SettingsPanel.tsx`、`src/ui/YarnPanel.tsx`、`src/ui/NumberField.tsx`；Test `editorState.test.ts`、`useAutosave.test.tsx`、`SettingsPanel.test.tsx`

**Interfaces — Produces:**
- `EditorState = { project: Project; past: Design[]; future: Design[]; pending: { design: Design; staleKeys: string[] } | null }`
- `editorReducer(state: EditorState, action: EditorAction): EditorState`，動作為 `applyDesign { design }`、`confirmPending`、`cancelPending`、`undo`、`redo`、`restorePrevious`、`setProgress { sizeId, completed }`、`rename { name }`
- `useAutosave(project: Project, store: ProjectStore): { status: 'saved' | 'saving' | 'failed' }`
- `NumberField` props：`{ label: string; value: number; min?: number; onCommit(value: number): void; error?: string }`

- [x] **Step 1:** 寫 reducer 測試：
  - 沒有失效修改時直接套用，可復原和重做；歷史上限 100 筆。
  - 有失效修改時只設 `pending`，`project` 不變；取消後完全不變；確認後清掉失效修改，舊設計存入 `previousDesign`。
  - `restorePrevious` 將目前與上一版對調，因此可再還原一次。
  - 設計改變後，各尺寸進度經 `clampProgress`，已刪尺寸的進度移除。
- [x] **Step 2:** 寫元件測試：欄位為空白、`0`、`-1` 時顯示錯誤且不呼叫 `onCommit`；輸入 `2.` 再輸入 `5` 得到 2.5；超過上限提示「超過 500 × 800 格，請調整尺寸或密度」；不能刪最後一個尺寸或基準尺寸；自動儲存延遲 500 ms，失敗時顯示「儲存失敗」與「立即匯出作品檔」。
- [x] **Step 3:** 執行，預期失敗；實作設計文件第 5、6 節的所有設定，包含「依線色重新對色」、用量列表、「粗估」標示、不足與奇數留白和超出警告；再執行至通過。
- [x] **Step 4:** 提交：`feat: add editor state and settings`。

### Task 9: 織圖畫布與電腦版編輯

**Files:** Create `src/ui/drawChart.ts`、`src/ui/ChartCanvas.tsx`、`src/ui/EditorPage.tsx`；Test `drawChart.test.ts`、`e2e/editor.spec.ts`

**Interfaces — Produces:**
- `cellSize(gauge: Gauge, zoom: number): { width: number; height: number }`，寬 ÷ 高 = 行密度 ÷ 針密度
- `drawChart(ctx: CanvasRenderingContext2D, grid: Grid, design: Design, options: { zoom: number; view: 'grid' | 'actual'; symbols: boolean; currentRow?: number; floats?: ReturnType<typeof findLongFloats> }): void`
- `cellAt(x: number, y: number, grid: Grid, cell: { width: number; height: number }): { col: number; row: number } | null`

- [x] **Step 1:** 寫測試：密度 20 × 28 時寬高比 1.4；`cellAt` 的四角與界外；用記錄呼叫的假 ctx 確認 `actual` 不畫格線和數字，`grid` 每 10 針、10 行畫粗線，編號從右下開始。
- [x] **Step 2:** 寫 e2e：
  - 正圓圖在實際比例下，畫布上量得的寬高差不超過一格。
  - 切換 S／M／L：A 的圖案變大；B 的圖案格子相同。
  - 畫筆、填色、取色、復原可用；一次拖曳算一次復原。
  - 修格後改密度會出現確認；取消後修改仍在。
- [x] **Step 3:** 執行，預期失敗；實作。用 Pointer Events；單指作畫、雙指捲動和縮放；三欄版面照設計文件第 4 節；織圖以 `useMemo` 計算。再執行至通過。
- [x] **Step 4:** 提交：`feat: add chart editor`。

### Task 10: 手機版照著織

**Files:** Create `src/ui/KnitPage.tsx`；Modify `src/ui/App.tsx`、`src/ui/styles.css`；Test `KnitPage.test.tsx`、`e2e/mobile.spec.ts`

**Interfaces — Consumes:** `rowInstruction`、`setProgress`、`ChartCanvas`、`editorReducer`

「目前行」是已完成行數 + 1；全部完成時顯示「完成」。

- [x] **Step 1:** 寫元件測試：顯示目前行、方向和「灰 5、白 12、灰 5」格式；+1、復原、跳到指定行；最後一行後不再增加；切換尺寸時各自保留進度。
- [x] **Step 2:** 寫 e2e，視窗 390 × 844：頁面無橫向捲動；「+1 行」高度至少 44 px 且不需捲動就看得到；當前行自動捲入畫面；重新整理後進度仍在。
- [x] **Step 3:** 執行，預期失敗；實作。寬度小於 760 px 時作品預設開啟此頁，可切到編輯。再執行至通過。
- [x] **Step 4:** 提交：`feat: add mobile knitting view`。

### Task 11: 匯出、列印與整體驗收

**Files:** Create `src/ui/exportChart.ts`、`src/ui/PrintView.tsx`、`README.md`、`e2e/roundtrip.spec.ts`、`src/architecture.test.ts`；Modify `src/ui/EditorPage.tsx`

**Interfaces — Produces:** `chartToPng(grid: Grid, design: Design, sizeName: string): Promise<Blob>`；`downloadBlob(blob: Blob, filename: string): void`

- [x] **Step 1:** 寫測試：
  - 電腦尺寸的瀏覽器匯出作品檔，再由全新的手機尺寸瀏覽器匯入，修改、進度和各尺寸格子一致。
  - PNG 可解碼，長邊不超過 8000 px；檔名含作品名與尺寸，移除 `\ / : * ? " < > |`。
  - 列印頁包含針數、行數、線色符號對照，且隱藏操作按鈕。
  - `architecture.test.ts` 掃描 import，確認 `core/` 不依賴其他層，`VoidOfflineSupport` 只在 `main.tsx` 建立。
  - 傳入 `available` 為 false 的另一個假實作時，`App` 照常運作且沒有「離線」字樣。
- [x] **Step 2:** 執行，預期失敗；實作；再執行至通過。
- [x] **Step 3:** 寫 README：安裝、啟動、測試，以及手機連同一個 Wi-Fi、開啟終端機顯示的 Network 網址。
- [x] **Step 4:** 同時執行 `npm run typecheck`、`npm test`、`npm run build`，再執行 `npm run e2e`，全部通過。
- [x] **Step 5:** 提交：`feat: add export and printing`。
