import { NextRequest, NextResponse } from "next/server";
import { deleteInvoice, saveInvoice } from "@/server/store";
import type { InvoicePayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json() as InvoicePayload;
    const result = await saveInvoice(payload);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر حفظ الفاتورة" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = Number(request.nextUrl.searchParams.get("id"));
    if (!id) throw new Error("رقم السجل غير صحيح");
    const reason = request.nextUrl.searchParams.get("reason")?.trim() ?? "";
    await deleteInvoice(id, reason);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "تعذر حذف الفاتورة" }, { status: 400 });
  }
}
