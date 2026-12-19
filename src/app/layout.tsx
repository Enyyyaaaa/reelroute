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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Charmonman:wght@700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#FDFCF9] text-[#181816] antialiased selection:bg-[#008F44]/20 selection:text-[#181816]">
        {children}
      </body>
    </html>
  );
}
