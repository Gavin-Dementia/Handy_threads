# 開發說明

## 指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 開發伺服器，同一個 Wi-Fi 的手機也能連 |
| `npm test` | 單元和元件測試 |
| `npm run e2e` | 瀏覽器測試，需要已安裝 Chrome，使用 4183 埠 |
| `npm run typecheck` | 型別檢查 |
| `npm run build` | 產生正式版到 `dist/` |

提交前四項都要通過：`typecheck`、`test`、`e2e`、`build`。

## 做法

- 先寫會失敗的測試，再寫程式。
- 在分支上做，不直接改 `main`。
- 介面文字一律用繁體中文。
- `.superpowers/` 放截圖和暫存腳本，不會提交。

## 常見的修改

### 新增針法

1. 在 `src/core/stitches.ts` 加一筆：id、中文名稱、縮寫、說明、寬度和圖形。圖形畫在每針 100 × 100 的方框裡。
2. 有左右之分的，用 `mirror` 互相指向。
3. 俄式、日式有自己的畫法時，加到 `russian.ts`、`japanese.ts`。沒加會自動沿用。
4. 用掉和做出的針數不同時，加到 `stitchLoops.ts`；反面行要換成別的針時，加到 `wrongSide.ts`。
5. 文字織法的名稱或別名和縮寫不同時，加到 `notations.ts`。鉤針的針法放在 `crochet.ts`。
6. 跑 `npm test`。測試會檢查同一套裡沒有兩個看起來一樣的符號，以及每種寫法寫出去再讀回來都一樣。
7. 更新 [symbols.md](symbols.md)。

已發布的 id 不要改，作品檔靠它辨認針法。

### 新增作品欄位

1. 在 `src/core/types.ts` 加欄位。
2. 在 `src/core/projectFile.ts` 的 `upgradeProject` 補預設值，並在 `isDesign` 加檢查。
3. 在 `src/ui/image.ts` 的 `newProject` 和 `src/core/testing.ts` 補上初始值。

### 使用第三方圖形

先確認授權允許公開發布，再加到 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。

`docs/superpowers/` 是各功能的設計和實作計畫，完成後只作歷史紀錄，不再更新。

## 更新文件

| 發生什麼 | 改哪裡 |
|---|---|
| 做完一項 | 從 `todo.md` 移到 `changelog.md` |
| 發現問題 | 加到 `issue.md` |
| 操作方式變了 | `guide.md` 或 `symbols.md` |
| 做了取捨 | `decisions.md` |
| 檔案或資料結構變了 | `architecture.md` |
