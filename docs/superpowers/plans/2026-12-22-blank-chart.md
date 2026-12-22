# 空白織圖 Implementation Plan

> **歷史紀錄**：已照這份計畫完成，之後不再更新。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 不選圖片，輸入針數和行數就能開始畫；之後改大小時保留已經畫的。

**Architecture:** `Design.source` 區分圖片和空白作品。空白作品的「圖案」等於整張織片，因此排版、繪圖、照著織和匯出都沿用現有程式。改大小和密度由新的純計算檔 `src/core/blank.ts` 負責，`editorReducer` 在會切掉內容時先詢問。

**Tech Stack:** TypeScript（strict）、React、Vite、Vitest、Testing Library、Playwright

**Spec:** `docs/superpowers/specs/2026-12-22-blank-chart-design.md`

## Global Constraints

- 介面文字一律繁體中文。
- `src/core/` 只能引用同資料夾，不碰 DOM。
- 上限 500 針 × 800 行（`MAX_COLS`、`MAX_ROWS`）。
- 第 0 列在最上面，第 1 行在最下面；針號從右邊數。所以新的行、針加在上方和左邊時，既有標記的列、欄要加上增加的數量。
- 圖片作品的行為和舊作品檔都不能改變。
- 不得使用 `crypto.randomUUID`、Wake Lock、Service Worker。
- 在 `feature/v1` 上做。提交訊息結尾照專案目前的署名格式。
- 每個 Task 提交前跑 `npm run typecheck` 和 `npm test`，兩者可同時跑。

## Review Focus

1. 欄位裡留著無效數字（`0`、`3.5`、`501`）就按「開始畫」：停在表單並顯示錯誤，不能用上一次的有效值建立作品（Task 4）。
2. 儲存失敗（無痕模式、空間不足）：表單顯示錯誤，輸入的內容還在（Task 4）。
3. 從左邊切掉麻花的一部分：整個麻花移除，而且要先詢問，不能留下半個（Task 2、3）。
4. 改大小後按復原：大小和所有畫過的內容一次回來（Task 3）。
5. 密度除不盡（例如 17 針、23 行）：針數和行數仍完全相同（Task 2）。

---

### Task 1: 空白作品的資料和織圖

**Files:**
- Modify: `src/core/types.ts`、`src/core/layout.ts`、`src/core/chart.ts`、`src/core/projectFile.ts`、`src/core/testing.ts`、`src/ui/image.ts`
- Test: `src/core/chart.test.ts`、`src/core/projectFile.test.ts`

**Interfaces:**
- Produces: `Design.source: 'image' | 'blank'`；測試用 `makeBlankDesign(cols?: number, rows?: number, overrides?: Partial<Design>): Design`，預設 40 × 40，唯一尺寸 id 是 `'s'`，線和密度沿用 `makeDesign`。

- [ ] **Step 1: 寫失敗的測試**

`chart.test.ts`（`white` 沿用檔內的測試圖片，沒有就建立 1 × 1 白圖）：

```ts
describe('a blank chart', () => {
  test('is all background, whatever the picture', () => {
    const { grid, layout } = buildChart(makeBlankDesign(41, 30), white, 's');
    expect([grid.cols, grid.rows]).toEqual([41, 30]);
    expect(new Set(grid.cells)).toEqual(new Set([0]));
    expect(layout).toMatchObject({ motifCols: 41, motifRows: 30, originCol: 0, originRow: 0, oddMargin: false, overflow: false });
  });
  test('can be painted', () => {
    const d = setCells(makeBlankDesign(), 's', [{ col: 3, row: 4 }], 1);
    expect(buildChart(d, white, 's').grid.cells[4 * 40 + 3]).toBe(1);
  });
});
```

`projectFile.test.ts`：

```ts
test('a blank project survives a round trip', () => {
  const p = makeProject({ design: makeBlankDesign() });
  expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p });
});
```

