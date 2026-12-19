"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Instagram,
  List,
  Map as MapIcon,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  UserRound,
  Users,
} from "lucide-react";
import type { Trip, TripFullPayload } from "@/types/travel";
import PlacePoolPanel from "@/components/PlacePoolPanel";
import ItineraryPanel, {
  type ReorderItemPayload,
} from "@/components/ItineraryPanel";
import QuickImportModal from "@/components/QuickImportModal";
import IntegrationModal from "@/components/IntegrationModal";
import ExportItineraryModal from "@/components/ExportItineraryModal";
import { LineDogMark } from "@/components/RollingDogScene";
import { getTripDayCount, isCustomTimeBlock } from "@/lib/schedule-validator";

const TravelMap = dynamic(() => import("@/components/TravelMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[#ECE8DF] animate-pulse flex items-center justify-center text-xs font-medium text-[#6B665D]">
      載入互動地圖中...
    </div>
  ),
});

export default function TripWorkspace({ roomCode }: { roomCode: string }) {
  const [data, setData] = useState<TripFullPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [nickname, setNickname] = useState("旅伴");
  const [editingNick, setEditingNick] = useState(false);
  const [nickDraft, setNickDraft] = useState("");

  const [mode, setMode] = useState<"pool" | "itinerary">("pool");
  const [mobileView, setMobileView] = useState<"panel" | "map">("panel");
  const [activeDay, setActiveDay] = useState<number | "all">("all");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [relocatingPlaceId, setRelocatingPlaceId] = useState<string | null>(
    null
  );

  const [showImport, setShowImport] = useState(false);
  const [showIntegration, setShowIntegration] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [prefsOpenSignal, setPrefsOpenSignal] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [overallTip, setOverallTip] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const fetchTrip = useCallback(
    async (manualRefresh = false) => {
      if (manualRefresh) setRefreshing(true);
      try {
        const res = await fetch(`/api/trips/${encodeURIComponent(roomCode)}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "找不到該旅程房間。");
          return;
        }
        setData(json as TripFullPayload);
        setError(null);
        if (manualRefresh) showToast("已同步最新景點與行程資料");
      } catch {
        setError("載入旅程資料失敗，請檢查網路連線。");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [roomCode, showToast]
  );

  useEffect(() => {
    const saved = localStorage.getItem("reelroute_nickname");
    if (saved) setNickname(saved);
    fetchTrip();
  }, [fetchTrip]);

  async function saveNickname(e: React.FormEvent) {
    e.preventDefault();
    const clean = nickDraft.trim();
    if (!clean) {
      setEditingNick(false);
      return;
    }
    setNickname(clean);
    localStorage.setItem("reelroute_nickname", clean);
    setEditingNick(false);
    await fetch(`/api/trips/${encodeURIComponent(roomCode)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname: clean }),
    });
    await fetchTrip();
    showToast(`已切換暱稱為「${clean}」`);
  }

  async function copyRoomInvite() {
    const url = window.location.href;
    await navigator.clipboard.writeText(
      `一起來規劃【${data?.trip.title || "旅程"}】！\n房間邀請碼：${roomCode}\n連結：${url}`
    );
    setCopiedCode(true);
    showToast("已複製旅程邀請連結與房間碼");
    setTimeout(() => setCopiedCode(false), 1800);
  }

  async function handleUpdatePlace(
    placeId: string,
    patch: Record<string, unknown>
  ) {
    const res = await fetch(`/api/trips/${roomCode}/places/${placeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await fetchTrip();
      if ("address" in patch && patch.address) {
        showToast("已儲存地址並自動重新定位");
      }
    }
  }

  async function handlePickLocation(placeId: string, lat: number, lng: number) {
    setRelocatingPlaceId(null);
    await handleUpdatePlace(placeId, {
      lat,
      lng,
      geo_precision: "manual",
    });
    showToast("已更新地點精確座標");
  }

  async function handleDeletePlace(placeId: string) {
    const res = await fetch(`/api/trips/${roomCode}/places/${placeId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (selectedPlaceId === placeId) setSelectedPlaceId(null);
      await fetchTrip();
      showToast("已從景點池移除該地點");
    }
  }

  async function handleAddComment(placeId: string, content: string) {
    const res = await fetch(
      `/api/trips/${roomCode}/places/${placeId}/comments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author_name: nickname, content }),
      }
    );
    if (res.ok) {
      await fetchTrip();
    }
  }

  async function handleUpdateTripSettings(patch: Partial<Trip>) {
    const res = await fetch(`/api/trips/${roomCode}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await fetchTrip();
      if ("start_date" in patch || "end_date" in patch) {
        showToast("已更新旅程天數與日期");
      }
    }
  }

  async function handleGenerateItinerary(extraPreferences: string) {
    setGenerating(true);
    try {
      const res = await fetch(`/api/trips/${roomCode}/itinerary/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extra_preferences: extraPreferences }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "排程失敗，請稍後再試");
        return;
      }
      setOverallTip(json.overall_tip || null);
      setActiveDay("all");
      await fetchTrip();
      showToast(
        json.locked_preserved > 0
          ? `AI 排程完成，已固定保留 ${json.locked_preserved} 筆鎖定預約`
          : "AI 智慧動線行程規劃完成"
      );
    } catch {
      showToast("排程請求發生錯誤");
    } finally {
      setGenerating(false);
    }
  }

  async function handleReorder(
    nextItems: ReorderItemPayload[],
    toastMessage?: string
  ) {
    setReordering(true);
    try {
      const res = await fetch(`/api/trips/${roomCode}/itinerary/reorder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: nextItems }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        await fetchTrip();
        showToast(toastMessage || "已重新計算動線時間與營業衝突檢查");
      } else {
        showToast(json.error || "儲存變更失敗，請稍後再試");
      }
    } finally {
      setReordering(false);
    }
  }

  async function handleAddCustomBlock(payload: {
    title: string;
    day_number: number;
    start_time?: string;
    end_time?: string;
    note?: string;
    is_locked?: boolean;
  }) {
    const res = await fetch(`/api/trips/${roomCode}/itinerary/custom`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, added_by: nickname }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchTrip();
      showToast(`已新增空白行程「${payload.title}」到 Day ${payload.day_number}`);
    } else {
      showToast(json.error || "新增空白行程失敗");
    }
  }

  // Split-screen skeleton loading state
  if (loading) {
    return (
      <div className="h-screen flex flex-col overflow-hidden bg-[#F9F8F4]">
        <header className="h-15 bg-white border-b border-[#E5E1D8] px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#F4F1EA] animate-pulse" />
            <div className="space-y-1.5">
              <div className="w-40 h-4 rounded-md bg-[#F4F1EA] animate-pulse" />
              <div className="w-28 h-3 rounded-md bg-[#F4F1EA] animate-pulse" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="w-24 h-8 rounded-xl bg-[#F4F1EA] animate-pulse" />
            <div className="w-20 h-8 rounded-xl bg-[#F4F1EA] animate-pulse" />
          </div>
        </header>
        <div className="flex-1 flex min-h-0">
          <div className="w-full lg:w-[460px] xl:w-[500px] border-r border-[#E5E1D8] p-4 space-y-3">
            <div className="h-10 rounded-xl bg-[#EFECE4] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#E5E1D8] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#E5E1D8] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#E5E1D8] animate-pulse" />
          </div>
          <div className="hidden lg:block flex-1 bg-[#ECE8DF] animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4 bg-[#F9F8F4]">
        <div className="w-12 h-12 rounded-2xl bg-white border border-[#E5E1D8] flex items-center justify-center text-[#D94F3D]">
          <MapPin className="w-6 h-6" />
        </div>
        <h1 className="font-bold text-lg text-[#1C1B18]">
          {error || "找不到旅程房間"}
        </h1>
        <p className="text-xs text-[#545049] max-w-xs">
          請確認 6 碼房間邀請碼是否正確，或返回首頁建立新的旅遊房間。
        </p>
        <Link
          href="/"
          className="px-5 py-2.5 rounded-xl bg-[#D94F3D] hover:bg-[#BE4131] text-white text-sm font-semibold transition"
        >
          返回首頁
        </Link>
      </div>
    );
  }

  const { trip, members, places, itinerary } = data;
  const poolPlaces = places.filter((p) => !isCustomTimeBlock(p));
  const hotelPin =
    trip.hotel_name && trip.hotel_lat !== null && trip.hotel_lng !== null
      ? { name: trip.hotel_name, lat: trip.hotel_lat, lng: trip.hotel_lng }
      : null;

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#FDFCF9]">
      {/* Top Workspace Bar */}
      <header className="shrink-0 bg-white border-b border-[#E6E1D6] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/"
            aria-label="返回首頁"
            className="flex items-center gap-1.5 pr-1 rounded-xl hover:opacity-85 transition"
            title="回首頁"
          >
            <ArrowLeft className="w-4 h-4 text-[#4E4B44]" />
            <LineDogMark size={28} />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm sm:text-base text-[#181816] truncate">
                {trip.title}
              </h1>
              <button
                type="button"
                onClick={copyRoomInvite}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF0E8] hover:bg-[#FFE3D3] font-mono tabular-nums text-xs font-bold text-[#C83E20] transition cursor-pointer"
                title="點擊複製房間邀請碼與連結"
              >
                {trip.room_code}
                {copiedCode ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#4E4B44] tabular-nums">
              <button
                type="button"
                onClick={() => {
                  setMode("itinerary");
                  setPrefsOpenSignal((n) => n + 1);
                }}
                title="點擊調整旅程日期與天數"
                className="inline-flex items-center gap-1 font-medium hover:text-[#00853E] transition cursor-pointer"
              >
                <MapPin className="w-3 h-3 text-[#00853E]" />
                {trip.destination} · {trip.start_date.slice(5).replace("-", "/")}–
                {trip.end_date.slice(5).replace("-", "/")}（
                {getTripDayCount(trip.start_date, trip.end_date)} 天）
              </button>
              <span className="hidden md:inline-flex items-center gap-1 text-[#68645B]">
                <Users className="w-3 h-3" />
                {members.map((m) => m.nickname).join("、") || nickname}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Inline editable nickname chip */}
          {editingNick ? (
            <form onSubmit={saveNickname} className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={nickDraft}
                onChange={(e) => setNickDraft(e.target.value)}
                onBlur={() => setEditingNick(false)}
                placeholder="輸入暱稱"
                className="w-24 px-2.5 py-1.5 rounded-full border border-[#00853E] bg-white text-xs text-[#181816]"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNickDraft(nickname);
                setEditingNick(true);
              }}
              title="點擊更改你的顯示暱稱"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6E1D6] hover:bg-[#F3EFE8] text-xs font-semibold text-[#4E4B44] transition cursor-pointer"
            >
              <UserRound className="w-3.5 h-3.5 text-[#00853E]" />
              {nickname}
            </button>
          )}

          <button
            type="button"
            onClick={() => fetchTrip(true)}
            disabled={refreshing}
            title="同步最新資料"
            aria-label="同步最新資料"
            className="p-2 rounded-full border border-[#E6E1D6] hover:bg-[#F3EFE8] text-[#4E4B44] transition cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#00853E]" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={() => setShowIntegration(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#F4C4D8] bg-[#FDF0F6] hover:bg-[#FCE3EE] text-[#9E2659] text-xs font-bold transition cursor-pointer"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">IG / Muse</span>
          </button>

          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-bold shadow-[0_2px_8px_rgba(0,133,62,0.22)] transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            匯入
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Sidebar */}
        <section
          className={`w-full lg:w-[460px] xl:w-[500px] shrink-0 border-r border-[#E6E1D6] flex flex-col bg-[#FDFCF9] min-h-0 ${
            mobileView === "map" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Mode Switch Tabs */}
          <div className="px-4 pt-3 pb-2.5 bg-white border-b border-[#E6E1D6]">
            <div
              role="tablist"
              aria-label="切換景點池與 AI 行程表"
              className="grid grid-cols-2 p-1 rounded-xl bg-[#F3EFE8]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "pool"}
                onClick={() => setMode("pool")}
                className={`py-2 rounded-lg text-xs font-bold tabular-nums flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === "pool"
                    ? "bg-white text-[#181816] shadow-[0_1px_4px_rgba(24,24,22,0.08)]"
                    : "text-[#4E4B44] hover:text-[#181816]"
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#DF4C2C]" />
                景點池 ({poolPlaces.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "itinerary"}
                onClick={() => setMode("itinerary")}
                className={`py-2 rounded-lg text-xs font-bold tabular-nums flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === "itinerary"
                    ? "bg-white text-[#181816] shadow-[0_1px_4px_rgba(24,24,22,0.08)]"
                    : "text-[#4E4B44] hover:text-[#181816]"
                }`}
              >
                <Route className="w-3.5 h-3.5 text-[#00853E]" />
                AI 行程表 ({itinerary.length})
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            {mode === "pool" ? (
              <PlacePoolPanel
                places={poolPlaces}
                selectedPlaceId={selectedPlaceId}
                relocatingPlaceId={relocatingPlaceId}
                nickname={nickname}
                onSelectPlace={(id) => setSelectedPlaceId(id)}
                onStartRelocate={(id) => {
                  setRelocatingPlaceId(id);
                  if (id) setMobileView("map");
                }}
                onUpdatePlace={handleUpdatePlace}
                onDeletePlace={handleDeletePlace}
                onAddComment={handleAddComment}
                onOpenImport={() => setShowImport(true)}
                onOpenIntegration={() => setShowIntegration(true)}
              />
            ) : (
              <ItineraryPanel
                trip={trip}
                places={poolPlaces}
                itinerary={itinerary}
                activeDay={activeDay}
                selectedPlaceId={selectedPlaceId}
                overallTip={overallTip}
                generating={generating}
                reordering={reordering}
                onSelectDay={setActiveDay}
                onSelectPlace={(id) => setSelectedPlaceId(id)}
                onGenerate={handleGenerateItinerary}
                onUpdateTripSettings={handleUpdateTripSettings}
                onReorder={handleReorder}
                onAddCustomBlock={handleAddCustomBlock}
                onOpenExport={() => setShowExport(true)}
                onSwitchToPool={() => setMode("pool")}
                prefsOpenSignal={prefsOpenSignal}
              />
            )}
          </div>
        </section>

        {/* Right Interactive Map */}
        <section
          className={`flex-1 min-w-0 relative ${
            mobileView === "panel" ? "hidden lg:block" : "block"
          }`}
        >
          <TravelMap
            mode={mode}
            places={poolPlaces}
            itinerary={itinerary}
            activeDay={activeDay}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={(id) => setSelectedPlaceId(id)}
            relocatingPlaceId={relocatingPlaceId}
            onCancelRelocate={() => setRelocatingPlaceId(null)}
            onPickLocation={handlePickLocation}
            hotel={hotelPin}
          />
        </section>

        {/* Mobile Floating Toggle (Thumb Zone) */}
        <div className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-[1500]">
          <button
            type="button"
            onClick={() =>
              setMobileView((v) => (v === "panel" ? "map" : "panel"))
            }
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#1C1B18] text-white text-xs font-bold shadow-[0_10px_28px_rgba(28,27,24,0.32)] cursor-pointer"
          >
            {mobileView === "panel" ? (
              <>
                <MapIcon className="w-4 h-4" />
                切換互動地圖
              </>
            ) : (
              <>
                <List className="w-4 h-4" />
                返回清單檢視
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Status Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[2500] bg-[#1C1B18] text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-[0_12px_30px_rgba(28,27,24,0.28)] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Modals */}
      {showImport && (
        <QuickImportModal
          roomCode={roomCode}
          nickname={nickname}
          onClose={() => setShowImport(false)}
          onSuccess={async (msg) => {
            await fetchTrip();
            showToast(msg);
          }}
        />
      )}

      {showIntegration && (
        <IntegrationModal
          roomCode={roomCode}
          tripTitle={trip.title}
          nickname={nickname}
          onClose={() => setShowIntegration(false)}
        />
      )}

      {showExport && (
        <ExportItineraryModal
          trip={trip}
          itinerary={itinerary}
          onClose={() => setShowExport(false)}
        />
      )}
    </div>
  );
}
