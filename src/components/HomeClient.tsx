"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Compass,
  Instagram,
  Loader2,
  MapPin,
  Route,
  Sparkles,
  Users,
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
    const updated = [
      t,
      ...recentTrips.filter((x) => x.room_code !== t.room_code),
    ].slice(0, 6);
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
        setError(data.error || "建立旅程失敗，請確認伺服器設定。");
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
      setError("無法連線至伺服器，請稍後再試。");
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
        setError(checkData.error || "找不到該房間邀請碼，請再確認一次。");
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

  const missingCoreEnv = health && (!health.supabase || !health.gemini);

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFCF9]">
      {/* Minimal Editorial Header */}
      <header className="border-b border-[#E6E1D6] bg-[#FDFCF9]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00853E] text-white flex items-center justify-center shadow-[0_2px_8px_rgba(0,133,62,0.28)]">
              <Compass className="w-4.5 h-4.5" strokeWidth={2.1} />
            </div>
            <span className="font-bold text-lg tracking-tight text-[#181816]">
              ReelRoute
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium text-[#4E4B44]">
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <Instagram className="w-3.5 h-3.5 text-[#DF4C2C]" />
              IG Reels 私訊匯入
            </span>
            <span className="hidden sm:inline text-[#D4CFC3]">|</span>
            <span className="hidden sm:inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#00853E]" />
              免註冊多人房間
            </span>
          </div>
        </div>
      </header>

      {/* Conditional setup alert only when required services are unconfigured */}
      {missingCoreEnv && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-2.5 flex items-center gap-2 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              尚有環境變數未設定（
              {[
                !health.supabase && "Supabase",
                !health.gemini && "Gemini AI",
              ]
                .filter(Boolean)
                .join("、")}
              ），請確認 .env.local 或 Vercel 設定。
            </span>
          </div>
        </div>
      )}

      {/* Main Two-Column Composition */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-5 sm:px-8 py-10 lg:py-16 grid lg:grid-cols-12 gap-12 lg:gap-14 items-start">
        {/* Left Editorial Narrative + Itinerary-style 3-Step Workflow */}
        <div className="lg:col-span-6 space-y-8 lg:pt-3">
          <div className="space-y-4">
            <h1 className="text-3xl sm:text-[2.75rem] font-extrabold tracking-[-0.025em] leading-[1.16] text-[#181816] text-balance">
              滑到的旅遊 Reels，
              <br />
              <span className="text-[#008F44]">直接變順路行程。</span>
            </h1>

            <p className="text-[#4E4B44] text-base leading-[1.7] max-w-[54ch]">
              不用再截圖堆滿相簿、逐家查地址與公休日。把 Instagram Reels
              直接分享給專屬 IG 小幫手，AI 自動辨識店名與亮點、釘上互動地圖，並與旅伴一起依真實路網距離排好每日動線。
            </p>
          </div>

          {/* Authored Vertical Route-Line Steps styled in the reference editorial tile trio */}
          <ol className="relative pl-6 space-y-6 border-l border-[#E0DBD0] ml-3">
            <li className="relative">
              <span className="absolute -left-[35px] top-0.5 w-6 h-6 rounded-lg bg-[#F6C8DC] text-[#9A2358] flex items-center justify-center shadow-[0_2px_6px_rgba(184,51,106,0.18)]">
                <Instagram className="w-3.5 h-3.5" strokeWidth={2.2} />
              </span>
              <h2 className="font-bold text-sm text-[#181816]">
                分享 IG Reels、貼文截圖或 Threads 連結
              </h2>
              <p className="text-xs text-[#4E4B44] mt-1 leading-relaxed">
                在 IG 按紙飛機傳給 Bot，多模態 AI 讀懂畫面字幕與旁白語音；也預留 OpenAPI 支援 Meta Muse 批次匯入 IG 珍藏。
              </p>
            </li>

            <li className="relative">
              <span className="absolute -left-[35px] top-0.5 w-6 h-6 rounded-lg bg-[#008F44] text-white flex items-center justify-center shadow-[0_2px_6px_rgba(0,143,68,0.26)]">
                <MapPin className="w-3.5 h-3.5" strokeWidth={2.2} />
              </span>
              <h2 className="font-bold text-sm text-[#181816]">
                旅伴共享互動地圖與景點池
              </h2>
              <p className="text-xs text-[#4E4B44] mt-1 leading-relaxed">
                透過 6 碼房間邀請碼加入同一趟旅行，依分類在地圖看相對位置，共同標記必去、投票與留言備忘。
              </p>
            </li>

            <li className="relative">
              <span className="absolute -left-[35px] top-0.5 w-6 h-6 rounded-lg bg-[#F0A036] text-[#181816] flex items-center justify-center shadow-[0_2px_6px_rgba(240,160,54,0.28)]">
                <Route className="w-3.5 h-3.5" strokeWidth={2.2} />
              </span>
              <h2 className="font-bold text-sm text-[#181816]">
                混合式 AI 動線排程與公休日防呆
              </h2>
              <p className="text-xs text-[#4E4B44] mt-1 leading-relaxed">
                結合真實路網移動時間、營業時間與公休日自動順路分天，手動微調撞到公休日立即提醒。
              </p>
            </li>
          </ol>

          {/* Recent Trips Quick Resume */}
          {recentTrips.length > 0 && (
            <div className="pt-6 border-t border-[#E6E1D6]">
              <p className="text-xs font-semibold text-[#4E4B44] mb-3">
                繼續規劃最近的旅程
              </p>
              <div className="flex flex-wrap gap-2">
                {recentTrips.map((rt) => (
                  <button
                    key={rt.room_code}
                    type="button"
                    onClick={() => router.push(`/trips/${rt.room_code}`)}
                    className="group inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E6E1D6] hover:border-[#00853E] text-sm font-medium text-[#181816] transition cursor-pointer shadow-[0_2px_8px_rgba(24,24,22,0.04)]"
                  >
                    <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded-md bg-[#FFF0E8] text-[#C83E20] font-bold">
                      {rt.room_code}
                    </span>
                    <span className="max-w-[160px] truncate">{rt.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#68645B] group-hover:text-[#00853E] group-hover:translate-x-0.5 transition" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Primary Action Panel: Create or Join Room */}
        <div className="lg:col-span-6">
          <div className="bg-white rounded-3xl border border-[#E5E1D8] shadow-[0_18px_46px_rgba(28,27,24,0.07)] p-6 sm:p-8">
            <div
              role="tablist"
              aria-label="選擇建立或加入旅程"
              className="grid grid-cols-2 p-1 rounded-2xl bg-[#F4F1EA] mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "create"}
                onClick={() => {
                  setTab("create");
                  setError(null);
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  tab === "create"
                    ? "bg-white text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.08)]"
                    : "text-[#545049] hover:text-[#1C1B18]"
                }`}
              >
                建立新旅程
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "join"}
                onClick={() => {
                  setTab("join");
                  setError(null);
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  tab === "join"
                    ? "bg-white text-[#1C1B18] shadow-[0_2px_8px_rgba(28,27,24,0.08)]"
                    : "text-[#545049] hover:text-[#1C1B18]"
                }`}
              >
                輸入邀請碼加入
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {tab === "create" ? (
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label
                    htmlFor="create-nickname"
                    className="block text-xs font-semibold text-[#545049] mb-1.5"
                  >
                    你的暱稱（顯示於推薦紀錄與留言）
                  </label>
                  <input
                    id="create-nickname"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="例如：小明"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm text-[#1C1B18] placeholder:text-[#78736A] transition"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="create-title"
                      className="block text-xs font-semibold text-[#545049] mb-1.5"
                    >
                      旅程名稱 <span className="text-[#D94F3D]">*</span>
                    </label>
                    <input
                      id="create-title"
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="例如：東京咖啡廳 4 天行"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm text-[#1C1B18] placeholder:text-[#78736A] transition"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="create-destination"
                      className="block text-xs font-semibold text-[#545049] mb-1.5"
                    >
                      目的地城市 <span className="text-[#D94F3D]">*</span>
                    </label>
                    <input
                      id="create-destination"
                      type="text"
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="例如：東京 / 台南 / 首爾"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm text-[#1C1B18] placeholder:text-[#78736A] transition"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="create-start"
                      className="block text-xs font-semibold text-[#545049] mb-1.5"
                    >
                      出發日期
                    </label>
                    <input
                      id="create-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (e.target.value > endDate) {
                          setEndDate(e.target.value);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm tabular-nums transition"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="create-end"
                      className="block text-xs font-semibold text-[#545049] mb-1.5"
                    >
                      回程日期
                    </label>
                    <input
                      id="create-end"
                      type="date"
                      value={endDate}
                      min={startDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm tabular-nums transition"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="create-transport"
                      className="block text-xs font-semibold text-[#545049] mb-1.5"
                    >
                      主要交通方式
                    </label>
                    <select
                      id="create-transport"
                      value={transportMode}
                      onChange={(e) =>
                        setTransportMode(
                          e.target.value as "transit" | "walking" | "driving"
                        )
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm transition"
                    >
                      <option value="transit">大眾運輸＋步行</option>
                      <option value="driving">開車自駕 / 騎車</option>
                      <option value="walking">純步行散步</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="create-hotel"
                      className="block text-xs font-semibold text-[#545049] mb-1.5"
                    >
                      住宿區域（選填，輔助起終點動線）
                    </label>
                    <input
                      id="create-hotel"
                      type="text"
                      value={hotelName}
                      onChange={(e) => setHotelName(e.target.value)}
                      placeholder="例如：新宿車站附近"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF9F5] focus:bg-white focus:border-[#D94F3D] text-sm text-[#1C1B18] placeholder:text-[#78736A] transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-2 py-3.5 rounded-xl bg-[#00853E] hover:bg-[#006E33] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-[0_6px_18px_rgba(0,133,62,0.24)] cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  {loading ? "建立旅程空間中..." : "建立多人旅遊房間"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="space-y-4">
                <div>
                  <label
                    htmlFor="join-nickname"
                    className="block text-xs font-semibold text-[#4E4B44] mb-1.5"
                  >
                    你的暱稱
                  </label>
                  <input
                    id="join-nickname"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="例如：小華"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#DF4C2C] text-sm text-[#181816] placeholder:text-[#78736A] transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="join-code"
                    className="block text-xs font-semibold text-[#4E4B44] mb-1.5"
                  >
                    6 碼房間邀請碼 <span className="text-[#DF4C2C]">*</span>
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    required
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="TYO482"
                    maxLength={10}
                    className="w-full px-4 py-3.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#DF4C2C] font-mono tabular-nums text-lg font-bold tracking-[0.22em] uppercase text-center text-[#181816] placeholder:text-[#9A948A] transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-[#DF4C2C] hover:bg-[#C43C1E] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-[0_6px_18px_rgba(223,76,44,0.24)] cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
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