在既有的「files made before…」測試中也刪除 `d.source`。在拒絕清單加上：未知的 `source`（`'xx'`）、圖片作品的 `imageDataUrl` 為 `''`、`source: 'blank'` 但 `mode: 'fixed'`（`imageDataUrl` 設為 `''`）。

- [ ] **Step 2:** 跑 `npx vitest run src/core/chart.test.ts src/core/projectFile.test.ts`，預期新測試失敗。
- [ ] **Step 3: 實作**
  - `makeBlankDesign`：`source: 'blank'`、`mode: 'scale'`、`imageDataUrl: ''`、`imageAspect: 1`、`motif: { baseSizeId: 's', widthCm: 1, topCm: 0, offsetXCm: 0 }`，公分為 `針數 × 10 ÷ 密度`。
  - `layoutMotif`：空白作品直接回傳整張織片，如測試所示。
  - `rasterizeMotif`：空白作品不讀圖片，回傳填滿 `backgroundIndex` 的格子。
  - `upgradeProject`：`source` 預設 `'image'`。
  - `isDesign`：圖片作品維持現有的 `data:image/` 檢查；空白作品要求 `imageDataUrl === ''` 且 `mode === 'scale'`。
  - `makeDesign` 和 `newProject` 加上 `source: 'image'`。
- [ ] **Step 4:** 跑 `npm run typecheck` 和 `npm test`，預期全部通過。
- [ ] **Step 5:** 提交 `Add blank charts to the project data`。

### Task 2: 改大小和密度

**Files:**
- Create: `src/core/blank.ts`、`src/core/blank.test.ts`

**Interfaces:**
- Consumes: Task 1 的 `source`、`makeBlankDesign`；`gridSize`、`stitchById`。
- Produces:
  - `resizeBlank(design: Design, sizeId: string, cols: number, rows: number): Design`
  - `setBlankGauge(design: Design, gauge: Gauge): Design`
  - `cutsDrawing(before: Design, after: Design): boolean`

- [ ] **Step 1: 寫失敗的測試**

```ts
const at = (col: number, row: number) => ({ col, row });
const counts = (d: Design) => { const { cols, rows } = gridSize(d.sizes[0], d.gauge); return [cols, rows]; };
/** 40 x 40，第 10 欄第 20 列附近各有一種標記 */
const drawn = () => {
  let d = applyInk(makeBlankDesign(), 's', [at(10, 20)], { kind: 'yarn', index: 1 });
  d = applyInk(d, 's', [at(11, 20)], { kind: 'none' });
  d = applyInk(d, 's', [at(12, 20)], { kind: 'stitch', id: 'purl' });
  return toggleHighlight(d, 's', [at(13, 20)]);
};
const chart = (d: Design) => buildChart(d, white, 's');

test('new rows go on top and new stitches on the left', () => {
  const { grid, stitches, highlight } = chart(resizeBlank(drawn(), 's', 45, 50));
  expect([grid.cols, grid.rows]).toEqual([45, 50]);
  expect(grid.cells[30 * 45 + 15]).toBe(1);
  expect(grid.cells[30 * 45 + 16]).toBe(NO_STITCH);
  expect(stitches).toEqual([{ col: 17, row: 30, id: 'purl' }]);
  expect(highlight![30 * 45 + 18]).toBe(1);
});
test('making it smaller cuts the top and the left', () => {
  const { grid, stitches } = chart(resizeBlank(drawn(), 's', 30, 20));
  expect(grid.cells[0]).toBe(1);
  expect(stitches).toEqual([{ col: 2, row: 0, id: 'purl' }]);
});
test('a cable that is cut in part is removed', () => {
  const d = applyInk(makeBlankDesign(), 's', [at(0, 5)], { kind: 'stitch', id: CABLE });
  const after = resizeBlank(d, 's', 39, 40);
  expect(chart(after).stitches).toEqual([]);
  expect(cutsDrawing(d, after)).toBe(true);
});
test('other sizes are left alone', () => {
  const d = drawn();
  d.sizes.push({ ...d.sizes[0], id: 'm', name: 'M' });
  const painted = applyInk(d, 'm', [at(1, 1)], { kind: 'yarn', index: 1 });
  const after = resizeBlank(painted, 's', 50, 50);
  expect(after.sizes[1]).toEqual(painted.sizes[1]);
  expect(after.edits.m).toEqual(painted.edits.m);
});
test.each([[17, 23], [20, 28], [33.3, 41.7]])('a gauge of %d x %d keeps every count', (stitchesPer10cm, rowsPer10cm) => {
  const d = resizeBlank(drawn(), 's', 137, 211);
  const after = setBlankGauge(d, { stitchesPer10cm, rowsPer10cm });
  expect(counts(after)).toEqual([137, 211]);
  expect(chart(after).grid).toEqual(chart(d).grid);
});
```

