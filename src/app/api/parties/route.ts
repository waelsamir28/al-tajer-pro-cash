import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { parties } from "@/db/schema";
import type { Party } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Partial<Party>;
    if (!body.name?.trim() || !body.code) throw new Error("الكود واسم الحساب مطلوبان");
    const values = { code: body.code, name: body.name.trim(), type: body.type === "supplier" ? "supplier" : "customer", phone: body.phone || "", address: body.address || "", openingBalance: Number(body.openingBalance) || 0, creditLimit: Number(body.creditLimit) || 0 };
    const [saved] = await db.insert(parties).values(values).onConflictDoUpdate({ target: parties.code, set: values }).returning();
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر حفظ الحساب" }, { status: 400 });
  }
}
