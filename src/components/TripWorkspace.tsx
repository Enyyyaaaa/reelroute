"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Compass,
  Copy,
  Instagram,
  List,
  Map as MapIcon,
  Plus,
  RefreshCw,
  Route,
  Users,
} from "lucide-react";
import type { Trip, TripFullPayload } from "@/types/travel";
import PlacePoolPanel from "@/components/PlacePoolPanel";
import ItineraryPanel from "@/components/ItineraryPanel";
import QuickImportModal from "@/components/QuickImportModal";
import IntegrationModal from "@/components/IntegrationModal";

const TravelMap = dynamic(() => import("@/components/TravelMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#EDEAE2] text-sm text-[#6B685F]">
      載入互動地圖中...
    </div>
  ),
});

export default function TripWorkspace({ roomCode }: { roomCode: string }) {
  const [data, setData] = useState<TripFullPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [nickname, setNickname] = useState("旅伴");
  const [mode, setMode] = useState<"pool" | "itinerary">("pool");
  const [mobileView, setMobileView] = useState<"panel" | "map">("panel");
  const [activeDay, setActiveDay] = useState<number | "all">("all");
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [relocatingPlaceId, setRelocatingPlaceId] = useState<string | null>(null);

  const [showImport, setShowImport] = useState(false);
  const [showIntegration, setShowIntegration] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [overallTip, setOverallTip] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const fetchTrip = useCallback(async () => {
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
    } catch {
      setError("載入旅程資料失敗，請檢查連線。");
    } finally {
      setLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    const saved = localStorage.getItem("reelroute_nickname");
    if (saved) setNickname(saved);
    fetchTrip();
  }, [fetchTrip]);

  async function copyRoomInvite() {
    const url = window.location.href;
    await navigator.clipboard.writeText(
      `一起來規劃【${data?.trip.title || "旅程"}】！\n房間邀請碼：${roomCode}\n連結：${url}`
    );
    setCopiedCode(true);
    showToast("已複製旅程邀請連結與房間碼！");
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
    }
  }

  async function handlePickLocation(placeId: string, lat: number, lng: number) {
    setRelocatingPlaceId(null);
    await handleUpdatePlace(placeId, {
      lat,
      lng,
      geo_precision: "manual",
    });
    showToast("已更新地點精確座標！");
  }

  async function handleDeletePlace(placeId: string) {
    const res = await fetch(`/api/trips/${roomCode}/places/${placeId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (selectedPlaceId === placeId) setSelectedPlaceId(null);
      await fetchTrip();
      showToast("已從景點池移除該地點。");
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
        showToast(json.error || "排程失敗，請稍後再試。");
        return;
      }
      setOverallTip(json.overall_tip || null);
      setActiveDay("all");
      await fetchTrip();
      showToast("AI 智慧動線行程規劃完成！");
    } catch {
      showToast("排程請求發生錯誤。");
    } finally {
      setGenerating(false);
    }
  }

  async function handleReorder(
    nextItems: Array<{
      place_id: string;
      day_number: number;
      sort_order: number;
      ai_note?: string;
    }>
  ) {
    const res = await fetch(`/api/trips/${roomCode}/itinerary/reorder`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: nextItems }),
    });
    if (res.ok) {
      await fetchTrip();
      showToast("已重新計算動線時間與營業衝突檢查！");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[#6B685F]">
        正在載入旅程空間 {roomCode}...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="text-4xl">🗺️</div>
        <h1 className="font-bold text-lg text-[#1C1B18]">
          {error || "找不到旅程房間"}
        </h1>
        <Link
          href="/"
          className="px-5 py-2.5 rounded-xl bg-[#E05A47] text-white text-sm font-semibold"
        >
          返回首頁建立或重新加入
        </Link>
      </div>
    );
  }

  const { trip, members, places, itinerary } = data;
  const hotelPin =
    trip.hotel_name && trip.hotel_lat !== null && trip.hotel_lng !== null
      ? { name: trip.hotel_name, lat: trip.hotel_lat, lng: trip.hotel_lng }
      : null;

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F9F8F4]">
      {/* Top Workspace Header */}
      <header className="shrink-0 bg-white border-b border-[#E7E5DE] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="p-2 rounded-xl hover:bg-[#F4F2EC] text-[#57534E] transition"
            title="回首頁"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm sm:text-base text-[#1C1B18] truncate">
                {trip.title}
              </h1>
              <button
                onClick={copyRoomInvite}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F4F2EC] hover:bg-[#E7E5DE] font-mono text-xs font-bold text-[#E05A47] cursor-pointer"
                title="點擊複製邀請碼與連結"
              >
                {trip.room_code}
                {copiedCode ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
            <div className="flex items-center gap-2.5 text-[11px] text-[#6B685F]">
              <span>
                📍 {trip.destination} · {trip.start_date} ~ {trip.end_date}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1">
                <Users className="w-3 h-3" />
                {members.map((m) => m.nickname).join("、") || nickname}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchTrip()}
            title="重新整理最新同步"
            className="p-2 rounded-xl border border-[#E7E5DE] hover:bg-[#F4F2EC] text-[#57534E] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowIntegration(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#F9D5CF] bg-[#FEF2F0] hover:bg-[#FDE4DF] text-[#C24130] text-xs font-semibold cursor-pointer"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">IG Bot / Muse</span>
          </button>

          <button
            onClick={() => setShowImport(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1C1B18] hover:bg-[#33312C] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            匯入地點
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Sidebar (Place Pool or Itinerary) */}
        <section
          className={`w-full lg:w-[460px] xl:w-[500px] shrink-0 border-r border-[#E7E5DE] flex flex-col bg-[#F9F8F4] min-h-0 ${
            mobileView === "map" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Mode Switch Tabs */}
          <div className="px-4 pt-3 pb-2 bg-white border-b border-[#E7E5DE]">
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F4F2EC]">
              <button
                onClick={() => setMode("pool")}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === "pool"
                    ? "bg-white text-[#1C1B18] shadow-2xs"
                    : "text-[#6B685F]"
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#E05A47]" />
                景點池 ({places.length})
              </button>
              <button
                onClick={() => setMode("itinerary")}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  mode === "itinerary"
                    ? "bg-white text-[#1C1B18] shadow-2xs"
                    : "text-[#6B685F]"
                }`}
              >
                <Route className="w-3.5 h-3.5 text-[#0F766E]" />
                AI 行程表 ({itinerary.length})
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            {mode === "pool" ? (
              <PlacePoolPanel
                places={places}
                selectedPlaceId={selectedPlaceId}
                relocatingPlaceId={relocatingPlaceId}
                nickname={nickname}
                onSelectPlace={(id) => {
                  setSelectedPlaceId(id);
                }}
                onStartRelocate={(id) => {
                  setRelocatingPlaceId(id);
                  if (id) setMobileView("map");
                }}
                onUpdatePlace={handleUpdatePlace}
                onDeletePlace={handleDeletePlace}
                onAddComment={handleAddComment}
              />
            ) : (
              <ItineraryPanel
                trip={trip}
                places={places}
                itinerary={itinerary}
                activeDay={activeDay}
                selectedPlaceId={selectedPlaceId}
                overallTip={overallTip}
                generating={generating}
                onSelectDay={setActiveDay}
                onSelectPlace={(id) => setSelectedPlaceId(id)}
                onGenerate={handleGenerateItinerary}
                onUpdateTripSettings={handleUpdateTripSettings}
                onReorder={handleReorder}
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
            places={places}
            itinerary={itinerary}
            activeDay={activeDay}
            selectedPlaceId={selectedPlaceId}
            onSelectPlace={(id) => setSelectedPlaceId(id)}
            relocatingPlaceId={relocatingPlaceId}
            onPickLocation={handlePickLocation}
            hotel={hotelPin}
          />
        </section>

        {/* Mobile Floating Toggle (List <-> Map) */}
        <div className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-[1500]">
          <button
            onClick={() =>
              setMobileView((v) => (v === "panel" ? "map" : "panel"))
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1C1B18] text-white text-xs font-bold shadow-xl cursor-pointer"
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

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[2500] bg-[#1C1B18] text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl">
          {toast}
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
    </div>
  );
}