`CABLE` 是 `'c22l'`（寬 4 針）。

`cutsDrawing` 的案例（逐項斷言）：

| 變更 | 結果 |
|---|---|
| `drawn()` 改成 45 × 50 | `false` |
| `drawn()` 改成 30 × 20（剛好都留下） | `false` |
| 只有一格別的線色，被切掉 | `true` |
| 只有一格「沒有針」，被切掉 | `true` |
| 只有一個針法符號，被切掉 | `true` |
| 只切到塗成底色的格子 | `false` |
| 只切到高亮 | `false` |
| 刪除整個畫過的尺寸 | `false` |

- [ ] **Step 2:** 跑 `npx vitest run src/core/blank.test.ts`，預期因為沒有 `./blank` 而失敗。
- [ ] **Step 3: 實作三個函式**
  - `resizeBlank`：公分改為 `針數 × 10 ÷ 密度`；該尺寸的 `edits`、`shapes`、`stitches`、`highlights` 都平移 `新 − 舊`，平移後列或欄小於 0 的標記丟掉，各層記錄的大小改成新的。
  - `setBlankGauge`：先用舊密度算出每個尺寸的針數和行數，再用新密度換算公分；不動任何標記。
  - `cutsDrawing`：只比對前後都存在的尺寸。`before` 的標記落在被切掉的上方列或左方欄就算；`edits` 裡等於 `before.backgroundIndex` 的格子和 `highlights` 不算。
- [ ] **Step 4:** 跑 `npm run typecheck` 和 `npm test`，預期全部通過。
- [ ] **Step 5:** 提交 `Resize blank charts without losing the drawing`。

### Task 3: 切掉內容前先詢問

**Files:**
- Modify: `src/ui/editorState.ts`、`src/ui/DesignView.tsx`（詢問視窗）
- Test: `src/ui/editorState.test.ts`

**Interfaces:**
- Consumes: `cutsDrawing`、`resizeBlank`。
- Produces: `EditorState.pending: { design: Design; staleKeys: string[]; reason: 'convert' | 'cut' } | null`。

- [ ] **Step 1: 寫失敗的測試**，以 `makeBlankDesign()` 加一格第 0 列的線色 1 為起點：
  - 改成 40 × 50：直接套用，`pending` 是 `null`；按一次復原，設計和起點 `toEqual`。
  - 改成 40 × 39：`project` 不變，`pending.reason` 是 `'cut'`；`confirmPending` 後為 39 行，`previousDesign` 等於起點；接著 `undo` 也等於起點。
  - 改成 40 × 39 後 `cancelPending`：狀態等於起點。
  - 進度 12 行時改成 40 × 50：進度仍是 12。
  - 既有的圖片作品詢問：`pending.reason` 是 `'convert'`。
- [ ] **Step 2:** 跑 `npx vitest run src/ui/editorState.test.ts`，預期失敗。
- [ ] **Step 3: 實作**
  - `applyDesign`：`source` 是 `'blank'` 且 `cutsDrawing(project.design, action.design)` 時，設定 `reason: 'cut'`、`staleKeys: []`。其餘照舊，`reason: 'convert'`。`confirmPending` 不用改。
  - `DesignView` 在 `'cut'` 時：`aria-label` 是「會切掉畫過的部分」；內文「改小後，上方或左邊有畫過的部分會被切掉。目前的版本會保留，之後可以還原。」；確認按鈕「切掉」。`'convert'` 的文字不變。
