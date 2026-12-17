import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string; placeId: string }> }
) {
  try {
    const { placeId } = await context.params;
    const body = (await request.json()) as {
      author_name?: string;
      content?: string;
    };

    const content = body.content?.trim();
    const authorName = body.author_name?.trim() || "旅伴";

    if (!content) {
      return NextResponse.json({ error: "請輸入留言內容。" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: comment, error } = await supabase
      .from("place_comments")
      .insert({
        place_id: placeId,
        author_name: authorName,
        content,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ comment }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "留言失敗";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
