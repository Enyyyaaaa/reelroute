"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  FileImage,
  Link2,
  Loader2,
  PencilLine,
  Plus,
  Sparkles,
  Trash2,
  X,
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

  const [name, setName] = useState("");
  const [category, setCategory] = useState<PlaceCategory | "auto">("auto");
  const [address, setAddress] = useState("");
  const [highlights, setHighlights] = useState("");
  const [recommendReason, setRecommendReason] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loading, onClose]);

  async function handleAiImport(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!text.trim() && !file) {
      setError("請貼上 IG / Threads 連結或貼文文案，或上傳截圖與短片。");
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
        setError(data.error || "AI 解析失敗，請改貼貼文文案或上傳截圖再試。");
        return;
      }

      const addedCount = data.added?.length || 0;
      const mergedCount = data.merged?.length || 0;
      onSuccess(
        `AI 解析完成：新增 ${addedCount} 個地點${
          mergedCount > 0 ? `，合併 ${mergedCount} 筆重複推薦` : ""
        }`
      );
      onClose();
    } catch {
      setError("網路連線異常，請稍後再試。");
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
        setError(data.error || "新增地點失敗。");
        return;
      }
      onSuccess(`已新增「${name.trim()}」至景點池`);
      onClose();
    } catch {
      setError("新增失敗，請稍後再試。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
      className="fixed inset-0 z-[2000] bg-[#1C1B18]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="animate-dialog-enter bg-white w-full max-w-lg rounded-3xl border border-[#E5E1D8] shadow-[0_24px_60px_rgba(28,27,24,0.22)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E1D8] flex items-center justify-between">
          <h2
            id="import-modal-title"
            className="font-bold text-base text-[#181816] flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[#00853E]" />
            匯入旅遊地點
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="關閉視窗"
            className="p-1.5 rounded-lg hover:bg-[#F4F1EA] text-[#545049] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4F1EA] mb-5">
            <button
              type="button"
              onClick={() => {
                setTab("ai");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === "ai"
                  ? "bg-white text-[#1C1B18] shadow-[0_1px_4px_rgba(28,27,24,0.08)]"
                  : "text-[#545049] hover:text-[#1C1B18]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#00853E]" />
              AI 自動解析
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("manual");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === "manual"
                  ? "bg-white text-[#181816] shadow-[0_1px_4px_rgba(24,24,22,0.08)]"
                  : "text-[#4E4B44] hover:text-[#181816]"
              }`}
            >
              <PencilLine className="w-3.5 h-3.5 text-[#DF4C2C]" />
              手動新增地點
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {tab === "ai" ? (
            <form onSubmit={handleAiImport} className="space-y-4">
              <div>
                <label
                  htmlFor="ai-import-text"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#545049] mb-1.5"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  貼上 Threads / IG 連結，或直接複製貼文內文
                </label>
                <textarea
                  id="ai-import-text"
                  rows={4}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="例如：貼上 Threads 連結，或直接貼文「這次去東京最推表參道 Koffee Mameya 和澀谷的昭和布丁咖啡廳，週二公休記得避開！」"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm text-[#1C1B18] placeholder:text-[#78736A] transition"
                />
              </div>

              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#545049] mb-1.5">
                  <FileImage className="w-3.5 h-3.5" />
                  上傳貼文截圖或短片（選填，JPG / PNG / MP4）
                </span>
                {file ? (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border border-[#D94F3D]/40 bg-[#FEF6F4] text-xs">
                    <span className="font-semibold text-[#1C1B18] truncate">
                      {file.name}（{(file.size / 1024 / 1024).toFixed(1)} MB）
                    </span>
                    <button
                      type="button"
                      onClick={() => setFile(null)}
                      aria-label="移除檔案"
                      className="p-1 rounded-md text-[#545049] hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 px-4 py-4 rounded-xl border-2 border-dashed border-[#D4CFC3] hover:border-[#D94F3D] bg-[#FAF9F5] cursor-pointer transition text-xs font-medium text-[#545049]">
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/quicktime"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                    <FileImage className="w-4 h-4 text-[#6B665D]" />
                    <span>選擇截圖或短影片，交給 Gemini 多模態辨識</span>
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#00853E] hover:bg-[#006E33] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-[0_6px_16px_rgba(0,133,62,0.22)] cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Gemini AI 解析與地圖定位中...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    自動整理並加入景點池
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleManualAdd} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label
                    htmlFor="manual-name"
                    className="block text-xs font-semibold text-[#545049] mb-1"
                  >
                    地點名稱 <span className="text-[#D94F3D]">*</span>
                  </label>
                  <input
                    id="manual-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="例：Koffee Mameya"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#0F766E] text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-cat"
                    className="block text-xs font-semibold text-[#545049] mb-1"
                  >
                    分類
                  </label>
                  <select
                    id="manual-cat"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as PlaceCategory | "auto")
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#00853E] text-sm"
                  >
                    <option value="auto">自動判斷</option>
                    <option value="attraction">景點</option>
                    <option value="restaurant">餐廳</option>
                    <option value="cafe">咖啡廳</option>
                    <option value="shopping">購物</option>
                    <option value="hotel">住宿</option>
                    <option value="other">其他</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="manual-addr"
                  className="block text-xs font-semibold text-[#545049] mb-1"
                >
                  地址或區域（選填，協助定位）
                </label>
                <input
                  id="manual-addr"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="例：表參道 / 澀谷區神宮前"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#0F766E] text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-highlights"
                  className="block text-xs font-semibold text-[#545049] mb-1"
                >
                  特色亮點
                </label>
                <input
                  id="manual-highlights"
                  type="text"
                  value={highlights}
                  onChange={(e) => setHighlights(e.target.value)}
                  placeholder="例：手沖精品咖啡、一對一選豆體驗"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#0F766E] text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-reason"
                  className="block text-xs font-semibold text-[#545049] mb-1"
                >
                  推薦原因
                </label>
                <input
                  id="manual-reason"
                  type="text"
                  value={recommendReason}
                  onChange={(e) => setRecommendReason(e.target.value)}
                  placeholder="例：IG Reels 超多人推的必喝名單"
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#0F766E] text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#DF4C2C] hover:bg-[#C43C1E] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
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