- [ ] **Step 4:** 跑 `npm run typecheck` 和 `npm test`，預期全部通過。
- [ ] **Step 5:** 提交 `Ask before cutting off drawn parts`。

### Task 4: 開新的空白織圖

**Files:**
- Create: `src/ui/BlankForm.tsx`、`src/ui/BlankForm.test.tsx`、`src/ui/NewProject.tsx`
- Modify: `src/ui/image.ts`、`src/ui/App.tsx`、`src/ui/EditorPage.tsx`、`src/ui/ProjectList.tsx`

**Interfaces:**
- Produces:
  - `newBlankProject(name: string, cols: number, rows: number, gauge: Gauge): Project`，放在 `image.ts`，和 `newProject` 共用預設值。
  - `BlankForm({ onDone, onCancel }: { onDone(name: string, cols: number, rows: number, gauge: Gauge): Promise<void>; onCancel(): void })`
  - `NewProject({ onSave, onCancel }: { onSave(project: Project): Promise<void>; onCancel(): void })`

- [ ] **Step 1: 寫失敗的測試**（`BlankForm.test.tsx`，jsdom）
  - 直接按「開始畫」：`onDone` 收到 `('未命名作品', 40, 40, { stitchesPer10cm: 20, rowsPer10cm: 28 })`。
  - 預設顯示「約 20 × 14.3 cm」；針數改成 60 後顯示「約 30 × 14.3 cm」。
  - 針數分別輸入 `0`、`3.5`、`501`，行數輸入 `801`，直接按「開始畫」：出現 `alert`，`onDone` 沒被呼叫。
  - `onDone` 被拒絕：出現「無法存取瀏覽器的儲存空間。請確認不是無痕模式，且裝置還有空間」，名稱和針數還在，按鈕可以再按。
  - `newBlankProject('麻花', 41, 30, { stitchesPer10cm: 17, rowsPer10cm: 23 })`：`gridSize` 得到 41 × 30；一個尺寸、一個線；`parseProject(serializeProject(p)).ok` 是 `true`。
- [ ] **Step 2:** 跑 `npx vitest run src/ui/BlankForm.test.tsx`，預期失敗。
- [ ] **Step 3: 實作**
  - 標籤：「作品名稱」「針數」「行數」「10 cm 針數」「10 cm 行數」；按鈕「取消」「開始畫」。數字用 `NumberField`。
  - 針數和行數的錯誤：「請輸入 1 到 500 的整數」「請輸入 1 到 800 的整數」。
  - `NumberField` 不會把無效值往上傳，所以按「開始畫」時若表單內有 `[aria-invalid="true"]` 的欄位，就把焦點移過去並停止。
  - 尺寸名稱「尺寸 1」；線名「線 A」、顏色 `[245, 240, 230]`、`matchColor: null`、`symbol: ''`；其餘欄位照 `makeBlankDesign`。
  - `NewProject`：最上面是 `role="group"`、`aria-label="開始方式"` 的「從圖片開始」「空白織圖」，預設前者並顯示原本的 `ImageImport`。`App` 的 `#new` 改用它，`onSave` 儲存後前往作品。
  - `EditorPage`：空白作品不解碼圖片，改傳固定的 1 × 1 白色 `RgbaImage`，也不顯示「載入圖片中」。常數放在模組層級，避免每次重算。`useImage` 改為接受 `string | null`，`null` 時不解碼。
  - `ProjectList` 的空白提示改成「還沒有作品。按「新作品」，從圖片或空白織圖開始。」
- [ ] **Step 4:** 跑 `npm run typecheck` 和 `npm test`，預期全部通過。
- [ ] **Step 5:** 提交 `Start a project from a blank chart`。

### Task 5: 空白作品的設定

**Files:**
- Modify: `src/ui/SettingsPanel.tsx`、`src/ui/YarnPanel.tsx`、`src/ui/DesignView.tsx`
- Test: `src/ui/SettingsPanel.test.tsx`

