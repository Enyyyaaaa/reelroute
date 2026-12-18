"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Loader2, X } from "lucide-react";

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

/** Minimal geometric ReelRoute emblem in the editorial Kelly Green, Vermilion, Marigold & Blush palette. */
function ReelRouteEmblem({ size = 84 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      fill="none"
      aria-hidden="true"
    >
      {/* Warm Marigold tilted horizon oval */}
      <ellipse
        cx="44"
        cy="44"
        rx="30"
        ry="20"
        transform="rotate(-34 44 44)"
        fill="#E45232"
      />
      <ellipse
        cx="46"
        cy="46"
        rx="26"
        ry="14"
        transform="rotate(-34 46 46)"
        fill="#FDFCF9"
        fillOpacity="0.14"
        stroke="#F0A036"
        strokeWidth="3.5"
      />
      {/* Kelly Green route arc & destination dot */}
      <path
        d="M22 61C31 54 44 49 58 31"
        stroke="#008F44"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="62" cy="25" r="6" fill="#008F44" />
      <circle cx="23" cy="61" r="4.5" fill="#F6C8DC" />
    </svg>
  );
}

export default function HomeClient() {
  const router = useRouter();
  const formAnchorRef = useRef<HTMLDivElement | null>(null);

  const [panel, setPanel] = useState<"create" | "join" | null>(null);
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
      if (Array.isArray(savedTrips)) setRecentTrips(savedTrips.slice(0, 4));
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel && !loading) {
        setPanel(null);
        setError(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [panel, loading]);

  function openPanel(next: "create" | "join") {
    setError(null);
    setPanel((curr) => (curr === next ? null : next));
    setTimeout(() => {
      formAnchorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 40);
  }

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
      setError("請填寫旅程名稱與目的地。");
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
        setError(data.error || "建立旅程失敗，請確認環境設定。");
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
        setError(checkData.error || "找不到該房間邀請碼。");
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
    <div className="min-h-screen flex flex-col bg-[#FDFCF9] text-[#181816] relative overflow-hidden">
      {/* Subtle editorial color-block horizon accent at very bottom edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-1.5 grid grid-cols-4 z-20"
      >
        <div className="bg-[#008F44]" />
        <div className="bg-[#F0A036]" />
        <div className="bg-[#E45232]" />
        <div className="bg-[#F6C8DC]" />
      </div>

      {/* Whisper-quiet Minimal Top Nav */}
      <header className="w-full max-w-6xl mx-auto px-6 sm:px-10 h-20 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setPanel(null);
            setError(null);
          }}
          aria-label="ReelRoute 首頁"
          className="flex items-center gap-2 cursor-pointer group"
        >
          <ReelRouteEmblem size={30} />
        </button>

        <nav className="flex items-center gap-6 text-xs sm:text-sm font-medium text-[#4E4B44]">
          <button
            type="button"
            onClick={() => openPanel("create")}
            className={`transition cursor-pointer ${
              panel === "create"
                ? "text-[#00853E] font-semibold"
                : "hover:text-[#00853E]"
            }`}
          >
            建立旅程
          </button>
          <button
            type="button"
            onClick={() => openPanel("join")}
            className={`transition cursor-pointer ${
              panel === "join"
                ? "text-[#DF4C2C] font-semibold"
                : "hover:text-[#DF4C2C]"
            }`}
          >
            加入房間
          </button>
        </nav>
      </header>

      {missingCoreEnv && (
        <div className="max-w-md mx-auto px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          <span>
            尚未設定{" "}
            {[!health.supabase && "Supabase", !health.gemini && "Gemini AI"]
              .filter(Boolean)
              .join(" / ")}
          </span>
        </div>
      )}

      {/* Centered Poster-Style Hero */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-16 pt-4">
        <div className="w-full max-w-xl mx-auto flex flex-col items-center text-center">
          {/* Iconic Brand Emblem */}
          <div className="mb-5">
            <ReelRouteEmblem size={92} />
          </div>

          {/* Bold Centered Wordmark */}
          <h1 className="text-5xl sm:text-6xl font-extrabold tracking-[-0.04em] leading-none text-[#181816]">
            Reel<span className="text-[#008F44]">Route</span>
          </h1>

          {/* Concise One-Line Subhead */}
          <p className="mt-4 text-sm sm:text-base font-medium text-[#4E4B44] tracking-wide">
            把滑到的 Reels，直接排成順路行程
          </p>

          {/* Primary Actions */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openPanel("create")}
              className={`px-7 py-3 rounded-full text-sm font-semibold transition cursor-pointer ${
                panel === "create"
                  ? "bg-[#006E33] text-white shadow-[0_8px_22px_rgba(0,133,62,0.28)]"
                  : "bg-[#00853E] hover:bg-[#006E33] text-white shadow-[0_6px_18px_rgba(0,133,62,0.22)]"
              }`}
            >
              建立新旅程
            </button>
            <button
              type="button"
              onClick={() => openPanel("join")}
              className={`px-7 py-3 rounded-full text-sm font-semibold border transition cursor-pointer ${
                panel === "join"
                  ? "bg-[#DF4C2C] border-[#DF4C2C] text-white shadow-[0_8px_22px_rgba(223,76,44,0.24)]"
                  : "bg-white border-[#DED9CE] hover:border-[#DF4C2C] text-[#181816] hover:text-[#DF4C2C]"
              }`}
            >
              輸入邀請碼
            </button>
          </div>

          {/* Progressive Inline Form (appears cleanly only when needed) */}
          <div ref={formAnchorRef} className="w-full">
            {panel && (
              <div className="animate-dialog-enter mt-8 w-full max-w-md mx-auto bg-white rounded-3xl border border-[#E6E1D6] shadow-[0_20px_50px_rgba(24,24,22,0.08)] p-6 text-left">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-bold text-[#181816]">
                    {panel === "create" ? "建立新旅程" : "加入旅程房間"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPanel(null);
                      setError(null);
                    }}
                    aria-label="收起表單"
                    className="p-1 rounded-lg text-[#68645B] hover:bg-[#F3EFE8] hover:text-[#181816] transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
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

                {panel === "create" ? (
                  <form onSubmit={handleCreate} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="create-title"
                          className="block text-xs font-semibold text-[#4E4B44] mb-1"
                        >
                          旅程名稱 *
                        </label>
                        <input
                          id="create-title"
                          type="text"
                          required
                          autoFocus
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="東京 4 天行"
                          className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="create-destination"
                          className="block text-xs font-semibold text-[#4E4B44] mb-1"
                        >
                          目的地 *
                        </label>
                        <input
                          id="create-destination"
                          type="text"
                          required
                          value={destination}
                          onChange={(e) => setDestination(e.target.value)}
                          placeholder="東京 / 台南"
                          className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="create-start"
                          className="block text-xs font-semibold text-[#4E4B44] mb-1"
                        >
                          出發日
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
                          className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="create-end"
                          className="block text-xs font-semibold text-[#4E4B44] mb-1"
                        >
                          回程日
                        </label>
                        <input
                          id="create-end"
                          type="date"
                          value={endDate}
                          min={startDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="create-nickname"
                          className="block text-xs font-semibold text-[#4E4B44] mb-1"
                        >
                          你的暱稱
                        </label>
                        <input
                          id="create-nickname"
                          type="text"
                          value={nickname}
                          onChange={(e) => setNickname(e.target.value)}
                          placeholder="小明"
                          className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="create-transport"
                          className="block text-xs font-semibold text-[#4E4B44] mb-1"
                        >
                          交通方式
                        </label>
                        <select
                          id="create-transport"
                          value={transportMode}
                          onChange={(e) =>
                            setTransportMode(
                              e.target.value as "transit" | "walking" | "driving"
                            )
                          }
                          className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm"
                        >
                          <option value="transit">大眾運輸</option>
                          <option value="driving">開車 / 騎車</option>
                          <option value="walking">步行</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="create-hotel"
                        className="block text-xs font-semibold text-[#4E4B44] mb-1"
                      >
                        住宿區域（選填）
                      </label>
                      <input
                        id="create-hotel"
                        type="text"
                        value={hotelName}
                        onChange={(e) => setHotelName(e.target.value)}
                        placeholder="例：新宿車站附近"
                        className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#00853E] text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full mt-1 py-3 rounded-xl bg-[#00853E] hover:bg-[#006E33] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                      {loading ? "建立中..." : "開始規劃"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleJoin} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="join-code"
                        className="block text-xs font-semibold text-[#4E4B44] mb-1"
                      >
                        6 碼房間邀請碼 *
                      </label>
                      <input
                        id="join-code"
                        type="text"
                        required
                        autoFocus
                        value={joinCode}
                        onChange={(e) =>
                          setJoinCode(e.target.value.toUpperCase())
                        }
                        placeholder="TYO482"
                        maxLength={10}
                        className="w-full px-4 py-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#DF4C2C] font-mono tabular-nums text-lg font-bold tracking-[0.22em] uppercase text-center"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="join-nickname"
                        className="block text-xs font-semibold text-[#4E4B44] mb-1"
                      >
                        你的暱稱
                      </label>
                      <input
                        id="join-nickname"
                        type="text"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        placeholder="小華"
                        className="w-full px-3 py-2.5 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] focus:bg-white focus:border-[#DF4C2C] text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full mt-1 py-3 rounded-xl bg-[#DF4C2C] hover:bg-[#C43C1E] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                      {loading ? "加入中..." : "進入房間"}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Quiet Recent Trips Row */}
          {recentTrips.length > 0 && !panel && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-2">
              {recentTrips.map((rt) => (
                <button
                  key={rt.room_code}
                  type="button"
                  onClick={() => router.push(`/trips/${rt.room_code}`)}
                  className="group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E6E1D6] hover:border-[#00853E] text-xs font-medium text-[#4E4B44] hover:text-[#181816] transition cursor-pointer"
                >
                  <span className="font-mono tabular-nums font-bold text-[#C83E20]">
                    {rt.room_code}
                  </span>
                  <span className="max-w-[140px] truncate">{rt.title}</span>
                  <ArrowRight className="w-3 h-3 text-[#68645B] group-hover:text-[#00853E] transition" />
                </button>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Whisper Footer Caption (echoing the reference's bottom 2-line credit) */}
      <footer className="pb-7 px-6 text-center text-[11px] text-[#68645B] tracking-wide">
        IG Bot · 互動地圖 · 多人協作 · AI 順路排程
      </footer>
    </div>
  );
}
