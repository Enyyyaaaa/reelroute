"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  Instagram,
  MapPin,
  Route,
  Sparkles,
  Users,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface RecentTrip {
  room_code: string;
  title: string;
  destination: string;
}

interface HealthStatus {
  supabase: boolean;
  gemini: boolean;
  instagram: boolean;
}

function defaultDates() {
  const start = new Date();
  start.setDate(start.getDate() + 14);
  const end = new Date(start);
  end.setDate(end.getDate() + 3);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export default function HomeClient() {
  const router = useRouter();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [recentTrips, setRecentTrips] = useState<RecentTrip[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  // Create form state
  const dates = defaultDates();
  const [nickname, setNickname] = useState("");
  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(dates.start);
  const [endDate, setEndDate] = useState(dates.end);
  const [hotelName, setHotelName] = useState("");
  const [transportMode, setTransportMode] = useState<
    "transit" | "walking" | "driving"
  >("transit");

  // Join form state
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedNick = localStorage.getItem("reelroute_nickname");
    if (savedNick) setNickname(savedNick);

    try {
      const savedTrips = JSON.parse(
        localStorage.getItem("reelroute_recent_trips") || "[]"
      ) as RecentTrip[];
      if (Array.isArray(savedTrips)) setRecentTrips(savedTrips.slice(0, 5));
    } catch {
      // ignore
    }

    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => {
        if (d?.services) setHealth(d.services);
      })
      .catch(() => {});
  }, []);

  function rememberTrip(t: RecentTrip, nick: string) {
    localStorage.setItem("reelroute_nickname", nick);
    const updated = [t, ...recentTrips.filter((x) => x.room_code !== t.room_code)].slice(
      0,
      6
    );
    localStorage.setItem("reelroute_recent_trips", JSON.stringify(updated));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanNick = nickname.trim() || "旅伴";
    if (!title.trim() || !destination.trim()) {
      setError("請填寫旅程名稱與目的地城市。");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          destination: destination.trim(),
          start_date: startDate,
          end_date: endDate,
          nickname: cleanNick,
          transport_mode: transportMode,
          hotel_name: hotelName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "建立旅程失敗，請確認環境變數設定。");
        return;
      }

      rememberTrip(
        {
          room_code: data.trip.room_code,
          title: data.trip.title,
          destination: data.trip.destination,
        },
        cleanNick
      );
      router.push(`/trips/${data.trip.room_code}`);
    } catch {
      setError("無法連線至伺服器。");
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const code = joinCode.trim().toUpperCase();
    const cleanNick = nickname.trim() || "旅伴";
    if (code.length < 4) {
      setError("請輸入 6 碼房間邀請碼。");
      return;
    }

    setLoading(true);
    try {
      const checkRes = await fetch(`/api/trips/${encodeURIComponent(code)}`);
      const checkData = await checkRes.json();
      if (!checkRes.ok) {
        setError(checkData.error || "找不到該房間碼。");
        return;
      }

      await fetch(`/api/trips/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: cleanNick }),
      });

      rememberTrip(
        {
          room_code: checkData.trip.room_code,
          title: checkData.trip.title,
          destination: checkData.trip.destination,
        },
        cleanNick
      );
      router.push(`/trips/${checkData.trip.room_code}`);
    } catch {
      setError("加入旅程失敗，請稍後再試。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-[#E7E5DE] bg-white/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E05A47] text-white flex items-center justify-center shadow-sm">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight">ReelRoute</span>
              <span className="ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-[#F3EFE6] text-[#6B685F]">
                AI 社群旅遊規劃
              </span>
            </div>
          </div>

          {health && (
            <div className="hidden sm:flex items-center gap-3 text-xs text-[#6B685F]">
              <StatusBadge label="Supabase" ok={health.supabase} />
              <StatusBadge label="Gemini AI" ok={health.gemini} />
              <StatusBadge label="IG Bot" ok={health.instagram} />
            </div>
          )}
        </div>
      </header>

      {/* Main Hero + Room Entry */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-5 py-10 md:py-16 grid lg:grid-cols-12 gap-10 items-start">
        {/* Left Pitch */}
        <div className="lg:col-span-6 space-y-7 pt-2">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FEF2F0] text-[#C24130] text-xs font-semibold border border-[#F9D5CF]">
            <Instagram className="w-3.5 h-3.5" />
            支援 IG Reels 私訊直傳 ＋ Threads ＋ Meta Muse OpenAPI
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.18] text-[#1C1B18]">
            滑到的旅遊 Reels，
            <br />
            <span className="text-[#E05A47]">一鍵變順路行程。</span>
          </h1>

          <p className="text-[#57534E] text-base sm:text-lg leading-relaxed max-w-xl">
            不用再截圖存相簿、一個個查地址跟營業時間。直接把 Instagram Reels
            傳給專屬 IG 小幫手，AI 自動辨識店名與特色、釘上互動地圖，再依交通距離與公休日幫你排好最順動線。
          </p>

          <div className="grid sm:grid-cols-2 gap-3.5 pt-2">
            <FeatureCard
              icon={<Instagram className="w-4 h-4 text-[#E05A47]" />}
              title="IG DM 秒收景點"
              desc="看 Reels 按紙飛機分享給 Bot，多模態 AI 直接讀字幕＋聽語音整理。"
            />
            <FeatureCard
              icon={<MapPin className="w-4 h-4 text-[#0F766E]" />}
              title="互動地圖視覺化"
              desc="景點、咖啡廳、餐廳自動分類著色，相對位置與動線一目了然。"
            />
            <FeatureCard
              icon={<Route className="w-4 h-4 text-[#2563EB]" />}
              title="防踩雷 AI 動線排程"
              desc="結合真實路網移動時間、營業時間與公休日，避開繞路與撲空。"
            />
            <FeatureCard
              icon={<Users className="w-4 h-4 text-[#B45309]" />}
              title="免註冊房間協作"
              desc="傳送 6 碼邀請碼給旅伴，共同推薦地點、投票必去與留言討論。"
            />
          </div>

          {recentTrips.length > 0 && (
            <div className="pt-3 border-t border-[#E7E5DE]">
              <p className="text-xs font-semibold text-[#6B685F] uppercase tracking-wider mb-2.5">
                最近開啟的旅程
              </p>
              <div className="flex flex-wrap gap-2">
                {recentTrips.map((rt) => (
                  <button
                    key={rt.room_code}
                    onClick={() => router.push(`/trips/${rt.room_code}`)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E7E5DE] hover:border-[#E05A47] text-sm font-medium transition cursor-pointer shadow-2xs"
                  >
                    <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#F5F3EE] text-[#E05A47] font-bold">
                      {rt.room_code}
                    </span>
                    <span>{rt.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#A8A29E]" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Card: Create or Join Room */}
        <div className="lg:col-span-6">
          <div className="bg-white rounded-3xl border border-[#E7E5DE] shadow-[0_14px_40px_rgba(28,27,24,0.06)] p-6 sm:p-8">
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F4F2EC] mb-6">
              <button
                type="button"
                onClick={() => {
                  setTab("create");
                  setError(null);
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  tab === "create"
                    ? "bg-white text-[#1C1B18] shadow-xs"
                    : "text-[#6B685F] hover:text-[#1C1B18]"
                }`}
              >
                建立新旅程
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("join");
                  setError(null);
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  tab === "join"
                    ? "bg-white text-[#1C1B18] shadow-xs"
                    : "text-[#6B685F] hover:text-[#1C1B18]"
                }`}
              >
                輸入邀請碼加入
              </button>
            </div>

            {error && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {tab === "create" ? (
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                    你的暱稱（顯示在推薦紀錄與留言）
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="例如：小明"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E05A47]/30 focus:border-[#E05A47] text-sm"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                      旅程名稱 *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="例如：東京咖啡廳 4 天行"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E05A47]/30 focus:border-[#E05A47] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                      目的地城市 *
                    </label>
                    <input
                      type="text"
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="例如：東京 / 台南 / 首爾"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E05A47]/30 focus:border-[#E05A47] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                      出發日期
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:border-[#E05A47] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                      回程日期
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:border-[#E05A47] text-sm"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                      主要交通方式
                    </label>
                    <select
                      value={transportMode}
                      onChange={(e) =>
                        setTransportMode(
                          e.target.value as "transit" | "walking" | "driving"
                        )
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:border-[#E05A47] text-sm"
                    >
                      <option value="transit">🚇 大眾運輸＋步行</option>
                      <option value="driving">🚗 開車自駕 / 騎車</option>
                      <option value="walking">🚶 純步行散步</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                      住宿地點（選填，輔助排動線）
                    </label>
                    <input
                      type="text"
                      value={hotelName}
                      onChange={(e) => setHotelName(e.target.value)}
                      placeholder="例如：新宿車站附近"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:border-[#E05A47] text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 py-3.5 rounded-xl bg-[#E05A47] hover:bg-[#C94B39] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {loading ? "建立旅程空間中..." : "建立多人旅遊房間"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                    你的暱稱
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="例如：小華"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E05A47]/30 focus:border-[#E05A47] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#57534E] mb-1.5">
                    6 碼房間邀請碼 *
                  </label>
                  <input
                    type="text"
                    required
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="例如：TYO482"
                    maxLength={10}
                    className="w-full px-4 py-3 rounded-xl border border-[#E7E5DE] bg-[#FAFAF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E] font-mono text-lg tracking-[0.2em] uppercase text-center"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  {loading ? "加入房間中..." : "進入共享旅遊空間"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="p-4 rounded-2xl bg-white border border-[#E7E5DE] shadow-2xs">
      <div className="flex items-center gap-2 font-semibold text-sm text-[#1C1B18] mb-1">
        {icon}
        {title}
      </div>
      <p className="text-xs text-[#6B685F] leading-relaxed">{desc}</p>
    </div>
  );
}

function StatusBadge({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
        ok
          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
          : "bg-amber-50 border-amber-200 text-amber-700"
      }`}
    >
      <CheckCircle2 className="w-3 h-3" />
      {label}
    </span>
  );
}
