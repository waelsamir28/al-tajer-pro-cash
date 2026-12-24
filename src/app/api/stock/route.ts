import { NextRequest, NextResponse } from "next/server";
import { adjustStock } from "@/server/store";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { itemId: number; type: "stocktake" | "damaged"; qty: number; reason: string };
    await adjustStock(Number(body.itemId), body.type, Number(body.qty), String(body.reason ?? ""));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر تنفيذ الحركة" }, { status: 400 });
  }
}
