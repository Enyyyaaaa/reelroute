import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isGeminiConfigured } from "@/lib/gemini";
import { isInstagramConfigured } from "@/lib/instagram";

export async function GET() {
  return NextResponse.json({
    ok: true,
    services: {
      supabase: isSupabaseConfigured(),
      gemini: isGeminiConfigured(),
      instagram: isInstagramConfigured(),
    },
    timestamp: new Date().toISOString(),
  });
}
