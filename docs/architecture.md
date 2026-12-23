# 程式架構

TypeScript、React、Vite。織圖用 Canvas 繪製，圖片全程在裝置上處理，不上傳。

## 分工

| 資料夾 | 職責 | 規則 |
|---|---|---|
| `src/core/` | 針數、排版、轉格子、外形、針法、用線量 | 純計算，只能引用同資料夾，不碰畫面和瀏覽器 |
| `src/platform/` | 儲存和離線 | 只提供接口和實作 |
| `src/ui/` | 畫面。設計只在電腦上；手機（`usePhone.ts`）只有作品列表和「照著織」 | 不直接建立儲存，由 `src/main.tsx` 傳入 |
| `e2e/` | 瀏覽器測試 | |

`src/architecture.test.ts` 會檢查這些規則。

## 新增設計功能的原則

每個設計功能在動手前都要回答下面兩題，答案寫進那個功能的設計文件（`docs/superpowers/specs/`）。

**1. 要不要做成映射？** 映射是一張對照表：一邊是固定的代號，另一邊是各種呈現或寫法。

- 同一件事有兩種以上的寫法、畫法或名稱時，要做。作品只存代號，換一種寫法只換對照表，不改作品。
- 只有一種寫法，或需要計算才能得出結果時，不做，並寫下原因。
- 對照表裡沒有的項目要有明確的處理方式，例如沿用別套並標明，不能默默略過。
- 現有的例子：針法代號對應三套符號（`symbolSets.ts`）、五種文字寫法（`notations.ts`）、棒針和鉤針的差別（`craft.ts`）、圖片的顏色對應線（`Block.colors`）、文字對應語言（`language.ts`）。

**2. 能不能是單獨的模組？** 預設是可以，做不到時寫下原因。

- 計算放在 `src/core/` 自己的檔案，畫面放在 `src/ui/` 自己的檔案。
- 對照表只放資料，和使用它的程式分開。
- 其他部分只透過它公開的函式和型別使用它，不讀它的內部資料。
- 能單獨測試。拿掉它時，只需要改接上它的地方。

## 織圖怎麼算出來

圖片只在匯入或重新轉換時用到（`convert.ts`、`rasterize.ts`），轉成的格子存在圖塊裡。織圖本身不存，每次依序疊上去：

1. 底色。
2. `placements`：由下到上放上圖塊。每個擺放記錄用哪個版本、位置、鏡像和旋轉（`blocks.ts` 的 `stackBlocks`）。
3. `paint`：直接畫在織片上的顏色。
4. `shapes`：圖塊的缺針，再加上織片自己的（`blockParts.ts`）。沒有針的格子在格子資料裡是 255。圖塊的透明格是 254。
5. `stitches`：針法符號。圖塊的由下到上，最後是織片自己的，後面的取代前面的。碰到沒有針的格子就不顯示。
6. `highlights`：要描邊的格子。

這些都在 `chart.ts` 的 `buildChart`。給它圖塊版本的 id 而不是尺寸的 id，就會得到那個圖塊本身，所以編輯圖塊和編輯織片用同一套工具。

## 作品資料

型別在 `src/core/types.ts`。

- `pictures`：原圖。`blocks`：圖塊，每個圖塊有幾個版本（一個尺寸一個，加上自訂大小），格子用「顏色、連續幾格」的方式壓縮。
- `placements`：每個尺寸放了哪些圖塊。位置從右下角算起，單位是針和行。
- `paint`、`shapes`、`stitches`、`highlights`：每個尺寸一份，座標以織片左上角為原點；麻花只記最左邊那格。圖塊的針法和外形也放在 `stitches`、`shapes`，鍵是版本的 id。`shapes` 的 0 表示蓋過圖塊的缺針。織片大小改變時，由 `resize.ts` 一起平移，只丟掉被切掉的部分。
- `craft`：棒針或鉤針，沒有這一欄就是棒針。
- 第 0 列在最上面，但顯示給使用者的第 1 行在最下面。
- 作品檔是含圖片的單一 JSON。匯入時由 `projectFile.ts` 檢查。
- 目前是第 2 版格式。第 1 版的作品在打開時由 `oldProject.ts` 轉換，外觀每一格都不變；有修改才會存成新格式。圖片無法讀取時不打開，也不覆蓋。

## 主要檔案

