import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { vouchers } from "@/db/schema";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { type: "receipt" | "payment" | "expense"; partyName: string; amount: number; account: string; notes: string; voucherDate: string };
    if (!(Number(body.amount) > 0)) throw new Error("قيمة السند يجب أن تكون أكبر من صفر");
    const prefix = body.type === "receipt" ? "RV" : body.type === "payment" ? "PV" : "EX";
    const [saved] = await db.insert(vouchers).values({ ...body, amount: Number(body.amount), number: `${prefix}-${Date.now().toString().slice(-8)}` }).returning();
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر حفظ السند" }, { status: 400 });
  }
}
