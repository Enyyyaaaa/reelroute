# Impeccable 日常使用備忘

> **前綴提醒**：多數 Coding Agent 使用 `/impeccable`；若在 Codex 環境請改用 `$impeccable`。

## 一、安裝與建檔（每個專案一次）

1. **安裝 / 更新**
   - 安裝：`npx impeccable install`（選目標工具後重開）
   - 更新：`npx impeccable update`
2. **建立專案脈絡**
   - `/impeccable init` → 產出 `PRODUCT.md`（受眾、核心任務、必須保留的內容與限制）
   - `/impeccable document` → 產出 `DESIGN.md`（既有配色、字體、元件與版面規則；純毛胚可跳過）

---

## 二、日常改版迴圈（每次鎖定 1 頁或 1 區塊）

- [ ] **先講邊界**：指定要改哪個檔案，以及哪些配色／文案／結構不能動。
- [ ] **先診斷**：跑 `/impeccable critique <頁面>`，挑出你認同的 2–3 個問題就好。
- [ ] **局部精修**：
  - 修間距、字級、按鈕與細節：`/impeccable polish <頁面>`
  - 修區塊比例、網格與擁擠感：`/impeccable layout <頁面>`
  - 修標題與內文字體階層：`/impeccable typeset <頁面>`
  - 調整視覺張力（太花／太平）：`/impeccable quieter <頁面>` 或 `bolder`
- [ ] **雙視窗驗收**：打開瀏覽器檢查桌機版與手機窄螢幕，確認主流程可完成、無破版或溢位。
- [ ] **核對與版控**：檢視 `git diff`，滿意的留著、改歪的局部退回。
- [ ] **規則回填**：若有新定下來的視覺規則，順手更新 `DESIGN.md`。

---

## 三、交件 / Demo 前安檢

- [ ] 跑 `/impeccable audit <頁面>`（檢查 RWD、對比度、無障礙與實作細節）。
- [ ] 確認沒有誤刪任何核心資訊或改動既有品牌／頁面命名。
- [ ] 確認 `PRODUCT.md` / `DESIGN.md` 與目前畫面一致。

---

## 四、常用指令句型範例

- **初始化脈絡**
  > `/impeccable init`（補充：「主要給規劃出遊或行前速查的讀者使用，請保留雜誌雙欄感與單一主題色，不要改成行銷 Landing Page。」）
- **診斷現有頁面**
  > `/impeccable critique html/index.html`
- **精修但不推翻架構**
  > `/impeccable polish html/index.html — 保留現有配色與所有行程資訊，只改善留白、字級階層與卡片對齊。`
- **出貨前檢查**
  > `/impeccable audit html/index.html`