| 檔案 | 內容 |
|---|---|
| `core/gauge.ts` | 針數、行數和 500 × 800 上限 |
| `core/blocks.ts` | 圖塊的格子、鏡像、旋轉和疊放 |
| `core/convert.ts` | 圖片轉成圖塊、重新轉換，圖片的顏色配線（`Block.colors` 記住選擇） |
| `core/placing.ts` | 擺放、移動、上下層、另存、套用排法 |
| `core/resize.ts` | 改尺寸和密度，並檢查會不會切掉內容 |
| `core/checks.ts`、`core/projectFile.ts`、`core/oldProject.ts` | 檢查作品檔、轉換舊作品 |
| `core/blockParts.ts` | 圖塊帶來的針法和外形 |
| `core/craft.ts`、`core/crochet.ts` | 棒針和鉤針的差別；鉤針的針法和圖形 |
| `core/stitchLoops.ts` | 每種針法用掉幾針、做出幾針 |
| `core/wrongSide.ts` | 反面行要織的針 |
| `core/notations.ts` | 五種文字寫法的名稱、句型和縮寫 |
| `core/writePattern.ts`、`core/readPattern.ts` | 織圖寫成文字、文字讀成織圖，兩者互不引用 |
| `core/patternBlock.ts` | 把讀到的織圖做成圖塊 |
| `core/colorClash.ts` | 找出針法和換色互相影響的地方 |
| `core/shapingCheck.ts` | 找出加減針符號和外形針數對不上的行 |
| `core/layers.ts` | 畫上顏色、外形、針法和高亮 |
| `core/cells.ts` | 直線、方形、圓形 |
| `core/area.ts` | 複製、移動、翻轉，顏色、針法和外形共用 |
| `core/stitches.ts` | 針法清單和美式圖形 |
| `core/russian.ts`、`core/japanese.ts` | 俄式和日式圖形 |
| `core/symbolSets.ts` | 依選的系統找出圖形 |
| `core/contrast.ts` | 格線和符號的對比計算 |
| `core/rows.ts` | 每行的說明、加減針和進度 |
| `core/yarn.ts` | 用線量和渡線 |
| `ui/ChartCanvas.tsx` | 織圖視窗：捲動、縮放、拖曳。畫布只有看得到的大小；`roam` 在四周留半個視窗的空位 |
| `ui/sidebars.ts` | 左右欄的開關，存在瀏覽器的 `localStorage`，不屬於作品 |
| `ui/drawChart.ts` | 畫織圖；畫面、PNG 和列印共用 |
| `ui/ChartCanvas.tsx` | 捲動、縮放和觸控 |
| `ui/EditorPage.tsx` | 目前的模式，以及每個模式的顯示方式 |
| `ui/modes.ts` | 每個模式有哪些工具、處理哪一種內容 |
| `ui/DesignView.tsx` | 四個設計模式的織圖和工具 |
| `ui/BlockPanel.tsx`、`ui/YarnPanel.tsx`、`ui/StitchPicker.tsx` | 圖片、上色、針法的設定 |
| `ui/Menu.tsx`、`ui/WholeProject.tsx`、`ui/DisplayMenu.tsx` | 上方的下拉選單，以及「整件作品」和「顯示」的內容 |
| `ui/Section.tsx` | 右欄可以收合的一段，收合狀態存在 `localStorage` |
| `ui/language.ts` | 語言轉換的預留，見 [todo.md](todo.md) |
| `ui/NewProject.tsx`、`ui/BlankForm.tsx` | 選擇從圖片或空白織圖開始 |
| `ui/KnitPage.tsx` | 照著織 |
| `ui/TextPage.tsx`、`ui/patternProblemText.ts` | 文字織法，以及讀不懂時的說明 |
| `ui/editorState.ts` | 上一步、下一步和確認 |
| `ui/useAutosave.ts` | 自動儲存，並避免兩個分頁互相覆蓋 |

## 複製、移動和翻轉

`area.ts` 只寫一次操作，每種內容提供一個 `Content`：怎麼讀、怎麼寫、怎麼清掉、佔幾格、鏡像後變成什麼。

- 移動是「清掉複製到的東西，再貼到新位置」；翻轉是「清掉，鏡像，再貼回原位」。
- 只處理完整落在範圍內的東西，所以框到一半的麻花不受影響。
- 要支援新的內容，在 `CONTENTS` 加一筆，並在 `modes.ts` 指定哪個模式使用。

## 換成離線版本

1. 實作 `src/platform/types.ts` 的 `OfflineSupport`。
2. 在 `src/main.tsx` 換掉 `VoidOfflineSupport`。

`core/` 和 `ui/` 不用改。離線功能需要 HTTPS。`src/architecture.test.ts` 目前禁止使用 Service Worker、螢幕常亮和 `crypto.randomUUID`，因為區域網路測試用不了；到時要放寬這條規則。
