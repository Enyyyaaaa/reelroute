"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Car,
  Footprints,
  Loader2,
  Plus,
  Sparkles,
  TrainFront,
  Trash2,
} from "lucide-react";
import {
  CATEGORY_META,
  DAY_COLORS,
  DAY_OF_WEEK_LABELS,
  type ItineraryItem,
  type Place,
  type Trip,
} from "@/types/travel";
import {
  getDateForTripDay,
  getDayOfWeekForTripDay,
  getTripDayCount,
} from "@/lib/schedule-validator";

interface ItineraryPanelProps {
  trip: Trip;
  places: Place[];
  itinerary: ItineraryItem[];
  activeDay: number | "all";
  selectedPlaceId: string | null;
  overallTip: string | null;
  generating: boolean;
  onSelectDay: (day: number | "all") => void;
  onSelectPlace: (placeId: string) => void;
  onGenerate: (extraPreferences: string) => Promise<void>;
  onUpdateTripSettings: (patch: Partial<Trip>) => Promise<void>;
  onReorder: (
    nextItems: Array<{
      place_id: string;
      day_number: number;
      sort_order: number;
      ai_note?: string;
    }>
  ) => Promise<void>;
}

export default function ItineraryPanel({
  trip,
  places,
  itinerary,
  activeDay,
  selectedPlaceId,
  overallTip,
  generating,
  onSelectDay,
  onSelectPlace,
  onGenerate,
  onUpdateTripSettings,
  onReorder,
}: ItineraryPanelProps) {
  const [extraPrefs, setExtraPrefs] = useState("");
  const [showPrefs, setShowPrefs] = useState(itinerary.length === 0);
  const [addingPlaceId, setAddingPlaceId] = useState("");

  const dayCount = getTripDayCount(trip.start_date, trip.end_date);
  const daysArray = Array.from({ length: dayCount }, (_, i) => i + 1);

  const scheduledPlaceIds = new Set(itinerary.map((i) => i.place_id));
  const unscheduledPlaces = places.filter((p) => !scheduledPlaceIds.has(p.id));

  const visibleDays = activeDay === "all" ? daysArray : [activeDay];

  function toPayload(list: ItineraryItem[]) {
    return list.map((it) => ({
      place_id: it.place_id,
      day_number: it.day_number,
      sort_order: it.sort_order,
      ai_note: it.ai_note,
    }));
  }

  async function moveStop(item: ItineraryItem, direction: -1 | 1) {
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
    if (targetDay === item.day_number) return;
    const without = itinerary.filter((i) => i.place_id !== item.place_id);
    const targetCount = without.filter((i) => i.day_number === targetDay).length;
    const updated = [
      ...without,
      { ...item, day_number: targetDay, sort_order: targetCount },
    ];
    await onReorder(toPayload(updated));
  }

  async function removeStop(placeId: string) {
    const remaining = itinerary.filter((i) => i.place_id !== placeId);
    await onReorder(toPayload(remaining));
  }

  async function addStopToDay(targetDay: number) {
    if (!addingPlaceId) return;
    const targetCount = itinerary.filter((i) => i.day_number === targetDay).length;
    const next = [
      ...toPayload(itinerary),
      {
        place_id: addingPlaceId,
        day_number: targetDay,
        sort_order: targetCount,
        ai_note: "手動加入行程",
      },
    ];
    setAddingPlaceId("");
    await onReorder(next);
  }

  const TransportIcon =
    trip.transport_mode === "driving"
      ? Car
      : trip.transport_mode === "walking"
        ? Footprints
        : TrainFront;

  return (
    <div className="flex flex-col h-full">
      {/* Top Planner Controls */}
      <div className="p-4 bg-white border-b border-[#E7E5DE] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setShowPrefs((v) => !v)}
            className="text-xs font-semibold text-[#57534E] hover:text-[#1C1B18] flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-[#0F766E]" />
            排程條件（{trip.daily_start_time}–{trip.daily_end_time} · {dayCount} 天）
            <span className="text-[11px] underline text-[#0F766E]">
              {showPrefs ? "收起" : "調整"}
            </span>
          </button>

          <button
            disabled={generating || places.length === 0}
            onClick={() => onGenerate(extraPrefs)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E05A47] hover:bg-[#C94B39] disabled:opacity-50 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                AI 排動線中...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                {itinerary.length > 0 ? "重新 AI 排程" : "一鍵 AI 智慧排程"}
              </>
            )}
          </button>
        </div>

        {showPrefs && (
          <div className="p-3 rounded-2xl bg-[#FAFAF7] border border-[#E7E5DE] space-y-2.5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#6B685F] mb-1">
                  每日出發
                </label>
                <input
                  type="time"
                  value={trip.daily_start_time}
                  onChange={(e) =>
                    onUpdateTripSettings({ daily_start_time: e.target.value })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6B685F] mb-1">
                  每日結束
                </label>
                <input
                  type="time"
                  value={trip.daily_end_time}
                  onChange={(e) =>
                    onUpdateTripSettings({ daily_end_time: e.target.value })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6B685F] mb-1">
                  交通方式
                </label>
                <select
                  value={trip.transport_mode}
                  onChange={(e) =>
                    onUpdateTripSettings({
                      transport_mode: e.target.value as Trip["transport_mode"],
                    })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                >
                  <option value="transit">大眾運輸</option>
                  <option value="driving">開車自駕</option>
                  <option value="walking">純步行</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6B685F] mb-1">
                  行程步調
                </label>
                <select
                  value={trip.pace}
                  onChange={(e) =>
                    onUpdateTripSettings({
                      pace: e.target.value as Trip["pace"],
                    })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E7E5DE] bg-white text-xs"
                >
                  <option value="relaxed">悠閒</option>
                  <option value="balanced">適中</option>
                  <option value="packed">充實</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              value={extraPrefs}
              onChange={(e) => setExtraPrefs(e.target.value)}
              placeholder="額外偏好（選填）：例「第二天排輕鬆一點、晚上想吃拉麵或居酒屋」"
              className="w-full px-3 py-2 rounded-lg border border-[#E7E5DE] bg-white text-xs"
            />
          </div>
        )}

        {/* Day Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            onClick={() => onSelectDay("all")}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
              activeDay === "all"
                ? "bg-[#1C1B18] text-white"
                : "bg-[#F4F2EC] text-[#57534E] hover:bg-[#E7E5DE]"
            }`}
          >
            全部天數
          </button>
          {daysArray.map((day) => {
            const color = DAY_COLORS[(day - 1) % DAY_COLORS.length];
            const dow = getDayOfWeekForTripDay(trip.start_date, day);
            const active = activeDay === day;
            return (
              <button
                key={day}
                onClick={() => onSelectDay(day)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                  active
                    ? "text-white"
                    : "bg-[#F4F2EC] text-[#57534E] hover:bg-[#E7E5DE]"
                }`}
                style={active ? { backgroundColor: color } : undefined}
              >
                Day {day} ({DAY_OF_WEEK_LABELS[dow]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Itinerary Timeline */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {overallTip && (
          <div className="p-3.5 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] text-xs leading-relaxed">
            <strong>✨ AI 動線總覽：</strong>
            {overallTip}
          </div>
        )}

        {itinerary.length === 0 ? (
          <div className="text-center py-14 px-4 bg-white rounded-2xl border border-dashed border-[#D6D3CB]">
            <div className="text-3xl mb-2">🧭</div>
            <p className="font-semibold text-sm text-[#1C1B18]">
              尚未產生旅遊行程
            </p>
            <p className="text-xs text-[#6B685F] mt-1 leading-relaxed">
              先在「景點池」累積幾個地點，再點擊右上角「一鍵 AI 智慧排程」，系統會自動算好真實交通時間、避開公休日並順路排好每一天！
            </p>
          </div>
        ) : (
          visibleDays.map((dayNum) => {
            const color = DAY_COLORS[(dayNum - 1) % DAY_COLORS.length];
            const dateStr = getDateForTripDay(trip.start_date, dayNum);
            const dow = getDayOfWeekForTripDay(trip.start_date, dayNum);
            const dayStops = itinerary
              .filter((i) => i.day_number === dayNum)
              .sort((a, b) => a.sort_order - b.sort_order);

            return (
              <div key={dayNum} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <h3 className="font-bold text-sm text-[#1C1B18]">
                      Day {dayNum} · {dateStr} ({DAY_OF_WEEK_LABELS[dow]})
                    </h3>
                  </div>
                  <span className="text-xs text-[#78716C]">
                    {dayStops.length} 個地點
                  </span>
                </div>

                {dayStops.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white border border-dashed border-[#E7E5DE] text-xs text-[#A8A29E] text-center">
                    這一天目前沒有安排地點
                  </div>
                ) : (
                  <div className="space-y-2">
                    {dayStops.map((item, idx) => {
                      const p = item.place;
                      if (!p) return null;
                      const meta = CATEGORY_META[p.category] || CATEGORY_META.other;
                      const isSelected = selectedPlaceId === p.id;
                      const warnings = Array.isArray(item.warnings)
                        ? item.warnings
                        : [];

                      return (
                        <div key={item.id}>
                          {/* Travel leg badge */}
                          {item.travel_mins_from_prev > 0 && (
                            <div className="flex items-center gap-1.5 pl-4 py-1 text-[11px] text-[#6B685F]">
                              <div className="w-0.5 h-3.5 bg-[#D6D3CB] mr-1" />
                              <TransportIcon className="w-3 h-3 text-[#0F766E]" />
                              <span>
                                移動約 {item.travel_mins_from_prev} 分鐘
                                {item.travel_km_from_prev > 0
                                  ? `（${item.travel_km_from_prev} km）`
                                  : ""}
                              </span>
                            </div>
                          )}

                          <div
                            onClick={() => onSelectPlace(p.id)}
                            className={`p-3.5 rounded-2xl bg-white border transition cursor-pointer ${
                              isSelected
                                ? "border-[#E05A47] ring-2 ring-[#E05A47]/15 shadow-sm"
                                : "border-[#E7E5DE] hover:border-[#D6D3CB]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span
                                  className="w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                                  style={{ backgroundColor: color }}
                                >
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-xs font-bold text-[#1C1B18]">
                                      {item.start_time} – {item.end_time}
                                    </span>
                                    <span
                                      className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                      style={{
                                        backgroundColor: meta.bg,
                                        color: meta.color,
                                      }}
                                    >
                                      {meta.emoji} {meta.label}
                                    </span>
                                  </div>
                                  <div className="font-bold text-sm text-[#1C1B18] mt-0.5">
                                    {p.name}
                                  </div>
                                  {item.ai_note && (
                                    <p className="text-xs text-[#57534E] mt-1">
                                      ✨ {item.ai_note}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Reorder Controls */}
                              <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  title="往上移"
                                  disabled={idx === 0}
                                  onClick={() => moveStop(item, -1)}
                                  className="p-1 rounded-lg border border-[#E7E5DE] disabled:opacity-30 hover:bg-[#F4F2EC] cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  title="往下移"
                                  disabled={idx === dayStops.length - 1}
                                  onClick={() => moveStop(item, 1)}
                                  className="p-1 rounded-lg border border-[#E7E5DE] disabled:opacity-30 hover:bg-[#F4F2EC] cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                {dayCount > 1 && (
                                  <select
                                    title="移到其他天"
                                    value={item.day_number}
                                    onChange={(e) =>
                                      moveStopToDay(item, Number(e.target.value))
                                    }
                                    className="px-1.5 py-1 rounded-lg border border-[#E7E5DE] bg-[#FAFAF7] text-[11px]"
                                  >
                                    {daysArray.map((d) => (
                                      <option key={d} value={d}>
                                        D{d}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  title="移回景點池"
                                  onClick={() => removeStop(p.id)}
                                  className="p-1 rounded-lg text-[#A8A29E] hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Live Conflict Warnings */}
                            {warnings.length > 0 && (
                              <div className="mt-2.5 space-y-1">
                                {warnings.map((w, wi) => (
                                  <div
                                    key={wi}
                                    className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                                    <span>{w.message}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Add Unscheduled Place */}
                {unscheduledPlaces.length > 0 && activeDay === dayNum && (
                  <div className="flex gap-2 pt-1">
                    <select
                      value={addingPlaceId}
                      onChange={(e) => setAddingPlaceId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#E7E5DE] bg-white text-xs"
                    >
                      <option value="">＋ 從景點池補進 Day {dayNum}...</option>
                      {unscheduledPlaces.map((up) => (
                        <option key={up.id} value={up.id}>
                          {up.name}（{CATEGORY_META[up.category].label}）
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!addingPlaceId}
                      onClick={() => addStopToDay(dayNum)}
                      className="px-3 py-2 rounded-xl bg-[#0F766E] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      加入
                    </button>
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
