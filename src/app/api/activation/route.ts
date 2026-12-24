import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { verifyActivationKey } from "@/lib/licensing";

export async function POST(request: NextRequest) {
  try {
    const { machineCode, activationKey } = await request.json() as { machineCode: string; activationKey: string };
    const duration = await verifyActivationKey(machineCode, activationKey);
    if (!duration) return NextResponse.json({ valid: false, error: "كود التفعيل غير مطابق لهذا الجهاز أو نوع الرخصة" }, { status: 400 });
    const expiresAt = duration === "year" ? new Date(Date.now() + 365 * 86400000).toISOString() : "lifetime";
    await db.insert(appSettings).values([
      { key: "licenseStatus", value: duration },
      { key: "licenseExpiresAt", value: expiresAt },
      { key: "licensedMachine", value: machineCode },
    ]).onConflictDoUpdate({ target: appSettings.key, set: { value: sql`excluded.value` } });
    return NextResponse.json({ valid: true, duration, expiresAt });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر التحقق" }, { status: 400 });
  }
}
