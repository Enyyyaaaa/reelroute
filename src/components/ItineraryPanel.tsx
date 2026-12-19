"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Car,
  Check,
  Clock,
  Download,
  Footprints,
  Loader2,
  Lock,
  LockOpen,
  Minus,
  Navigation,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Star,
  Ticket,
  TrainFront,
  Trash2,
  X,
} from "lucide-react";
import {
  CATEGORY_META,
  DAY_COLORS,
  DAY_OF_WEEK_LABELS,
  type ItineraryItem,
  type Place,
  type ScheduleWarning,
  type Trip,
} from "@/types/travel";
import {
  getDateForTripDay,
  getDayOfWeekForTripDay,
  getTripDayCount,
  isCustomTimeBlock,
} from "@/lib/schedule-validator";
import { parsePlaceSummary } from "@/lib/place-summary";
import { CategoryIcon } from "@/components/CategoryIcon";
import { PuppyMapIllustration, PuppyMiniBadge } from "@/components/CuteDogIcons";

const CUSTOM_BLOCK_PRESETS = [
  "留空吃飯",
  "回飯店休息",
  "自由逛街",
  "交通移動",
];

const WARNING_BADGE: Record<ScheduleWarning["code"], string> = {
  closed_on_day: "公休衝突",
  outside_hours: "非營業時間",
  exceeds_day_end: "超出時間",
  unlocated: "尚未定位",
  overlap_locked: "預約撞期",
};

function shortDate(iso: string): string {
  const parts = iso.split("-");
  return parts.length === 3 ? `${Number(parts[1])}/${Number(parts[2])}` : iso;
}

export interface ReorderItemPayload {
  place_id: string;
  day_number: number;
  sort_order: number;
  ai_note?: string;
  is_locked?: boolean;
  start_time?: string;
  end_time?: string;
  preserve_time?: boolean;
}

interface ItineraryPanelProps {
  trip: Trip;
  places: Place[];
  itinerary: ItineraryItem[];
  activeDay: number | "all";
  selectedPlaceId: string | null;
  overallTip: string | null;
  generating: boolean;
  reordering: boolean;
  onSelectDay: (day: number | "all") => void;
  onSelectPlace: (placeId: string) => void;
  onGenerate: (extraPreferences: string) => Promise<void>;
  onUpdateTripSettings: (patch: Partial<Trip>) => Promise<void>;
  onReorder: (
    nextItems: ReorderItemPayload[],
    toastMessage?: string
  ) => Promise<void>;
  onAddCustomBlock: (payload: {
    title: string;
    day_number: number;
    start_time?: string;
    end_time?: string;
    note?: string;
    is_locked?: boolean;
  }) => Promise<void>;
  onOpenExport: () => void;
  onSwitchToPool: () => void;
  prefsOpenSignal?: number;
}