**Interfaces:**
- Consumes: `resizeBlank`、`setBlankGauge`。

- [ ] **Step 1: 寫失敗的測試**，用 `makeBlankDesign()`：
  - 尺寸區有「針數」「行數」，沒有「寬」「高」「基準尺寸」；顯示「約 20 × 14.3 cm」。
  - 針數改成 60：`onChange` 收到的設計 `toEqual(resizeBlank(design, 's', 60, 40))`。
  - 針數輸入 `501` 或 `3.5`：出現 `alert`，`onChange` 沒被呼叫。
  - 10 cm 針數改成 17：收到的設計 `toEqual(setBlankGauge(design, { stitchesPer10cm: 17, rowsPer10cm: 28 }))`。
  - 沒有「圖案」標題，也沒有「更換圖片」「依線色重新對色」「重新自動選色」。
  - 兩個尺寸時可以刪除第一個，`motif.baseSizeId` 改指向留下的尺寸；只剩一個時不能刪。
  - 圖片作品的既有測試不改，照樣通過。
- [ ] **Step 2:** 跑 `npx vitest run src/ui/SettingsPanel.test.tsx`，預期失敗。
- [ ] **Step 3: 實作**
  - 針數、行數的錯誤文字和 Task 4 相同；共用一個驗證函式，放在 `src/ui/BlankForm.tsx` 匯出：`countError(max: number): (v: number) => string | null`。
  - `YarnPanel` 的說明在空白作品改成「改線色只會換顏色，不會動到格子。新增的線可以用畫筆畫上去。」
  - `DesignView` 在空白作品不顯示「圖案 … 針 × … 行」。
- [ ] **Step 4:** 跑 `npm run typecheck` 和 `npm test`，預期全部通過。
- [ ] **Step 5:** 提交 `Show stitch counts in blank chart settings`。

### Task 6: 瀏覽器測試和文件

**Files:**
- Create: `e2e/blank.spec.ts`
- Modify: `README.md`、`docs/guide.md`、`docs/architecture.md`、`docs/decisions.md`、`docs/issue.md`、`docs/todo.md`、`docs/changelog.md`、兩份空白織圖文件的狀態

- [ ] **Step 1: 寫瀏覽器測試**
  - 電腦：建立 30 × 20 的空白織圖 → 放一個麻花 → 行數改成 30 → 仍顯示「用到的針法」→ 等「已儲存」後重新載入，內容和「織片 30 針 × 30 行」都還在。
  - 電腦：在最上面一列畫一格線色後把行數改小 → 出現詢問 → 按「取消」後行數不變 → 再改一次並按「切掉」→ 行數變小。
  - 手機（390 × 844）：建立空白織圖 → 進入「照著織」並顯示「第 1 行／共 40 行」；表單和設計頁都不能左右捲動。
- [ ] **Step 2:** 跑 `npx playwright test e2e/blank.spec.ts`。功能已在前面完成，預期通過；失敗就先修程式，不放寬測試。
- [ ] **Step 3: 更新文件**
  - `guide.md`：加上「空白織圖」一節，說明新行加在上方、新針加在左邊、改密度不改針數。
  - `issue.md`：刪掉「開新作品一定要先選圖片」；「針數改變時會先詢問再清掉」註明只限圖片作品。
  - `todo.md`：移除空白織圖，加到 `changelog.md`。
  - `decisions.md`：加上「改大小時保留已經畫的」（使用者決定）和「不塞假圖片」。
  - `architecture.md`：加上 `source`、`core/blank.ts`，以及空白作品改大小時各層會平移。
  - `README.md`：`docs/superpowers/` 改為「各功能的設計和實作計畫」。
- [ ] **Step 4:** 同時跑 `npm run typecheck`、`npm test`、`npm run e2e`，再跑 `npm run build`，預期全部通過。截圖檢查電腦和手機的新作品畫面。
- [ ] **Step 5:** 提交 `Test and document blank charts`。
