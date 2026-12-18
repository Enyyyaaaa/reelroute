"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "https://your-app.vercel.app";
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="integration-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[2000] bg-[#1C1B18]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="animate-dialog-enter bg-white w-full max-w-xl rounded-3xl border border-[#E5E1D8] shadow-[0_24px_60px_rgba(28,27,24,0.22)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E1D8] flex items-center justify-between">
          <h2
            id="integration-modal-title"
            className="font-bold text-base text-[#181816] flex items-center gap-2"
          >
            <Instagram className="w-4 h-4 text-[#DF4C2C]" />
            連結 IG Chatbot 與 Meta Muse
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-1.5 rounded-lg hover:bg-[#F4F1EA] text-[#545049] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4F1EA]">
            <button
              type="button"
              onClick={() => setTab("ig")}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === "ig"
                  ? "bg-white text-[#1C1B18] shadow-[0_1px_4px_rgba(28,27,24,0.08)]"
                  : "text-[#545049] hover:text-[#1C1B18]"
              }`}
            >
              <Instagram className="w-3.5 h-3.5 text-[#DF4C2C]" />
              IG DM Chatbot
            </button>
            <button
              type="button"
              onClick={() => setTab("muse")}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === "muse"
                  ? "bg-white text-[#181816] shadow-[0_1px_4px_rgba(24,24,22,0.08)]"
                  : "text-[#4E4B44] hover:text-[#181816]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00853E]" />
              Meta Muse 批次匯入
            </button>
          </div>

          {tab === "ig" ? (
            <div className="space-y-4">
              <p className="text-sm text-[#545049] leading-relaxed">
                把這一行綁定指令私訊給你的{" "}
                <strong className="text-[#1C1B18]">IG 旅遊小幫手帳號</strong>
                ，之後滑到任何 IG Reels 按紙飛機分享給它，AI 就會自動整理並釘上「
                {tripTitle}」的地圖。
              </p>

              <div className="p-4 rounded-2xl bg-[#FFF0E8]/70 border border-[#F9C9B6] flex items-center justify-between gap-3">
                <code className="font-mono tabular-nums text-sm font-bold text-[#C83E20]">
                  {bindCommand}
                </code>
                <button
                  type="button"
                  onClick={() => copy(bindCommand, "bind")}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-semibold transition cursor-pointer"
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

              <div className="rounded-2xl bg-[#F4F1EA]/80 p-4 text-xs text-[#545049] space-y-2">
                <div className="font-semibold text-[#1C1B18]">
                  支援的私訊互動方式
                </div>
                <ul className="list-disc pl-4 space-y-1.5 leading-relaxed">
                  <li>
                    滑到 IG Reels 直接按紙飛機分享給 Bot（AI 分析畫面字幕與旁白）
                  </li>
                  <li>
                    Threads 貼文請按「複製連結」貼給 Bot，或直接傳貼文截圖
                  </li>
                  <li>
                    多趟旅程切換：私訊傳送{" "}
                    <code className="font-mono font-semibold text-[#1C1B18]">
                      切換 房間碼
                    </code>
                  </li>
                  <li>
                    查詢目前綁定狀態：私訊傳送{" "}
                    <code className="font-mono font-semibold text-[#1C1B18]">
                      狀態
                    </code>
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-[#545049] leading-relaxed">
                本平台提供標準{" "}
                <strong className="text-[#1C1B18]">OpenAPI 3.1 規格</strong>
                。在 Meta Muse 對話中建立自訂連接器，即可一次把 IG
                「珍藏」裡累積的旅遊 Reels 批次匯入這趟旅程。
              </p>

              <div>
                <div className="text-xs font-semibold text-[#545049] mb-1.5">
                  OpenAPI 規格網址
                </div>
                <div className="p-3 rounded-xl bg-[#E6F6EC]/60 border border-[#B7E4C9] flex items-center justify-between gap-2">
                  <code className="font-mono text-xs text-[#006E33] truncate">
                    {openApiUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => copy(openApiUrl, "openapi")}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-semibold transition cursor-pointer"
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
                  <span className="text-xs font-semibold text-[#545049] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#D94F3D]" />
                    直接貼給 Meta Muse 的指令範本
                  </span>
                  <button
                    type="button"
                    onClick={() => copy(musePrompt, "musePrompt")}
                    className="text-xs font-semibold text-[#D94F3D] hover:underline underline-offset-2 cursor-pointer"
                  >
                    {copiedKey === "musePrompt" ? "已複製" : "複製範本"}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-[#FAF9F5] border border-[#E5E1D8] text-xs text-[#44403C] whitespace-pre-wrap leading-relaxed font-sans">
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
