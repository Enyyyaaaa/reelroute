# ReelRoute 智慧旅遊規劃平台 — 零成本快速設定指南（全程免綁信用卡）

照著以下 5 個步驟做完，約 **20～30 分鐘** 就能讓整個系統（網頁平台＋互動地圖＋AI 排程＋IG DM Chatbot＋Meta Muse OpenAPI）正式在網路上運作！

---

## Step 1：建立 Supabase 免費資料庫（3 分鐘）

1. 前往 [supabase.com](https://supabase.com/) 用 GitHub 免費登入並建立新專案（Free Plan）。
2. 左側選單進入 **SQL Editor** → 點 **New query**。
3. 複製本專案 `supabase/schema.sql` 的全部內容貼上並點 **Run**，確認 5 張資料表建立成功。
4. 到左側 **Project Settings → API** 記下 3 個值：
   * `Project URL` → 對應 `NEXT_PUBLIC_SUPABASE_URL`
   * `anon public` key → 對應 `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   * `service_role` key（點 Reveal 顯示）→ 對應 `SUPABASE_SERVICE_ROLE_KEY`

---

## Step 2：取得 Google Gemini 免費 API Key（1 分鐘）

1. 前往 [aistudio.google.com/apikey](https://aistudio.google.com/apikey)。
2. 點 **Create API key**（免綁信用卡，直接使用免費額度）。
3. 複製金鑰 → 對應 `GEMINI_API_KEY`。

---

## Step 3：本機測試 & 部署至 Vercel 取得公開 HTTPS 網址（5 分鐘）

### 本機啟動
```bash
cp .env.example .env.local
# 編輯 .env.local 填入 Step 1 與 Step 2 的金鑰
npm install
npm run dev
```
打開 `http://localhost:3000` 即可測試建立旅程房間、網頁快速匯入（貼文字/截圖）、互動地圖與 AI 排程！

### 部署到 Vercel（給 IG Webhook 與 Meta Muse 用）
1. 將本專案推到你的 GitHub repository。
2. 前往 [vercel.com](https://vercel.com/) 匯入該 GitHub 專案。
3. 在 Vercel 的 **Environment Variables** 貼上 `.env.local` 裡的所有環境變數，並將 `NEXT_PUBLIC_APP_URL` 設為 Vercel 分配給你的正式網址（例如 `https://reelroute-xxx.vercel.app`）。
4. 點 **Deploy** 完成部署。

---

## Step 4：設定 Instagram DM Chatbot（Development Mode 免審核！約 10 分鐘）

1. **準備 IG 專業帳號（Bot 帳號）**：
   * 在手機打開你的 IG 小帳 → 設定 → **帳號類型與工具** → 免費切換為「**專業帳號（創作者或商業）**」。
   * 在 IG 設定 → **訊息與限時動態回覆 → 訊息控制項** → 開啟「**允許存取訊息（Allow access to messages）**」。
2. **建立 Meta Developer App**：
   * 前往 [developers.facebook.com](https://developers.facebook.com/) → **我的應用程式 → 建立應用程式**。
   * 類型選擇 **商業（Business）**，建立完成後保持在 **開發中（Development Mode）**（免公開審核！）。
3. **使用「API setup with Unified login」（Meta 新版應用程式專用）**：
   * Meta 已將新應用程式的「含有 Instagram 登入的 API 設定」改為 **API setup with Unified login**（統一登入），**不需綁定 Facebook 粉專**，但需要先連結一個免費的 **商家資產管理組合（Business Portfolio）**：
     * 在 **使用案例 → 自訂 → Instagram API → API setup with Unified login** 頁面上，若看到提示就點 **+ Business portfolio** 連結（或免費新建一個）。
     * 接著在「**1. 設定應用程式**」點擊 **建立新設定**（系統會自動勾選 `instagram_basic`、`instagram_manage_messages` 等權限並設定為永不過期的系統用戶存取權杖 SUAT）。
4. **加入測試人員（最關鍵，沒加收不到真實 DM！）**：
   * 到左側 **應用程式角色 → 角色（Roles）** → 新增 **Instagram 測試人員（Instagram Testers）**：
     * 把「**你的 Bot IG 專業帳號**」與「**你平常滑 Reels 的個人 IG 帳號（以及旅伴帳號）**」都加進去。
   * 用那些 IG 帳號登入網頁版或手機 IG → **設定 → 網站權限 → 應用程式和網站 → 測試人員邀請** → 點「**接受**」。
5. **產生存取權杖（Access Token）**：
   * **方式 A（在 Unified Login 頁面產生）**：在 **API setup with Unified login** 下方的「產生存取權杖 / 測試帳號」區塊幫 Bot IG 專業帳號點 **Generate Token**（若頁面上只有 OAuth 登入網址，請看方式 B）。
   * **方式 B（透過 Meta 企業管理平台產生永久系統用戶權杖 SUAT，最穩定）**：
     1. 前往 [business.facebook.com/settings/system-users](https://business.facebook.com/settings/system-users)（選擇剛剛綁定的商家資產管理組合）。
     2. 先在左側 **帳號 → Instagram 帳號** 確認你的 Bot IG 專業帳號已加入此商家資產管理組合。
     3. 回到 **使用者 → 系統工作人員（System Users）** → 建立一個系統工作人員（角色選管理員）→ 點 **指派資產**，把你的 **Meta App** 與 **Bot IG 帳號** 指派給它。
     4. 點 **產生新權杖（Generate Token）** → 選你的 App → 勾選 `instagram_basic` 與 `instagram_manage_messages` → 複製這組 `EAA...` 開頭的永久權杖！
   * 把權杖填入 Vercel 環境變數 `IG_ACCESS_TOKEN`（程式會自動偵測 `EAA...` 並改走新版 `graph.facebook.com/{ig-account-id}/messages`，同時也相容舊版 `IG...` 權杖），並可選擇填入「應用程式設定 → 基本資料」的 `IG_APP_SECRET`，最後重新 Redeploy Vercel。
6. **設定 Webhook 訂閱 `messages`**：
   * 在同一個 **API setup with Unified login** 頁面往下捲找到 **設定 Webhook（Configure Webhooks）**（或左側 **Webhooks → Instagram**）：
     * **回呼網址（Callback URL）**：`https://你的專案.vercel.app/api/webhooks/instagram`
     * **驗證權杖（Verify Token）**：填入你在環境變數設的 `IG_WEBHOOK_VERIFY_TOKEN`（預設 `reelroute_verify_2026`）
   * 點「驗證並儲存」，接著在欄位清單把 **`messages`** 的訂閱開關打開！
   * 若驗證成功但傳 DM 沒收到事件，確認在頁面上已把 Bot IG 帳號的 Webhook 訂閱開關打開（或用 `IG_ACCESS_TOKEN` 呼叫一次 `POST https://graph.facebook.com/v22.0/{BOT_IG_ACCOUNT_ID}/subscribed_apps?subscribed_fields=messages`）。
7. **開始使用**：
   * 用個人 IG 帳號私訊 Bot 帳號傳送：`綁定 你的6碼房間碼 你的暱稱`（例如 `綁定 TYO482 小明`）。
   * 收到「✅ 成功綁定」後，去滑任何一則旅遊 IG Reel → 按紙飛機分享給 Bot → 約 10 秒就會收到 AI 整理好的卡片並自動出現在地圖上！

---

## Step 5（加分亮點）：串接 Meta Muse 批次匯入 IG 珍藏

1. 進入你的旅程房間頁，點右上角 **「IG Bot / Muse」** → 切換到 **Meta Muse** 分頁。
2. 複製 OpenAPI 網址（`https://你的專案.vercel.app/api/openapi.json`）與現成的指令範本。
3. 打開台灣剛上線的 **Meta Muse App**（或 `muse.ai`），把指令貼給 Muse，即可請它把你 IG「珍藏」裡累積的旅遊 Reels 一次整理並透過 `batchImportPlaces` 批次寫入你的多人旅程空間！
