"use client";

import { useEffect, useState } from "react";
import {
  CalendarPlus,
  Check,
  Copy,
  Download,
  FileText,
  Printer,
  X,
} from "lucide-react";
import type { ItineraryItem, Trip } from "@/types/travel";
import {
  buildPrintableHtml,
  formatItineraryText,
  generateItineraryIcs,
} from "@/lib/export-itinerary";

interface ExportItineraryModalProps {
  trip: Trip;
  itinerary: ItineraryItem[];
  onClose: () => void;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ExportItineraryModal({
  trip,
  itinerary,
  onClose,
}: ExportItineraryModalProps) {
  const [copied, setCopied] = useState(false);
  const textContent = formatItineraryText(trip, itinerary);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleCopyText() {
    try {
      await navigator.clipboard.writeText(textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  function handleDownloadIcs() {
    const ics = generateItineraryIcs(trip, itinerary);
    const safeName = `${trip.title.replace(/[^\w\u4e00-\u9fff-]+/g, "_")}.ics`;
    downloadBlob(ics, safeName, "text/calendar;charset=utf-8");
  }

  function handleDownloadMarkdown() {
    const safeName = `${trip.title.replace(/[^\w\u4e00-\u9fff-]+/g, "_")}.md`;
    downloadBlob(textContent, safeName, "text/markdown;charset=utf-8");
  }

  function handlePrintPdf() {
    const html = buildPrintableHtml(trip, itinerary);
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    setTimeout(() => {
      win.focus();
      win.print();
    }, 250);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[2000] bg-[#181816]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="animate-dialog-enter bg-white w-full max-w-xl rounded-3xl border border-[#E6E1D6] shadow-[0_24px_60px_rgba(24,24,22,0.22)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6E1D6] flex items-center justify-between">
          <h2
            id="export-modal-title"
            className="font-bold text-base text-[#181816] flex items-center gap-2"
          >
            <Download className="w-4 h-4 text-[#00853E]" />
            匯出旅遊行程
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-1.5 rounded-lg hover:bg-[#F3EFE8] text-[#4E4B44] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Quick Export Actions */}
          <div className="grid sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyText}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#00853E] hover:bg-[#006E33] text-white text-xs font-bold transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  已複製！可直接貼 LINE / 群組
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  複製文字版（貼 LINE / 群組）
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadIcs}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FFF0E8] hover:bg-[#FFE3D3] border border-[#F9C9B6] text-[#C83E20] text-xs font-bold transition cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" />
              匯出日曆（.ics / Apple・Google）
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF8F4] hover:bg-[#F3EFE8] border border-[#E6E1D6] text-[#181816] text-xs font-bold transition cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#00853E]" />
              列印 / 另存 PDF
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF8F4] hover:bg-[#F3EFE8] border border-[#E6E1D6] text-[#181816] text-xs font-bold transition cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#4E4B44]" />
              下載文字檔（.md）
            </button>
          </div>

          {/* Live Text Preview */}
          <div>
            <div className="text-[11px] font-semibold text-[#68645B] mb-1.5">
              行程內容預覽（含行前預約提醒與 Google Maps 連結）
            </div>
            <pre className="max-h-60 overflow-y-auto p-3.5 rounded-2xl bg-[#FAF8F4] border border-[#E6E1D6] text-xs text-[#44403C] whitespace-pre-wrap leading-relaxed font-sans">
              {textContent}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
