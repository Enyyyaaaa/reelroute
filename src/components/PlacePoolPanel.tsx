"use client";

import { useState } from "react";
import {
  Clock,
  Crosshair,
  ExternalLink,
  MessageSquare,
  Pencil,
  Send,
  Star,
  ThumbsUp,
  Trash2,
  MapPin,
  Search,
} from "lucide-react";
import {
  CATEGORY_META,
  DAY_OF_WEEK_LABELS,
  type DayOfWeek,
  type Place,
  type PlaceCategory,
  type SourceType,
} from "@/types/travel";

const ALL_DAYS: DayOfWeek[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const SOURCE_LABELS: Record<SourceType, string> = {
  ig_reel: "IG Reel",
  ig_post: "IG 貼文",
  threads: "Threads",
  muse: "Meta Muse",
  web_manual: "網頁匯入",
};

interface PlacePoolPanelProps {
  places: Place[];
  selectedPlaceId: string | null;
  relocatingPlaceId: string | null;
  nickname: string;
  onSelectPlace: (placeId: string) => void;
  onStartRelocate: (placeId: string | null) => void;
  onUpdatePlace: (placeId: string, patch: Record<string, unknown>) => Promise<void>;
  onDeletePlace: (placeId: string) => Promise<void>;
  onAddComment: (placeId: string, content: string) => Promise<void>;
}

export default function PlacePoolPanel({
  places,
  selectedPlaceId,
  relocatingPlaceId,
  onSelectPlace,
  onStartRelocate,
  onUpdatePlace,
  onDeletePlace,
  onAddComment,
}: PlacePoolPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | "all">(
    "all"
  );
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [commentOpenId, setCommentOpenId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");

  // Inline edit state
  const [editClosedDays, setEditClosedDays] = useState<DayOfWeek[]>([]);
  const [editStayMins, setEditStayMins] = useState(90);
  const [editDefaultHours, setEditDefaultHours] = useState("");

  const filtered = places.filter((p) => {
    if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.highlights.toLowerCase().includes(q) ||
        (p.address || "").toLowerCase().includes(q) ||
        p.added_by.toLowerCase().includes(q)
      );
    }
    return true;
  });

  function beginEdit(place: Place) {
    setEditingId(place.id);
    setEditClosedDays(place.closed_days || []);
    setEditStayMins(place.stay_duration_mins || 90);
    const firstHour = Object.values(place.opening_hours || {}).find(
      (v) => v && v.toLowerCase() !== "closed"
    );
    setEditDefaultHours(firstHour || "");
  }

  async function saveEdit(place: Place) {
    const openingHours: Record<string, string> = { ...(place.opening_hours || {}) };
    if (editDefaultHours.trim()) {
      for (const d of ALL_DAYS) {
        openingHours[d] = editClosedDays.includes(d)
          ? "closed"
          : editDefaultHours.trim();
      }
    } else {
      for (const d of editClosedDays) {
        openingHours[d] = "closed";
      }
    }

    await onUpdatePlace(place.id, {
      closed_days: editClosedDays,
      stay_duration_mins: editStayMins,
      opening_hours: openingHours,
    });
    setEditingId(null);
  }

  function toggleClosedDay(day: DayOfWeek) {
    setEditClosedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search & Category Chips */}
      <div className="p-4 border-b border-[#E7E5DE] space-y-3 bg-white">
        <div className="relative">
          <Search className="w-4 h-4 text-[#A8A29E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋店名、區域、特色或推薦旅伴..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:border-[#E05A47] text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCategoryFilter("all")}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              categoryFilter === "all"
                ? "bg-[#1C1B18] text-white"
                : "bg-[#F4F2EC] text-[#57534E] hover:bg-[#E7E5DE]"
            }`}
          >
            全部 ({places.length})
          </button>
          {(Object.keys(CATEGORY_META) as PlaceCategory[]).map((cat) => {
            const count = places.filter((p) => p.category === cat).length;
            if (count === 0) return null;
            const meta = CATEGORY_META[cat];
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "text-white"
                    : "bg-[#F4F2EC] text-[#57534E] hover:bg-[#E7E5DE]"
                }`}
                style={active ? { backgroundColor: meta.color } : undefined}
              >
                {meta.emoji} {meta.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Place Cards List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-14 px-4 bg-white rounded-2xl border border-dashed border-[#D6D3CB]">
            <div className="text-3xl mb-2">✈️</div>
            <p className="font-semibold text-sm text-[#1C1B18]">
              {places.length === 0 ? "景點池還是空的！" : "找不到符合條件的地點"}
            </p>
            <p className="text-xs text-[#6B685F] mt-1 leading-relaxed">
              點擊右上角「IG Bot / Muse」綁定後直接分享 IG Reels，或按「快速匯入」貼上連結與截圖。
            </p>
          </div>
        ) : (
          filtered.map((place) => {
            const meta = CATEGORY_META[place.category] || CATEGORY_META.other;
            const isSelected = selectedPlaceId === place.id;
            const isEditing = editingId === place.id;
            const isRelocating = relocatingPlaceId === place.id;
            const comments = place.comments || [];
            const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              place.name + (place.address ? " " + place.address : "")
            )}`;

            const sampleHours = Object.values(place.opening_hours || {}).find(
              (v) => v && v.toLowerCase() !== "closed"
            );

            return (
              <div
                key={place.id}
                onClick={() => onSelectPlace(place.id)}
                className={`rounded-2xl bg-white border p-4 transition cursor-pointer ${
                  isSelected
                    ? "border-[#E05A47] ring-2 ring-[#E05A47]/15 shadow-sm"
                    : "border-[#E7E5DE] hover:border-[#D6D3CB]"
                }`}
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: meta.bg, color: meta.color }}
                      >
                        {meta.emoji} {meta.label}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F4F2EC] text-[#6B685F]">
                        {SOURCE_LABELS[place.source_type]}
                      </span>
                      {place.geo_precision === "approximate" && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                          約略定位
                        </span>
                      )}
                      {place.geo_precision === "unlocated" && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                          尚未定位
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-[#1C1B18] leading-snug">
                      {place.name}
                    </h3>
                  </div>

                  {/* Must-Go & Vote buttons */}
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      title="標記為必去"
                      onClick={() =>
                        onUpdatePlace(place.id, { must_go: !place.must_go })
                      }
                      className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                        place.must_go
                          ? "bg-amber-50 border-amber-300 text-amber-600"
                          : "border-[#E7E5DE] text-[#A8A29E] hover:text-amber-600"
                      }`}
                    >
                      <Star
                        className="w-3.5 h-3.5"
                        fill={place.must_go ? "currentColor" : "none"}
                      />
                    </button>
                    <button
                      title="我也要去 (+1)"
                      onClick={() =>
                        onUpdatePlace(place.id, { increment_vote: true })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E7E5DE] hover:border-[#0F766E] hover:text-[#0F766E] text-xs font-semibold text-[#57534E] cursor-pointer"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      {place.votes}
                    </button>
                  </div>
                </div>

                {/* Highlights & Recommend Reason */}
                {(place.highlights || place.recommend_reason) && (
                  <div className="mt-2.5 space-y-1 text-xs text-[#44403C] leading-relaxed">
                    {place.highlights && <p>{place.highlights}</p>}
                    {place.recommend_reason && (
                      <p className="text-[#0F766E] bg-[#F0FDFA] px-2.5 py-1.5 rounded-lg">
                        💡 {place.recommend_reason}
                      </p>
                    )}
                  </div>
                )}

                {/* Meta Row: Address, Hours, Closed Days */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B685F]">
                  {place.address && (
                    <span className="inline-flex items-center gap-1 max-w-full truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{place.address}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    停留約 {place.stay_duration_mins} 分
                    {sampleHours ? ` · ${sampleHours}` : ""}
                  </span>
                  {place.closed_days && place.closed_days.length > 0 && (
                    <span className="font-semibold text-red-600">
                      公休：
                      {place.closed_days
                        .map((d) => DAY_OF_WEEK_LABELS[d])
                        .join("、")}
                    </span>
                  )}
                </div>

                {/* Footer Action Row */}
                <div
                  className="mt-3 pt-2.5 border-t border-[#F4F2EC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78716C]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span>推薦人：{place.added_by}</span>
                  <div className="flex items-center gap-2">
                    <a
                      href={gmapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline font-medium"
                    >
                      Google Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      onClick={() =>
                        onStartRelocate(isRelocating ? null : place.id)
                      }
                      className={`inline-flex items-center gap-0.5 font-medium cursor-pointer ${
                        isRelocating
                          ? "text-[#E05A47] font-bold"
                          : "hover:text-[#1C1B18]"
                      }`}
                    >
                      <Crosshair className="w-3 h-3" />
                      {isRelocating ? "取消定位" : "微調座標"}
                    </button>
                    <button
                      onClick={() =>
                        isEditing ? setEditingId(null) : beginEdit(place)
                      }
                      className="inline-flex items-center gap-0.5 hover:text-[#1C1B18] font-medium cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      營業/公休
                    </button>
                    <button
                      onClick={() =>
                        setCommentOpenId(
                          commentOpenId === place.id ? null : place.id
                        )
                      }
                      className="inline-flex items-center gap-0.5 hover:text-[#1C1B18] font-medium cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3" />
                      {comments.length}
                    </button>
                    <button
                      title="刪除地點"
                      onClick={() => onDeletePlace(place.id)}
                      className="text-[#A8A29E] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline Edit Panel (Hours & Closed Days) */}
                {isEditing && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 p-3 rounded-xl bg-[#FAFAF7] border border-[#E7E5DE] space-y-2.5 text-xs"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-[#57534E] mb-1">
                          一般營業時間
                        </label>
                        <input
                          type="text"
                          value={editDefaultHours}
                          onChange={(e) => setEditDefaultHours(e.target.value)}
                          placeholder="例：10:00-19:00"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#57534E] mb-1">
                          建議停留（分鐘）
                        </label>
                        <input
                          type="number"
                          min={15}
                          max={360}
                          step={15}
                          value={editStayMins}
                          onChange={(e) =>
                            setEditStayMins(Number(e.target.value) || 60)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#57534E] mb-1">
                        點選公休日（AI 排程會自動避開）
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {ALL_DAYS.map((day) => {
                          const closed = editClosedDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => toggleClosedDay(day)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                                closed
                                  ? "bg-red-50 border-red-300 text-red-700"
                                  : "bg-white border-[#E7E5DE] text-[#57534E]"
                              }`}
                            >
                              {DAY_OF_WEEK_LABELS[day]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1 rounded-lg text-[#6B685F] hover:bg-[#E7E5DE] cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(place)}
                        className="px-3 py-1 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer"
                      >
                        儲存變更
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Comments Drawer */}
                {commentOpenId === place.id && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 p-3 rounded-xl bg-[#FAFAF7] border border-[#E7E5DE] space-y-2 text-xs"
                  >
                    {comments.length === 0 ? (
                      <p className="text-[#A8A29E]">尚無留言，來討論看看吧！</p>
                    ) : (
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {comments.map((c) => (
                          <div key={c.id} className="text-[#44403C]">
                            <span className="font-semibold text-[#1C1B18]">
                              {c.author_name}：
                            </span>
                            {c.content}
                          </div>
                        ))}
                      </div>
                    )}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!commentDraft.trim()) return;
                        const textToSend = commentDraft.trim();
                        setCommentDraft("");
                        await onAddComment(place.id, textToSend);
                      }}
                      className="flex gap-1.5 pt-1"
                    >
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="留一句備忘（例如：這家要先訂位！）"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded-lg bg-[#1C1B18] text-white cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
