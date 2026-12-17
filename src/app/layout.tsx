import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReelRoute — AI 社群智慧旅遊規劃平台",
  description:
    "直接分享 Instagram Reels、貼文或 Threads，由 AI 自動整理地點、地圖視覺化、多人協作並一鍵規劃順路旅遊行程。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen bg-[#F9F8F4] text-[#1C1B18] antialiased selection:bg-[#E05A47]/20 selection:text-[#1C1B18]">
        {children}
      </body>
    </html>
  );
}
