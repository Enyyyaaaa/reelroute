"use client";

import { useState } from "react";
import { Check, Copy, Instagram, Sparkles, X } from "lucide-react";

interface IntegrationModalProps {
  roomCode: string;
  tripTitle: string;
  nickname: string;
  onClose: () => void;
}

export default function IntegrationModal({
  roomCode,
  tripTitle,
  nickname,
  onClose,
}: IntegrationModalProps) {
  const [tab, setTab] = useState<"ig" | "muse">("ig");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-app.vercel.app";
  const bindCommand = `綁定 ${roomCode} ${nickname || "旅伴"}`;
  const openApiUrl = `${origin}/api/openapi.json`;
  const musePrompt = `請幫我建立一個自訂連接器，OpenAPI 規格網址是：${openApiUrl}\n\n連上之後，請把我最近在 Instagram 珍藏與「${tripTitle}」相關的旅遊 Reels 與貼文整理成結構化地點清單，並呼叫 batchImportPlaces 匯入房間碼 ${roomCode}（added_by 填「${nickname || "旅伴"} via Muse」）。`;

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-0 z-[2000] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-xl rounded-3xl border border-[#E7E5DE] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7E5DE] flex items-center justify-between">
          <div className="font-bold text-base flex items-center gap-2">
            <Instagram className="w-4 h-4 text-[#E05A47]" />
            連結 IG Chatbot 與 Meta Muse
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F5F3EE] text-[#6B685F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4F2EC]">
            <button
              onClick={() => setTab("ig")}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "ig" ? "bg-white text-[#1C1B18] shadow-2xs" : "text-[#6B685F]"
              }`}
            >
              📱 IG DM Chatbot（滑 Reels 秒存）
            </button>
            <button
              onClick={() => setTab("muse")}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "muse"
                  ? "bg-white text-[#1C1B18] shadow-2xs"
                  : "text-[#6B685F]"
              }`}
            >
              ✨ Meta Muse（批次匯入 IG 珍藏）
            </button>
          </div>

          {tab === "ig" ? (
            <div className="space-y-4">
              <p className="text-sm text-[#57534E] leading-relaxed">
                把以下一行綁定指令私訊給你的 <strong>IG 旅遊小幫手帳號</strong>
                ，之後滑到任何 IG Reels 只要按紙飛機分享給它，AI
                就會自動整理並釘到【{tripTitle}】的地圖上！
              </p>

              <div className="p-4 rounded-2xl bg-[#FAFAF7] border border-[#E7E5DE] flex items-center justify-between gap-3">
                <code className="font-mono text-sm font-bold text-[#E05A47]">
                  {bindCommand}
                </code>
                <button
                  onClick={() => copy(bindCommand, "bind")}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C1B18] text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedKey === "bind" ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> 已複製
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> 複製指令
                    </>
                  )}
                </button>
              </div>

              <div className="rounded-2xl bg-[#F4F2EC]/70 p-4 text-xs text-[#57534E] space-y-2">
                <div className="font-semibold text-[#1C1B18]">支援的 IG 私訊操作：</div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>直接按 IG Reels 紙飛機「分享」傳給 Bot（AI 看字幕＋聽語音解析）</li>
                  <li>傳送貼文截圖或 Threads 貼文連結（可順便附註備忘）</li>
                  <li>
                    多趟旅程切換：傳送 <code className="font-mono">切換 房間碼</code>
                  </li>
                  <li>
                    查看目前綁定：傳送 <code className="font-mono">狀態</code>
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-[#57534E] leading-relaxed">
                本平台已內建標準 <strong>OpenAPI 3.1 規格</strong>。你可以直接在{" "}
                <strong>Meta Muse</strong> 對話中建立自訂連接器（Custom
                Connector），一次把 IG「珍藏」裡累積的旅遊 Reels 批次匯入這趟旅程！
              </p>

              <div>
                <div className="text-xs font-semibold text-[#57534E] mb-1.5">
                  OpenAPI 規格網址（部署到 Vercel 後為公開 HTTPS）
                </div>
                <div className="p-3 rounded-xl bg-[#FAFAF7] border border-[#E7E5DE] flex items-center justify-between gap-2">
                  <code className="font-mono text-xs text-[#0F766E] truncate">
                    {openApiUrl}
                  </code>
                  <button
                    onClick={() => copy(openApiUrl, "openapi")}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    {copiedKey === "openapi" ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> 已複製
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> 複製
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[#57534E] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#E05A47]" />
                    直接貼給 Meta Muse 的指令範本
                  </span>
                  <button
                    onClick={() => copy(musePrompt, "musePrompt")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E05A47] hover:underline cursor-pointer"
                  >
                    {copiedKey === "musePrompt" ? "已複製！" : "複製範本"}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-[#FAFAF7] border border-[#E7E5DE] text-xs text-[#44403C] whitespace-pre-wrap leading-relaxed font-sans">
                  {musePrompt}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
