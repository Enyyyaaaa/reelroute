"use client";

import { useState } from "react";
import {
  Clock,
  Crosshair,
  ExternalLink,
  Flame,
  Instagram,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  ThumbsUp,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import {
  CATEGORY_META,
  DAY_OF_WEEK_LABELS,
  type DayOfWeek,
  type Place,
  type PlaceCategory,
  type SourceType,
} from "@/types/travel";
import { CategoryIcon, SourceIcon } from "@/components/CategoryIcon";
import { PuppyReelIllustration } from "@/components/CuteDogIcons";
import {
  parsePlaceSummary,
  type SpecialTagTone,
} from "@/lib/place-summary";

const TAG_TONE_STYLES: Record<
  SpecialTagTone,
  { bg: string; border: string; text: string }
> = {
  seasonal: {
    bg: "bg-[#FDF0F6]",
    border: "border-[#F4C4D8]",
    text: "text-[#9E2659]",
  },
  limited: {
    bg: "bg-[#FFF0E8]",
    border: "border-[#F9C9B6]",
    text: "text-[#C83E20]",
  },
  queue: {
    bg: "bg-[#FFF2D6]",
    border: "border-[#F5D38E]",
    text: "text-[#935100]",
  },
  time: {
    bg: "bg-[#E6F6EC]",
    border: "border-[#B7E4C9]",
    text: "text-[#006E33]",
  },
};

function SpecialTagIcon({ tone }: { tone: SpecialTagTone }) {
  switch (tone) {
    case "seasonal":
      return <Sparkles className="w-3 h-3 shrink-0" />;
    case "limited":
      return <Flame className="w-3 h-3 shrink-0" />;
    case "queue":
      return <Ticket className="w-3 h-3 shrink-0" />;
    default:
      return <Clock className="w-3 h-3 shrink-0" />;
  }
}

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
  onUpdatePlace: (
    placeId: string,
    patch: Record<string, unknown>
  ) => Promise<void>;
  onDeletePlace: (placeId: string) => Promise<void>;
  onAddComment: (placeId: string, content: string) => Promise<void>;
  onOpenImport: () => void;
  onOpenIntegration: () => void;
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
  onOpenImport,
  onOpenIntegration,
}: PlacePoolPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | "all">(
    "all"
  );
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [commentOpenId, setCommentOpenId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editCategory, setEditCategory] = useState<PlaceCategory>("attraction");
  const [editAddress, setEditAddress] = useState("");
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
    setConfirmDeleteId(null);
    setEditCategory(place.category || "attraction");
    setEditAddress(place.address || "");
    setEditClosedDays(place.closed_days || []);
    setEditStayMins(place.stay_duration_mins || 90);
    const firstHour = Object.values(place.opening_hours || {}).find(
      (v) => v && v.toLowerCase() !== "closed"
    );
    setEditDefaultHours(firstHour || "");
  }

  async function saveEdit(place: Place) {
    const openingHours: Record<string, string> = {
      ...(place.opening_hours || {}),
    };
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
      category: editCategory,
      address: editAddress.trim() || null,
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
      {/* Search & Category Filters */}
      <div className="p-4 border-b border-[#E5E1D8] space-y-3 bg-white">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B665D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋店名、區域或推薦人..."
            aria-label="搜尋景點池"
            className="w-full pl-9 pr-8 py-2 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-xs text-[#181816] placeholder:text-[#78736A] transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清除搜尋"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#6B665D] hover:text-[#1C1B18] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold tabular-nums transition cursor-pointer ${
              categoryFilter === "all"
                ? "bg-[#1C1B18] text-white"
                : "bg-[#F4F1EA] text-[#545049] hover:bg-[#E5E1D8]"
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
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold tabular-nums transition cursor-pointer ${
                  active
                    ? "text-white"
                    : "bg-[#F4F1EA] text-[#545049] hover:bg-[#E5E1D8]"
                }`}
                style={active ? { backgroundColor: meta.color } : undefined}
              >
                <CategoryIcon category={cat} className="w-3 h-3" />
                {meta.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Place Cards */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-10 px-5 bg-white rounded-3xl border border-dashed border-[#D4CFC3] space-y-3.5">
            <PuppyReelIllustration className="w-28 h-24 mx-auto" />
            <div>
              <p className="font-bold text-sm text-[#181816]">
                {places.length === 0 ? "景點池還空空的" : "找不到符合的地點"}
              </p>
              <p className="text-xs text-[#4E4B44] mt-1">
                {places.length === 0
                  ? "傳一則 IG Reel 給小幫手，馬上自動收藏！"
                  : "試著清除關鍵字或切換回「全部」"}
              </p>
            </div>
            {places.length === 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenIntegration}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#F4C4D8] bg-[#FDF0F6] hover:bg-[#FCE3EE] text-[#9E2659] text-xs font-bold transition cursor-pointer"
                >
                  <Instagram className="w-3.5 h-3.5" />
                  綁定 IG Bot
                </button>
                <button
                  type="button"
                  onClick={onOpenImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-bold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  匯入地點
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategoryFilter("all");
                }}
                className="px-4 py-1.5 rounded-full bg-[#F3EFE8] hover:bg-[#E6E1D6] text-xs font-bold text-[#181816] cursor-pointer"
              >
                清除篩選
              </button>
            )}
          </div>
        ) : (
          filtered.map((place) => {
            const meta = CATEGORY_META[place.category] || CATEGORY_META.other;
            const isSelected = selectedPlaceId === place.id;
            const isEditing = editingId === place.id;
            const isRelocating = relocatingPlaceId === place.id;
            const isConfirmingDelete = confirmDeleteId === place.id;
            const comments = place.comments || [];
            const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              place.name + (place.address ? " " + place.address : "")
            )}`;

            const sampleHours = Object.values(place.opening_hours || {}).find(
              (v) => v && v.toLowerCase() !== "closed"
            );

            return (
              <article
                key={place.id}
                onClick={() => onSelectPlace(place.id)}
                className={`rounded-2xl bg-white border p-4 transition cursor-pointer ${
                  isSelected
                    ? "border-[#00853E] shadow-[0_6px_20px_rgba(0,133,62,0.12)]"
                    : "border-[#E6E1D6] hover:border-[#CFC9BC] hover:shadow-[0_4px_14px_rgba(24,24,22,0.05)]"
                }`}
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: meta.bg, color: meta.color }}
                      >
                        <CategoryIcon category={place.category} className="w-3 h-3" />
                        {meta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F4F1EA] text-[#545049]">
                        <SourceIcon source={place.source_type} />
                        {SOURCE_LABELS[place.source_type]}
                      </span>
                      {place.geo_precision === "approximate" && (
                        <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                          約略定位
                        </span>
                      )}
                      {place.geo_precision === "unlocated" && (
                        <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200">
                          尚未定位
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-[15px] text-[#1C1B18] leading-snug">
                      {place.name}
                    </h3>
                  </div>

                  {/* Must-Go & Vote Controls */}
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      title={place.must_go ? "取消必去標記" : "標記為必去"}
                      aria-label={place.must_go ? "取消必去標記" : "標記為必去"}
                      aria-pressed={place.must_go}
                      onClick={() =>
                        onUpdatePlace(place.id, { must_go: !place.must_go })
                      }
                      className={`p-2 rounded-xl border text-xs transition cursor-pointer ${
                        place.must_go
                          ? "bg-amber-50 border-amber-300 text-amber-700"
                          : "border-[#E5E1D8] text-[#6B665D] hover:text-amber-700 hover:border-amber-200"
                      }`}
                    >
                      <Star
                        className="w-3.5 h-3.5"
                        fill={place.must_go ? "currentColor" : "none"}
                      />
                    </button>
                    <button
                      type="button"
                      title="投一票：我也想去"
                      onClick={() =>
                        onUpdatePlace(place.id, { increment_vote: true })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#E6E1D6] hover:border-[#00853E] hover:text-[#00853E] text-xs font-semibold tabular-nums text-[#4E4B44] transition cursor-pointer"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      {place.votes}
                    </button>
                  </div>
                </div>

                {/* Deduplicated Special Highlight Badges (Seasonal / Limited / Queue / Time) + Concise Bullet List */}
                {(() => {
                  const { tags, bullets } = parsePlaceSummary(
                    place.highlights,
                    place.recommend_reason
                  );
                  if (tags.length === 0 && bullets.length === 0) return null;
                  return (
                    <div className="mt-2.5 space-y-2">
                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {tags.map((tag) => {
                            const s = TAG_TONE_STYLES[tag.tone];
                            return (
                              <span
                                key={tag.label}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${s.bg} ${s.border} ${s.text}`}
                              >
                                <SpecialTagIcon tone={tag.tone} />
                                {tag.label}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {bullets.length > 0 && (
                        <ul className="space-y-1 text-xs text-[#44403C] leading-snug">
                          {bullets.map((b, bi) => (
                            <li key={bi} className="flex items-start gap-1.5">
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[#00853E] shrink-0 mt-1.5"
                                aria-hidden="true"
                              />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })()}

                {/* Compact Key Meta Row: Stay Time, Hours, Closed Days */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F3EFE8] text-[#4E4B44] font-semibold tabular-nums">
                    <Clock className="w-3 h-3" />
                    {place.stay_duration_mins} 分
                    {sampleHours ? ` · ${sampleHours}` : ""}
                  </span>
                  {place.closed_days && place.closed_days.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-red-50 border border-red-200 font-bold text-red-700">
                      {place.closed_days
                        .map((d) => DAY_OF_WEEK_LABELS[d])
                        .join("、")}
                      公休
                    </span>
                  )}
                  {place.address && (
                    <span className="inline-flex items-start gap-1 text-[#545049] w-full pt-0.5 leading-snug">
                      <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-[#00853E]" />
                      <span className="break-words">{place.address}</span>
                    </span>
                  )}
                </div>

                {/* Clean Footer Action Row */}
                <div
                  className="mt-3 pt-2.5 border-t border-[#F3EFE8] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#68645B]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="font-semibold text-[#4E4B44]">
                    {place.added_by} 推
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={gmapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#00853E] hover:underline underline-offset-2 font-bold"
                    >
                      地圖
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onStartRelocate(isRelocating ? null : place.id)
                      }
                      className={`inline-flex items-center gap-0.5 font-semibold cursor-pointer transition ${
                        isRelocating
                          ? "text-[#DF4C2C] font-bold"
                          : "hover:text-[#181816]"
                      }`}
                    >
                      <Crosshair className="w-3 h-3" />
                      {isRelocating ? "取消" : "定位"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isEditing ? setEditingId(null) : beginEdit(place)
                      }
                      className={`inline-flex items-center gap-0.5 font-semibold cursor-pointer transition ${
                        isEditing
                          ? "text-[#00853E] font-bold"
                          : "hover:text-[#181816]"
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                      編輯
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCommentOpenId(
                          commentOpenId === place.id ? null : place.id
                        )
                      }
                      className="inline-flex items-center gap-1 hover:text-[#1C1B18] font-medium tabular-nums cursor-pointer transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {comments.length}
                    </button>

                    {/* Two-step inline delete confirmation (prevents accidental deletion) */}
                    {isConfirmingDelete ? (
                      <span className="inline-flex items-center gap-1.5 pl-1">
                        <button
                          type="button"
                          onClick={async () => {
                            setConfirmDeleteId(null);
                            await onDeletePlace(place.id);
                          }}
                          className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          確定刪除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 rounded-md text-[#545049] hover:bg-[#F4F1EA] text-[11px] font-medium cursor-pointer"
                        >
                          取消
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        title="刪除地點"
                        aria-label={`刪除 ${place.name}`}
                        onClick={() => setConfirmDeleteId(place.id)}
                        className="text-[#6B665D] hover:text-red-600 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Edit Panel (Category, Hours & Closed Days) */}
                {isEditing && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3 p-3.5 rounded-xl bg-[#FAF9F5] border border-[#E5E1D8] space-y-3 text-xs"
                  >
                    <div>
                      <label className="block font-semibold text-[#545049] mb-1.5">
                        地點分類
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(Object.keys(CATEGORY_META) as PlaceCategory[]).map(
                          (cat) => {
                            const cMeta = CATEGORY_META[cat];
                            const active = editCategory === cat;
                            return (
                              <button
                                key={cat}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setEditCategory(cat)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                                  active
                                    ? "text-white border-transparent"
                                    : "bg-white border-[#E5E1D8] text-[#545049] hover:border-[#CFC9BC]"
                                }`}
                                style={
                                  active
                                    ? { backgroundColor: cMeta.color }
                                    : undefined
                                }
                              >
                                <CategoryIcon category={cat} className="w-3 h-3" />
                                {cMeta.label}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold text-[#545049]">
                          地址（貼上地址儲存後將自動重新定位）
                        </label>
                        <a
                          href={gmapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#00853E] hover:underline"
                        >
                          去 Google Maps 複製
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                      <input
                        type="text"
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="例：700台南市中西區民族路二段212號"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs text-[#181816]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-[#545049] mb-1">
                          一般營業時間
                        </label>
                        <input
                          type="text"
                          value={editDefaultHours}
                          onChange={(e) => setEditDefaultHours(e.target.value)}
                          placeholder="例：10:00-19:00"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-[#545049] mb-1">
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
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-[#545049] mb-1.5">
                        點選公休日（AI 排程會自動避開）
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_DAYS.map((day) => {
                          const closed = editClosedDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              aria-pressed={closed}
                              onClick={() => toggleClosedDay(day)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                closed
                                  ? "bg-red-50 border-red-300 text-red-700"
                                  : "bg-white border-[#E5E1D8] text-[#545049] hover:border-[#CFC9BC]"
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
                        className="px-3 py-1.5 rounded-lg text-[#545049] hover:bg-[#E5E1D8] font-medium cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(place)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#00853E] hover:bg-[#006E33] text-white font-semibold cursor-pointer"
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
                    className="mt-3 p-3.5 rounded-xl bg-[#FAF9F5] border border-[#E5E1D8] space-y-2.5 text-xs"
                  >
                    {comments.length === 0 ? (
                      <p className="text-[#6B665D]">
                        尚無留言，寫下訂位提醒或想吃的招牌餐點吧。
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {comments.map((c) => (
                          <div key={c.id} className="text-[#44403C] leading-relaxed">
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
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs text-[#1C1B18] placeholder:text-[#78736A]"
                      />
                      <button
                        type="submit"
                        aria-label="送出留言"
                        className="px-3 py-1.5 rounded-lg bg-[#1C1B18] hover:bg-[#33312C] text-white transition cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
