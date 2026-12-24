import { NextRequest, NextResponse } from "next/server";
import { consumeScannerCodes, pairScanner, pushScannerCode } from "@/server/scanner-sessions";

export async function GET(_request: NextRequest, context: { params: Promise<{ session: string }> }) {
  try { const { session } = await context.params; return NextResponse.json(consumeScannerCodes(session)); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "خطأ بالجلسة" }, { status: 400 }); }
}
export async function POST(request: NextRequest, context: { params: Promise<{ session: string }> }) {
  try {
    const { session } = await context.params; const body = await request.json() as { action?: string; code?: string };
    if (body.action === "pair") pairScanner(session); else pushScannerCode(session, body.code ?? "");
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر إرسال القراءة" }, { status: 400 }); }
}
