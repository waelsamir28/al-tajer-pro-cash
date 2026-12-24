import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import type { ProgramSettings } from "@/lib/settings";

export async function POST(request: NextRequest) {
  try {
    const settings = await request.json() as ProgramSettings;
    if (!settings.storeName?.trim()) throw new Error("اسم المحل مطلوب");
    const value = JSON.stringify(settings);
    await db.insert(appSettings).values({ key: "programSettings", value }).onConflictDoUpdate({ target: appSettings.key, set: { value: sql`excluded.value`, updatedAt: new Date() } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر حفظ الإعدادات" }, { status: 400 });
  }
}
