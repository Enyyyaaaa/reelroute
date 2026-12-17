"use client";

import { useState } from "react";
import {
  FileImage,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  X,
  AlertCircle,
} from "lucide-react";
import type { PlaceCategory } from "@/types/travel";

interface QuickImportModalProps {
  roomCode: string;
  nickname: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export default function QuickImportModal({
  roomCode,
  nickname,
  onClose,
  onSuccess,
}: QuickImportModalProps) {
  const [tab, setTab] = useState<"ai" | "manual">("ai");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Manual place form
  const [name, setName] = useState("");
  const [category, setCategory] = useState<PlaceCategory>("cafe");
  const [address, setAddress] = useState("");
  const [highlights, setHighlights] = useState("");
  const [recommendReason, setRecommendReason] = useState("");

  async function handleAiImport(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!text.trim() && !file) {
      setError("請貼上 IG / Threads 連結或文案，或上傳貼文截圖 / 短片。");
      return;
    }

    setLoading(true);
    try {
      let res: Response;
      if (file) {
        const form = new FormData();
        form.append("text", text.trim());
        form.append("added_by", nickname);
        form.append("file", file);
        res = await fetch(`/api/trips/${roomCode}/places/import`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/trips/${roomCode}/places/import`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: text.trim(),
            added_by: nickname,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "AI 解析失敗，請再試一次。");
        return;
      }

      const addedCount = data.added?.length || 0;
      const mergedCount = data.merged?.length || 0;
      onSuccess(
        `AI 解析完成！新增 ${addedCount} 個地點${
          mergedCount > 0 ? `，合併 ${mergedCount} 個重複推薦` : ""
        }`
      );
      onClose();
    } catch {
      setError("網路錯誤，請稍後再試。");
    } finally {
      setLoading(false);
    }
  }

  async function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("請輸入地點名稱。");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/trips/${roomCode}/places`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category,
          address: address.trim() || null,
          highlights: highlights.trim(),
          recommend_reason: recommendReason.trim(),
          added_by: nickname,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "新增失敗。");
        return;
      }
      onSuccess(`已新增「${name.trim()}」至景點池！`);
      onClose();
    } catch {
      setError("新增失敗，請稍後再試。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[2000] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-3xl border border-[#E7E5DE] shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7E5DE] flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-base">
            <Sparkles className="w-4 h-4 text-[#E05A47]" />
            匯入旅遊地點
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#F5F3EE] text-[#6B685F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4F2EC] mb-5">
            <button
              type="button"
              onClick={() => {
                setTab("ai");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "ai"
                  ? "bg-white text-[#1C1B18] shadow-2xs"
                  : "text-[#6B685F]"
              }`}
            >
              ✨ AI 自動解析（連結/截圖/短片）
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("manual");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "manual"
                  ? "bg-white text-[#1C1B18] shadow-2xs"
                  : "text-[#6B685F]"
              }`}
            >
              ✏️ 手動輸入地點
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {tab === "ai" ? (
            <form onSubmit={handleAiImport} className="space-y-4">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#57534E] mb-1.5">
                  <Link2 className="w-3.5 h-3.5" />
                  貼上 Threads / IG 連結，或直接貼上推薦貼文文案
                </label>
                <textarea
                  rows={4}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="例如：貼上 Threads 貼文連結，或是直接複製貼文內文「這次去東京最推表參道的 Koffee Mameya 和澀谷的焦糖布丁咖啡廳，週二公休記得避開！」"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:border-[#E05A47] text-sm"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#57534E] mb-1.5">
                  <FileImage className="w-3.5 h-3.5" />
                  上傳貼文截圖或短影片（選填，支援 JPG / PNG / MP4）
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-xl border-2 border-dashed border-[#D6D3CB] hover:border-[#E05A47] bg-[#FAFAF7] cursor-pointer transition text-xs text-[#6B685F]">
                  <input
                    type="file"
                    accept="image/*,video/mp4,video/quicktime"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                  {file ? (
                    <span className="font-semibold text-[#1C1B18]">
                      已選擇：{file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)
                    </span>
                  ) : (
                    <span>點擊選擇截圖或短影片（Gemini 多模態直接辨識）</span>
                  )}
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#E05A47] hover:bg-[#C94B39] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Gemini AI 解析與地圖定位中...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    交給 AI 自動整理入庫
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleManualAdd} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    地點名稱 *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例：Koffee Mameya"
                    className="w-full px-3 py-2 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1">
                    分類
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as PlaceCategory)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] text-sm"
                  >
                    <option value="attraction">🗺️ 景點</option>
                    <option value="restaurant">🍽️ 餐廳</option>
                    <option value="cafe">☕ 咖啡廳</option>
                    <option value="shopping">🛍️ 購物</option>
                    <option value="hotel">🏨 住宿</option>
                    <option value="other">📍 其他</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  地址或區域（選填，協助定位）
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="例：表參道 / 澀谷區神宮前"
                  className="w-full px-3 py-2 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  特色亮點
                </label>
                <input
                  type="text"
                  value={highlights}
                  onChange={(e) => setHighlights(e.target.value)}
                  placeholder="例：手沖精品咖啡、一對一選豆體驗"
                  className="w-full px-3 py-2 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  推薦原因
                </label>
                <input
                  type="text"
                  value={recommendReason}
                  onChange={(e) => setRecommendReason(e.target.value)}
                  placeholder="例：IG Reels 超多人推的必喝名單"
                  className="w-full px-3 py-2 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                加入景點池
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
