# 模式切換 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> 已完成，保留作歷史紀錄。

**Goal:** 把設計畫面分成圖片、上色、針法、外形四個模式，選取類操作由共用的一層處理。

**Architecture:** `src/core/area.ts` 取代 `clip.ts`，用一個介面描述每種內容的讀、寫、清除和鏡像，複製、移動、翻轉都建立在它上面。`EditorPage` 決定目前的模式和每個模式的顯示方式，`DesignView` 依模式決定工具、筆觸和右側面板。

**Tech Stack:** TypeScript（strict）、React、Vite、Vitest、Testing Library、Playwright

**Spec:** `docs/superpowers/specs/2026-12-22-design-modes-design.md`

## Global Constraints

- 介面文字一律繁體中文。`src/core/` 只能引用同資料夾。
- 作品檔格式不變。
- 操作只改目前模式的內容。
- 電腦版頁面本身不捲動；手機不能左右捲動。
- 每個 Task 提交前，`typecheck`、`test`、`e2e` 同時跑，全部要通過（Task 1 不含 `e2e`）。

## Review Focus

1. 只框到麻花的一半就移動或翻轉：那個麻花留在原地，不會被刪掉（Task 1）。
2. 框選後切換模式：選取和「點一下貼上」都要取消，不能把顏色貼到針法（Task 2）。
3. 選取範圍含有領口：顏色只處理看得到的格子（Task 1）。
4. 手機上「顯示」選單打開時不能超出畫面，按外面會關閉（Task 2）。
5. 空白織圖不能進入「圖片」模式（Task 2）。

---

### Task 1: 共用的複製、移動、翻轉

**Files:** Create `src/core/area.ts`、`src/core/area.test.ts`；Delete `src/core/clip.ts`、`src/core/clip.test.ts`（案例搬到新測試）；Modify `src/ui/DesignView.tsx`、`src/core/blank.test.ts` 的引用。

**Interfaces — Produces:**

```ts
export type Layer = 'color' | 'stitch' | 'shape';
export type Direction = 'horizontal' | 'vertical';
export interface Clip { layer: Layer; cols: number; rows: number; items: { col: number; row: number; mark: number | string }[] }
export function copyArea(layer: Layer, chart: Pick<Chart, 'grid' | 'stitches'>, a: CellPosition, b: CellPosition): Clip
export function flipClip(clip: Clip, direction: Direction): Clip
export function pasteClip(design: Design, sizeId: string, clip: Clip, at: CellPosition): Design
/** 只清掉 clip 裡有的東西 */
export function eraseClip(design: Design, sizeId: string, clip: Clip, at: CellPosition): Design
export function canFlip(layer: Layer, direction: Direction): boolean   // 只有針法的上下翻轉是 false
```

- [x] **Step 1: 寫失敗的測試**：任何拖曳方向都能複製；顏色兩個方向翻轉；貼上時略過沒有針的格子和超出織片的部分；清掉顏色後變回底色；針法只複製完整框到的麻花；移動針法不動顏色，也不刪掉只框到一半的麻花；針法左右翻轉後位置對稱且 `c22l` 變 `c22r`；外形的移動和翻轉不動顏色。
- [x] **Step 2:** 跑 `npx vitest run src/core/area.test.ts`，預期因缺少模組而失敗。
- [x] **Step 3:** 實作。寫入一律經由現有的 `setCells`、`applyInk`，不另寫一套規則。
- [x] **Step 4:** 跑 `typecheck` 和 `test`，預期通過。
- [x] **Step 5:** 提交 `Share copy, move and flip between colours, stitches and shapes`。

### Task 2: 模式畫面

**Files:** Create `src/ui/modes.ts`、`src/ui/DisplayMenu.tsx`、`src/ui/PicturePanel.tsx`、`src/ui/WholeProject.tsx`；Modify `EditorPage.tsx`、`DesignView.tsx`、`SettingsPanel.tsx`、`YarnPanel.tsx`、`SymbolPanel.tsx`、`StitchPicker.tsx`、`styles.css`；Test `e2e/modes.spec.ts`、`src/ui/SettingsPanel.test.tsx`，其他 e2e 改用新的位置。

**Interfaces:**
- `modes.ts`：`type Mode = 'picture' | 'color' | 'stitch' | 'shape'`；`MODES: [Mode, string][]`；`TOOLS: Record<Mode, [Tool, string][]>`；`LAYERS: Record<Mode, Layer | null>`；`DEFAULT_VIEWS: Record<Mode, View>`；`modesFor(design): Mode[]`。
- `PicturePanel({ design, image, onChange, onReplaceImage })`：原本 `SettingsPanel` 的「圖案」和 `YarnPanel` 的對色、自動選色。
- `WholeProject`：`<details>`，摘要是「整件作品　N 針 × N 行」。
- `DisplayMenu`：按鈕「顯示：格子」，面板 `role="group"`、名稱「顯示設定」；按 Esc 或外面關閉。

- [x] **Step 1: 寫失敗的測試**（`e2e/modes.spec.ts`）：
  - 四個模式各自只出現規格表裡的工具；空白織圖沒有「圖片」。
  - 在針法模式複製麻花：麻花變兩個，線色針數不變；左右翻轉後名稱變成對稱的針法；沒有「上下翻轉」。
  - 在上色模式移動有麻花的一塊：麻花留在原地。
  - 框選後換模式：選取動作消失；「點一下貼上」也取消。
  - 上色改成「成品預覽」，到針法是「符號」，回上色仍是「成品預覽」，中間經過「照著織」也一樣。
  - 顯示選單可用 Esc 和按外面關閉；手機上打開不會左右捲動。
- [x] **Step 2:** 跑 `npx playwright test e2e/modes.spec.ts`，預期失敗。
- [x] **Step 3:** 依規格實作，再把既有 e2e 改成先進入對應的模式。既有斷言不能放寬。
- [x] **Step 4:** 全部檢查通過，並截圖檢查電腦和手機的四個模式。
- [x] **Step 5:** 提交 `Split the design view into modes`。

### Task 3: 文件

- [x] 更新 `guide.md`、`symbols.md`、`architecture.md`、`decisions.md`、`todo.md`、`changelog.md`、`issue.md`；第二步「圖塊」列入 `todo.md`。
- [x] 跑 `npm run build` 和全部檢查，提交 `Document design modes`。