export default function ItineraryPanel({
  trip,
  places,
  itinerary,
  activeDay,
  selectedPlaceId,
  overallTip,
  generating,
  reordering,
  onSelectDay,
  onSelectPlace,
  onGenerate,
  onUpdateTripSettings,
  onReorder,
  onAddCustomBlock,
  onOpenExport,
  onSwitchToPool,
  prefsOpenSignal = 0,
}: ItineraryPanelProps) {
  const [extraPrefs, setExtraPrefs] = useState("");
  const [showPrefs, setShowPrefs] = useState(false);

  useEffect(() => {
    if (prefsOpenSignal > 0) setShowPrefs(true);
  }, [prefsOpenSignal]);

  async function adjustDayCount(delta: -1 | 1) {
    const nextDays = Math.max(1, Math.min(21, dayCount + delta));
    if (nextDays === dayCount) return;
    const endIso = getDateForTripDay(trip.start_date, nextDays);
    if (typeof activeDay === "number" && activeDay > nextDays) {
      onSelectDay("all");
    }
    await onUpdateTripSettings({ end_date: endIso });
  }
  const [addingPlaceId, setAddingPlaceId] = useState("");
  const [editingTimeId, setEditingTimeId] = useState<string | null>(null);
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");

  // Custom blank/free-time block form state
  const [customOpenDay, setCustomOpenDay] = useState<number | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [customSubmitting, setCustomSubmitting] = useState(false);

  const dayCount = getTripDayCount(trip.start_date, trip.end_date);
  const daysArray = Array.from({ length: dayCount }, (_, i) => i + 1);
  const lockedCount = itinerary.filter((i) => i.is_locked).length;

  // Detect scheduled stops that require advance reservation / booking / queuing
  const bookingAlerts = itinerary
    .map((item) => {
      const p = item.place;
      if (!p || isCustomTimeBlock(p)) return null;
      const summary = parsePlaceSummary(p.highlights, p.recommend_reason);
      const bookingTags = summary.tags.filter(
        (t) =>
          t.tone === "queue" || /預約|訂位|號碼牌|排隊/.test(t.label)
      );
      if (bookingTags.length === 0) return null;
      return {
        id: item.id,
        placeId: p.id,
        dayNumber: item.day_number,
        startTime: item.start_time,
        name: p.name,
        labels: bookingTags.map((t) => t.label),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const scheduledPlaceIds = new Set(itinerary.map((i) => i.place_id));
  const unscheduledPlaces = places.filter((p) => !scheduledPlaceIds.has(p.id));
  const visibleDays = activeDay === "all" ? daysArray : [activeDay];

  function toPayload(list: ItineraryItem[]): ReorderItemPayload[] {
    return list.map((it) => ({
      place_id: it.place_id,
      day_number: it.day_number,
      sort_order: it.sort_order,
      ai_note: it.ai_note,
      is_locked: Boolean(it.is_locked),
      start_time: it.start_time,
      end_time: it.end_time,
    }));
  }

  async function toggleLock(item: ItineraryItem) {
    if (reordering) return;
    const nextLocked = !item.is_locked;
    const updated = itinerary.map((it) =>
      it.id === item.id ? { ...it, is_locked: nextLocked } : it
    );
    if (!nextLocked && editingTimeId === item.id) {
      setEditingTimeId(null);
    }
    await onReorder(
      toPayload(updated),
      nextLocked
        ? `已鎖定「${item.place?.name || "此地點"}」(${item.start_time}–${item.end_time})，AI 重排時會固定不動`
        : `已解除「${item.place?.name || "此地點"}」的時段鎖定`
    );
  }

  async function saveEditedTime(item: ItineraryItem) {
    if (reordering || !draftStart || !draftEnd) return;
    const payload: ReorderItemPayload[] = itinerary.map((it) => {
      if (it.id === item.id) {
        return {
          place_id: it.place_id,
          day_number: it.day_number,
          sort_order: it.sort_order,
          ai_note: it.ai_note,
          is_locked: Boolean(it.is_locked),
          start_time: draftStart,
          end_time: draftEnd,
          preserve_time: true,
        };
      }
      // Keep earlier stops on the same day and all other days at their current times
      const keepExisting =
        it.day_number !== item.day_number || it.sort_order < item.sort_order;
      return {
        place_id: it.place_id,
        day_number: it.day_number,
        sort_order: it.sort_order,
        ai_note: it.ai_note,
        is_locked: Boolean(it.is_locked),
        start_time: it.start_time,
        end_time: it.end_time,
        preserve_time: keepExisting,
      };
    });
    setEditingTimeId(null);
    await onReorder(payload, `已更新時段為 ${draftStart}–${draftEnd}`);
  }

  async function moveStop(item: ItineraryItem, direction: -1 | 1) {
    if (reordering) return;
    const dayStops = itinerary
      .filter((i) => i.day_number === item.day_number)
      .sort((a, b) => a.sort_order - b.sort_order);
    const idx = dayStops.findIndex((i) => i.place_id === item.place_id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= dayStops.length) return;

    const copy = [...dayStops];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    const reindexedDay = copy.map((s, i) => ({ ...s, sort_order: i }));

    const others = itinerary.filter((i) => i.day_number !== item.day_number);
    await onReorder(toPayload([...others, ...reindexedDay]));
  }

  async function moveStopToDay(item: ItineraryItem, targetDay: number) {
    if (reordering || targetDay === item.day_number) return;
    const without = itinerary.filter((i) => i.place_id !== item.place_id);
    const targetCount = without.filter((i) => i.day_number === targetDay).length;
    const updated = [
      ...without,
      { ...item, day_number: targetDay, sort_order: targetCount },
    ];
    await onReorder(toPayload(updated));
  }

  async function removeStop(placeId: string) {
    if (reordering) return;
    const remaining = itinerary.filter((i) => i.place_id !== placeId);
    await onReorder(toPayload(remaining));
  }

  async function addStopToDay(targetDay: number) {
    if (!addingPlaceId || reordering) return;
    const targetCount = itinerary.filter((i) => i.day_number === targetDay).length;
    const next = [
      ...toPayload(itinerary),
      {
        place_id: addingPlaceId,
        day_number: targetDay,
        sort_order: targetCount,
        ai_note: "手動加入",
      },
    ];
    setAddingPlaceId("");
    await onReorder(next);
  }

  async function submitCustomBlock(dayNumber: number) {
    if (!customTitle.trim() || customSubmitting) return;
    setCustomSubmitting(true);
    try {
      await onAddCustomBlock({
        title: customTitle.trim(),
        day_number: dayNumber,
        start_time: customStart || undefined,
        end_time: customEnd || undefined,
      });
      setCustomTitle("");
      setCustomStart("");
      setCustomEnd("");
      setCustomOpenDay(null);
    } finally {
      setCustomSubmitting(false);
    }
  }

  const TransportIcon =
    trip.transport_mode === "driving"
      ? Car
      : trip.transport_mode === "walking"
        ? Footprints
        : TrainFront;

  return (
    <div className="flex flex-col h-full">
      {/* Compact Top Bar */}
      <div className="px-4 py-3 bg-white border-b border-[#E6E1D6] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowPrefs((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              showPrefs
                ? "border-[#00853E] bg-[#E6F6EC] text-[#006E33]"
                : "border-[#E6E1D6] bg-[#FAF8F4] text-[#4E4B44] hover:border-[#CFC9BC]"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {trip.daily_start_time}–{trip.daily_end_time}
            </span>
            <span className="text-[#9A948A]">·</span>
            <TransportIcon className="w-3.5 h-3.5 text-[#00853E]" />
          </button>

          <div className="flex items-center gap-1.5">
            {lockedCount > 0 && (
              <span
                title="重新 AI 排程時會固定保留這些預約時段"
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FFF2D6] border border-[#F5D38E] text-[#8F4D00] text-[11px] font-bold tabular-nums"
              >
                <Lock className="w-3 h-3" />
                {lockedCount}
              </span>
            )}
            {itinerary.length > 0 && (
              <button
                type="button"
                onClick={onOpenExport}
                title="匯出行程（文字 / 行事曆 / PDF）"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#E6E1D6] bg-white hover:bg-[#F3EFE8] text-[#181816] text-xs font-bold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00853E]" />
                匯出
              </button>
            )}
            <button
              type="button"
              disabled={generating || places.length === 0}
              onClick={() => onGenerate(extraPrefs)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#00853E] hover:bg-[#006E33] disabled:opacity-50 text-white text-xs font-bold shadow-[0_4px_12px_rgba(0,133,62,0.24)] cursor-pointer transition"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  排程中...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {itinerary.length > 0 ? "重新 AI 排程" : "AI 一鍵排程"}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Visual Pill Settings Drawer (includes Trip Dates / Day Count adjuster!) */}
        {showPrefs && (
          <div className="animate-dialog-enter p-3.5 rounded-2xl bg-[#FAF8F4] border border-[#E6E1D6] space-y-3 text-xs">
            {/* Trip Dates & Quick Day-Count Adjuster */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-[#4E4B44]">
                  旅程日期（共 {dayCount} 天）
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={dayCount <= 1}
                    onClick={() => adjustDayCount(-1)}
                    aria-label="減少一天"
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white border border-[#E6E1D6] hover:border-[#181816] disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />1 天
                  </button>
                  <button
                    type="button"
                    disabled={dayCount >= 21}
                    onClick={() => adjustDayCount(1)}
                    aria-label="增加一天"
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white border border-[#E6E1D6] hover:border-[#00853E] text-[#006E33] disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />1 天
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  aria-label="出發日期"
                  value={trip.start_date}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    if (!nextStart) return;
                    const nextEnd =
                      nextStart > trip.end_date ? nextStart : trip.end_date;
                    onUpdateTripSettings({
                      start_date: nextStart,
                      end_date: nextEnd,
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] bg-white text-xs tabular-nums"
                />
                <input
                  type="date"
                  aria-label="回程日期"
                  value={trip.end_date}
                  min={trip.start_date}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    if (!nextEnd) return;
                    const nextDays = getTripDayCount(trip.start_date, nextEnd);
                    if (typeof activeDay === "number" && activeDay > nextDays) {
                      onSelectDay("all");
                    }
                    onUpdateTripSettings({ end_date: nextEnd });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E6E1D6] bg-white text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="block text-[11px] font-bold text-[#4E4B44] mb-1">
                  每日時段
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={trip.daily_start_time}
                    onChange={(e) =>
                      onUpdateTripSettings({ daily_start_time: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-[#E6E1D6] bg-white text-xs tabular-nums"
                  />
                  <span className="text-[#68645B]">–</span>
                  <input
                    type="time"
                    value={trip.daily_end_time}
                    onChange={(e) =>
                      onUpdateTripSettings({ daily_end_time: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-[#E6E1D6] bg-white text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-[#4E4B44] mb-1">
                  步調
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ["relaxed", "悠閒"],
                      ["balanced", "適中"],
                      ["packed", "充實"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateTripSettings({ pace: val })}
                      className={`py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                        trip.pace === val
                          ? "bg-[#00853E] text-white"
                          : "bg-white border border-[#E6E1D6] text-[#4E4B44] hover:border-[#00853E]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-bold text-[#4E4B44] mb-1">
                交通方式
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["transit", "大眾運輸", TrainFront],
                    ["driving", "開車騎車", Car],
                    ["walking", "純步行", Footprints],
                  ] as const
                ).map(([val, label, Icon]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      onUpdateTripSettings({ transport_mode: val })
                    }
                    className={`py-1.5 px-2 rounded-lg font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                      trip.transport_mode === val
                        ? "bg-[#181816] text-white"
                        : "bg-white border border-[#E6E1D6] text-[#4E4B44] hover:border-[#181816]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={extraPrefs}
              onChange={(e) => setExtraPrefs(e.target.value)}
              placeholder="偏好補充（例：Day 2 輕鬆點、晚餐吃居酒屋）"
              className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs text-[#181816] placeholder:text-[#78736A]"
            />
          </div>
        )}

        {/* Day Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => onSelectDay("all")}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
              activeDay === "all"
                ? "bg-[#181816] text-white"
                : "bg-[#F3EFE8] text-[#4E4B44] hover:bg-[#E6E1D6]"
            }`}
          >
            全部
          </button>
          {daysArray.map((day) => {
            const color = DAY_COLORS[(day - 1) % DAY_COLORS.length];
            const dow = getDayOfWeekForTripDay(trip.start_date, day);
            const active = activeDay === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => onSelectDay(day)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold tabular-nums cursor-pointer transition ${
                  active
                    ? "text-white shadow-xs"
                    : "bg-[#F3EFE8] text-[#4E4B44] hover:bg-[#E6E1D6]"
                }`}
                style={active ? { backgroundColor: color } : undefined}
              >
                D{day} · {DAY_OF_WEEK_LABELS[dow]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Timeline Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {generating && (
          <div className="p-4 rounded-2xl bg-[#E6F6EC] border border-[#B7E4C9] flex items-center gap-3">
            <PuppyMapIllustration className="w-16 h-14 shrink-0" wiggling />
            <div className="text-xs text-[#006E33] space-y-0.5">
              <div className="font-bold">小狗正在排最順動線...</div>
              <div className="text-[#00853E]">計算真實交通距離並避開公休日</div>
            </div>
          </div>
        )}

        {reordering && !generating && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F3EFE8] text-[#4E4B44] text-xs font-semibold">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00853E]" />
            更新移動時間與公休檢查中...
          </div>
        )}

        {overallTip && !generating && (
          <div className="p-3 rounded-2xl bg-[#E6F6EC]/80 border border-[#B7E4C9] text-[#006E33] text-xs leading-relaxed flex items-start gap-2.5">
            <PuppyMiniBadge size={26} />
            <div>
              <span className="font-bold">動線重點：</span>
              {overallTip}
            </div>
          </div>
        )}

        {/* Advance Reservation / Booking Summary Banner */}
        {bookingAlerts.length > 0 && !generating && (
          <div className="p-3 rounded-2xl bg-[#FDF0F6] border border-[#F4C4D8] text-[#9E2659] text-xs space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              行前預約 / 排隊提醒（{bookingAlerts.length} 家）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {bookingAlerts.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectPlace(b.placeId)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 hover:bg-white border border-[#F4C4D8] text-[11px] font-semibold text-[#9E2659] cursor-pointer transition"
                >
                  <span className="font-mono tabular-nums font-bold">
                    D{b.dayNumber} {b.startTime}
                  </span>
                  <span>{b.name}</span>
                  <span className="text-[#C83E20]">· {b.labels[0]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {itinerary.length === 0 && !generating ? (
          <div className="text-center py-10 px-5 bg-white rounded-3xl border border-dashed border-[#D4CFC3] space-y-3.5">
            <PuppyMapIllustration className="w-28 h-24 mx-auto" />
            <div>
              <p className="font-bold text-sm text-[#181816]">
                {places.length === 0 ? "先蒐集幾個地點吧！" : "準備好排行程了嗎？"}
              </p>
              <p className="text-xs text-[#4E4B44] mt-1">
                {places.length === 0
                  ? "去景點池丟幾則 IG Reels，馬上幫你排路線"
                  : `已收集 ${places.length} 個地點 · 自動算距離＋避公休`}
              </p>
            </div>
            {places.length === 0 ? (
              <button
                type="button"
                onClick={onSwitchToPool}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#181816] text-white text-xs font-bold cursor-pointer"
              >
                前往景點池
              </button>
            ) : (
              <button
                type="button"
                disabled={generating}
                onClick={() => onGenerate(extraPrefs)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-bold shadow-[0_4px_12px_rgba(0,133,62,0.24)] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                一鍵排 {dayCount} 天行程
              </button>
            )}
          </div>
        ) : (
          visibleDays.map((dayNum) => {
            const color = DAY_COLORS[(dayNum - 1) % DAY_COLORS.length];
            const dateStr = shortDate(getDateForTripDay(trip.start_date, dayNum));
            const dow = getDayOfWeekForTripDay(trip.start_date, dayNum);
            const dayStops = itinerary
              .filter((i) => i.day_number === dayNum)
              .sort((a, b) => a.sort_order - b.sort_order);

            const totalTravelMins = dayStops.reduce(
              (acc, s) => acc + (s.travel_mins_from_prev || 0),
              0
            );
            const totalWarnings = dayStops.reduce(
              (acc, s) =>
                acc + (Array.isArray(s.warnings) ? s.warnings.length : 0),
              0
            );

            return (
              <div key={dayNum} className="space-y-2">
                {/* Crisp Day Header with Highlight Pills */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-extrabold text-white tabular-nums"
                      style={{ backgroundColor: color }}
                    >
                      Day {dayNum}
                    </span>
                    <span className="font-bold text-sm text-[#181816] tabular-nums">
                      {dateStr} {DAY_OF_WEEK_LABELS[dow]}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="px-2 py-0.5 rounded-full bg-[#F3EFE8] text-[#4E4B44]">
                      {dayStops.length} 站
                    </span>
                    {totalTravelMins > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#E6F6EC] text-[#006E33]">
                        移動 {totalTravelMins} 分
                      </span>
                    )}
                    {totalWarnings > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        <AlertTriangle className="w-3 h-3" />
                        {totalWarnings}
                      </span>
                    )}
                  </div>
                </div>

                {dayStops.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-white border border-dashed border-[#E6E1D6] text-xs text-[#68645B] text-center">
                    這天留白，可從下方補進地點
                  </div>
                ) : (
                  <div className="space-y-1">
                    {dayStops.map((item, idx) => {
                      const p = item.place;
                      if (!p) return null;
                      const meta =
                        CATEGORY_META[p.category] || CATEGORY_META.other;
                      const isSelected = selectedPlaceId === p.id;
                      const isBlank = isCustomTimeBlock(p);
                      const warnings = Array.isArray(item.warnings)
                        ? item.warnings
                        : [];
                      const bookingTags = isBlank
                        ? []
                        : parsePlaceSummary(
                            p.highlights,
                            p.recommend_reason
                          ).tags.filter(
                            (t) =>
                              t.tone === "queue" ||
                              /預約|訂位|號碼牌|排隊/.test(t.label)
                          );
                      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        p.name + (p.address ? " " + p.address : "")
                      )}`;

                      return (
                        <div key={item.id}>
                          {/* Compact Travel Leg Pill */}
                          {!isBlank && item.travel_mins_from_prev > 0 && (
                            <div className="flex items-center gap-2 pl-4 py-1">
                              <div className="w-px h-3.5 bg-[#D4CFC3]" />
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3EFE8] text-[11px] font-semibold text-[#4E4B44] tabular-nums">
                                <TransportIcon className="w-3 h-3 text-[#00853E]" />
                                {item.travel_mins_from_prev} 分
                                {item.travel_km_from_prev > 0
                                  ? ` · ${item.travel_km_from_prev} km`
                                  : ""}
                              </span>
                            </div>
                          )}

                          {/* Scannable Stop Card (distinct dashed style for custom free-time blocks) */}
                          <article
                            onClick={() => {
                              if (!isBlank) onSelectPlace(p.id);
                            }}
                            className={`p-3.5 rounded-2xl border transition ${
                              isBlank
                                ? item.is_locked
                                  ? "bg-[#FFFDF7] border-dashed border-[#F0A036]"
                                  : "bg-[#FAF8F4] border-dashed border-[#CFC9BC]"
                                : item.is_locked
                                  ? isSelected
                                    ? "bg-[#FFFDF7] border-[#D98218] shadow-[0_6px_18px_rgba(240,160,54,0.2)] cursor-pointer"
                                    : "bg-[#FFFDF7] border-[#F0A036] cursor-pointer"
                                  : isSelected
                                    ? "bg-white border-[#00853E] shadow-[0_6px_18px_rgba(0,133,62,0.12)] cursor-pointer"
                                    : "bg-white border-[#E6E1D6] hover:border-[#CFC9BC] cursor-pointer"
                            }`}
                          >
                            {/* Band 1: Stop Index + Time Pill + Category on left, Single Lock Toggle on right */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span
                                  className="w-6 h-6 rounded-full text-white text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: color }}
                                >
                                  {idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (editingTimeId === item.id) {
                                      setEditingTimeId(null);
                                    } else {
                                      setDraftStart(item.start_time);
                                      setDraftEnd(item.end_time);
                                      setEditingTimeId(item.id);
                                    }
                                  }}
                                  title="點擊修改時間"
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-bold transition cursor-pointer ${
                                    editingTimeId === item.id
                                      ? "bg-[#00853E] text-white"
                                      : item.is_locked
                                        ? "bg-[#FFF2D6] text-[#8F4D00] border border-[#F5D38E] hover:bg-[#FFE6B3]"
                                        : "bg-[#F3EFE8] text-[#181816] hover:bg-[#E6E1D6]"
                                  }`}
                                >
                                  <Clock className="w-3 h-3" />
                                  {item.start_time}–{item.end_time}
                                </button>
                                {isBlank ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#ECEAE1] text-[#4E4B44]">
                                    自由時段
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                                    style={{
                                      backgroundColor: meta.bg,
                                      color: meta.color,
                                    }}
                                  >
                                    <CategoryIcon
                                      category={p.category}
                                      className="w-3 h-3"
                                    />
                                    {meta.label}
                                  </span>
                                )}
                                {p.must_go && !isBlank && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FFF2D6] text-[#9A5300] text-[10px] font-bold">
                                    <Star
                                      className="w-2.5 h-2.5"
                                      fill="currentColor"
                                    />
                                    必去
                                  </span>
                                )}
                                {bookingTags.map((bt) => (
                                  <span
                                    key={bt.label}
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#FDF0F6] border border-[#F4C4D8] text-[#9E2659] text-[10px] font-bold"
                                  >
                                    <Ticket className="w-2.5 h-2.5" />
                                    {bt.label}
                                  </span>
                                ))}
                              </div>

                              <button
                                type="button"
                                title={
                                  item.is_locked
                                    ? "點擊解除鎖定（目前重新 AI 排程時會固定此時段）"
                                    : "鎖定此時段（預約餐廳／固定活動，AI 重排不會移動）"
                                }
                                aria-label={
                                  item.is_locked ? "解除鎖定時段" : "鎖定時段"
                                }
                                aria-pressed={Boolean(item.is_locked)}
                                disabled={reordering}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleLock(item);
                                }}
                                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition cursor-pointer ${
                                  item.is_locked
                                    ? "bg-[#FFF2D6] border-[#F0A036] text-[#8F4D00] hover:bg-[#FFE6B3]"
                                    : "bg-white border-[#E6E1D6] text-[#545049] hover:border-[#F0A036] hover:text-[#8F4D00]"
                                }`}
                              >
                                {item.is_locked ? (
                                  <>
                                    <Lock className="w-3 h-3" />
                                    <span>已鎖定</span>
                                  </>
                                ) : (
                                  <>
                                    <LockOpen className="w-3 h-3" />
                                    <span>鎖定</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {/* Dedicated Full-Width Inline Time Editor (never collides with lock or reorder buttons) */}
                            {editingTimeId === item.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="animate-dialog-enter mt-2.5 p-2.5 rounded-xl bg-[#FAF8F4] border border-[#D4CFC3] flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="time"
                                    aria-label="開始時間"
                                    value={draftStart}
                                    onChange={(e) => setDraftStart(e.target.value)}
                                    className="px-2 py-1 rounded-lg border border-[#E6E1D6] bg-white text-xs font-mono tabular-nums text-[#181816]"
                                  />
                                  <span className="text-xs font-bold text-[#4E4B44]">
                                    –
                                  </span>
                                  <input
                                    type="time"
                                    aria-label="結束時間"
                                    value={draftEnd}
                                    onChange={(e) => setDraftEnd(e.target.value)}
                                    className="px-2 py-1 rounded-lg border border-[#E6E1D6] bg-white text-xs font-mono tabular-nums text-[#181816]"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => saveEditedTime(item)}
                                    disabled={reordering}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-bold transition cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    確認
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTimeId(null)}
                                    aria-label="取消編輯時間"
                                    className="p-1 rounded-lg text-[#68645B] hover:bg-[#F3EFE8] hover:text-[#181816] transition cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Band 2: Venue Name + Navigation + Concise Rationale */}
                            <div className="mt-2 pl-8 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-[15px] text-[#181816] leading-snug">
                                  {p.name}
                                </span>
                                {!isBlank && (
                                  <a
                                    href={gmapsUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#E6F6EC] hover:bg-[#D2F0DE] text-[#006E33] text-[11px] font-bold transition"
                                  >
                                    <Navigation className="w-2.5 h-2.5" />
                                    導航
                                  </a>
                                )}
                              </div>

                              {item.ai_note && (
                                <p className="text-xs text-[#4E4B44] leading-snug">
                                  {item.ai_note}
                                </p>
                              )}
                            </div>

                            {/* Band 3: Aligned Bottom Reorder & Day-Switch Strip */}
                            <div
                              className="mt-2.5 pt-2 border-t border-[#F3EFE8] pl-8 flex items-center justify-between gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title="往上移"
                                  aria-label="往上移"
                                  disabled={idx === 0 || reordering}
                                  onClick={() => moveStop(item, -1)}
                                  className="p-1 rounded-lg border border-[#E6E1D6] bg-white disabled:opacity-25 hover:bg-[#F3EFE8] transition cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  title="往下移"
                                  aria-label="往下移"
                                  disabled={
                                    idx === dayStops.length - 1 || reordering
                                  }
                                  onClick={() => moveStop(item, 1)}
                                  className="p-1 rounded-lg border border-[#E6E1D6] bg-white disabled:opacity-25 hover:bg-[#F3EFE8] transition cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                {dayCount > 1 && (
                                  <select
                                    title="換天"
                                    aria-label="移到其他天"
                                    disabled={reordering}
                                    value={item.day_number}
                                    onChange={(e) =>
                                      moveStopToDay(item, Number(e.target.value))
                                    }
                                    className="px-2 py-0.5 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] text-[11px] font-bold tabular-nums text-[#4E4B44]"
                                  >
                                    {daysArray.map((d) => (
                                      <option key={d} value={d}>
                                        Day {d}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>

                              <button
                                type="button"
                                title={
                                  item.is_locked
                                    ? "請先解除鎖定再移回景點池"
                                    : "移回景點池"
                                }
                                aria-label="移回景點池"
                                disabled={reordering || Boolean(item.is_locked)}
                                onClick={() => removeStop(p.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#68645B] disabled:opacity-30 hover:text-red-600 transition cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                移回
                              </button>
                            </div>

                            {/* Highlighted Conflict Warnings */}
                            {warnings.length > 0 && (
                              <div className="mt-2.5 space-y-1">
                                {warnings.map((w, wi) => (
                                  <div
                                    key={wi}
                                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                                    <span className="font-bold shrink-0">
                                      {WARNING_BADGE[w.code] || "提醒"}
                                    </span>
                                    <span className="truncate">{w.message}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </article>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Day Footer: Add Unscheduled Place OR Custom Blank / Free-Time Block */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {unscheduledPlaces.length > 0 && activeDay === dayNum && (
                      <div className="flex-1 min-w-[200px] flex gap-1.5">
                        <select
                          value={addingPlaceId}
                          onChange={(e) => setAddingPlaceId(e.target.value)}
                          className="flex-1 px-3 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs text-[#181816]"
                        >
                          <option value="">＋ 補進景點池地點...</option>
                          {unscheduledPlaces.map((up) => (
                            <option key={up.id} value={up.id}>
                              {up.name}（{CATEGORY_META[up.category].label}）
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!addingPlaceId || reordering}
                          onClick={() => addStopToDay(dayNum)}
                          className="px-3 py-2 rounded-xl bg-[#00853E] hover:bg-[#006E33] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          加入
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setCustomOpenDay(
                          customOpenDay === dayNum ? null : dayNum
                        )
                      }
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-dashed text-xs font-semibold transition cursor-pointer ${
                        customOpenDay === dayNum
                          ? "border-[#00853E] bg-[#E6F6EC] text-[#006E33]"
                          : "border-[#CFC9BC] bg-white hover:border-[#00853E] text-[#4E4B44]"
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      空白 / 自由時段
                    </button>
                  </div>

                  {customOpenDay === dayNum && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitCustomBlock(dayNum);
                      }}
                      className="animate-dialog-enter p-3 rounded-2xl bg-[#FAF8F4] border border-[#D4CFC3] space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {CUSTOM_BLOCK_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCustomTitle(preset)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                              customTitle === preset
                                ? "bg-[#181816] border-[#181816] text-white"
                                : "bg-white border-[#E6E1D6] text-[#4E4B44] hover:border-[#181816]"
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>

                      <input
                        type="text"
                        required
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="輸入空白行程名稱（例：留空吃晚餐、午休）"
                        className="w-full px-3 py-2 rounded-xl border border-[#E6E1D6] bg-white text-xs text-[#181816]"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[#68645B] font-medium">
                            時段（選填）
                          </span>
                          <input
                            type="time"
                            aria-label="空白行程開始時間"
                            value={customStart}
                            onChange={(e) => setCustomStart(e.target.value)}
                            className="px-2 py-1 rounded-lg border border-[#E6E1D6] bg-white text-xs font-mono tabular-nums"
                          />
                          <span className="text-[#68645B]">–</span>
                          <input
                            type="time"
                            aria-label="空白行程結束時間"
                            value={customEnd}
                            onChange={(e) => setCustomEnd(e.target.value)}
                            className="px-2 py-1 rounded-lg border border-[#E6E1D6] bg-white text-xs font-mono tabular-nums"
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCustomOpenDay(null)}
                            className="px-2.5 py-1.5 rounded-lg text-[#68645B] hover:bg-[#E6E1D6] font-medium cursor-pointer"
                          >
                            取消
                          </button>
                          <button
                            type="submit"
                            disabled={!customTitle.trim() || customSubmitting}
                            className="px-3 py-1.5 rounded-lg bg-[#00853E] hover:bg-[#006E33] disabled:opacity-40 text-white font-bold cursor-pointer"
                          >
                            {customSubmitting ? "加入中..." : "加入 Day " + dayNum}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
