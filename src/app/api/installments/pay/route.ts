import { NextRequest, NextResponse } from "next/server";
import { payInstallment } from "@/server/store";

export async function POST(request: NextRequest) {
  try {
    const { id, amount } = await request.json() as { id: number; amount: number };
    return NextResponse.json(await payInstallment(Number(id), Number(amount)));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر تحصيل القسط" }, { status: 400 });
  }
}
