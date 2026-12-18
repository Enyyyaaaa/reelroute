"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Car,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Footprints,
  Loader2,
  Plus,
  Route,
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
import { CategoryIcon } from "@/components/CategoryIcon";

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
    nextItems: Array<{
      place_id: string;
      day_number: number;
      sort_order: number;
      ai_note?: string;
    }>
  ) => Promise<void>;
  onSwitchToPool: () => void;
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
  onSwitchToPool,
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
      <div className="p-4 bg-white border-b border-[#E5E1D8] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowPrefs((v) => !v)}
            className="text-xs font-semibold text-[#545049] hover:text-[#1C1B18] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5 text-[#0F766E]" />
            <span className="tabular-nums">
              {trip.daily_start_time}–{trip.daily_end_time} · {dayCount} 天
            </span>
            {showPrefs ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#0F766E]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#0F766E]" />
            )}
          </button>

          <button
            type="button"
            disabled={generating || places.length === 0}
            onClick={() => onGenerate(extraPrefs)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D94F3D] hover:bg-[#BE4131] disabled:opacity-50 text-white text-xs font-semibold shadow-[0_4px_12px_rgba(217,79,61,0.22)] cursor-pointer transition"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                AI 規劃動線中...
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
          <div className="p-3.5 rounded-2xl bg-[#FAF9F5] border border-[#E5E1D8] space-y-2.5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#545049] mb-1">
                  每日出發
                </label>
                <input
                  type="time"
                  value={trip.daily_start_time}
                  onChange={(e) =>
                    onUpdateTripSettings({ daily_start_time: e.target.value })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#545049] mb-1">
                  每日結束
                </label>
                <input
                  type="time"
                  value={trip.daily_end_time}
                  onChange={(e) =>
                    onUpdateTripSettings({ daily_end_time: e.target.value })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#545049] mb-1">
                  交通方式
                </label>
                <select
                  value={trip.transport_mode}
                  onChange={(e) =>
                    onUpdateTripSettings({
                      transport_mode: e.target.value as Trip["transport_mode"],
                    })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs"
                >
                  <option value="transit">大眾運輸</option>
                  <option value="driving">開車自駕</option>
                  <option value="walking">純步行</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#545049] mb-1">
                  行程步調
                </label>
                <select
                  value={trip.pace}
                  onChange={(e) =>
                    onUpdateTripSettings({
                      pace: e.target.value as Trip["pace"],
                    })
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[#E5E1D8] bg-white text-xs"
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
              placeholder="額外偏好（選填）：例「第二天排輕鬆一點、晚上想吃居酒屋」"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs text-[#1C1B18] placeholder:text-[#78736A]"
            />
          </div>
        )}

        {/* Day Switch Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => onSelectDay("all")}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
              activeDay === "all"
                ? "bg-[#1C1B18] text-white"
                : "bg-[#F4F1EA] text-[#545049] hover:bg-[#E5E1D8]"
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
                type="button"
                onClick={() => onSelectDay(day)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold tabular-nums cursor-pointer transition ${
                  active
                    ? "text-white"
                    : "bg-[#F4F1EA] text-[#545049] hover:bg-[#E5E1D8]"
                }`}
                style={active ? { backgroundColor: color } : undefined}
              >
                Day {day} ({DAY_OF_WEEK_LABELS[dow]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Timeline Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {reordering && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F4F1EA] text-[#545049] text-xs font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
            正在重新計算移動時間與營業時間檢查...
          </div>
        )}

        {overallTip && (
          <div className="p-3.5 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#0F766E] text-xs leading-relaxed flex items-start gap-2">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>AI 動線總覽：</strong>
              {overallTip}
            </div>
          </div>
        )}

        {itinerary.length === 0 ? (
          <div className="text-center py-12 px-5 bg-white rounded-2xl border border-dashed border-[#D4CFC3] space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center mx-auto">
              <Route className="w-5 h-5" />
            </div>
            <div>
              <p className="font-bold text-sm text-[#1C1B18]">
                尚未產生旅遊行程
              </p>
              <p className="text-xs text-[#545049] mt-1 leading-relaxed max-w-[34ch] mx-auto">
                {places.length === 0
                  ? "景點池還沒有地點，先匯入幾個想去的景點、餐廳或咖啡廳再開始排程。"
                  : `景點池已有 ${places.length} 個地點，點擊下方按鈕即可依真實交通時間與公休日自動順路排程。`}
              </p>
            </div>
            {places.length === 0 ? (
              <button
                type="button"
                onClick={onSwitchToPool}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1C1B18] text-white text-xs font-semibold cursor-pointer"
              >
                前往景點池匯入地點
              </button>
            ) : (
              <button
                type="button"
                disabled={generating}
                onClick={() => onGenerate(extraPrefs)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D94F3D] hover:bg-[#BE4131] text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                一鍵產生 {dayCount} 天順路行程
              </button>
            )}
          </div>
        ) : (
          visibleDays.map((dayNum) => {
            const color = DAY_COLORS[(dayNum - 1) % DAY_COLORS.length];
            const dateStr = getDateForTripDay(trip.start_date, dayNum);
            const dow = getDayOfWeekForTripDay(trip.start_date, dayNum);
            const dayStops = itinerary
              .filter((i) => i.day_number === dayNum)
              .sort((a, b) => a.sort_order - b.sort_order);

            const totalTravelMins = dayStops.reduce(
              (acc, s) => acc + (s.travel_mins_from_prev || 0),
              0
            );
            const totalWarnings = dayStops.reduce(
              (acc, s) => acc + (Array.isArray(s.warnings) ? s.warnings.length : 0),
              0
            );

            return (
              <div key={dayNum} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <h3 className="font-bold text-sm text-[#1C1B18] tabular-nums">
                      Day {dayNum} · {dateStr} ({DAY_OF_WEEK_LABELS[dow]})
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-medium text-[#545049] tabular-nums">
                    <span>{dayStops.length} 站</span>
                    {totalTravelMins > 0 && (
                      <span>· 移動 {totalTravelMins} 分</span>
                    )}
                    {totalWarnings > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        {totalWarnings}
                      </span>
                    )}
                  </div>
                </div>

                {dayStops.length === 0 ? (
                  <div className="p-4 rounded-xl bg-white border border-dashed border-[#E5E1D8] text-xs text-[#6B665D] text-center">
                    這一天目前留空，可從下方景點池補進地點
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {dayStops.map((item, idx) => {
                      const p = item.place;
                      if (!p) return null;
                      const meta =
                        CATEGORY_META[p.category] || CATEGORY_META.other;
                      const isSelected = selectedPlaceId === p.id;
                      const warnings = Array.isArray(item.warnings)
                        ? item.warnings
                        : [];
                      const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        p.name + (p.address ? " " + p.address : "")
                      )}`;

                      return (
                        <div key={item.id}>
                          {item.travel_mins_from_prev > 0 && (
                            <div className="flex items-center gap-1.5 pl-4 py-1 text-[11px] text-[#545049] tabular-nums">
                              <div className="w-px h-4 bg-[#D4CFC3] mr-1" />
                              <TransportIcon className="w-3.5 h-3.5 text-[#0F766E]" />
                              <span>
                                移動約 {item.travel_mins_from_prev} 分鐘
                                {item.travel_km_from_prev > 0
                                  ? `（${item.travel_km_from_prev} km）`
                                  : ""}
                              </span>
                            </div>
                          )}

                          <article
                            onClick={() => onSelectPlace(p.id)}
                            className={`p-3.5 rounded-2xl bg-white border transition cursor-pointer ${
                              isSelected
                                ? "border-[#D94F3D] shadow-[0_6px_20px_rgba(217,79,61,0.12)]"
                                : "border-[#E5E1D8] hover:border-[#CFC9BC]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span
                                  className="w-6 h-6 rounded-full text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5 shadow-xs"
                                  style={{ backgroundColor: color }}
                                >
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono tabular-nums text-xs font-bold text-[#1C1B18]">
                                      {item.start_time} – {item.end_time}
                                    </span>
                                    <span
                                      className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                      style={{
                                        backgroundColor: meta.bg,
                                        color: meta.color,
                                      }}
                                    >
                                      <CategoryIcon
                                        category={p.category}
                                        className="w-2.5 h-2.5"
                                      />
                                      {meta.label}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="font-bold text-sm text-[#1C1B18]">
                                      {p.name}
                                    </span>
                                    <a
                                      href={gmapsUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      title="在 Google Maps 開啟導航"
                                      className="text-[#0F766E] hover:text-[#0C5E58]"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  </div>
                                  {item.ai_note && (
                                    <p className="text-xs text-[#545049] mt-1 leading-relaxed">
                                      {item.ai_note}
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
                                  type="button"
                                  title="往上移"
                                  aria-label="往上移"
                                  disabled={idx === 0 || reordering}
                                  onClick={() => moveStop(item, -1)}
                                  className="p-1.5 rounded-lg border border-[#E5E1D8] disabled:opacity-30 hover:bg-[#F4F1EA] transition cursor-pointer"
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
                                  className="p-1.5 rounded-lg border border-[#E5E1D8] disabled:opacity-30 hover:bg-[#F4F1EA] transition cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                {dayCount > 1 && (
                                  <select
                                    title="移到其他天"
                                    aria-label="移到其他天"
                                    disabled={reordering}
                                    value={item.day_number}
                                    onChange={(e) =>
                                      moveStopToDay(item, Number(e.target.value))
                                    }
                                    className="px-1.5 py-1 rounded-lg border border-[#E5E1D8] bg-[#FAF9F5] text-[11px] font-semibold tabular-nums"
                                  >
                                    {daysArray.map((d) => (
                                      <option key={d} value={d}>
                                        D{d}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  title="移回景點池"
                                  aria-label="移回景點池"
                                  disabled={reordering}
                                  onClick={() => removeStop(p.id)}
                                  className="p-1.5 rounded-lg text-[#6B665D] hover:text-red-600 transition cursor-pointer"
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
                                    className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                                    <span>{w.message}</span>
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

                {/* Quick Add Unscheduled Place */}
                {unscheduledPlaces.length > 0 && activeDay === dayNum && (
                  <div className="flex gap-2 pt-1">
                    <select
                      value={addingPlaceId}
                      onChange={(e) => setAddingPlaceId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#E5E1D8] bg-white text-xs text-[#1C1B18]"
                    >
                      <option value="">從景點池補進 Day {dayNum}...</option>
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
                      className="px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0C5E58] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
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
